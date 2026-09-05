import { rankActionCandidates } from './actions';
import { AuditTrail, auditEventId } from './audit';
import { pipelineStageTimestamp } from './clock';
import { computeExperimentResult } from './experiment';
import { FAILURE_LAB_SCENARIOS } from './failureLab';
import { runRecoveryPipeline } from './pipeline';
import { evaluatePolicy } from './policy';
import { computeRecoverability } from './recoverability';
import { generateSyntheticData } from './syntheticData';
import type { ActionType, ExperimentResult, FailureLabScenario, Journey, PipelineResult } from './types';

/**
 * Estimated recoverable revenue for a single open journey.
 *
 *   journey amount × recovery probability of the top-ranked action
 *
 * where the recovery probability is the deterministic recoverability score
 * passed through the action's effectiveness multiplier (actions.ts), and the
 * estimate is zeroed when the policy layer would refuse to run that action.
 *
 * This is a MODEL ESTIMATE. It is derived from the model's belief, never from
 * ground truth or from a simulated outcome, and must be labelled as such.
 */
export function estimateRecoverableRevenue(journey: Journey): number {
  const recoverability = computeRecoverability(journey);
  const [chosen] = rankActionCandidates(journey, recoverability);
  const policy = evaluatePolicy(journey, chosen, recoverability);
  if (!policy.approved) return 0;
  return Math.max(0, chosen.recoveryProbability * journey.amount);
}

export class RecoveryEngineStore {
  journeys: Journey[];
  audit = new AuditTrail();

  constructor() {
    this.journeys = generateSyntheticData(1000);
  }

  getOverviewStats() {
    const total = this.journeys.length;
    const atRisk = this.journeys.filter((j) => j.status === 'failed' || j.status === 'ambiguous');
    // "Verified recovered" means exactly that: an intervention whose recovered
    // outcome passed verification. Unverified or pending outcomes never count.
    const recovered = this.getVerifiedRecoveries();

    const revenueAtRisk = atRisk.reduce((sum, j) => sum + j.amount, 0);
    const revenueRecovered = recovered.reduce((sum, j) => sum + j.amount, 0);
    const estimatedRecoverable = atRisk.reduce((sum, j) => sum + estimateRecoverableRevenue(j), 0);
    const incidents = this.journeys.filter((j) => j.groundTruth.simulatorOutage).length;
    const exceptions = this.journeys.filter((j) => j.status === 'ambiguous').length;

    return {
      total,
      atRiskCount: atRisk.length,
      recoveredCount: recovered.length,
      revenueAtRisk,
      revenueRecovered,
      estimatedRecoverable,
      recoveryRate: atRisk.length > 0 ? recovered.length / (atRisk.length + recovered.length) : 0,
      incidents,
      exceptions,
    };
  }

  getFunnel() {
    const stages: { label: string; count: number }[] = [
      { label: 'Checkout initiated', count: this.journeys.length },
      {
        label: 'Payment method selected',
        count: this.journeys.filter((j) => j.events.some((e) => e.type === 'payment_method_selected')).length,
      },
      { label: 'Auth attempted', count: this.journeys.filter((j) => j.events.some((e) => e.type === 'auth_attempted')).length },
      { label: 'Succeeded', count: this.journeys.filter((j) => j.status === 'success').length },
    ];
    return stages;
  }

  getFailureReasonBreakdown() {
    const failed = this.journeys.filter((j) => j.status === 'failed' || j.status === 'ambiguous');
    const counts = new Map<string, { count: number; amount: number }>();
    for (const j of failed) {
      const key = j.failureReason;
      const entry = counts.get(key) ?? { count: 0, amount: 0 };
      entry.count += 1;
      entry.amount += j.amount;
      counts.set(key, entry);
    }
    return Array.from(counts.entries())
      .map(([reason, v]) => ({ reason, ...v }))
      .sort((a, b) => b.amount - a.amount);
  }

  getQueue() {
    return this.journeys
      .filter(
        (j) =>
          (j.status === 'failed' || j.status === 'ambiguous') &&
          !j.interventionHistory.some((i) => i.outcome === 'recovered' || i.outcome === 'blocked_by_policy'),
      )
      .sort((a, b) => b.amount - a.amount);
  }

