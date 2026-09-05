import { addDays, addHours, addMinutes, subDays } from 'date-fns';
import { SIMULATION_NOW } from './clock';
import { createStream, seededFloat, seededInt } from './prng';
import type {
  ActionType,
  CheckoutEvent,
  Device,
  FailureReason,
  Journey,
  PaymentMethod,
  PaymentStatus,
} from './types';

/** All synthetic timestamps are anchored to the shared simulation clock. */
const NOW = SIMULATION_NOW;
const SEED_VERSION = 'rra-v1';

const ACTIONS: ActionType[] = [
  'no_action',
  'smart_retry',
  'alternate_payment',
  'email_outreach',
  'whatsapp_message',
  'voice_recovery',
  'human_escalation',
];

function generateEvents(id: string, status: PaymentStatus, baseTime: Date, retries: number): CheckoutEvent[] {
  const events: CheckoutEvent[] = [];
  const evtId = (n: number) => `evt_${id}_${n}`;

  events.push({ id: evtId(0), timestamp: baseTime.toISOString(), type: 'init' });
  events.push({ id: evtId(1), timestamp: addMinutes(baseTime, 1).toISOString(), type: 'details_entered' });

  if (status === 'abandoned') return events;

  events.push({
    id: evtId(2),
    timestamp: addMinutes(baseTime, 2).toISOString(),
    type: 'payment_method_selected',
  });
  events.push({ id: evtId(3), timestamp: addMinutes(baseTime, 3).toISOString(), type: 'auth_attempted' });

  if (status === 'success') {
    events.push({ id: evtId(4), timestamp: addMinutes(baseTime, 3).toISOString(), type: 'auth_success' });
  } else if (status === 'failed' || status === 'ambiguous') {
    events.push({ id: evtId(4), timestamp: addMinutes(baseTime, 3).toISOString(), type: 'auth_failed' });
    for (let i = 0; i < retries; i++) {
      const retryTime = addMinutes(baseTime, 3 + i * 10);
      events.push({ id: evtId(5 + i * 2), timestamp: retryTime.toISOString(), type: 'auth_attempted' });
      events.push({ id: evtId(6 + i * 2), timestamp: retryTime.toISOString(), type: 'auth_failed' });
    }
  }

  return events;
}

/**
 * The recovery-probability ground truth is deliberately NOT the same
 * function the model uses to score journeys (see recoverability.ts). It is
 * a separate deterministic curve so the offline experiment can measure
 * "did the model's decisions actually help" without the exercise being
 * circular.
 */
function buildGroundTruth(journeyId: string, journey: Pick<Journey, 'amount' | 'failureReason' | 'customerLTV' | 'issuerReliability' | 'contactable' | 'consent'>) {
  const base: Record<ActionType, number> = {
    no_action: 0.02,
    smart_retry: 0.35 + journey.issuerReliability * 0.35,
    alternate_payment: 0.3 + journey.issuerReliability * 0.2,
    email_outreach: journey.contactable ? 0.18 : 0.02,
    whatsapp_message: journey.contactable && journey.consent ? 0.24 : 0.02,
    voice_recovery: journey.contactable && journey.consent ? 0.4 : 0.05,
    human_escalation: 0.55,
  };

  // Failure-reason modifiers on the *true* world, independent of the model's belief.
  const reasonModifier: Record<FailureReason, number> = {
    insufficient_funds: 0.05,
    do_not_honor: -0.1,
    expired_card: -0.05,
    invalid_cvv: 0.0,
    network_error: 0.1,
    timeout: -0.15,
    fraud_suspected: -0.3,
    none: 0,
  };
  const mod = reasonModifier[journey.failureReason];

  const recoveryProbability = ACTIONS.reduce((acc, action) => {
    const noisy = seededFloat('gt-noise', SEED_VERSION, journeyId, action) * 0.06 - 0.03;
    acc[action] = Math.min(0.95, Math.max(0.01, base[action] + mod + noisy));
    return acc;
  }, {} as Record<ActionType, number>);

  const simulatorOutage = seededFloat('gt-outage', SEED_VERSION, journeyId) < 0.015;

  return { recoveryProbability, simulatorOutage };
}

