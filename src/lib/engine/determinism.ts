import { analyzeJourney } from './analysis';
import type { JourneyAnalysis } from './analysis';
import type { Journey } from './types';

/**
 * Development-safe determinism self-check.
 *
 * Runs the full pure analysis twice from the same initial journey state and
 * compares every output the UI relies on. If any field differs, the pipeline
 * has picked up wall-clock time or uncontrolled randomness somewhere and the
 * offending field is named in `mismatches`.
 *
 * This is deliberately a plain function (not a test-runner artefact) so it
 * can be invoked from the browser console or wired into a dev-only check.
 */
export interface DeterminismReport {
  journeyId: string;
  deterministic: boolean;
  mismatches: string[];
  checkedFields: string[];
}

/** Stable JSON: sorts object keys so property order can't create false diffs. */
function stable(value: unknown): string {
  return JSON.stringify(value, (_key, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.keys(v as Record<string, unknown>)
        .sort()
        .reduce<Record<string, unknown>>((acc, k) => {
          acc[k] = (v as Record<string, unknown>)[k];
          return acc;
        }, {});
    }
    return v;
  });
}

/** Deep-freeze so any accidental mutation inside analysis throws in strict mode. */
function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const v of Object.values(obj as Record<string, unknown>)) deepFreeze(v);
  }
  return obj;
}

const FIELDS: { name: string; pick: (a: JourneyAnalysis) => unknown }[] = [
  { name: 'recoverability.score', pick: (a) => a.recoverability.score },
  { name: 'recoverability.confidence', pick: (a) => a.recoverability.confidence },
  { name: 'recoverability.factors', pick: (a) => a.recoverability.factors },
  { name: 'candidates.ranking', pick: (a) => a.candidates.map((c) => c.action) },
  { name: 'candidates.expectedValue', pick: (a) => a.candidates.map((c) => c.expectedValue) },
  { name: 'chosen.action', pick: (a) => a.chosen.action },
  { name: 'chosen.expectedValue', pick: (a) => a.chosen.expectedValue },
  { name: 'policy.approved', pick: (a) => a.policy.approved },
  { name: 'policy.escalate', pick: (a) => a.policy.escalate },
  { name: 'policy.gates', pick: (a) => a.policy.gates },
  { name: 'simulation.outcome', pick: (a) => a.simulation?.outcome ?? null },
  { name: 'simulation.degraded', pick: (a) => a.simulation?.degraded ?? null },
  { name: 'simulation.usedGroundTruthProbability', pick: (a) => a.simulation?.usedGroundTruthProbability ?? null },
  { name: 'predictedRecovery', pick: (a) => a.predictedRecovery },
  { name: 'simulatedRecovery', pick: (a) => a.simulatedRecovery },
  { name: 'verification', pick: (a) => a.verification },
  { name: 'verificationStatus', pick: (a) => a.verificationStatus },
  { name: 'evidence.trace', pick: (a) => a.trace },
  { name: 'comparisons', pick: (a) => a.comparisons },
  {
    name: 'auditLineage',
    // Compare ids, timestamps, types, summaries AND payloads — ids are
    // deterministic (journey + attempt + stage), so they must match too.
    pick: (a) => a.auditLineage.map((e) => ({ id: e.id, t: e.timestamp, type: e.type, s: e.summary, p: e.payload })),
  },
];

export function verifyDeterminism(journey: Journey): DeterminismReport {
  // Snapshot the initial state so we can prove analysis did not mutate it.
  const before = stable({ status: journey.status, history: journey.interventionHistory });
  const frozen = deepFreeze(structuredClone(journey));

  const first = analyzeJourney(frozen);
  const second = analyzeJourney(frozen);

  const mismatches: string[] = [];
  for (const field of FIELDS) {
    if (stable(field.pick(first)) !== stable(field.pick(second))) mismatches.push(field.name);
  }

  // Analysis must also match a run on the *live* (unfrozen) journey object.
  const live = analyzeJourney(journey);
  for (const field of FIELDS) {
    if (stable(field.pick(first)) !== stable(field.pick(live))) mismatches.push(`live:${field.name}`);
  }

  const after = stable({ status: journey.status, history: journey.interventionHistory });
  if (before !== after) mismatches.push('journey.mutated');

  return {
    journeyId: journey.id,
    deterministic: mismatches.length === 0,
    mismatches,
    checkedFields: FIELDS.map((f) => f.name),
  };
}

/** Run the self-check over a set of journeys and summarise. */
export function verifyDeterminismBatch(journeys: Journey[]) {
  const reports = journeys.map(verifyDeterminism);
  const failures = reports.filter((r) => !r.deterministic);
  return { total: reports.length, passed: reports.length - failures.length, failures };
}
