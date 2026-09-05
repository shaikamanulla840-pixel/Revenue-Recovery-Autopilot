import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronRight, Filter, RotateCcw, ShieldCheck, TrendingUp, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
  breakdownByFailureReason,
  breakdownByLtv,
  breakdownByOpportunity,
  breakdownByPaymentMethod,
  recoverabilityBandOf,
  summarizeLeak,
} from '@/lib/engine/analysis';
import type { JourneyAnalysis, LeakBreakdownRow, PolicyStatus, VerificationStatus } from '@/lib/engine/analysis';
import { formatCurrency, formatCurrencyPrecise, formatPercent } from '@/lib/format';
import type { Journey } from '@/lib/engine/types';

const ANY = 'any';

const POLICY_BADGE: Record<PolicyStatus, string> = {
  approved: 'border-accent/30 bg-accent/10 text-accent',
  escalate: 'border-chart-3/40 bg-chart-3/10 text-chart-3',
  blocked: 'border-destructive/30 bg-destructive/10 text-destructive',
};

const VERIFICATION_BADGE: Record<VerificationStatus, string> = {
  verified: 'border-accent/30 bg-accent/10 text-accent',
  unresolved: 'border-chart-3/40 bg-chart-3/10 text-chart-3',
  not_executed: 'border-border text-muted-foreground',
};

const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  verified: 'verified',
  unresolved: 'unresolved',
  not_executed: 'not run',
};

interface Filters {
  failureReason: string;
  paymentMethod: string;
  status: string;
  recoverability: string;
  action: string;
  policy: string;
  verification: string;
  experiment: string;
  minAmount: string;
  maxAmount: string;
  minLtv: string;
  maxLtv: string;
}

const EMPTY_FILTERS: Filters = {
  failureReason: ANY,
  paymentMethod: ANY,
  status: ANY,
  recoverability: ANY,
  action: ANY,
  policy: ANY,
  verification: ANY,
  experiment: ANY,
  minAmount: '',
  maxAmount: '',
  minLtv: '',
  maxLtv: '',
};

function uniqueSorted<T extends string>(values: T[]): T[] {
  return Array.from(new Set(values)).sort();
}

function KpiTile({
  label,
  value,
  detail,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof AlertTriangle;
  tone: string;
}) {
  return (
    <Card className="border-card-border p-5">
      <div className="flex items-start justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Icon className={cn('h-4 w-4', tone)} />
      </div>
      <p className="mt-2 font-mono text-2xl font-semibold text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </Card>
  );
}

