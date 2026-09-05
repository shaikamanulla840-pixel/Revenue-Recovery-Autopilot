import { Check, OctagonAlert, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PipelineStageTrace } from '@/lib/engine/types';

const STATUS_STYLES: Record<PipelineStageTrace['status'], { icon: typeof Check; ring: string; iconColor: string }> = {
  ok: { icon: Check, ring: 'border-accent/40 bg-accent/10', iconColor: 'text-accent' },
  escalated: { icon: TriangleAlert, ring: 'border-chart-3/40 bg-chart-3/10', iconColor: 'text-chart-3' },
  blocked: { icon: OctagonAlert, ring: 'border-destructive/40 bg-destructive/10', iconColor: 'text-destructive' },
};

export function PipelineTrace({ trace }: { trace: PipelineStageTrace[] }) {
  return (
    <ol className="flex flex-col gap-0">
      {trace.map((step, i) => {
        const style = STATUS_STYLES[step.status];
        const Icon = style.icon;
        const isLast = i === trace.length - 1;
        return (
          <li key={step.stage} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border', style.ring)}>
                <Icon className={cn('h-3.5 w-3.5', style.iconColor)} />
              </div>
              {!isLast && <div className="w-px flex-1 bg-border" />}
            </div>
            <div className={cn('flex-1 pb-4', isLast && 'pb-0')}>
              <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{step.label}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-foreground">{step.detail}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
