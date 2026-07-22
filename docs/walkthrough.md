# Reference Order System Walkthrough

## Begin With The Business

`submit-order` validates an EUR order, calculates integer-cent pricing, checks
inventory and risk in parallel, composes those decisions deterministically,
authorizes payment, reserves stock, and commits durable order state. Audit is a
detached consequence because it must remain traceable without delaying the
business response.

The authored flow lives in `src/system.ts`; domain types live in
`src/domain/`; deterministic provider boundaries live in `src/providers/`.
No business module selects a Cell, opens transport, accesses PostgreSQL, or
manages evidence.

## Follow One Successful Order

1. The caller inquires `submit-order` with an order context.
2. Validation rejects malformed currency, quantities, or empty lines.
3. Pricing, inventory, and risk branches produce disjoint terminal changes.
4. Deterministic conclusion composes them. A deliberate conflict scenario
   proves conflicting paths return an explicit failure.
5. Payment and stock providers return named domain outcomes.
6. The order actor commits state through strict write-through persistence.
7. The graph returns the composed business result.
8. Audit continues through a detached signal under the same overarching trace.

View the [business journey](../../docs/architecture/atlas/rendered/13-reference-business-journey.svg)
and [graph behavior](../../docs/architecture/atlas/rendered/07-graph-behavior.svg).

## Reveal The Hidden Runtime

The canonical pure-pricing artifact is authority-bound by exact core and
adapter-lock digests. In the Sprint 9C proof it was materialized in a measured
Chamber, routed across two Cells, and returned EUR `14,000` cents. Separate
proofs exercised scale, stem succession, supply, evidence custody, actor owner
loss, epoch reassignment, hydration, and continued mutation.

These are complementary proofs: not every business branch traverses every
distributed boundary in one run. The business suite proves domain behavior;
the distributed proofs establish runtime consequences and failure truth.

## Explore Failure

- Empty or malformed orders fail validation before provider affect.
- Payment decline and inventory conflict are explicit business outcomes.
- Provider outage is availability failure, not authorization denial.
- Composition conflict never picks a branch by timing.
- Unknown actor commit resolves by exact mutation identity.
- Lost actor ownership advances the assignment epoch and fences the old owner.

The [truth matrix](./truth-matrix.md) maps scenarios to claims and evidence.
