import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCurrencyPrecise, formatRelativeTime } from '@/lib/format';
import type { Journey } from '@/lib/engine/types';

const STATUS_VARIANT: Record<Journey['status'], string> = {
  failed: 'bg-destructive/10 text-destructive border-destructive/30',
  ambiguous: 'bg-chart-3/10 text-chart-3 border-chart-3/30',
  success: 'bg-accent/10 text-accent border-accent/30',
  abandoned: 'bg-muted text-muted-foreground border-border',
};

export function DecisionQueue({ journeys, onSelect }: { journeys: Journey[]; onSelect: (j: Journey) => void }) {
  return (
    <Card className="border-card-border">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <div>
          <h3 className="text-sm font-medium text-foreground">Recovery decision queue</h3>
          <p className="text-xs text-muted-foreground">Ranked by exposure &middot; click a row to run the pipeline</p>
        </div>
        <Badge variant="outline" className="font-mono text-xs">
          {journeys.length} open
        </Badge>
      </div>
      <div className="max-h-[420px] overflow-y-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Journey</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Attempts</TableHead>
              <TableHead>Last event</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {journeys.slice(0, 40).map((j) => (
              <TableRow
                key={j.id}
                className="cursor-pointer hover:bg-secondary/60"
                onClick={() => onSelect(j)}
              >
                <TableCell className="font-mono text-xs text-foreground">{j.id}</TableCell>
                <TableCell className="font-mono text-sm text-foreground">{formatCurrencyPrecise(j.amount)}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={STATUS_VARIANT[j.status]}>
                    {j.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{j.interventionHistory.length}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatRelativeTime(j.timestamp)}</TableCell>
                <TableCell>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
