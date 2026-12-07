# Architecture

## System overview

Revenue Recovery Autopilot is a frontend-only demonstration of a payment-recovery decision workflow. The React application calls a local TypeScript engine and displays the resulting decision trace. The repository does not currently include a backend service, database, authentication layer, or live payment-provider integration.

```text
React user interface
        |
        v
Local application state / engine store
        |
        v
Recovery decision pipeline
        |
        +--> Recoverability analysis
        |
        +--> Candidate action ranking
        |
        +--> Policy and guardrail evaluation
        |
        +--> Bounded deterministic simulation
        |
        +--> Outcome verification
        |
        +--> Audit event generation
        |
        v
UI decision trace, evidence and audit views
```

## Main code areas

| Path | Responsibility |
| --- | --- |
| `src/App.tsx` | Application shell and page composition |
| `src/components/` | Dashboard and feature UI |
| `src/hooks/` | Reusable React hooks |
| `src/lib/engine/types.ts` | Domain types for journeys, actions, policy and outcomes |
| `src/lib/engine/syntheticData.ts` | Deterministic synthetic payment-journey generation |
| `src/lib/engine/recoverability.ts` | Explainable recoverability scoring |
| `src/lib/engine/actions.ts` | Candidate action definitions and expected-value ranking |
| `src/lib/engine/policy.ts` | Policy checks and action authorization decisions |
| `src/lib/engine/pipeline.ts` | Orchestration of the recovery decision stages |
| `src/lib/engine/simulator.ts` | Deterministic modeled intervention outcomes |
| `src/lib/engine/verification.ts` | Checks and interpretation of simulated outcomes |
| `src/lib/engine/audit.ts` | Audit-event construction |
| `src/lib/engine/experiment.ts` | Offline synthetic experiment calculations |
| `src/lib/engine/failureLab.ts` | Defined failure-lab scenarios |
| `src/lib/engine/store.ts` | In-memory application state and operations |
| `scripts/verify-engine.ts` | Deterministic engine verification suite |

## Decision lifecycle

1. **Detect:** identify failed or ambiguous payment journeys in the synthetic dataset.
2. **Diagnose:** calculate recoverability and expose observed facts and model hypotheses.
3. **Decide:** rank candidate actions using estimated recovery probability, transaction value, action cost and friction penalty.
4. **Authorize:** evaluate the selected action against policy gates. A proposal is not authorization.
5. **Simulate:** model the result of an allowed action using deterministic synthetic ground-truth probabilities.
6. **Verify:** inspect the simulation result and derive the modeled final status.
7. **Audit:** produce structured events describing the decision path. Audit event generation is distinct from durable external storage.

## Determinism and data flow

Synthetic journeys use seeded generation and a shared simulation clock. The engine is designed so repeated runs over the same inputs produce reproducible outputs. The verification script exercises these invariants and checks important pipeline and KPI relationships.

The pipeline returns audit events as part of its result. The pipeline itself does not persist them to an external database. Application state is held in memory, so a page reload does not provide durable server-side persistence.

## Technology

- React 19
- TypeScript
- Vite
- Tailwind CSS v4
- pnpm
- Deterministic local TypeScript decision engine

## Current boundaries

This repository is an offline demonstration, not a payment orchestration service. It does not send payment retries, contact customers, access real customer records, call a payment gateway, or independently verify settlement with a payment provider. Its simulation and verification outputs must be interpreted within that synthetic environment.

## Quality checks

Run the same checks locally that are used by the GitHub Actions workflow:

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm verify:engine
pnpm build
```
