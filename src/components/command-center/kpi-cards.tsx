import { AlertTriangle, ArrowDownRight, CircleDollarSign, ShieldCheck, TrendingUp } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { formatCurrency, formatPercent } from '@/lib/format';
import type { recoveryEngine } from '@/lib/engine/store';

type Stats = ReturnType<typeof recoveryEngine.getOverviewStats>;

export function KpiCards({ stats }: { stats: Stats }) {
  const items = [
    {
      label: 'Revenue at risk',
      value: formatCurrency(stats.revenueAtRisk),
      detail: `${stats.atRiskCount} failed or ambiguous journeys`,
      icon: AlertTriangle,
      tone: 'text-chart-3',
    },
    {
      label: 'Verified recovered',
      value: formatCurrency(stats.revenueRecovered),
      detail: `${stats.recoveredCount} journeys confirmed paid`,
      icon: ShieldCheck,
      tone: 'text-accent',
    },
    {
      label: 'Estimated recoverable revenue',
      value: formatCurrency(stats.estimatedRecoverable),
      detail: 'Model estimate, policy-gated — not verified',
      icon: TrendingUp,
      tone: 'text-primary',
    },
    {
      label: 'Recovery rate',
      value: formatPercent(stats.recoveryRate),
      detail: `${stats.exceptions} ambiguous exceptions held`,
      icon: CircleDollarSign,
      tone: 'text-foreground',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Card key={item.label} className="border-card-border p-5">
            <div className="flex items-start justify-between">
              <span className="text-sm text-muted-foreground">{item.label}</span>
              <Icon className={`h-4 w-4 ${item.tone}`} />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-foreground">{item.value}</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              {item.label === 'Revenue at risk' && <ArrowDownRight className="h-3 w-3" />}
              {item.detail}
            </p>
          </Card>
        );
      })}
    </div>
  );
}
