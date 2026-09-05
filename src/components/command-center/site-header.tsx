import { RadioTower } from 'lucide-react';

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary">
              <RadioTower className="h-4 w-4 text-primary-foreground" />
            </div>
            <h1 className="font-sans text-lg font-semibold tracking-tight text-foreground">
              Revenue Recovery Autopilot
            </h1>
          </div>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">
            A decision system for failed payments — every recommendation is explainable, policy-gated, and verified
            before it counts as a recovery.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start rounded-md border border-accent/30 bg-accent/10 px-3 py-1.5 sm:self-auto">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
          </span>
          <span className="font-mono text-xs text-accent">Simulated live feed &middot; 1,000 journeys</span>
        </div>
      </div>
    </header>
  );
}
