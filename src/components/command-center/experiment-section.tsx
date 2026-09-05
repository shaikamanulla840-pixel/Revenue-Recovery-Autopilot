import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatCurrency, formatPercent } from '@/lib/format';
import type { ExperimentResult } from '@/lib/engine/types';

export function ExperimentSection({ result }: { result: ExperimentResult }) {
  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-foreground">Experiment lab</h2>
          <Badge variant="outline" className="font-mono text-[10px] uppercase">
            Synthetic offline simulation
          </Badge>
        </div>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Journeys are split into control and treatment at generation time using a reproducible hash. Treatment
          journeys receive the AI-selected, policy-gated intervention through the bounded simulator; control journeys
          are measured as-is. Outcomes are deterministic and synthetic &mdash; this measures the decision logic
          offline, it is not production causal proof.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-card-border p-5">
          <p className="text-xs text-muted-foreground">Control recovery rate</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {formatPercent(result.controlRecoveryRate, 1)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">n = {result.controlSize}</p>
        </Card>
        <Card className="border-card-border p-5">
          <p className="text-xs text-muted-foreground">Treatment recovery rate</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {formatPercent(result.treatmentRecoveryRate, 1)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">n = {result.treatmentSize}</p>
        </Card>
        <Card className="border-card-border p-5">
          <p className="text-xs text-muted-foreground">Absolute / relative lift</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-accent">
            +{formatPercent(result.absoluteLift, 1)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{formatPercent(result.relativeLift, 0)} relative</p>
        </Card>
        <Card className="border-card-border p-5">
          <p className="text-xs text-muted-foreground">Net incremental value</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {formatCurrency(result.netIncrementalValue)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatCurrency(result.incrementalRecoveredRevenue)} recovered \u2212 {formatCurrency(result.interventionCost)} cost
          </p>
        </Card>
      </div>

      <Card className="border-card-border p-5">
        <div className="flex flex-wrap items-center gap-3">
          <Badge
            variant="outline"
            className={
              result.significant
                ? 'border-accent/30 bg-accent/10 text-accent'
                : 'border-chart-3/30 bg-chart-3/10 text-chart-3'
            }
          >
            {result.significant ? 'Statistically significant' : 'Not yet significant'}
          </Badge>
          <span className="font-mono text-xs text-muted-foreground">
            z = {result.zScore.toFixed(2)}, p \u2248 {result.pValueApprox.toFixed(3)}
          </span>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Two-proportion z-test, reported as an approximation appropriate for this dataset size \u2014 not a
          production-grade experimentation platform. Significance requires both a |z| \u2265 1.96 and at least 20
          journeys in each arm; small-sample results are labeled &ldquo;not yet significant&rdquo; rather than
          overstated.
        </p>
      </Card>
    </div>
  );
}