export function generateSyntheticData(count = 1000): Journey[] {
  const journeys: Journey[] = [];

  for (let i = 0; i < count; i++) {
    const id = `jny_${100000 + i}`;
    const stream = createStream('gen', SEED_VERSION, id);

    const daysAgo = stream.int(0, 30);
    const baseTime = subDays(NOW, daysAgo);

    // Status distribution: 60% success, 25% failed, 5% ambiguous, 10% abandoned
    const roll = stream.next();
    let status: PaymentStatus = 'success';
    if (roll > 0.6 && roll <= 0.85) status = 'failed';
    else if (roll > 0.85 && roll <= 0.9) status = 'ambiguous';
    else if (roll > 0.9) status = 'abandoned';

    let failureReason: FailureReason = 'none';
    if (status === 'failed') {
      failureReason = stream.choice([
        'insufficient_funds',
        'do_not_honor',
        'expired_card',
        'network_error',
        'fraud_suspected',
        'invalid_cvv',
      ]);
    } else if (status === 'ambiguous') {
      failureReason = 'timeout';
    }

    const retries = status === 'failed' ? stream.int(0, 3) : 0;
    const amount = stream.choice([9.99, 19.99, 49.99, 99.99, 299.99, 999.99]);
    const customerLTV = stream.int(0, 5000);
    const paymentMethod: PaymentMethod = stream.choice([
      'credit_card',
      'debit_card',
      'upi',
      'netbanking',
      'wallet',
    ]);
    const device: Device = stream.choice(['mobile', 'desktop', 'tablet']);
    const subscriptionState = stream.choice(['active', 'past_due', 'canceled', 'none'] as const);
    const contactable = stream.next() > 0.15;
    const consent = contactable && stream.next() > 0.25;
    const issuerReliability = stream.next();

    // Checkout events describe the ORIGINAL attempt, generated before any
    // historical recovery can flip the final status below.
    const events = generateEvents(id, status, baseTime, retries);

    const interventionHistory: Journey['interventionHistory'] = [];
    if (status === 'failed' && daysAgo > 1 && stream.next() > 0.5) {
      const pastAction = stream.choice(['smart_retry', 'email_outreach', 'whatsapp_message'] as const);
      const pastOutcome = stream.choice(['recovered', 'failed', 'pending'] as const);
      // A verified historical recovery means the payment did clear: keep the
      // journey's final status consistent with its intervention record so
      // "verified recovered" and "at risk" can never both be true.
      if (pastOutcome === 'recovered') status = 'success';
      interventionHistory.push({
        id: `iv_${id}_0`,
        type: pastAction,
        timestamp: addHours(baseTime, 4).toISOString(),
        outcome: pastOutcome,
        cost: 0.5,
        expectedValue: stream.int(10, 50),
        policyNote: 'Historical intervention (pre-pipeline).',
        verified: pastOutcome !== 'pending',
      });
    }

    const experimentGroup: Journey['experimentGroup'] = seededFloat('experiment-assign', SEED_VERSION, id) < 0.5 ? 'control' : 'treatment';

    const groundTruth = buildGroundTruth(id, { amount, failureReason, customerLTV, issuerReliability, contactable, consent });

    journeys.push({
      id,
      customerId: `cus_${seededInt(10000, 99999, 'cust', id)}`,
      timestamp: baseTime.toISOString(),
      amount,
      currency: 'USD',
      customerLTV,
      paymentMethod,
      device,
      status,
      failureReason,
      retries,
      events,
      subscriptionState,
      contactable,
      consent,
      issuerReliability,
      interventionHistory,
      experimentGroup,
      groundTruth: { recoveryProbability: groundTruth.recoveryProbability, simulatorOutage: groundTruth.simulatorOutage },
    });
  }

  // Fixed demo anchors: a high-value ambiguous case for the Failure Lab and a
  // clean low-value transient failure for the "everything works" walkthrough.
  journeys[0] = {
    ...journeys[0],
    id: 'jny_demo_ambiguous',
    status: 'ambiguous',
    failureReason: 'timeout',
    amount: 999.99,
    customerLTV: 15000,
    interventionHistory: [],
  };

  journeys[1] = {
    ...journeys[1],
    id: 'jny_demo_transient',
    status: 'failed',
    failureReason: 'insufficient_funds',
    amount: 49.99,
    customerLTV: 120,
    retries: 0,
    interventionHistory: [],
  };

  journeys[2] = {
    ...journeys[2],
    id: 'jny_demo_contact_exhausted',
    status: 'failed',
    failureReason: 'do_not_honor',
    amount: 79.99,
    customerLTV: 340,
    contactable: true,
    consent: true,
    interventionHistory: [
      {
        id: 'iv_jny_demo_contact_exhausted_0',
        type: 'email_outreach',
        timestamp: addDays(NOW, -6).toISOString(),
        outcome: 'failed',
        cost: 0.05,
        expectedValue: 15,
        policyNote: 'Attempt 1 of 3.',
        verified: true,
      },
      {
        id: 'iv_jny_demo_contact_exhausted_1',
        type: 'whatsapp_message',
        timestamp: addDays(NOW, -4).toISOString(),
        outcome: 'failed',
        cost: 0.1,
        expectedValue: 18,
        policyNote: 'Attempt 2 of 3.',
        verified: true,
      },
      {
        id: 'iv_jny_demo_contact_exhausted_2',
        type: 'smart_retry',
        timestamp: addDays(NOW, -2).toISOString(),
        outcome: 'failed',
        cost: 0.1,
        expectedValue: 20,
        policyNote: 'Attempt 3 of 3.',
        verified: true,
      },
    ],
  };

  journeys[3] = {
    ...journeys[3],
    id: 'jny_demo_outage',
    status: 'failed',
    failureReason: 'network_error',
    amount: 149.99,
    customerLTV: 600,
    interventionHistory: [],
    groundTruth: { ...journeys[3].groundTruth, simulatorOutage: true },
  };

  return journeys.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}
