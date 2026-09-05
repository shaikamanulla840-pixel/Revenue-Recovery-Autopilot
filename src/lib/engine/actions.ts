import type { ActionCandidate, ActionType, Journey, RecoverabilityResult } from './types';

interface ActionDefinition {
  action: ActionType;
  label: string;
  baseCost: number;
  requiresContact: boolean;
  requiresConsent: boolean;
  /** Multiplier applied to the model's recoverability score to get this
   * action's own success probability estimate — actions are not equally
   * effective for the same underlying recoverability. */
  effectivenessMultiplier: number;
  frictionPenalty: (journey: Journey) => number;
}

const ACTION_DEFS: ActionDefinition[] = [
  {
    action: 'no_action',
    label: 'No action',
    baseCost: 0,
    requiresContact: false,
    requiresConsent: false,
    effectivenessMultiplier: 0.02,
    frictionPenalty: () => 0,
  },
  {
    action: 'smart_retry',
    label: 'Smart retry',
    baseCost: 0.1,
    requiresContact: false,
    requiresConsent: false,
    effectivenessMultiplier: 1.05,
    frictionPenalty: (j) => (j.retries >= 2 ? j.amount * 0.01 : 0),
  },
  {
    action: 'alternate_payment',
    label: 'Offer alternate payment method',
    baseCost: 0.15,
    requiresContact: false,
    requiresConsent: false,
    effectivenessMultiplier: 0.95,
    frictionPenalty: () => 0,
  },
  {
    action: 'email_outreach',
    label: 'Email outreach',
    baseCost: 0.05,
    requiresContact: true,
    requiresConsent: false,
    effectivenessMultiplier: 0.55,
    frictionPenalty: (j) => j.amount * 0.002,
  },
  {
    action: 'whatsapp_message',
    label: 'WhatsApp-style message',
    baseCost: 0.1,
    requiresContact: true,
    requiresConsent: true,
    effectivenessMultiplier: 0.7,
    frictionPenalty: (j) => j.amount * 0.003,
  },
  {
    action: 'voice_recovery',
    label: 'Voice recovery call',
    baseCost: 2.5,
    requiresContact: true,
    requiresConsent: true,
    effectivenessMultiplier: 1.1,
    frictionPenalty: (j) => j.amount * 0.004,
  },
  {
    action: 'human_escalation',
    label: 'Human escalation (VIP concierge)',
    baseCost: 15,
    requiresContact: false,
    requiresConsent: false,
    effectivenessMultiplier: 1.2,
    frictionPenalty: () => 0,
  },
];

export function getActionDefinition(action: ActionType): ActionDefinition {
  const def = ACTION_DEFS.find((a) => a.action === action);
  if (!def) throw new Error(`Unknown action: ${action}`);
  return def;
}

/**
 * expected value = recovery probability × transaction value − intervention cost − friction penalty
 */
export function rankActionCandidates(journey: Journey, recoverability: RecoverabilityResult): ActionCandidate[] {
  const candidates = ACTION_DEFS.map((def) => {
    const recoveryProbability = Math.min(0.97, Math.max(0.005, recoverability.score * def.effectivenessMultiplier));
    const frictionPenalty = def.frictionPenalty(journey);
    const expectedValue = recoveryProbability * journey.amount - def.baseCost - frictionPenalty;

    return {
      action: def.action,
      label: def.label,
      recoveryProbability,
      cost: def.baseCost,
      frictionPenalty,
      expectedValue,
      requiresContact: def.requiresContact,
      requiresConsent: def.requiresConsent,
    } satisfies ActionCandidate;
  });

  return candidates.sort((a, b) => b.expectedValue - a.expectedValue);
}
