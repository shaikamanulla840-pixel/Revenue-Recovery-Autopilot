import { useMemo } from 'react';
import {
  Activity,
  ArrowRight,
  Ban,
  Check,
  CircleAlert,
  CircleDot,
  Clock,
  FlaskConical,
  Gavel,
  Scale,
  ShieldCheck,
  ShieldX,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { DecisionRationale } from '@/components/command-center/decision-rationale';
import { analyzeJourney } from '@/lib/engine/analysis';
import type { ActionComparison, PolicyStatus } from '@/lib/engine/analysis';
import { formatCurrencyPrecise, formatDateTime, formatPercent } from '@/lib/format';
import type { CheckoutEvent, Journey, PolicyGateResult } from '@/lib/engine/types';

const EVENT_LABEL: Record<CheckoutEvent['type'], string> = {
  init: 'Checkout started',
  details_entered: 'Customer details entered',
  payment_method_selected: 'Payment method selected',
  auth_attempted: 'Authorization attempted',
  auth_failed: 'Payment failed',
  auth_success: 'Payment authorized',
};

const POLICY_STATUS_META: Record<PolicyStatus, { label: string; className: string }> = {
  approved: { label: 'APPROVED', className: 'border-accent/30 bg-accent/10 text-accent' },
  escalate: { label: 'ESCALATE', className: 'border-chart-3/40 bg-chart-3/10 text-chart-3' },
  blocked: { label: 'BLOCKED', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
};

function minutesBetween(a: string, b: string) {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h4 className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{children}</h4>;
}

function GateRow({ gate }: { gate: PolicyGateResult }) {
  return (
    <li className="flex items-start gap-2.5 rounded-md border border-border px-3 py-2">
      <span
        className={cn(
          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
          gate.passed ? 'bg-accent/15 text-accent' : 'bg-destructive/15 text-destructive',
        )}
      >
        {gate.passed ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-foreground">{gate.gate}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">{gate.detail}</p>
      </div>
    </li>
  );
}

const COMPARISON_POLICY_BADGE: Record<PolicyStatus, string> = {
  approved: 'border-accent/30 bg-accent/10 text-accent',
  escalate: 'border-chart-3/40 bg-chart-3/10 text-chart-3',
  blocked: 'border-destructive/30 bg-destructive/10 text-destructive',
};

function ComparisonRow({ row, amount }: { row: ActionComparison; amount: number }) {
  return (
    <TableRow className={cn(row.selected && 'bg-primary/5')}>
      <TableCell className="text-xs">
        <div className="flex items-center gap-2">
          {row.selected && (
            <Badge className="bg-primary text-primary-foreground" variant="secondary">
              Selected
            </Badge>
          )}
          <span className="text-foreground">{row.candidate.label}</span>
        </div>
      </TableCell>
      <TableCell className="text-right font-mono text-xs">{formatPercent(row.candidate.recoveryProbability)}</TableCell>
      <TableCell className="text-right font-mono text-xs">{formatCurrencyPrecise(row.candidate.cost)}</TableCell>
      <TableCell className="text-right font-mono text-xs">{formatCurrencyPrecise(row.predictedRecovery)}</TableCell>
      <TableCell
        className={cn(
          'text-right font-mono text-xs font-semibold',
          row.candidate.expectedValue >= 0 ? 'text-accent' : 'text-destructive',
        )}
      >
        {formatCurrencyPrecise(row.candidate.expectedValue)}
      </TableCell>
      <TableCell className="text-right">
        <Badge variant="outline" className={cn('text-[10px]', COMPARISON_POLICY_BADGE[row.policyStatus])}>
          {POLICY_STATUS_META[row.policyStatus].label}
        </Badge>
      </TableCell>
    </TableRow>
  );
}

export function TimeMachine({
  journey,
  open,
  onOpenChange,
}: {
  journey: Journey | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const analysis = useMemo(() => (journey ? analyzeJourney(journey) : null), [journey]);

  if (!journey || !analysis) return null;

  const {
    recoverability,
    chosen,
    policy,
    simulation,
    verification,
    comparisons,
    predictedRecovery,
    simulatedRecovery,
    policyStatus,
    auditLineage,
  } = analysis;

  const firstEvent = journey.events[0];
  const cost = chosen.cost + chosen.frictionPenalty;
  const netValue = chosen.expectedValue;
  const statusMeta = POLICY_STATUS_META[policyStatus];

  // Build the chronological story: real checkout events, then the pipeline
  // stages that the engine actually produced for this journey.
  const eventSteps = journey.events.map((e) => ({
    key: e.id,
    label: EVENT_LABEL[e.type],
    when: `${firstEvent ? `T+${minutesBetween(firstEvent.timestamp, e.timestamp)}m` : ''} · ${formatDateTime(e.timestamp)}`,
    tone: e.type === 'auth_failed' ? 'bad' : e.type === 'auth_success' ? 'good' : 'neutral',
  }));

  const pipelineSteps = analysis.trace.map((t) => ({
    key: `trace_${t.stage}`,
    label: `${t.label} — ${t.detail}`,
    when: 'Autopilot analysis',
    tone: t.status === 'ok' ? 'good' : t.status === 'escalated' ? 'warn' : 'bad',
  }));

  const toneDot: Record<string, string> = {
    good: 'bg-accent',
    bad: 'bg-destructive',
    warn: 'bg-chart-3',
    neutral: 'bg-muted-foreground',
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-1rem)] max-w-5xl min-w-0 overflow-y-auto overflow-x-hidden p-4 sm:w-full sm:p-6">
        <DialogHeader className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <FlaskConical className="h-4 w-4 text-primary" />
            <DialogTitle className="font-mono text-base">{journey.id}</DialogTitle>
            <Badge variant="outline" className="font-mono text-[10px] uppercase">
              Time Machine
            </Badge>
          </div>
          <DialogDescription className="min-w-0 break-words">
            {formatCurrencyPrecise(journey.amount)} {journey.currency} &middot; {journey.status} &middot;{' '}
            {formatDateTime(journey.timestamp)} &middot; customer {journey.customerId}
          </DialogDescription>
        </DialogHeader>

        {/* Signature message */}
        <div className="grid min-w-0 grid-cols-1 gap-px overflow-hidden rounded-md border border-border bg-border text-center sm:grid-cols-3">
          {[
            { icon: Sparkles, label: 'AI proposes', tone: 'text-primary' },
            { icon: Gavel, label: 'Policy disposes', tone: 'text-chart-3' },
            { icon: ShieldCheck, label: 'Evidence proves', tone: 'text-accent' },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.label} className="flex min-w-0 items-center justify-center gap-2 bg-card px-3 py-2.5">
                <Icon className={cn('h-3.5 w-3.5', m.tone)} />
                <span className="min-w-0 break-words text-xs font-medium uppercase tracking-wide text-foreground">{m.label}</span>
              </div>
            );
          })}
        </div>

        <div className="min-w-0 space-y-7 pt-2">
          {/* Decision rationale */}
          <DecisionRationale analysis={analysis} />

          {/* 1. Timeline */}
          <section className="min-w-0">
            <SectionTitle>Journey timeline</SectionTitle>
            <ol className="flex flex-col">
              {[...eventSteps, ...pipelineSteps].map((step, i, arr) => (
                <li key={step.key} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className={cn('mt-1 h-2.5 w-2.5 shrink-0 rounded-full', toneDot[step.tone])} />
                    {i < arr.length - 1 && <span className="w-px flex-1 bg-border" />}
                  </div>
                  <div className={cn('flex-1', i < arr.length - 1 && 'pb-3')}>
                    <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      {step.when}
                    </p>
                    <p className="mt-0.5 text-sm leading-snug text-foreground">{step.label}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <Separator />

          {/* 2. Before / Model / What-if */}
          <section>
            <SectionTitle>What happened · What the model proposes · What would happen if we act</SectionTitle>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {/* WHAT ACTUALLY HAPPENED */}
              <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <CircleAlert className="h-4 w-4 text-destructive" />
                  <h5 className="text-xs font-semibold uppercase tracking-wide text-destructive">What actually happened</h5>
                </div>
                <dl className="space-y-2 text-xs">
                  <Row label="Outcome" value={`Payment ${journey.status}`} />
                  <Row label="Amount lost" value={formatCurrencyPrecise(journey.amount)} mono />
                  <Row label="Failure reason" value={journey.failureReason.replace(/_/g, ' ')} />
                  <Row label="Retries" value={String(journey.retries)} mono />
                  <Row label="Prior interventions" value={String(journey.interventionHistory.length)} mono />
                  <Row label="Final state" value={journey.status} />
                </dl>
              </div>

              {/* WHAT THE MODEL PROPOSES */}
              <div className="rounded-md border border-primary/30 bg-primary/5 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <h5 className="text-xs font-semibold uppercase tracking-wide text-primary">What the model proposes</h5>
                </div>
                <dl className="space-y-2 text-xs">
                  <Row label="Recoverability" value={formatPercent(recoverability.score)} mono />
                  <Row label="Confidence" value={formatPercent(recoverability.confidence)} mono />
                  <Row label="Recommended action" value={chosen.label} />
                  <Row label="Expected value" value={formatCurrencyPrecise(chosen.expectedValue)} mono />
                  <Row label="Model recovery est." value={formatCurrencyPrecise(predictedRecovery)} mono />
                </dl>
                <p className="mt-3 border-t border-primary/20 pt-2 text-[11px] leading-relaxed text-muted-foreground">
                  {recoverability.modelHypotheses[0]}
                </p>
              </div>

              {/* WHAT WOULD HAPPEN IF WE ACT */}
              <div className="rounded-md border border-accent/30 bg-accent/5 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FlaskConical className="h-4 w-4 text-accent" />
                    <h5 className="text-xs font-semibold uppercase tracking-wide text-accent">If we act</h5>
                  </div>
                  <Badge variant="outline" className="border-chart-3/40 bg-chart-3/10 text-[9px] uppercase text-chart-3">
                    Simulation
                  </Badge>
                </div>
                <dl className="space-y-2 text-xs">
                  <Row label="Proposed action" value={chosen.label} />
                  <Row label="Policy decision" value={statusMeta.label} />
                  <Row
                    label="Simulated result"
                    value={simulation ? simulation.outcome.replace(/_/g, ' ') : 'not executed'}
                  />
                  <Row label="Simulated recovered" value={formatCurrencyPrecise(simulatedRecovery)} mono />
                  <Row label="Cost" value={formatCurrencyPrecise(cost)} mono />
                  <Row label="Net value" value={formatCurrencyPrecise(netValue)} mono />
                  <Row
                    label="Verification"
                    value={verification ? (verification.verified ? 'verified' : 'unverified') : 'n/a'}
                  />
                </dl>
                <p className="mt-3 border-t border-accent/20 pt-2 text-[11px] leading-relaxed text-muted-foreground">
                  Counterfactual only — no real payment, message, or charge occurs. Outcome sampled deterministically
                  from ground truth.
                </p>
              </div>
            </div>
          </section>

          <Separator />

          {/* 3. Policy gate */}
          <section>
            <SectionTitle>Policy gate</SectionTitle>
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-border bg-secondary/40 px-3 py-2.5 text-xs">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span className="text-foreground">AI Proposal: {chosen.label}</span>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              <Gavel className="h-3.5 w-3.5 text-chart-3" />
              <span className="text-foreground">Policy Gate</span>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              <Badge variant="outline" className={cn('font-mono text-[10px]', statusMeta.className)}>
                {statusMeta.label}
              </Badge>
            </div>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {policy.gates.map((g) => (
                <GateRow key={g.gate} gate={g} />
              ))}
            </ul>
            {policy.blockedReason && (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <span className="font-semibold">Blocked: </span>
                  {policy.blockedReason}
                </span>
              </div>
            )}
            {policy.escalate && !policy.blockedReason && (
              <div className="mt-3 flex items-start gap-2 rounded-md border border-chart-3/40 bg-chart-3/5 px-3 py-2 text-xs text-chart-3">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>Approved, but routed to a human reviewer before any money moves.</span>
              </div>
            )}
          </section>

          <Separator />

          {/* 4. Compare actions */}
          <section>
            <SectionTitle>Compare candidate actions</SectionTitle>
            <div className="min-w-0 overflow-x-auto rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Action</TableHead>
                    <TableHead className="text-right">Recoverability</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                    <TableHead className="text-right">Exp. recovery</TableHead>
                    <TableHead className="text-right">EV</TableHead>
                    <TableHead className="text-right">Policy</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {comparisons.map((row) => (
                    <ComparisonRow key={row.candidate.action} row={row} amount={journey.amount} />
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Scale className="h-3.5 w-3.5" />
              <span>
                <span className="font-medium text-foreground">{chosen.label}</span> wins: highest expected value (
                {formatCurrencyPrecise(chosen.expectedValue)}) among policy-allowed actions.
              </span>
            </p>
          </section>

          <Separator />

          {/* 5. Evidence panel */}
          <section>
            <SectionTitle>Evidence</SectionTitle>
            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
              Verification and measured outcome outputs used to prove the decision result; Evidence is a presentation layer, not a separate audit event.
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <EvidenceCard
                icon={Sparkles}
                tone="text-primary"
                label="Model prediction"
                body={`Model believes this journey is ${formatPercent(recoverability.score)} recoverable at ${formatPercent(
                  recoverability.confidence,
                )} confidence, and recommends "${chosen.label}".`}
              />
              <EvidenceCard
                icon={FlaskConical}
                tone="text-accent"
                label="Simulated outcome"
                body={
                  simulation
                    ? `Bounded simulator sampled ground truth (p=${formatPercent(
                        simulation.usedGroundTruthProbability,
                      )}) and produced "${simulation.outcome.replace(/_/g, ' ')}".`
                    : policy.escalate
                      ? 'Human review is required before any automated action; the simulator did not run.'
                      : 'Action was blocked by policy before the simulator ran — no outcome to report.'
                }
              />
              <EvidenceCard
                icon={verification?.verified ? ShieldCheck : ShieldX}
                tone={verification?.verified ? 'text-accent' : 'text-destructive'}
                label="Verified evidence"
                body={verification ? verification.notes.join(' ') : 'Nothing executed, so there is nothing to verify.'}
              />
            </div>
          </section>

          <Separator />

          {/* 6. Counterfactual comparison */}
          <section>
            <SectionTitle>Counterfactual comparison</SectionTitle>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <PathCard
                title="Original path"
                tone="destructive"
                steps={['Payment failure', 'No successful recovery', 'Revenue lost']}
              />
              <PathCard
                title="Autopilot path (simulation)"
                tone="accent"
                steps={[
                  'Payment failure',
                  `Recoverability detected (${formatPercent(recoverability.score)})`,
                  `Action proposed: ${chosen.label}`,
                  `Policy evaluated: ${statusMeta.label}`,
                  simulation ? `Action simulated: ${simulation.outcome.replace(/_/g, ' ')}` : 'Action not executed',
                  verification?.verified && verification.finalStatus === 'success'
                    ? `Verified recovery: ${formatCurrencyPrecise(journey.amount)}`
                    : 'Outcome verified — not counted as recovered',
                ]}
              />
            </div>
          </section>

          <Separator />

          {/* 7. Audit lineage */}
          <section>
            <SectionTitle>Audit lineage</SectionTitle>
            <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              {['Journey', 'Detection', 'Diagnosis', 'Decision', 'Policy Gate', 'Action', 'Verification', 'Measurement', 'Audit'].map(
                (stage, i, arr) => (
                  <span key={stage} className="flex items-center gap-1.5">
                    <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-foreground">{stage}</span>
                    {i < arr.length - 1 && <ArrowRight className="h-3 w-3" />}
                  </span>
                ),
              )}
            </div>
            <ul className="space-y-1.5">
              {auditLineage.map((e) => (
                <li key={e.id} className="flex items-center gap-2.5 rounded-md border border-border px-3 py-2 text-xs">
                  <CircleDot className="h-3 w-3 shrink-0 text-primary" />
                  <Badge variant="outline" className="font-mono text-[10px] uppercase">
                    {e.type}
                  </Badge>
                  <span className="text-foreground">{e.summary}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Activity className="h-3.5 w-3.5" />
              This lineage is regenerated deterministically from the live engine every time the journey is opened.
            </p>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('text-right text-foreground', mono && 'font-mono')}>{value}</dd>
    </div>
  );
}

function EvidenceCard({
  icon: Icon,
  tone,
  label,
  body,
}: {
  icon: typeof Sparkles;
  tone: string;
  label: string;
  body: string;
}) {
  return (
    <div className="rounded-md border border-border p-4">
      <div className="mb-2 flex items-center gap-2">
        <Icon className={cn('h-4 w-4', tone)} />
        <h5 className="text-xs font-semibold uppercase tracking-wide text-foreground">{label}</h5>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

function PathCard({
  title,
  tone,
  steps,
}: {
  title: string;
  tone: 'destructive' | 'accent';
  steps: string[];
}) {
  const border = tone === 'destructive' ? 'border-destructive/30' : 'border-accent/30';
  const dot = tone === 'destructive' ? 'bg-destructive' : 'bg-accent';
  const heading = tone === 'destructive' ? 'text-destructive' : 'text-accent';
  return (
    <div className={cn('rounded-md border p-4', border)}>
      <h5 className={cn('mb-3 text-xs font-semibold uppercase tracking-wide', heading)}>{title}</h5>
      <ol className="flex flex-col">
        {steps.map((s, i) => (
          <li key={s} className="flex gap-2.5">
            <div className="flex flex-col items-center">
              <span className={cn('mt-1 h-2 w-2 shrink-0 rounded-full', dot)} />
              {i < steps.length - 1 && <span className="w-px flex-1 bg-border" />}
            </div>
            <span className={cn('text-xs text-foreground', i < steps.length - 1 && 'pb-2.5')}>{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
