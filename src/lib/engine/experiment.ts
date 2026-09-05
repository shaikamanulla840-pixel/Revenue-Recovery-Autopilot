import { runRecoveryPipeline } from './pipeline';
import type { ExperimentResult, Journey } from './types';

/**
 * Offline SYNTHETIC A/B measurement — a deterministic simulation, not a
 * production causal proof.
 *
 * Cohort assignment happened at data-generation time via a reproducible hash
 * (see syntheticData.ts), independent of any outcome. Eligibility is likewise
 * outcome-independent: a journey is in the experiment if it was ever at risk
 * (currently failed/ambiguous, or carrying an intervention record — only
 * at-risk journeys ever receive one).
 *
 *  - Control arm: measured as-is. A control journey counts as recovered only
 *    if it already holds a verified recovered intervention.
 *  - Treatment arm: journeys already resolved by an applied pipeline run keep
 *    that verified outcome; journeys still open are pushed through the PURE
 *    pipeline here (no journey, store or audit mutation) so the arm reflects
 *    the AI-selected, policy-gated, bounded-simulator outcome for every member.
 *
 * Every number below is a pure function of the journey set, so repeated calls
 * are identical. A two-proportion z-test gives an approximate significance
 * estimate, explicitly labelled as an approximation for a demo-sized offline
 * binary-outcome experiment.
 */

interface ArmOutcome {
  recovered: boolean;
  recoveredAmount: number;
  cost: number;
}

function wasEverAtRisk(j: Journey): boolean {
  return j.status === 'failed' || j.status === 'ambiguous' || j.interventionHistory.length > 0;
}

function hasVerifiedRecovery(j: Journey): boolean {
  return j.interventionHistory.some((i) => i.outcome === 'recovered' && i.verified);
}

function historicalCost(j: Journey): number {
  return j.interventionHistory.reduce((s, i) => s + i.cost, 0);
}

function controlOutcome(j: Journey): ArmOutcome {
  const recovered = hasVerifiedRecovery(j);
  return { recovered, recoveredAmount: recovered ? j.amount : 0, cost: historicalCost(j) };
}

function treatmentOutcome(j: Journey): ArmOutcome {
  // Already resolved (by history or an applied pipeline run) — use the record.
  if (hasVerifiedRecovery(j) || (j.status !== 'failed' && j.status !== 'ambiguous')) {
    return controlOutcome(j);
  }

  // Still open: pure counterfactual run. Nothing is written back anywhere.
  const result = runRecoveryPipeline(j);
  const executed = result.simulation !== null && !result.simulation.degraded;
  const recovered =
    executed && result.verification !== null && result.verification.verified && result.verification.finalStatus === 'success';
  const cost = historicalCost(j) + (executed ? result.chosen.cost : 0);
  return { recovered, recoveredAmount: recovered ? j.amount : 0, cost };
}

export function computeExperimentResult(journeys: Journey[]): ExperimentResult {
  const eligible = journeys.filter(wasEverAtRisk);

  const control = eligible.filter((j) => j.experimentGroup === 'control');
  const treatment = eligible.filter((j) => j.experimentGroup === 'treatment');

  const controlOutcomes = control.map(controlOutcome);
  const treatmentOutcomes = treatment.map(treatmentOutcome);

  const controlRecovered = controlOutcomes.filter((o) => o.recovered).length;
  const treatmentRecovered = treatmentOutcomes.filter((o) => o.recovered).length;

  const controlSize = control.length;
  const treatmentSize = treatment.length;

  const controlRecoveryRate = controlSize > 0 ? controlRecovered / controlSize : 0;
  const treatmentRecoveryRate = treatmentSize > 0 ? treatmentRecovered / treatmentSize : 0;

  const absoluteLift = treatmentRecoveryRate - controlRecoveryRate;
  const relativeLift = controlRecoveryRate > 0 ? absoluteLift / controlRecoveryRate : 0;

  // Incremental revenue = what treatment actually recovered minus what it
  // would have recovered at the control rate over the same exposure.
  const treatmentExposure = treatment.reduce((sum, j) => sum + j.amount, 0);
  const treatmentRecoveredRevenue = treatmentOutcomes.reduce((sum, o) => sum + o.recoveredAmount, 0);
  const incrementalRecoveredRevenue = treatmentRecoveredRevenue - controlRecoveryRate * treatmentExposure;

  // Cost of every intervention charged to the treatment arm (historical +
  // simulated), so the net figure never ignores what the actions cost.
  const interventionCost = treatmentOutcomes.reduce((sum, o) => sum + o.cost, 0);

  const netIncrementalValue = incrementalRecoveredRevenue - interventionCost;

  // Two-proportion z-test.
  const pooled = controlSize + treatmentSize > 0 ? (controlRecovered + treatmentRecovered) / (controlSize + treatmentSize) : 0;
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / Math.max(1, controlSize) + 1 / Math.max(1, treatmentSize)));
  const zScore = se > 0 ? absoluteLift / se : 0;
  // Approximate two-tailed p-value from z using the complementary error function approximation.
  const pValueApprox = 2 * (1 - normalCdf(Math.abs(zScore)));
  const significant = Math.abs(zScore) >= 1.96 && controlSize >= 20 && treatmentSize >= 20;

  return {
    controlSize,
    treatmentSize,
    controlRecoveryRate,
    treatmentRecoveryRate,
    absoluteLift,
    relativeLift,
    incrementalRecoveredRevenue,
    interventionCost,
    netIncrementalValue,
    zScore,
    pValueApprox,
    significant,
  };
}

function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.sqrt(2)));
}

function erf(x: number): number {
  // Abramowitz-Stegun approximation.
  const sign = x < 0 ? -1 : 1;
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const absX = Math.abs(x);
  const t = 1 / (1 + p * absX);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
  return sign * y;
}
