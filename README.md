# Revenue Recovery Autopilot

A decisioning system that identifies revenue leaks, estimates recoverability, reasons about interventions, enforces policy, safely simulates counterfactual outcomes, and produces verification evidence and an audit trail.

> **AI proposes. Policy disposes. Evidence proves.**

## Problem

Failed payments are not all equally recoverable. Blindly retrying every failure can waste attempts, create poor customer experiences, and obscure whether an intervention actually recovered incremental revenue. Revenue Recovery Autopilot treats recovery as a decisioning problem: identify the leak, estimate whether it is recoverable, choose a bounded action, and verify the result.

## Solution

The application evaluates deterministic synthetic payment journeys, ranks possible recovery actions, applies policy and guardrails before execution, simulates counterfactual outcomes, and records verification evidence and audit events. It is designed to show the reasoning chain rather than claim that every failed payment should be retried.

## Decision Pipeline

The product makes the following workflow visible:

```text
Revenue Leak
→ Recoverability
→ Action Ranking
→ Expected Value
→ Policy
→ Simulation
→ Verification
→ Evidence
→ Audit
```

1. **Revenue Leak Detection** — find failed or at-risk payment journeys.
2. **Recoverability** — estimate whether a journey is likely to respond to intervention.
3. **Action Ranking** — compare bounded recovery actions for the journey.
4. **Expected Value** — weigh potential recovery against action cost and risk.
5. **Policy & Guardrails** — decide whether the proposed action is allowed.
6. **Counterfactual Simulation** — model what could happen under the approved action.
7. **Verification** — separate simulated/model output from verified outcome.
8. **Evidence** — preserve the signals and reasoning supporting the decision.
9. **Audit** — record the decision path and result for review.

## Product Experience

- **Command Center** — overview KPIs, funnel context, and the decision path.
- **Revenue Leak Explorer** — inspect the modeled leak universe and recovery economics.
- **Decision Queue** — prioritize journeys for investigation.
- **Time Machine** — follow one journey through proposal, policy, simulation, verification, evidence, and audit.
- **Policy & Guardrails** — inspect bounded action rules and approval logic.
- **Experiment Lab** — compare deterministic counterfactual policies in an offline environment.
- **Failure Lab** — exercise refusal, ambiguity, exhausted-contact, and simulator-outage scenarios.
- **Audit Trail** — review recorded decision and verification events.
- **Methodology** — explain the synthetic dataset, deterministic engine, and model/ground-truth separation.

## Time Machine

Time Machine exists to make counterfactual reasoning inspectable. It shows the selected journey before intervention, the model proposal, the policy decision, the simulated alternative, verification evidence, and the resulting audit lineage in one place. This makes it possible to review not only what the system recommends, but why the recommendation was allowed and what evidence supports the outcome.

## AI / Reasoning

This repository does not connect to an external LLM API. The reasoning layer is implemented locally as deterministic TypeScript logic over synthetic payment journeys. Recoverability, action ranking, expected value, policy decisions, simulations, verification, experiments, and audit identifiers are all produced by the local engine. The UI presents these outputs as model proposals and decision evidence without claiming external model inference or live payment-system access.

## Safety / Policy

The system separates proposal from authorization:

- The local reasoning layer proposes an action.
- A policy gate evaluates whether the action is allowed.
- Actions are bounded and can be refused or escalated.
- Failure Lab scenarios demonstrate safe behavior for ambiguity, exhausted contact paths, and simulator outages.
- Verification distinguishes a model or simulation result from evidence-backed recovery.

## Architecture

**Frontend-only deterministic simulation.**

The application uses:

- React
- TypeScript
- Vite
- Tailwind CSS
- A deterministic local recovery engine
- Synthetic payment journeys
- In-memory state

There is no backend, database, authentication, persistent storage, external payment API, or external service credential requirement. The app is intentionally an offline demonstration of the decisioning workflow.

## Determinism

Reproducibility is a product property. The engine uses:

- A fixed simulation clock
- Deterministic seeded behavior
- Deterministic audit IDs
- Reproducible synthetic journeys
- An explicit verification suite

## Verification

Run the engine verification suite with:

```bash
pnpm verify:engine
```

The suite checks deterministic behavior, engine invariants, policy and verification safety, state-mutation boundaries, KPI lineage, experiment outputs, and leak-explorer consistency.

The current verified result is **263/263 journeys deterministic**.

## Getting Started

Requirements: a Node.js installation compatible with the repository dependencies and pnpm. The repository uses `pnpm-lock.yaml`; use pnpm for reproducible installs.

```bash
pnpm install
pnpm dev
```

The development server runs the Vite application and serves the Command Center.

## Production Build

```bash
pnpm build
```

## Production Preview

```bash
pnpm serve
```

## Verification Commands

```bash
pnpm typecheck
pnpm verify:engine
pnpm build
```

`pnpm typecheck` runs TypeScript without emitting files. `pnpm verify:engine` runs the deterministic recovery-engine suite. `pnpm build` creates the local Vite production output in `dist/`; generated output is ignored by Git.

## Developer Documentation

- [Architecture](docs/ARCHITECTURE.md) — application structure, decision lifecycle, data flow, and current system boundaries.
- [Methodology](docs/METHODOLOGY.md) — synthetic data generation, heuristic scoring, policy, simulation, verification, and offline experiment methodology.

## Continuous Integration

GitHub Actions runs the repository quality checks on pushes to the main branch and on pull requests targeting main:

- TypeScript type checking (`pnpm typecheck`)
- Deterministic engine verification (`pnpm verify:engine`)
- Production build (`pnpm build`)

The workflow is defined in [`.github/workflows/ci.yml`](.github/workflows/ci.yml). A green workflow run is the evidence that these checks passed for that commit; local or historical results should not be treated as a substitute for the current run.

## Data / Privacy

The demo uses synthetic payment journeys generated locally. It does not require production payment data, customer data, payment credentials, or third-party service credentials.

## Limitations

- Frontend-only application
- Deterministic synthetic environment
- No live payment processing
- No production deployment integration
- No persistent database
- No external LLM or payment API connection

## Buildathon Demo

Use the application in this order:

```text
Command Center
→ identify a revenue leak
→ investigate a journey
→ inspect recoverability/action
→ view the policy decision
→ open Time Machine
→ inspect simulation/counterfactual
→ verify the outcome
→ inspect evidence/audit
```

This flow demonstrates the full thesis: AI proposes, policy disposes, and evidence proves.
