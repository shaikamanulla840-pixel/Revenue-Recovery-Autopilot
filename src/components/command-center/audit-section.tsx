import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/lib/format';
import type { AuditEvent } from '@/lib/engine/types';

const TYPE_VARIANT: Record<AuditEvent['type'], string> = {
  detect: 'border-border text-muted-foreground',
  diagnose: 'border-primary/30 bg-primary/10 text-primary',
  decide: 'border-primary/30 bg-primary/10 text-primary',
  policy: 'border-chart-3/30 bg-chart-3/10 text-chart-3',
  act: 'border-accent/30 bg-accent/10 text-accent',
  verify: 'border-accent/30 bg-accent/10 text-accent',
  measure: 'border-border text-muted-foreground',
  refuse: 'border-destructive/30 bg-destructive/10 text-destructive',
};

export function AuditSection({ events, onNavigate }: { events: AuditEvent[]; onNavigate: (section: 'queue' | 'failure-lab') => void }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">Audit trail</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Every pipeline stage writes an immutable log entry \u2014 including refusals. Run a journey or Failure Lab
          scenario to populate this feed.
        </p>
      </div>
      <Card className="border-card-border">
        {events.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <p>No audit events yet. Open a journey from the decision queue and run the pipeline, or run a Failure Lab scenario.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button size="sm" onClick={() => onNavigate('queue')}>Open decision queue</Button>
              <Button size="sm" variant="outline" onClick={() => onNavigate('failure-lab')}>Run Failure Lab</Button>
            </div>
          </div>
        ) : (
          <div className="max-h-[520px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Stage</TableHead>
                  <TableHead>Journey</TableHead>
                  <TableHead>Summary</TableHead>
                  <TableHead>Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.slice(0, 200).map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <Badge variant="outline" className={TYPE_VARIANT[e.type]}>
                        {e.type}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-foreground">{e.journeyId}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{e.summary}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{formatDateTime(e.timestamp)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
}
