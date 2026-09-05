import { useMemo, useState } from 'react';
import { SiteHeader } from '@/components/command-center/site-header';
import { KpiCards } from '@/components/command-center/kpi-cards';
import { FunnelChart } from '@/components/command-center/funnel-chart';
import { FailureReasonChart } from '@/components/command-center/failure-reason-chart';
import { DecisionQueue } from '@/components/command-center/decision-queue';
import { RevenueLeakExplorer } from '@/components/command-center/revenue-leak-explorer';
import { TimeMachine } from '@/components/command-center/time-machine';
import { PolicySection } from '@/components/command-center/policy-section';
import { ExperimentSection } from '@/components/command-center/experiment-section';
import { FailureLabSection } from '@/components/command-center/failure-lab-section';
import { AuditSection } from '@/components/command-center/audit-section';
import { MethodologySection } from '@/components/command-center/methodology-section';
import { DecisionPath } from '@/components/command-center/decision-path';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { recoveryEngine } from '@/lib/engine/store';
import { analyzeJourney } from '@/lib/engine/analysis';
import type { Journey } from '@/lib/engine/types';

const SECTIONS = [
  { value: 'overview', label: 'Overview' },
  { value: 'explorer', label: 'Revenue Leak Explorer' },
  { value: 'queue', label: 'Decision queue' },
  { value: 'policy', label: 'Policy & guardrails' },
  { value: 'experiment', label: 'Experiment lab' },
  { value: 'failure-lab', label: 'Failure lab' },
  { value: 'audit', label: 'Audit trail' },
  { value: 'methodology', label: 'Methodology' },
];

export default function App() {
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<Journey | null>(null);
  const [timeMachineOpen, setTimeMachineOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('overview');

  const bump = () => setVersion((v) => v + 1);

  const stats = useMemo(() => recoveryEngine.getOverviewStats(), [version]);
  const funnel = useMemo(() => recoveryEngine.getFunnel(), [version]);
  const failureReasons = useMemo(() => recoveryEngine.getFailureReasonBreakdown(), [version]);
  const queue = useMemo(() => recoveryEngine.getQueue(), [version]);
  const experimentResult = useMemo(() => recoveryEngine.getExperimentResult(), [version]);
  const scenarios = useMemo(() => recoveryEngine.getFailureLabScenarios(), []);
  const auditEvents = useMemo(() => recoveryEngine.getAuditTrail(), [version]);

  // Deterministic, side-effect-free analysis of the entire leak universe.
  const leakAnalyses = useMemo(() => recoveryEngine.getLeakUniverse().map(analyzeJourney), [version]);
  const verifiedRecovered = useMemo(() => recoveryEngine.getVerifiedRecoveredRevenue(), [version]);

  const openTimeMachine = (journey: Journey) => {
    setSelected(journey);
    setTimeMachineOpen(true);
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-[1400px] px-6 py-8">
        <Tabs value={activeSection} onValueChange={setActiveSection}>
          <TabsList className="mb-6 flex-wrap justify-start">
            {SECTIONS.map((s) => (
              <TabsTrigger key={s.value} value={s.value}>
                {s.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <KpiCards stats={stats} />
            <DecisionPath stats={stats} />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <FunnelChart stages={funnel} />
              <FailureReasonChart data={failureReasons} />
            </div>
          </TabsContent>

          <TabsContent value="explorer">
            <RevenueLeakExplorer
              analyses={leakAnalyses}
              verifiedRecovered={verifiedRecovered}
              onSelect={openTimeMachine}
            />
          </TabsContent>

          <TabsContent value="queue">
            <DecisionQueue journeys={queue} onSelect={openTimeMachine} />
          </TabsContent>

          <TabsContent value="policy">
            <PolicySection />
          </TabsContent>

          <TabsContent value="experiment">
            <ExperimentSection result={experimentResult} />
          </TabsContent>

          <TabsContent value="failure-lab">
            <FailureLabSection scenarios={scenarios} onRan={bump} />
          </TabsContent>

          <TabsContent value="audit">
            <AuditSection events={auditEvents} onNavigate={setActiveSection} />
          </TabsContent>

          <TabsContent value="methodology">
            <MethodologySection />
          </TabsContent>
        </Tabs>
      </main>

      <TimeMachine journey={selected} open={timeMachineOpen} onOpenChange={setTimeMachineOpen} />
    </div>
  );
}
