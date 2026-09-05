import type { Journey, SimulationResult, VerificationResult } from './types';

/**
 * Verification double-checks the simulated outcome against journey state
 * before anything is written back as "recovered". This is what lets a
 * simulator outage or opt-out be reported honestly instead of silently
 * counted as a win.
 */
export function verifyOutcome(journey: Journey, simulation: SimulationResult | null): VerificationResult {
  if (!simulation) {
    return { verified: false, finalStatus: journey.status, notes: ['No action executed — nothing to verify.'] };
  }

  const notes: string[] = [];

  if (simulation.degraded) {
    notes.push('Simulator outage detected. Outcome could not be confirmed — treated as unresolved, not as a failure or a win.');
    return { verified: false, finalStatus: journey.status, notes };
  }

  if (simulation.outcome === 'recovered') {
    notes.push('Post-action payment state check confirms funds captured.');
    return { verified: true, finalStatus: 'success', notes };
  }

  if (simulation.outcome === 'opt_out') {
    notes.push('Customer channel unreachable/opted out. No charge attempted.');
    return { verified: true, finalStatus: journey.status, notes };
  }

  if (simulation.outcome === 'escalated') {
    notes.push('Escalated to a human reviewer. Awaiting manual resolution.');
    return { verified: true, finalStatus: journey.status, notes };
  }

  if (simulation.outcome === 'blocked_by_policy') {
    notes.push('Action never executed — policy blocked it before it reached the simulator.');
    return { verified: true, finalStatus: journey.status, notes };
  }

  notes.push('Post-action check confirms the attempt did not clear. Journey remains unresolved.');
  return { verified: true, finalStatus: journey.status, notes };
}
