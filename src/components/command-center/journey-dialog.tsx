import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { PipelineTrace } from './pipeline-trace';
import { computeRecoverability } from '@/lib/engine/recoverability';
import { rankActionCandidates } from '@/lib/engine/actions';
import { formatCurrencyPrecise, formatDateTime, formatPercent } from '@/lib/format';
import { recoveryEngine } from '@/lib/engine/store';
import type { Journey, PipelineResult } from '@/lib/engine/types';

export function JourneyDialog({
  journey,
  open,
  onOpenChange,
  onRan,
}: {
  journey: Journey | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRan: () => void;
}) {
  const [result, setResult] = useState<PipelineResult | null>(null);

  const diagnosis = useMemo(() => {
    if (!journey) return null;
    const recoverability = computeRecoverability(journey);
    const candidates = rankActionCandidates(journey, recoverability);
    return { recoverability, candidates };
  }, [journey]);

  if (!journey || !diagnosis) return null;

  const handleRun = () => {
    const r = recoveryEngine.runRecoveryAnalysis(journey.id);
    setResult(r);
    onRan();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setResult(null);
      }}
    >
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-mono text-base">{journey.id}</DialogTitle>
          <DialogDescription>
            {formatCurrencyPrecise(journey.amount)} &middot; {journey.status} &middot; {formatDateTime(journey.timestamp)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section>
            <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Observed facts</h4>
            <ul className="grid grid-cols-1 gap-1 text-sm text-foreground sm:grid-cols-2">
              {diagnosis.recoverability.observedFacts.map((f) => (
                <li key={f} className="rounded-md bg-secondary/50 px-2.5 py-1.5 text-xs">
                  {f}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Model diagnosis (belief, not ground truth)
            </h4>
            <div className="flex items-center gap-3 rounded-md border border-border p-3">
              <div>
                <p className="font-mono text-2xl font-semibold text-foreground">
                  {formatPercent(diagnosis.recoverability.score)}
                </p>
                <p className="text-xs text-muted-foreground">Recoverability score</p>
              </div>
              <Separator orientation="vertical" className="h-10" />
              <div>
                <p className="font-mono text-2xl font-semibold text-foreground">
                  {formatPercent(diagnosis.recoverability.confidence)}
                </p>
                <p className="text-xs text-muted-foreground">Confidence</p>
              </div>
            </div>
            <ul className="mt-3 space-y-1.5">
              {diagnosis.recoverability.factors.map((f) => (
                <li key={f.label} className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{f.label}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-foreground">{f.detail}</span>
                    <Badge
                      variant="outline"
                      className={
                        f.weight > 0
                          ? 'border-accent/30 bg-accent/10 text-accent'
                          : f.weight < 0
                            ? 'border-destructive/30 bg-destructive/10 text-destructive'
                            : 'border-border text-muted-foreground'
                      }
                    >
                      {f.weight >= 0 ? '+' : ''}
                      {(f.weight * 100).toFixed(1)}
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Candidate actions, ranked by expected value
            </h4>
            <div className="space-y-1.5">
              {diagnosis.candidates.slice(0, 4).map((c, i) => (
                <div
                  key={c.action}
                  className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${
                    i === 0 ? 'border-primary/40 bg-primary/5' : 'border-border'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {i === 0 && (
                      <Badge className="bg-primary text-primary-foreground" variant="secondary">
                        Selected
                      </Badge>
                    )}
                    <span className="text-foreground">{c.label}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs text-muted-foreground">
                    <span>p={formatPercent(c.recoveryProbability)}</span>
                    <span>cost {formatCurrencyPrecise(c.cost)}</span>
                    <span className="font-semibold text-foreground">EV {formatCurrencyPrecise(c.expectedValue)}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {!result && (
            <Button onClick={handleRun} className="w-full">
              Run recovery pipeline
            </Button>
          )}

          {result && (
            <section>
              <h4 className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Detect → Diagnose → Decide → Policy Gate → Act → Verify → Measure → Audit
              </h4>
              <PipelineTrace trace={result.trace} />
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
