import { seededFloat } from './prng';
import type { ActionCandidate, InterventionOutcome, Journey, SimulationResult } from './types';

const SIM_SEED = 'rra-sim-v1';

/**
 * Bounded action simulator. This never touches a real payment rail — it
 * samples a deterministic outcome from the journey's ground-truth
 * probability for the chosen action (never the model's displayed score),
 * so the offline experiment measures something other than "the model
 * agreeing with itself".
 */
export function simulateAction(journey: Journey, candidate: ActionCandidate): SimulationResult {
  if (journey.groundTruth.simulatorOutage) {
    return {
      action: candidate.action,
      outcome: 'blocked_by_policy',
      usedGroundTruthProbability: 0,
      degraded: true,
    };
  }

  if (candidate.action === 'no_action') {
    return { action: candidate.action, outcome: 'pending', usedGroundTruthProbability: 0, degraded: false };
  }

  const trueProbability = journey.groundTruth.recoveryProbability[candidate.action];
  const roll = seededFloat(SIM_SEED, journey.id, candidate.action, journey.interventionHistory.length);

  let outcome: InterventionOutcome;
  if (candidate.requiresContact && !journey.contactable) {
    outcome = 'opt_out';
  } else if (candidate.action === 'human_escalation') {
    outcome = roll < trueProbability ? 'recovered' : 'escalated';
  } else {
    outcome = roll < trueProbability ? 'recovered' : 'failed';
  }

  return { action: candidate.action, outcome, usedGroundTruthProbability: trueProbability, degraded: false };
}
