import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Card } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { formatCurrency } from '@/lib/format';

const REASON_LABEL: Record<string, string> = {
  insufficient_funds: 'Insufficient funds',
  do_not_honor: 'Do not honor',
  expired_card: 'Expired card',
  invalid_cvv: 'Invalid CVV',
  network_error: 'Network error',
  timeout: 'Timeout',
  fraud_suspected: 'Fraud suspected',
  none: 'None',
};

const chartConfig: ChartConfig = {
  amount: { label: 'Revenue at risk', color: 'hsl(var(--chart-3))' },
};

export function FailureReasonChart({ data }: { data: { reason: string; count: number; amount: number }[] }) {
  const rows = data.map((d) => ({ ...d, label: REASON_LABEL[d.reason] ?? d.reason }));

  return (
    <Card className="border-card-border p-5">
      <div className="mb-4">
        <h3 className="text-sm font-medium text-foreground">Revenue at risk by failure reason</h3>
        <p className="text-xs text-muted-foreground">Where the dollars are concentrated, not just the counts</p>
      </div>
      <ChartContainer config={chartConfig} className="h-[220px] w-full">
        <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 8 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" hide />
          <YAxis
            dataKey="label"
            type="category"
            width={130}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value) => formatCurrency(Number(value))}
              />
            }
          />
          <Bar dataKey="amount" fill="var(--color-amount)" radius={4} />
        </BarChart>
      </ChartContainer>
    </Card>
  );
}