function BreakdownCard({
  title,
  rows,
  metric,
}: {
  title: string;
  rows: LeakBreakdownRow[];
  metric: 'atRisk' | 'recoverable';
}) {
  const max = Math.max(1, ...rows.map((r) => (metric === 'atRisk' ? r.amountAtRisk : r.estimatedRecoverable)));
  return (
    <Card className="border-card-border p-5">
      <h3 className="mb-4 text-sm font-medium text-foreground">{title}</h3>
      <ul className="space-y-3">
        {rows.map((r) => {
          const value = metric === 'atRisk' ? r.amountAtRisk : r.estimatedRecoverable;
          return (
            <li key={r.key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-foreground">{r.label}</span>
                <span className="font-mono text-muted-foreground">
                  {formatCurrency(value)} · {r.count}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className={cn('h-full rounded-full', metric === 'atRisk' ? 'bg-chart-3' : 'bg-accent')}
                  style={{ width: `${(value / max) * 100}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function RevenueLeakExplorer({
  analyses,
  verifiedRecovered,
  onSelect,
}: {
  analyses: JourneyAnalysis[];
  verifiedRecovered: number;
  onSelect: (journey: Journey) => void;
}) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);

  const set = (key: keyof Filters, value: string) => setFilters((f) => ({ ...f, [key]: value }));

  const options = useMemo(() => {
    return {
      failureReason: uniqueSorted(analyses.map((a) => a.journey.failureReason)),
      paymentMethod: uniqueSorted(analyses.map((a) => a.journey.paymentMethod)),
      status: uniqueSorted(analyses.map((a) => a.journey.status)),
      action: uniqueSorted(analyses.map((a) => a.chosen.action)),
    };
  }, [analyses]);

  const filtered = useMemo(() => {
    const minAmount = filters.minAmount ? Number(filters.minAmount) : -Infinity;
    const maxAmount = filters.maxAmount ? Number(filters.maxAmount) : Infinity;
    const minLtv = filters.minLtv ? Number(filters.minLtv) : -Infinity;
    const maxLtv = filters.maxLtv ? Number(filters.maxLtv) : Infinity;

    return analyses.filter((a) => {
      const j = a.journey;
      if (filters.failureReason !== ANY && j.failureReason !== filters.failureReason) return false;
      if (filters.paymentMethod !== ANY && j.paymentMethod !== filters.paymentMethod) return false;
      if (filters.status !== ANY && j.status !== filters.status) return false;
      if (filters.recoverability !== ANY && recoverabilityBandOf(a.recoverability.score) !== filters.recoverability) return false;
      if (filters.action !== ANY && a.chosen.action !== filters.action) return false;
      if (filters.policy !== ANY && a.policyStatus !== filters.policy) return false;
      if (filters.verification !== ANY && a.verificationStatus !== filters.verification) return false;
      if (filters.experiment !== ANY && j.experimentGroup !== filters.experiment) return false;
      if (j.amount < minAmount || j.amount > maxAmount) return false;
      if (j.customerLTV < minLtv || j.customerLTV > maxLtv) return false;
      return true;
    });
  }, [analyses, filters]);

  const summary = useMemo(() => summarizeLeak(filtered, verifiedRecovered), [filtered, verifiedRecovered]);

  const breakdowns = useMemo(
    () => ({
      reason: breakdownByFailureReason(filtered),
      method: breakdownByPaymentMethod(filtered),
      ltv: breakdownByLtv(filtered),
      opportunity: breakdownByOpportunity(filtered),
    }),
    [filtered],
  );

  const activeFilterCount = Object.entries(filters).filter(([, v]) => v !== ANY && v !== '').length;

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile
          label="Leak universe value"
          value={formatCurrency(summary.revenueAtRisk)}
          detail={`${summary.affectedJourneys} journeys in view`}
          icon={AlertTriangle}
          tone="text-chart-3"
        />
        <KpiTile
          label="Estimated recoverable"
          value={formatCurrency(summary.estimatedRecoverable)}
          detail="Model estimate on policy-allowed actions"
          icon={TrendingUp}
          tone="text-primary"
        />
        <KpiTile
          label="Verified recovered"
          value={formatCurrency(summary.verifiedRecovered)}
          detail="Confirmed paid across all journeys"
          icon={ShieldCheck}
          tone="text-accent"
        />
        <KpiTile
          label="Affected journeys"
          value={summary.affectedJourneys.toLocaleString()}
          detail="Matching current filters"
          icon={Users}
          tone="text-foreground"
        />
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BreakdownCard title="Leak by failure reason" rows={breakdowns.reason} metric="atRisk" />
        <BreakdownCard title="Leak by payment method" rows={breakdowns.method} metric="atRisk" />
        <BreakdownCard title="Leak by customer value (LTV)" rows={breakdowns.ltv} metric="atRisk" />
        <BreakdownCard title="Recovery opportunity" rows={breakdowns.opportunity} metric="recoverable" />
      </div>

      {/* Filters */}
      <Card className="border-card-border">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-medium text-foreground">Filters</h3>
            {activeFilterCount > 0 && (
              <Badge variant="outline" className="font-mono text-[10px]">
                {activeFilterCount} active
              </Badge>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setFilters(EMPTY_FILTERS)} disabled={activeFilterCount === 0}>
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-4 p-5 md:grid-cols-3 lg:grid-cols-4">
          <FilterSelect
            label="Failure reason"
            value={filters.failureReason}
            onChange={(v) => set('failureReason', v)}
            options={options.failureReason.map((o) => ({ value: o, label: o.replace(/_/g, ' ') }))}
          />
          <FilterSelect
            label="Payment method"
            value={filters.paymentMethod}
            onChange={(v) => set('paymentMethod', v)}
            options={options.paymentMethod.map((o) => ({ value: o, label: o.replace(/_/g, ' ') }))}
          />
          <FilterSelect
            label="Journey status"
            value={filters.status}
            onChange={(v) => set('status', v)}
            options={options.status.map((o) => ({ value: o, label: o }))}
          />
          <FilterSelect
            label="Recoverability"
            value={filters.recoverability}
            onChange={(v) => set('recoverability', v)}
            options={[
              { value: 'high', label: 'High (55%+)' },
              { value: 'medium', label: 'Medium (30–55%)' },
              { value: 'low', label: 'Low (<30%)' },
            ]}
          />
          <FilterSelect
            label="Recommended action"
            value={filters.action}
            onChange={(v) => set('action', v)}
            options={options.action.map((o) => ({ value: o, label: o.replace(/_/g, ' ') }))}
          />
          <FilterSelect
            label="Policy status"
            value={filters.policy}
            onChange={(v) => set('policy', v)}
            options={[
              { value: 'approved', label: 'Approved' },
              { value: 'escalate', label: 'Escalate' },
              { value: 'blocked', label: 'Blocked' },
            ]}
          />
          <FilterSelect
            label="Verification"
            value={filters.verification}
            onChange={(v) => set('verification', v)}
            options={[
              { value: 'verified', label: 'Verified' },
              { value: 'unresolved', label: 'Unresolved' },
              { value: 'not_executed', label: 'Not run' },
            ]}
          />
          <FilterSelect
            label="Experiment group"
            value={filters.experiment}
            onChange={(v) => set('experiment', v)}
            options={[
              { value: 'control', label: 'Control' },
              { value: 'treatment', label: 'Treatment' },
            ]}
          />
          <RangeField
            label="Amount range ($)"
            min={filters.minAmount}
            max={filters.maxAmount}
            onMin={(v) => set('minAmount', v)}
            onMax={(v) => set('maxAmount', v)}
          />
          <RangeField
            label="LTV range ($)"
            min={filters.minLtv}
            max={filters.maxLtv}
            onMin={(v) => set('minLtv', v)}
            onMax={(v) => set('maxLtv', v)}
          />
        </div>
      </Card>

      {/* Table */}
      <Card className="border-card-border">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-sm font-medium text-foreground">Leaked payment journeys</h3>
            <p className="text-xs text-muted-foreground">Click any row to open the Time Machine</p>
          </div>
          <Badge variant="outline" className="font-mono text-xs">
            {filtered.length} of {analyses.length}
          </Badge>
        </div>
        <div className="max-h-[560px] overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Journey</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">LTV</TableHead>
                <TableHead>Failure</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Retries</TableHead>
                <TableHead className="text-right">Recover.</TableHead>
                <TableHead className="text-right">Conf.</TableHead>
                <TableHead>Recommended</TableHead>
                <TableHead className="text-right">EV</TableHead>
                <TableHead>Policy</TableHead>
                <TableHead>Verify</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.slice(0, 100).map((a) => (
                <TableRow
                  key={a.journey.id}
                  className="cursor-pointer hover:bg-secondary/60"
                  onClick={() => onSelect(a.journey)}
                >
                  <TableCell className="font-mono text-xs text-foreground">{a.journey.id}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{formatCurrencyPrecise(a.journey.amount)}</TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted-foreground">
                    {formatCurrency(a.journey.customerLTV)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{a.journey.failureReason.replace(/_/g, ' ')}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{a.journey.paymentMethod.replace(/_/g, ' ')}</TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted-foreground">{a.journey.retries}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{formatPercent(a.recoverability.score)}</TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted-foreground">
                    {formatPercent(a.recoverability.confidence)}
                  </TableCell>
                  <TableCell className="text-xs text-foreground">{a.chosen.label}</TableCell>
                  <TableCell
                    className={cn(
                      'text-right font-mono text-xs font-semibold',
                      a.chosen.expectedValue >= 0 ? 'text-accent' : 'text-destructive',
                    )}
                  >
                    {formatCurrencyPrecise(a.chosen.expectedValue)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={cn('text-[10px] uppercase', POLICY_BADGE[a.policyStatus])}>
                      {a.policyStatus}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={cn('text-[10px]', VERIFICATION_BADGE[a.verificationStatus])}>
                      {VERIFICATION_LABEL[a.verificationStatus]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {filtered.length > 100 && (
          <div className="border-t border-border px-5 py-3 text-center text-xs text-muted-foreground">
            Showing first 100 of {filtered.length} matching journeys — refine filters to narrow the view.
          </div>
        )}
      </Card>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-9 text-xs capitalize">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY} className="text-xs">
            Any
          </SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} className="text-xs capitalize">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function RangeField({
  label,
  min,
  max,
  onMin,
  onMax,
}: {
  label: string;
  min: string;
  max: string;
  onMin: (v: string) => void;
  onMax: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-1.5">
        <Input
          type="number"
          inputMode="numeric"
          placeholder="min"
          value={min}
          onChange={(e) => onMin(e.target.value)}
          className="h-9 text-xs"
        />
        <span className="text-xs text-muted-foreground">–</span>
        <Input
          type="number"
          inputMode="numeric"
          placeholder="max"
          value={max}
          onChange={(e) => onMax(e.target.value)}
          className="h-9 text-xs"
        />
      </div>
    </div>
  );
}
