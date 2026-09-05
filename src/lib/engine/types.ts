export type PaymentStatus = 'success' | 'failed' | 'ambiguous' | 'abandoned';
export type PaymentMethod = 'credit_card' | 'debit_card' | 'upi' | 'netbanking' | 'wallet';
export type Device = 'mobile' | 'desktop' | 'tablet';
export type FailureReason =
  | 'insufficient_funds'
  | 'do_not_honor'
  | 'expired_card'
  | 'invalid_cvv'
  | 'network_error'
  | 'timeout'
  | 'fraud_suspected'
  | 'none';

export type ActionType =
  | 'no_action'
  | 'smart_retry'
  | 'alternate_payment'
  | 'email_outreach'
  | 'whatsapp_message'
  | 'voice_recovery'
  | 'human_escalation';

export type InterventionOutcome =
  | 'pending'
  | 'recovered'
  | 'failed'
  | 'opt_out'
  | 'escalated'
  | 'blocked_by_policy';

export interface CheckoutEvent {
  id: string;
  timestamp: string;
  type:
    | 'init'
    | 'details_entered'
    | 'payment_method_selected'
    | 'auth_attempted'
    | 'auth_failed'
    | 'auth_success';
}

export interface InterventionRecord {
  id: string;
  type: ActionType;
  timestamp: string;
  outcome: InterventionOutcome;
  cost: number;
  expectedValue: number;
  policyNote: string;
  verified: boolean;
}

/** Ground truth is used ONLY by the simulator to sample outcomes. It is
 * intentionally never surfaced as "the score" in the UI - it exists to keep
 * the offline experiment honest (the model's belief and the world's truth
 * are different numbers). */
export interface GroundTruth {
  /** True probability action X actually recovers this journey, per action. */
  recoveryProbability: Record<ActionType, number>;
  /** Whether the simulator is degraded for this journey (Failure Lab hook). */
  simulatorOutage: boolean;
}

export interface Journey {
  id: string;
  customerId: string;
  timestamp: string; // ISO
  amount: number;
  currency: string;
  customerLTV: number;
  paymentMethod: PaymentMethod;
  device: Device;
  status: PaymentStatus;
  failureReason: FailureReason;
  retries: number;
  events: CheckoutEvent[];
  subscriptionState: 'active' | 'past_due' | 'canceled' | 'none';
  contactable: boolean;
  consent: boolean;
  issuerReliability: number; // 0-1, deterministic feature: higher = issuer historically more likely to clear a retry
  interventionHistory: InterventionRecord[];
  experimentGroup: 'control' | 'treatment';
  groundTruth: GroundTruth;
}

export interface RecoverabilityFactor {
  label: string;
  weight: number; // signed contribution to the score
  detail: string;
}

export interface RecoverabilityResult {
  score: number; // 0-1, model's belief
  confidence: number; // 0-1
  factors: RecoverabilityFactor[];
  observedFacts: string[];
  modelHypotheses: string[];
}

export interface ActionCandidate {
  action: ActionType;
  label: string;
  recoveryProbability: number; // from the model, not ground truth
  cost: number;
  frictionPenalty: number;
  expectedValue: number;
  requiresContact: boolean;
  requiresConsent: boolean;
}

export interface PolicyGateResult {
  gate: string;
  passed: boolean;
  detail: string;
}

export interface PolicyDecision {
  action: ActionType;
  approved: boolean;
  escalate: boolean;
  blockedReason: string | null;
  gates: PolicyGateResult[];
}

export interface SimulationResult {
  action: ActionType;
  outcome: InterventionOutcome;
  usedGroundTruthProbability: number;
  degraded: boolean;
}

export interface VerificationResult {
  verified: boolean;
  finalStatus: PaymentStatus;
  notes: string[];
}

export type AuditEventType =
  | 'detect'
  | 'diagnose'
  | 'decide'
  | 'policy'
  | 'act'
  | 'verify'
  | 'measure'
  | 'refuse';

export interface AuditEvent {
  id: string;
  timestamp: string;
  type: AuditEventType;
  journeyId: string;
  summary: string;
  payload: Record<string, unknown>;
}

export interface PipelineStageTrace {
  stage: 'detect' | 'diagnose' | 'decide' | 'policy' | 'act' | 'verify' | 'measure' | 'audit';
  label: string;
  detail: string;
  status: 'ok' | 'blocked' | 'escalated';
}

export interface PipelineResult {
  journeyId: string;
  recoverability: RecoverabilityResult;
  candidates: ActionCandidate[];
  chosen: ActionCandidate;
  policy: PolicyDecision;
  simulation: SimulationResult | null;
  verification: VerificationResult | null;
  trace: PipelineStageTrace[];
  /**
   * Audit events produced by this run, in chronological order, with
   * timestamps drawn from the deterministic simulation clock. They are NOT
   * written anywhere by the pipeline itself — committing them is an explicit
   * caller decision.
   */
  auditEvents: AuditEvent[];
}

export interface ExperimentResult {
  controlSize: number;
  treatmentSize: number;
  controlRecoveryRate: number;
  treatmentRecoveryRate: number;
  absoluteLift: number;
  relativeLift: number;
  incrementalRecoveredRevenue: number;
  interventionCost: number;
  netIncrementalValue: number;
  zScore: number;
  pValueApprox: number;
  significant: boolean;
}

export interface FailureLabScenario {
  id: string;
  title: string;
  description: string;
  journeyId: string;
  forcedAction?: ActionType;
}
