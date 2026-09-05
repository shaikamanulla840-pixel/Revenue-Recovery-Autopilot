import { Ban, Clock, Gauge, MessageSquareOff, ShieldAlert, Wallet } from 'lucide-react';
import { Card } from '@/components/ui/card';

const GATES = [
  {
    icon: Ban,
    title: 'Ambiguous payment protection',
    detail:
      'If a payment\u2019s final state is unconfirmed (e.g. a timeout), automated retries and charges are blocked. Retrying an already-succeeded charge risks a double charge \u2014 the system refuses instead of guessing.',
  },
  {
    icon: Gauge,
    title: 'Maximum attempts',
    detail:
      'Every journey gets at most 3 automated attempts. On the 4th, the only allowed actions are human escalation or no action \u2014 the system stops contacting the customer on its own.',
  },
  {
    icon: Clock,
    title: 'Contact frequency window',
    detail:
      'Outreach actions are suppressed for 24 hours after the last contact, regardless of expected value. Customers are never messaged back-to-back.',
  },
  {
    icon: MessageSquareOff,
    title: 'Consent & contactability',
    detail:
      'Email, WhatsApp-style messages, and voice calls only fire if the customer is contactable and, where required, has given consent for that channel.',
  },
  {
    icon: Wallet,
    title: 'Transaction amount threshold',
    detail:
      'Automated money-moving actions on transactions above $500 are routed to human escalation rather than executed unattended.',
  },
  {
    icon: ShieldAlert,
    title: 'Confidence threshold',
    detail:
      'Low model confidence on a high-value case escalates to a human reviewer instead of auto-acting on an uncertain diagnosis.',
  },
];

export function PolicySection() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">Policy & guardrails</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Every candidate action passes through these gates before it executes. Gates are deterministic \u2014 same
          inputs, same decision, every time \u2014 and a blocked action is logged as a refusal, not silently dropped.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {GATES.map((gate) => {
          const Icon = gate.icon;
          return (
            <Card key={gate.title} className="border-card-border p-5">
              <Icon className="h-4 w-4 text-primary" />
              <h3 className="mt-3 text-sm font-medium text-foreground">{gate.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{gate.detail}</p>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
