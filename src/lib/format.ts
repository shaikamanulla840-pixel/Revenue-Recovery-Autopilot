import { SIMULATION_NOW } from '@/lib/engine/clock';

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
}

export function formatCurrencyPrecise(value: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
}

export function formatPercent(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`;
}

/**
 * Relative time against the shared simulation clock — never the wall clock —
 * so "2d ago" reads identically no matter when the demo is opened.
 */
export function formatRelativeTime(iso: string): string {
  const ms = SIMULATION_NOW.getTime() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return 'unknown';
  const hours = Math.round(ms / (1000 * 60 * 60));
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function formatDateTime(iso: string): string {
  // Pinned to UTC so audit timestamps render identically on every viewer's machine.
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  });
}
