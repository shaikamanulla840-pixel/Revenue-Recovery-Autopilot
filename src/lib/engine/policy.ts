import { differenceInHours } from 'date-fns';
import { SIMULATION_NOW } from './clock';
import type { ActionCandidate, Journey, PolicyDecision, PolicyGateResult, RecoverabilityResult } from './types';

const NOW = SIMULATION_NOW;
const CONTACT_COOLDOWN_HOURS = 24;
const MAX_ATTEMPTS = 3;
const HIGH_VALUE_THRESHOLD = 500;
const LOW_CONFIDENCE_THRESHOLD = 0.4;

/**
 * All gates are pure functions of the journey + candidate action + model
 * output. No gate ever calls into the simulator or a random source — policy
 * is the deterministic safety layer that sits between "AI proposes" and
 * "action executes".
 */
export function evaluatePolicy(
  journey: Journey,
  candidate: ActionCandidate,
  recoverability: RecoverabilityResult,
): PolicyDecision {
  const gates: PolicyGateResult[] = [];
  let escalate = false;

  // 1. Ambiguous / already-paid protection.
  const ambiguousGate = journey.status !== 'ambiguous' || candidate.action === 'human_escalation' || candidate.action === 'no_action';
  gates.push({
    gate: 'Ambiguous payment protection',
    passed: ambiguousGate,
    detail: ambiguousGate
      ? 'Payment state is confirmed or action does not touch payment rails.'
      : 'Final payment state is unconfirmed. Automated retry/charge actions are blocked to avoid a double charge.',
  });

  // 2. Max intervention attempts.
  const attempts = journey.interventionHistory.length;
  const attemptsGate = attempts < MAX_ATTEMPTS || candidate.action === 'no_action' || candidate.action === 'human_escalation';
  gates.push({
    gate: 'Maximum attempts',
    passed: attemptsGate,
    detail: attemptsGate
      ? `${attempts}/${MAX_ATTEMPTS} attempts used.`
      : `Contact/retry limit of ${MAX_ATTEMPTS} attempts already reached (${attempts} used). Escalate instead of retrying again.`,
  });

  // 3. Contact/retry frequency window.
  const lastAttempt = journey.interventionHistory[journey.interventionHistory.length - 1];
  const withinCooldown = lastAttempt ? differenceInHours(NOW, new Date(lastAttempt.timestamp)) < CONTACT_COOLDOWN_HOURS : false;
  const cooldownGate = !withinCooldown || !candidate.requiresContact;
  gates.push({
    gate: 'Contact frequency window',
    passed: cooldownGate,
    detail: cooldownGate
      ? 'No recent contact within the cooldown window.'
      : `Last contact was within ${CONTACT_COOLDOWN_HOURS}h. Suppressing further outreach to avoid spamming the customer.`,
  });

  // 4. Consent / contactability for contact-based actions.
  const consentGate = !candidate.requiresContact || (journey.contactable && (!candidate.requiresConsent || journey.consent));
  gates.push({
    gate: 'Consent & contactability',
    passed: consentGate,
    detail: consentGate
      ? 'Customer is contactable and consent requirements are satisfied.'
      : 'Customer is not contactable or has not consented to this contact channel.',
  });

  // 5. Amount threshold — high value + automated money-moving action needs escalation, not a hard block.
  const amountGate = journey.amount < HIGH_VALUE_THRESHOLD || candidate.action === 'human_escalation' || candidate.action === 'no_action';
  if (!amountGate) escalate = true;
  gates.push({
    gate: 'Transaction amount threshold',
    passed: amountGate,
    detail: amountGate
      ? `Amount $${journey.amount.toFixed(2)} is within the automated action threshold.`
      : `Amount $${journey.amount.toFixed(2)} exceeds the $${HIGH_VALUE_THRESHOLD} automated-action threshold. Route to human escalation.`,
  });

  // 6. Confidence threshold — low-confidence + high value escalates rather than auto-acting.
  const confidenceGate =
    recoverability.confidence >= LOW_CONFIDENCE_THRESHOLD || journey.amount < HIGH_VALUE_THRESHOLD || candidate.action === 'human_escalation';
  if (!confidenceGate) escalate = true;
  gates.push({
    gate: 'Confidence threshold',
    passed: confidenceGate,
    detail: confidenceGate
      ? `Model confidence ${(recoverability.confidence * 100).toFixed(0)}% is sufficient for this amount.`
      : `Low confidence (${(recoverability.confidence * 100).toFixed(0)}%) on a high-value case. Escalate to a human reviewer instead of auto-acting.`,
  });

  const hardBlocked = !ambiguousGate || !attemptsGate || !cooldownGate || !consentGate;
  const approved = hardBlocked ? false : true;

  const blockedReason = hardBlocked ? gates.find((g) => !g.passed)?.detail ?? 'Blocked by policy.' : null;

  return {
    action: candidate.action,
    approved,
    escalate: escalate && !hardBlocked,
    blockedReason,
    gates,
  };
}
