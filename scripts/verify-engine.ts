/**
 * Engine correctness self-check. Run with:  pnpm verify:engine
 *
 * Exercises the engine directly (no browser): determinism across
 * representative journeys, pure-pipeline double runs, the explicit
 * state-mutation guard, all Failure Lab scenarios, the offline experiment,
 * and KPI data lineage. Exits non-zero on any failure.
 */
import { RecoveryEngineStore, recoveryEngine } from '@/lib/engine/store';
import { runRecoveryPipeline } from '@/lib/engine/pipeline';
import { verifyDeterminism, verifyDeterminismBatch } from '@/lib/engine/determinism';
import { computeExperimentResult } from '@/lib/engine/experiment';
import { analyzeJourney, summarizeLeak } from '@/lib/engine/analysis';
import { generateSyntheticData } from '@/lib/engine/syntheticData';
import type { Journey } from '@/lib/engine/types';

const stable = (v: unknown) =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.keys(x as Record<string, unknown>)
          .sort()
          .reduce<Record<string, unknown>>((acc, k) => {
            acc[k] = (x as Record<string, unknown>)[k];
            return acc;
          }, {})
      : x,
  );

let failures = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};

const J = (id: string) => {
  const j = recoveryEngine.getJourney(id);
  if (!j) throw new Error(`missing journey ${id}`);
  return j;
};

// ---- 1. Synthetic data determinism (two independent generations) ----
const a = generateSyntheticData(1000);
const b = generateSyntheticData(1000);
check('syntheticData: two generations identical', stable(a) === stable(b));
check(
  'syntheticData: no at-risk journey carries a verified recovered intervention',
  a.every(
    (j) =>
      !(
        (j.status === 'failed' || j.status === 'ambiguous') &&
        j.interventionHistory.some((i) => i.outcome === 'recovered' && i.verified)
      ),
  ),
);

// ---- 2. Representative determinism cases ----
const highLtv = recoveryEngine.journeys
  .filter((j) => j.status === 'failed' && j.customerLTV > 4000 && j.interventionHistory.length === 0)
  .sort((x, y) => y.amount - x.amount)[0];
const cases: [string, Journey][] = [
  ['normal recoverable failure', J('jny_demo_transient')],
  ['high-LTV journey', highLtv],
  ['ambiguous payment', J('jny_demo_ambiguous')],
  ['exhausted contact/retry', J('jny_demo_contact_exhausted')],
  ['simulator outage', J('jny_demo_outage')],
];
for (const [name, j] of cases) {
  const r = verifyDeterminism(j);
  check(`determinism: ${name} (${j.id})`, r.deterministic, r.mismatches.join(', '));
}
const batch = verifyDeterminismBatch(
  recoveryEngine.journeys.filter((j) => j.status === 'failed' || j.status === 'ambiguous'),
);
check(`determinism: full at-risk batch ${batch.passed}/${batch.total}`, batch.failures.length === 0);

// ---- 3. Pure pipeline: double run identical, no mutation ----
for (const [name, j] of cases) {
  const before = stable(j);
  const r1 = runRecoveryPipeline(j);
  const r2 = runRecoveryPipeline(j);
  check(`pipeline pure+identical: ${name}`, stable(r1) === stable(r2) && stable(j) === before);
  check(
    `audit ids deterministic: ${name}`,
    r1.auditEvents.every(
      (e, i) => e.id === r2.auditEvents[i].id && e.id.startsWith(`audit_${j.id}_a${j.interventionHistory.length}_`),
    ),
    r1.auditEvents.map((e) => e.id.split('_').pop()).join('>'),
  );
}
check('pipeline does not touch global audit trail', recoveryEngine.getAuditTrail().length === 0);

// ---- 4. Explicit state mutation + stale guard ----
const transient = J('jny_demo_transient');
const result = recoveryEngine.runRecoveryAnalysis(transient.id);
if (!result) throw new Error('no result');
check(
  'runRecoveryAnalysis is pure',
  recoveryEngine.getAuditTrail().length === 0 && transient.interventionHistory.length === 0,
);
const applied = recoveryEngine.applySimulationResult(result);
check(
  'applySimulationResult commits audit + intervention',
  applied && recoveryEngine.getAuditTrail().length === result.auditEvents.length,
);
const hist = transient.interventionHistory.length;
const reapplied = recoveryEngine.applySimulationResult(result);
if (result.simulation) {
  check(
    'stale result rejected after journey changed',
    reapplied === false && transient.interventionHistory.length === hist,
  );
} else {
  check(
    're-applying identical refusal is idempotent',
    recoveryEngine.getAuditTrail().length === result.auditEvents.length,
  );
}
console.log(
  `      transient: outcome=${result.simulation?.outcome}, status=${transient.status}, verified=${result.verification?.verified}`,
);

