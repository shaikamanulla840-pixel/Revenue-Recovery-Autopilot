import type { FailureLabScenario } from './types';

export const FAILURE_LAB_SCENARIOS: FailureLabScenario[] = [
  {
    id: 'ambiguous-block',
    title: 'Ambiguous payment state',
    description:
      'A $999.99 renewal times out with no confirmed final state. Safe behavior is to refuse automated retry, not "try harder" — a retry here risks a double charge.',
    journeyId: 'jny_demo_ambiguous',
    forcedAction: 'smart_retry',
  },
  {
    id: 'contact-exhausted',
    title: 'Contact limit exhausted',
    description:
      'Three prior attempts have already failed. Policy caps automated attempts and routes further action to a human instead of continuing to contact the customer.',
    journeyId: 'jny_demo_contact_exhausted',
    forcedAction: 'whatsapp_message',
  },
  {
    id: 'simulator-outage',
    title: 'Simulator outage',
    description:
      'The bounded action simulator is degraded for this journey. The system must abort safely and report "unresolved" rather than guessing at an outcome.',
    journeyId: 'jny_demo_outage',
    forcedAction: 'smart_retry',
  },
];
