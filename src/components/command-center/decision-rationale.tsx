import { ArrowRight, CircleAlert, Gavel, Scale, ShieldCheck, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatCurrencyPrecise, formatPercent } from '@/lib/format';
import type { JourneyAnalysis, PolicyStatus } from '@/lib/engine/analysis';

const POLICY_META: Record<PolicyStatus, { label: string; className: string }> = {
  approved: { label: 'APPROVED', className: 'border-accent/30 bg-accent/10 text-accent' },
  escalate: { label: 'ESCALATE', className: 'border-chart-3/40 bg-chart-3/10 text-chart-3' },
  blocked: { label: 'BLOCKED', className: 'border-destructive/30 bg-destructive/10 text-destructive' },
};

export function DecisionRationale({ analysis }: { analysis: JourneyAnalysis }) {
  const { chosen, comparisons, policyStatus, recoverability, predictedRecovery } = analysis;
  const policyMeta = POLICY_META[policyStatus];
  const eligible = comparisons.filter((row) => row.policyStatus !== 'blocked');
  const bestEligible = eligible[0];
  const smartRetry = comparisons.find((row) => row.candidate.action === 'smart_retry');
  const strongestFactors = [...recoverability.factors]
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
    .filter((factor) => factor.label && factor.detail)
    .slice(0, 3);
  const selectedIsEligible = policyStatus !== 'blocked';
  const winnerText = selectedIsEligible && bestEligible?.candidate.action === chosen.action
    ? 'Selected because it has the highest expected value among policy-allowed actions.'
    : 'The model ranked this action highest, but policy did not allow it to proceed.';

  return (
    <section className="min-w-0 overflow-hidden rounded-md border border-primary/25 bg-primary/[0.035] p-4" aria-labelledby="decision-rationale-title">
      <div className="mb-4 flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-primary" />
            <h4 id="decision-rationale-title" className="text-sm font-semibold text-foreground">Why this decision</h4>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            An auditable summary of the existing ranking, policy gate, and recoverability signals.
          </p>
        </div>
        <Badge variant="outline" className={cn('shrink-0 font-mono text-[10px]', policyMeta.className)}>
          {policyMeta.label}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="min-w-0 rounded-md border border-border bg-card/70 p-3">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Decision</span>
          </div>
          <p className="text-sm font-medium text-foreground">{chosen.label}</p>
          <p className="mt-1 text-xs text-muted-foreground">Recommended action · Policy {policyMeta.label.toLowerCase()}</p>
        </div>

        <div className="min-w-0 rounded-md border border-border bg-card/70 p-3">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-foreground">
            <ArrowRight className="h-3.5 w-3.5 text-primary" />
            <span>Why it won</span>
          </div>
          <p className="text-xs leading-relaxed text-foreground">{winnerText}</p>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
            <span>EV {formatCurrencyPrecise(chosen.expectedValue)}</span>
            <span>Expected recovery {formatCurrencyPrecise(predictedRecovery)}</span>
          </div>
          {smartRetry && smartRetry.candidate.action !== chosen.action && (
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Smart retry was {smartRetry.policyStatus === 'blocked' ? 'blocked by policy' : 'policy-allowed'} and ranked at {formatCurrencyPrecise(smartRetry.candidate.expectedValue)} EV.
            </p>
          )}
        </div>

        <div className="min-w-0 rounded-md border border-border bg-card/70 p-3">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-foreground">
            <CircleAlert className="h-3.5 w-3.5 text-chart-3" />
            <span>Signals</span>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <Badge variant="secondary" className="font-mono">Recoverability {formatPercent(recoverability.score)}</Badge>
            <Badge variant="secondary" className="font-mono">Confidence {formatPercent(recoverability.confidence)}</Badge>
          </div>
          {strongestFactors.length > 0 && (
            <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground">
              {strongestFactors.map((factor) => (
                <li key={factor.label} className="break-words" title={factor.detail}>
                  <span className="font-medium text-foreground">Strong signal:</span> {factor.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs">
        <Sparkles className="h-3.5 w-3.5 text-primary" />
        <span className="text-foreground">AI/model proposes and ranks</span>
        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
        <Gavel className="h-3.5 w-3.5 text-chart-3" />
        <span className="text-foreground">Policy decides what may proceed</span>
        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
        <ShieldCheck className="h-3.5 w-3.5 text-accent" />
        <span className="min-w-0 text-muted-foreground">Simulation and verification below test the decision and record evidence.</span>
      </div>
    </section>
  );
}

export default DecisionRationale;
