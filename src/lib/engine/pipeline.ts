import { rankActionCandidates } from './actions';
import { AuditTrail, auditEventId } from './audit';
import { pipelineStageTimestamp } from './clock';
import { computeRecoverability } from './recoverability';
import { evaluatePolicy } from './policy';
import { simulateAction } from './simulator';
import type { ActionType, AuditEventType, Journey, PipelineResult, PipelineStageTrace } from './types';
import { verifyOutcome } from './verification';

/**
 * Detect -> Diagnose -> Decide -> Policy Gate -> Act -> Verify -> Measure -> Audit
 *
 * This function is PURE. It never mutates the journey, never touches a shared
 * audit trail, and never reads the wall clock. The audit events it produces
 * are returned on the result (`auditEvents`) with timestamps drawn from the
 * deterministic simulation clock; committing them to the global trail and
 * writing an intervention back onto the journey is a separate, explicit step
 * (see `applySimulationResult` in store.ts).
 *
 * Running it twice on the same initial journey yields identical output.
 */
export function runRecoveryPipeline(journey: Journey, forcedAction?: ActionType): PipelineResult {
  const trace: PipelineStageTrace[] = [];
  const audit = new AuditTrail();
  // Every event's ID and timestamp are pure functions of (journey state, stage):
  // the simulation attempt number is the journey's current intervention count.
  const log = (stage: AuditEventType, summary: string, payload: Record<string, unknown> = {}) =>
    audit.log(auditEventId(journey, stage), stage, journey.id, pipelineStageTimestamp(journey, stage), summary, payload);

  // Detect
  trace.push({ stage: 'detect', label: 'Detect', detail: `Located journey ${journey.id} (${journey.status}).`, status: 'ok' });
  log('detect', `Detected journey in state "${journey.status}".`, { status: journey.status });

  // Diagnose
  const recoverability = computeRecoverability(journey);
  trace.push({
    stage: 'diagnose',
    label: 'Diagnose',
    detail: `Recoverability ${(recoverability.score * 100).toFixed(0)}%, confidence ${(recoverability.confidence * 100).toFixed(0)}%.`,
    status: 'ok',
  });
  log('diagnose', 'Computed recoverability estimate.', {
    score: recoverability.score,
    confidence: recoverability.confidence,
  });

  // Decide
  const candidates = rankActionCandidates(journey, recoverability);
  const chosen = forcedAction ? candidates.find((c) => c.action === forcedAction) ?? candidates[0] : candidates[0];
  trace.push({
    stage: 'decide',
    label: 'Decide',
    detail: `Selected "${chosen.label}" (EV $${chosen.expectedValue.toFixed(2)}) from ${candidates.length} candidates.`,
    status: 'ok',
  });
  log('decide', `Selected candidate action: ${chosen.label}.`, {
    action: chosen.action,
    expectedValue: chosen.expectedValue,
    candidates: candidates.map((c) => ({ action: c.action, expectedValue: c.expectedValue })),
  });

  // Policy gate
  const policy = evaluatePolicy(journey, chosen, recoverability);
  trace.push({
    stage: 'policy',
    label: 'Policy Gate',
    detail: policy.approved
      ? policy.escalate
        ? 'Approved with escalation to human reviewer.'
        : 'Approved for automated execution.'
      : policy.blockedReason ?? 'Blocked by policy.',
    status: policy.approved ? (policy.escalate ? 'escalated' : 'ok') : 'blocked',
  });
  log(
    'policy',
    !policy.approved ? 'Policy blocked action.' : policy.escalate ? 'Policy approved action for human review.' : 'Policy approved action.',
    {
    gates: policy.gates,
    approved: policy.approved,
    escalate: policy.escalate,
  });

  if (!policy.approved) {
    log('refuse', `Refused: ${policy.blockedReason}`, { action: chosen.action });
    trace.push({ stage: 'audit', label: 'Audit', detail: 'Refusal recorded to audit trail.', status: 'blocked' });
    return {
      journeyId: journey.id,
      recoverability,
      candidates,
      chosen,
      policy,
      simulation: null,
      verification: null,
      trace,
      auditEvents: audit.all().reverse(),
    };
  }

  if (policy.escalate) {
    trace.push({
      stage: 'audit',
      label: 'Audit',
      detail: 'Human review required; no automated action was executed.',
      status: 'escalated',
    });
    return {
      journeyId: journey.id,
      recoverability,
      candidates,
      chosen,
      policy,
      simulation: null,
      verification: null,
      trace,
      auditEvents: audit.all().reverse(),
    };
  }

  // Act (bounded simulator)
  const simulation = simulateAction(journey, chosen);
  trace.push({
    stage: 'act',
    label: 'Act',
    detail: simulation.degraded
      ? 'Simulator outage — action safely aborted, no state changed.'
      : `Simulated "${chosen.label}" — outcome: ${simulation.outcome}.`,
    status: simulation.degraded ? 'blocked' : 'ok',
  });
  log('act', `Executed bounded simulated action: ${chosen.label}.`, {
    outcome: simulation.outcome,
    degraded: simulation.degraded,
  });

  // Verify
  const verification = verifyOutcome(journey, simulation);
  trace.push({
    stage: 'verify',
    label: 'Verify',
    detail: verification.notes.join(' '),
    status: verification.verified ? 'ok' : 'blocked',
  });
  log('verify', 'Verified post-action simulated state.', {
    finalStatus: verification.finalStatus,
    notes: verification.notes,
  });

  // Measure (per-journey bookkeeping; cohort-level stats computed separately)
  trace.push({ stage: 'measure', label: 'Measure', detail: 'Outcome recorded for cohort-level measurement.', status: 'ok' });
  log('measure', 'Recorded outcome for experiment aggregation.', { outcome: simulation.outcome });

  return {
    journeyId: journey.id,
    recoverability,
    candidates,
    chosen,
    policy,
    simulation,
    verification,
    trace,
    auditEvents: audit.all().reverse(),
  };
}
