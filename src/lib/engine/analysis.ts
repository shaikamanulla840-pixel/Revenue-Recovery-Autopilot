import { evaluatePolicy } from './policy';
import { runRecoveryPipeline } from './pipeline';
import { simulateAction } from './simulator';
import type {
  ActionCandidate,
  AuditEvent,
  Journey,
  PipelineStageTrace,
  PolicyDecision,
  RecoverabilityResult,
  SimulationResult,
  VerificationResult,
} from './types';

export type PolicyStatus = 'approved' | 'escalate' | 'blocked';
export type VerificationStatus = 'verified' | 'unresolved' | 'not_executed';
export type RecoverabilityBand = 'high' | 'medium' | 'low';

export interface ActionComparison {
  candidate: ActionCandidate;
  policy: PolicyDecision;
  policyStatus: PolicyStatus;
  /** Model belief: recoveryProbability * amount. */
  predictedRecovery: number;
  /** Deterministic bounded-simulator counterfactual (only if policy allows). */
  simulatedRecovery: number;
  simulatedOutcome: SimulationResult['outcome'] | null;
  selected: boolean;
}

/**
 * A fully deterministic, side-effect-free analysis of a single journey.
 *
 * It runs the exact same pure pipeline as the Command Center (Detect ->
 * Diagnose -> Decide -> Policy Gate -> Act -> Verify -> Measure -> Audit) and
 * surfaces the audit events the run produced, so the Time Machine can display
 * the counterfactual without mutating the global store, the journey, or the
 * aggregate numbers. Re-opening the same journey always yields identical
 * values (see `verifyDeterminism`).
 */
export interface JourneyAnalysis {
  journey: Journey;
  recoverability: RecoverabilityResult;
  candidates: ActionCandidate[];
  chosen: ActionCandidate;
  policy: PolicyDecision;
  simulation: SimulationResult | null;
  verification: VerificationResult | null;
  trace: PipelineStageTrace[];
  auditLineage: AuditEvent[];
  comparisons: ActionComparison[];
  /** Model-expected recovered amount for the chosen action. */
  predictedRecovery: number;
  /** Bounded-simulator counterfactual recovered amount for the chosen action. */
  simulatedRecovery: number;
  policyStatus: PolicyStatus;
  verificationStatus: VerificationStatus;
  recoverabilityBand: RecoverabilityBand;
}

function policyStatusOf(policy: PolicyDecision): PolicyStatus {
  if (!policy.approved) return 'blocked';
  return policy.escalate ? 'escalate' : 'approved';
}

export function recoverabilityBandOf(score: number): RecoverabilityBand {
  if (score >= 0.55) return 'high';
  if (score >= 0.3) return 'medium';
  return 'low';
}

export function analyzeJourney(journey: Journey): JourneyAnalysis {
  const result = runRecoveryPipeline(journey);
  const { recoverability, candidates, chosen, policy, simulation, verification, trace, auditEvents } = result;

  const comparisons: ActionComparison[] = candidates.map((candidate) => {
    const candidatePolicy = evaluatePolicy(journey, candidate, recoverability);
    const predictedRecovery = candidate.recoveryProbability * journey.amount;
    let simulatedRecovery = 0;
    let simulatedOutcome: SimulationResult['outcome'] | null = null;
    if (candidatePolicy.approved) {
      const sim = simulateAction(journey, candidate);
      simulatedOutcome = sim.outcome;
      simulatedRecovery = sim.outcome === 'recovered' ? journey.amount : 0;
    }
    return {
      candidate,
      policy: candidatePolicy,
      policyStatus: policyStatusOf(candidatePolicy),
      predictedRecovery,
      simulatedRecovery,
      simulatedOutcome,
      selected: candidate.action === chosen.action,
    };
  });

  const predictedRecovery = chosen.recoveryProbability * journey.amount;
  const simulatedRecovery = simulation?.outcome === 'recovered' ? journey.amount : 0;

  const verificationStatus: VerificationStatus = !verification
    ? 'not_executed'
    : verification.verified && verification.finalStatus === 'success'
      ? 'verified'
      : 'unresolved';

  return {
    journey,
    recoverability,
    candidates,
    chosen,
    policy,
    simulation,
    verification,
    trace,
    // Newest-first, matching the global audit feed's presentation order.
    auditLineage: [...auditEvents].reverse(),
    comparisons,
    predictedRecovery,
    simulatedRecovery,
    policyStatus: policyStatusOf(policy),
    verificationStatus,
    recoverabilityBand: recoverabilityBandOf(recoverability.score),
  };
}

/* ---------------------------------------------------------------------------
 * Aggregation helpers for the Revenue Leak Explorer. Every number is derived
 * from the analyses above, which are themselves derived from the engine.
 * ------------------------------------------------------------------------- */

export interface LeakBreakdownRow {
  key: string;
  label: string;
  count: number;
  amountAtRisk: number;
  estimatedRecoverable: number;
  share: number;
}

function toRows(
  map: Map<string, { label: string; count: number; amountAtRisk: number; estimatedRecoverable: number }>,
): LeakBreakdownRow[] {
  const totalAtRisk = Array.from(map.values()).reduce((sum, v) => sum + v.amountAtRisk, 0);
  return Array.from(map.entries())
    .map(([key, v]) => ({ key, ...v, share: totalAtRisk > 0 ? v.amountAtRisk / totalAtRisk : 0 }))
    .sort((a, b) => b.amountAtRisk - a.amountAtRisk);
}