// ---- 5. Failure Lab ----
const amb = recoveryEngine.runFailureLabScenario('ambiguous-block');
check(
  'failure lab: ambiguous → smart_retry blocked/refused',
  !!amb && !amb.policy.approved && amb.simulation === null && amb.auditEvents.some((e) => e.type === 'refuse'),
);
const ex = recoveryEngine.runFailureLabScenario('contact-exhausted');
check('failure lab: contact exhausted → outreach blocked', !!ex && !ex.policy.approved && ex.simulation === null);
const out = recoveryEngine.runFailureLabScenario('simulator-outage');
check(
  'failure lab: outage fails safe (degraded, unverified, no recovery claimed)',
  !!out &&
    !!out.simulation?.degraded &&
    out.verification?.verified === false &&
    out.verification.finalStatus !== 'success' &&
    J('jny_demo_outage').status !== 'success',
);
const trailBefore = recoveryEngine.getAuditTrail().length;
recoveryEngine.runFailureLabScenario('ambiguous-block');
check(
  'failure lab: re-running a refusal does not duplicate audit lineage',
  recoveryEngine.getAuditTrail().length === trailBefore,
);
const ids = recoveryEngine.getAuditTrail().map((e) => e.id);
check('global audit ids unique', new Set(ids).size === ids.length);

// ---- 6. Experiment ----
const e1 = computeExperimentResult(recoveryEngine.journeys);
const e2 = computeExperimentResult(recoveryEngine.journeys);
check('experiment deterministic', stable(e1) === stable(e2));
check(
  'experiment: net = incremental − cost',
  Math.abs(e1.netIncrementalValue - (e1.incrementalRecoveredRevenue - e1.interventionCost)) < 1e-9,
);
check(
  'experiment: lift = treatment − control',
  Math.abs(e1.absoluteLift - (e1.treatmentRecoveryRate - e1.controlRecoveryRate)) < 1e-12,
);
check('experiment: intervention cost > 0', e1.interventionCost > 0);
check('experiment: treatment arm shows outcomes', e1.treatmentRecoveryRate > e1.controlRecoveryRate);
check('experiment: computing it did not mutate state', recoveryEngine.getAuditTrail().length === trailBefore);
console.log('      experiment:', JSON.stringify(e1));

// ---- 7. KPI lineage ----
// Use a fresh store so the KPI audit describes the clean deterministic dataset,
// not the intentionally mutated journeys used by the preceding state-mutation checks.
const kpiEngine = new RecoveryEngineStore();
const s = kpiEngine.getOverviewStats();
const atRisk = kpiEngine.journeys.filter((j) => j.status === 'failed' || j.status === 'ambiguous');
check(
  'kpi: revenueAtRisk = Σ at-risk amounts',
  Math.abs(s.revenueAtRisk - atRisk.reduce((x, j) => x + j.amount, 0)) < 1e-6,
);
check(
  'kpi: verified recovered = Σ verified recoveries',
  Math.abs(s.revenueRecovered - kpiEngine.getVerifiedRecoveredRevenue()) < 1e-6,
);
const est = atRisk.reduce((x, j) => {
  const an = analyzeJourney(j);
  return x + (an.policyStatus === 'blocked' ? 0 : Math.max(0, an.predictedRecovery));
}, 0);
check(
  'kpi: estimatedRecoverable = Σ policy-gated model expected recovery',
  Math.abs(s.estimatedRecoverable - est) < 1e-6,
  `${s.estimatedRecoverable.toFixed(2)} vs ${est.toFixed(2)}`,
);
check(
  'kpi: estimatedRecoverable is not a flat 40% of at-risk',
  Math.abs(s.estimatedRecoverable / s.revenueAtRisk - 0.4) > 1e-6,
  `ratio ${(s.estimatedRecoverable / s.revenueAtRisk).toFixed(4)}`,
);
const leak = summarizeLeak(
  kpiEngine.getLeakUniverse().map(analyzeJourney),
  kpiEngine.getVerifiedRecoveredRevenue(),
);
check('leak explorer: universe ⊇ at-risk set', leak.affectedJourneys >= atRisk.length);
check(
  'leak explorer: verified recovered matches KPI',
  Math.abs(leak.verifiedRecovered - s.revenueRecovered) < 1e-6,
);
const fb = kpiEngine.getFailureReasonBreakdown();
check(
  'kpi: failure breakdown sums to revenueAtRisk',
  Math.abs(fb.reduce((x, r) => x + r.amount, 0) - s.revenueAtRisk) < 1e-6,
);
check('kpi: queue ⊆ at-risk', kpiEngine.getQueue().every((j) => j.status === 'failed' || j.status === 'ambiguous'));
console.log('      stats:', JSON.stringify(s));

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
