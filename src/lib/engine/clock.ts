import { addMinutes, addSeconds } from 'date-fns';
import type { AuditEventType, Journey } from './types';

/**
 * The single fixed "now" that every deterministic component runs against.
 *
 * Nothing in the engine may read the wall clock (`Date.now()`, `new Date()`
 * with no argument). Recency features, policy cooldown windows, synthetic
 * data generation, audit timestamps and intervention timestamps are all
 * derived from this constant so two identical runs are byte-for-byte equal.
 */
export const SIMULATION_NOW_ISO = '2026-09-03T09:00:00.000Z';
export const SIMULATION_NOW = new Date(SIMULATION_NOW_ISO);

/**
 * Stage ordering used to lay pipeline events out on the simulation clock.
 * `refuse` shares the `act` slot because a run is either acted on or refused,
 * never both.
 */
const STAGE_OFFSET_SECONDS: Record<AuditEventType, number> = {
  detect: 0,
  diagnose: 1,
  decide: 2,
  policy: 3,
  act: 4,
  refuse: 4,
  verify: 5,
  measure: 6,
};

/**
 * Deterministic timestamp for a pipeline stage on a given journey.
 *
 * The clock advances one minute per intervention attempt already recorded on
 * the journey (so a *second* applied run is later than the first) and one
 * second per stage. It is a pure function of (journey state, stage), which is
 * exactly what lets the audit lineage be regenerated identically on demand.
 */
export function pipelineStageTimestamp(
  journey: Pick<Journey, 'interventionHistory'>,
  stage: AuditEventType,
  attempt: number = journey.interventionHistory.length,
): string {
  return addSeconds(addMinutes(SIMULATION_NOW, attempt), STAGE_OFFSET_SECONDS[stage]).toISOString();
}
