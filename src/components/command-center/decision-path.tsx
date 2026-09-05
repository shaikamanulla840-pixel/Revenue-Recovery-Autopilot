import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { recoveryEngine } from '@/lib/engine/store';
type OverviewStats = ReturnType<typeof recoveryEngine.getOverviewStats>;

const STEPS = [
  ['Revenue Leak', 'Detect exposure'],
  ['Recoverability', 'Assess likelihood'],
  ['Action Ranking', 'Prioritize intervention'],
  ['Expected Value', 'Estimate upside'],
  ['Policy', 'Guardrail gate'],
  ['Simulation', 'Counterfactual outcome'],
  ['Verification', 'Confirm incrementality'],
  ['Evidence', 'Record support'],
  ['Audit', 'Immutable log'],
] as const;

export function DecisionPath({ stats }: { stats: OverviewStats }) {
  return (
    <Card className="border-card-border bg-card/70">
      <CardHeader className="gap-1 pb-4">
        <div className="flex items-center gap-2 text-primary">
          <ShieldCheck className="size-4" aria-hidden="true" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em]">Decision path</span>
        </div>
        <CardTitle className="text-base">From leak detection to verified recovery</CardTitle>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Every recovery decision follows the same inspectable chain. Policy gates action; verification gates credit.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-3" aria-label="Recovery decision pipeline">
          {STEPS.map(([label, description], index) => (
            <div key={label} className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-md border border-border bg-background/50 px-3 py-2">
                <CheckCircle2 className="size-3.5 text-accent" aria-hidden="true" />
                <div>
                  <div className="text-xs font-semibold text-foreground">{label}</div>
                  <div className="text-[11px] text-muted-foreground">{description}</div>
                </div>
              </div>
              {index < STEPS.length - 1 && <ArrowRight className="hidden size-3.5 text-muted-foreground sm:block" aria-hidden="true" />}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <span><strong className="font-semibold text-foreground">{stats.atRiskCount}</strong> journeys currently in the leak universe</span>
          <span><strong className="font-semibold text-accent">${Math.round(stats.revenueRecovered).toLocaleString()}</strong> verified recovered revenue</span>
          <span><strong className="font-semibold text-chart-3">${Math.round(stats.estimatedRecoverable).toLocaleString()}</strong> estimated recoverable</span>
        </div>
      </CardContent>
    </Card>
  );
}
