import type { AuditEvent, AuditEventType, Journey } from './types';

/**
 * Deterministic audit event ID.
 *
 *   audit_<journeyId>_a<attempt>_<stage>
 *
 * A pure function of (journey, simulation attempt, stage) — no counter, no
 * wall clock — so the same pipeline run always produces the same IDs and a
 * committed event can be traced back to exactly one decision.
 */
export function auditEventId(
  journey: Pick<Journey, 'id' | 'interventionHistory'>,
  stage: AuditEventType,
  attempt: number = journey.interventionHistory.length,
): string {
  return `audit_${journey.id}_a${attempt}_${stage}`;
}

/**
 * Append-only audit log.
 *
 * IDs and timestamps are supplied by the caller from the deterministic
 * simulation clock (see clock.ts / auditEventId) — the trail itself never
 * reads the wall clock or mints IDs, so two identical pipeline runs produce
 * identical audit payloads. Appending an event whose ID is already present is
 * a no-op: replaying the same deterministic decision cannot duplicate lineage.
 */
export class AuditTrail {
  private events: AuditEvent[] = [];
  private ids = new Set<string>();

  log(
    id: string,
    type: AuditEventType,
    journeyId: string,
    timestamp: string,
    summary: string,
    payload: Record<string, unknown> = {},
  ): AuditEvent {
    const existing = this.ids.has(id) ? this.events.find((e) => e.id === id) : undefined;
    if (existing) return existing;

    const event: AuditEvent = { id, timestamp, type, journeyId, summary, payload };
    this.events.push(event);
    this.ids.add(id);
    return event;
  }

  has(id: string): boolean {
    return this.ids.has(id);
  }

  all(): AuditEvent[] {
    return [...this.events].reverse();
  }

  forJourney(journeyId: string): AuditEvent[] {
    return this.events.filter((e) => e.journeyId === journeyId).reverse();
  }
}