function accumulate(
  map: Map<string, { label: string; count: number; amountAtRisk: number; estimatedRecoverable: number }>,
  key: string,
  label: string,
  a: JourneyAnalysis,
) {
  const entry = map.get(key) ?? { label, count: 0, amountAtRisk: 0, estimatedRecoverable: 0 };
  entry.count += 1;
  entry.amountAtRisk += a.journey.amount;
  // Estimated recoverable = model-expected recovery for the chosen action,
  // but only when policy would actually let the action run.
  entry.estimatedRecoverable += a.policyStatus === 'blocked' ? 0 : Math.max(0, a.predictedRecovery);
  map.set(key, entry);
}

const FAILURE_REASON_LABEL: Record<string, string> = {
  insufficient_funds: 'Insufficient funds',
  do_not_honor: 'Do not honor',
  expired_card: 'Expired card',
  invalid_cvv: 'Invalid CVV',
  network_error: 'Network error',
  timeout: 'Timeout (ambiguous)',
  fraud_suspected: 'Fraud suspected',
  none: 'No failure recorded',
};

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  credit_card: 'Credit card',
  debit_card: 'Debit card',
  upi: 'UPI',
  netbanking: 'Netbanking',
  wallet: 'Wallet',
};

const LTV_BANDS: { key: string; label: string; test: (ltv: number) => boolean }[] = [
  { key: 'ltv_0', label: '$0 – $500', test: (l) => l <= 500 },
  { key: 'ltv_1', label: '$501 – $2,000', test: (l) => l > 500 && l <= 2000 },
  { key: 'ltv_2', label: '$2,001 – $5,000', test: (l) => l > 2000 && l <= 5000 },
  { key: 'ltv_3', label: '$5,000+', test: (l) => l > 5000 },
];

const OPPORTUNITY_BANDS: Record<RecoverabilityBand, string> = {
  high: 'High recoverability (55%+)',
  medium: 'Medium recoverability (30–55%)',
  low: 'Low recoverability (<30%)',
};

export function breakdownByFailureReason(analyses: JourneyAnalysis[]): LeakBreakdownRow[] {
  const map = new Map<string, { label: string; count: number; amountAtRisk: number; estimatedRecoverable: number }>();
  for (const a of analyses) {
    accumulate(map, a.journey.failureReason, FAILURE_REASON_LABEL[a.journey.failureReason] ?? a.journey.failureReason, a);
  }
  return toRows(map);
}

export function breakdownByPaymentMethod(analyses: JourneyAnalysis[]): LeakBreakdownRow[] {
  const map = new Map<string, { label: string; count: number; amountAtRisk: number; estimatedRecoverable: number }>();
  for (const a of analyses) {
    accumulate(map, a.journey.paymentMethod, PAYMENT_METHOD_LABEL[a.journey.paymentMethod] ?? a.journey.paymentMethod, a);
  }
  return toRows(map);
}

export function breakdownByLtv(analyses: JourneyAnalysis[]): LeakBreakdownRow[] {
  const map = new Map<string, { label: string; count: number; amountAtRisk: number; estimatedRecoverable: number }>();
  for (const a of analyses) {
    const band = LTV_BANDS.find((b) => b.test(a.journey.customerLTV)) ?? LTV_BANDS[0];
    accumulate(map, band.key, band.label, a);
  }
  // Preserve the natural band ordering rather than sorting by amount.
  return LTV_BANDS.map((b) => {
    const rows = toRows(map);
    return rows.find((r) => r.key === b.key) ?? { key: b.key, label: b.label, count: 0, amountAtRisk: 0, estimatedRecoverable: 0, share: 0 };
  });
}

export function breakdownByOpportunity(analyses: JourneyAnalysis[]): LeakBreakdownRow[] {
  const map = new Map<string, { label: string; count: number; amountAtRisk: number; estimatedRecoverable: number }>();
  for (const a of analyses) {
    accumulate(map, a.recoverabilityBand, OPPORTUNITY_BANDS[a.recoverabilityBand], a);
  }
  const order: RecoverabilityBand[] = ['high', 'medium', 'low'];
  const rows = toRows(map);
  return order
    .map((k) => rows.find((r) => r.key === k) ?? { key: k, label: OPPORTUNITY_BANDS[k], count: 0, amountAtRisk: 0, estimatedRecoverable: 0, share: 0 });
}

export interface LeakSummary {
  revenueAtRisk: number;
  estimatedRecoverable: number;
  verifiedRecovered: number;
  affectedJourneys: number;
}

export function summarizeLeak(analyses: JourneyAnalysis[], verifiedRecoveredRevenue: number): LeakSummary {
  const revenueAtRisk = analyses.reduce((sum, a) => sum + a.journey.amount, 0);
  const estimatedRecoverable = analyses.reduce(
    (sum, a) => sum + (a.policyStatus === 'blocked' ? 0 : Math.max(0, a.predictedRecovery)),
    0,
  );
  return {
    revenueAtRisk,
    estimatedRecoverable,
    verifiedRecovered: verifiedRecoveredRevenue,
    affectedJourneys: analyses.length,
  };
}