  getOpportunities(limit = 10) {
    return this.getQueue()
      .slice()
      .sort((a, b) => b.amount * b.customerLTV - a.amount * a.customerLTV)
      .slice(0, limit);
  }

  getVerifiedRecoveries() {
    return this.journeys.filter((j) => j.interventionHistory.some((i) => i.outcome === 'recovered' && i.verified));
  }

  getVerifiedRecoveredRevenue() {
    return this.getVerifiedRecoveries().reduce((sum, j) => sum + j.amount, 0);
  }

  /**
   * The universe of journeys the Revenue Leak Explorer investigates: anything
   * currently at risk (failed or ambiguous) plus anything that has already been
   * acted on and verifiably recovered, so recovered revenue stays explorable.
   */
  getLeakUniverse() {
    return this.journeys.filter(
      (j) =>
        j.status === 'failed' ||
        j.status === 'ambiguous' ||
        j.interventionHistory.some((i) => i.outcome === 'recovered' && i.verified),
    );
  }

  getJourney(id: string) {
    return this.journeys.find((j) => j.id === id);
  }

  /**
   * PURE analysis. Runs the full pipeline against the journey's current state
   * and returns the result without touching the journey, the global audit
   * trail, or any aggregate. Call `applySimulationResult` to commit.
   */
  runRecoveryAnalysis(journeyId: string, forcedAction?: ActionType): PipelineResult | null {
    const journey = this.getJourney(journeyId);
    if (!journey) return null;
    return runRecoveryPipeline(journey, forcedAction);
  }

  /**
   * EXPLICIT state mutation. Commits a pipeline result produced by
   * `runRecoveryAnalysis`: appends its audit events to the global trail and,
   * if an action was actually simulated and verified, writes an intervention
   * record (timestamped from the simulation clock) and the verified final
   * status back onto the journey.
   *
   * Returns false if the result no longer matches the journey's current state
   * (e.g. it was produced before another commit), so stale results can't be
   * double-applied.
   */
  applySimulationResult(result: PipelineResult): boolean {
    const journey = this.getJourney(result.journeyId);
    if (!journey) return false;

    // Guard against applying a result computed against a different state. Both
    // the deterministic event ID and timestamp encode the attempt number, so a
    // result produced before another commit (or for another journey) is rejected.
    const first = result.auditEvents[0];
    if (!first) return false;
    if (first.id !== auditEventId(journey, 'detect')) return false;
    if (first.timestamp !== pipelineStageTimestamp(journey, 'detect')) return false;

    for (const e of result.auditEvents) {
      this.audit.log(e.id, e.type, e.journeyId, e.timestamp, e.summary, e.payload);
    }

    if (result.simulation && result.verification) {
      journey.interventionHistory.push({
        id: `iv_${journey.id}_${journey.interventionHistory.length}`,
        type: result.chosen.action,
        timestamp: pipelineStageTimestamp(journey, 'act'),
        outcome: result.simulation.outcome,
        cost: result.chosen.cost,
        expectedValue: result.chosen.expectedValue,
        policyNote: result.policy.blockedReason ?? 'Policy approved.',
        verified: result.verification.verified,
      });
      journey.status = result.verification.finalStatus;
    }

    return true;
  }

  /** Convenience: analyse then commit, as one intentional operation. */
  runAndApply(journeyId: string, forcedAction?: ActionType): PipelineResult | null {
    const result = this.runRecoveryAnalysis(journeyId, forcedAction);
    if (result) this.applySimulationResult(result);
    return result;
  }

  getExperimentResult(): ExperimentResult {
    return computeExperimentResult(this.journeys);
  }

  getFailureLabScenarios(): FailureLabScenario[] {
    return FAILURE_LAB_SCENARIOS;
  }

  runFailureLabScenario(scenarioId: string): PipelineResult | null {
    const scenario = FAILURE_LAB_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) return null;
    return this.runAndApply(scenario.journeyId, scenario.forcedAction);
  }

  getAuditTrail() {
    return this.audit.all();
  }

  getAuditForJourney(journeyId: string) {
    return this.audit.forJourney(journeyId);
  }
}

export const recoveryEngine = new RecoveryEngineStore();
