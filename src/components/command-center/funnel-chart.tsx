import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts';
import { Card } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';

const chartConfig: ChartConfig = {
  count: { label: 'Journeys', color: 'hsl(var(--chart-1))' },
};

export function FunnelChart({ stages }: { stages: { label: string; count: number }[] }) {
  return (
    <Card className="border-card-border p-5">
      <div className="mb-4">
        <h3 className="text-sm font-medium text-foreground">Checkout funnel</h3>
        <p className="text-xs text-muted-foreground">Where journeys drop out of the payment flow</p>
      </div>
      <ChartContainer config={chartConfig} className="h-[220px] w-full">
        <BarChart data={stages} layout="vertical" margin={{ left: 8, right: 24 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
          <XAxis type="number" hide />
          <YAxis
            dataKey="label"
            type="category"
            width={150}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar dataKey="count" fill="var(--color-count)" radius={4}>
            <LabelList dataKey="count" position="right" className="fill-foreground text-xs" />
          </Bar>
        </BarChart>
      </ChartContainer>
    </Card>
  );
}
