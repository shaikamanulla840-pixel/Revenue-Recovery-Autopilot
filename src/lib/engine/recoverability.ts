import { differenceInHours } from 'date-fns';
import { SIMULATION_NOW } from './clock';
import type { FailureReason, Journey, RecoverabilityFactor, RecoverabilityResult } from './types';

const REASON_BASE_SCORE: Record<FailureReason, number> = {
  insufficient_funds: 0.6,
  network_error: 0.62,
  timeout: 0.3,
  invalid_cvv: 0.42,
  expired_card: 0.28,
  do_not_honor: 0.22,
  fraud_suspected: 0.08,
  none: 0.5,
};

const REASON_LABEL: Record<FailureReason, string> = {
  insufficient_funds: 'Insufficient funds',
  network_error: 'Network/timeout at issuer',
  timeout: 'Timeout — final state unconfirmed',
  invalid_cvv: 'Invalid CVV',
  expired_card: 'Expired card',
  do_not_honor: 'Do not honor (issuer decline)',
  fraud_suspected: 'Fraud suspected',
  none: 'No failure recorded',
};

/**
 * Structured, explainable scoring — deterministic function of observed
 * features. This is the model's *belief*, deliberately kept separate from
 * the ground-truth curve in syntheticData.ts so the experiment layer can
 * measure whether that belief was actually useful.
 */
export function computeRecoverability(journey: Journey): RecoverabilityResult {
  const factors: RecoverabilityFactor[] = [];
  let score = REASON_BASE_SCORE[journey.failureReason];
  factors.push({
    label: 'Failure class',
    weight: REASON_BASE_SCORE[journey.failureReason] - 0.5,
    detail: REASON_LABEL[journey.failureReason],
  });

  // Recency: fresher failures are more recoverable.
  const hoursAgo = Math.max(0, differenceInHours(SIMULATION_NOW, new Date(journey.timestamp)));
  const recencyWeight = hoursAgo < 24 ? 0.08 : hoursAgo < 72 ? 0.02 : hoursAgo < 168 ? -0.05 : -0.12;
  score += recencyWeight;
  factors.push({
    label: 'Event recency',
    weight: recencyWeight,
    detail: `${Math.round(hoursAgo)}h since last event`,
  });

  // Retry history: some retries already tried and failed is a bad sign; a
  // moderate amount raises confidence that this is a "just retry" case.
  const retryWeight = journey.retries === 0 ? 0.04 : journey.retries <= 2 ? 0.0 : -0.15;
  score += retryWeight;
  factors.push({
    label: 'Retry history',
    weight: retryWeight,
    detail: `${journey.retries} prior retries this journey`,
  });

  // Prior intervention outcomes on this journey.
  const priorFailures = journey.interventionHistory.filter((i) => i.outcome === 'failed').length;
  const priorWeight = priorFailures === 0 ? 0 : priorFailures === 1 ? -0.06 : -0.2;
  score += priorWeight;
  factors.push({
    label: 'Prior intervention outcomes',
    weight: priorWeight,
    detail: priorFailures > 0 ? `${priorFailures} prior attempt(s) failed` : 'No prior attempts',
  });

  // Issuer reliability feature (deterministic, seeded per journey).
  const issuerWeight = (journey.issuerReliability - 0.5) * 0.2;
  score += issuerWeight;
  factors.push({
    label: 'Issuer behavior',
    weight: issuerWeight,
    detail: `Issuer reliability signal ${(journey.issuerReliability * 100).toFixed(0)}/100`,
  });

  // Customer LTV nudges recoverability slightly (higher-value customers tend
  // to have healthier payment relationships in this synthetic world).
  const ltvWeight = journey.customerLTV > 2000 ? 0.05 : journey.customerLTV > 500 ? 0.02 : 0;
  score += ltvWeight;
  factors.push({
    label: 'Customer LTV',
    weight: ltvWeight,
    detail: `Estimated LTV $${journey.customerLTV.toLocaleString()}`,
  });

  // Subscription context.
  const subWeight = journey.subscriptionState === 'past_due' ? 0.03 : journey.subscriptionState === 'canceled' ? -0.08 : 0;
  score += subWeight;
  factors.push({
    label: 'Subscription state',
    weight: subWeight,
    detail: `Subscription: ${journey.subscriptionState}`,
  });

  score = Math.min(0.97, Math.max(0.02, score));

  // Confidence is lower for ambiguous states and when signals disagree.
  const spread = factors.reduce((max, f) => Math.max(max, Math.abs(f.weight)), 0);
  let confidence = journey.status === 'ambiguous' ? 0.35 : 0.55 + Math.min(0.35, spread * 1.5);
  confidence = Math.min(0.95, Math.max(0.2, confidence));

  const observedFacts: string[] = [
    `Status: ${journey.status}`,
    `Failure reason: ${REASON_LABEL[journey.failureReason]}`,
    `Amount: $${journey.amount.toFixed(2)} ${journey.currency}`,
    `${journey.events.length} checkout events recorded`,
    `${journey.retries} retries already attempted`,
    `Contactable: ${journey.contactable ? 'yes' : 'no'}, consent: ${journey.consent ? 'yes' : 'no'}`,
  ];

  const modelHypotheses: string[] = [
    `Estimated recoverability ${(score * 100).toFixed(0)}% (model belief, not ground truth)`,
    journey.status === 'ambiguous'
      ? 'Final payment state is unconfirmed — treat as possibly already paid.'
      : `Most influential factor: ${factors.reduce((a, b) => (Math.abs(b.weight) > Math.abs(a.weight) ? b : a)).label}`,
    `Confidence in this estimate: ${(confidence * 100).toFixed(0)}%`,
  ];

  return { score, confidence, factors, observedFacts, modelHypotheses };
}
