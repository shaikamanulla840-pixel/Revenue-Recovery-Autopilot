import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PipelineTrace } from './pipeline-trace';
import { recoveryEngine } from '@/lib/engine/store';
import type { FailureLabScenario, PipelineResult } from '@/lib/engine/types';

export function FailureLabSection({
  scenarios,
  onRan,
}: {
  scenarios: FailureLabScenario[];
  onRan: () => void;
}) {
  const [results, setResults] = useState<Record<string, PipelineResult>>({});

  const run = (scenario: FailureLabScenario) => {
    const r = recoveryEngine.runFailureLabScenario(scenario.id);
    if (r) {
      setResults((prev) => ({ ...prev, [scenario.id]: r }));
      onRan();
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">Failure lab</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Deliberately hostile scenarios. The point isn&apos;t that the system always recovers revenue \u2014
          it&apos;s that it refuses safely, escalates honestly, and never fabricates an outcome it can&apos;t verify.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {scenarios.map((scenario) => {
          const result = results[scenario.id];
          return (
            <Card key={scenario.id} className="flex flex-col border-card-border p-5">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-medium text-foreground">{scenario.title}</h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{scenario.description}</p>
              <Button size="sm" variant="outline" className="mt-4 w-full" onClick={() => run(scenario)}>
                Run scenario
              </Button>
              {result && (
                <div className="mt-4 border-t border-border pt-4">
                  <PipelineTrace trace={result.trace} />
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
