# Cadenza Reference System

This repository is the outside-in Sprint 9C proof consumer for Cadenza's new
major-version foundation. It models order submission, inventory reservation,
order state, cancellation, fulfillment, audit consequences, and controlled
payment, risk, and shipping boundaries.

The business modules use only `@cadenza.io/core`. Cell, Chamber, placement,
transport, credentials, containment, PostgreSQL, and evidence custody do not
appear in authored business logic. Deployment authority descriptors are kept
separately under `src/authority/`.

The canonical artifact under `artifacts/` is a reference-owned pure pricing
slice used by the Linux release proof. It contains the same validation,
integer-money helper, commercial policy, and pricing decision as the local
order flow, expressed as governed TypeScript callable source. The proof loads
those exact bytes into authority and routes the entry task across two Cells.

The [module ownership map](./docs/module-ownership.svg) separates domain logic,
system assembly, providers, deployment authority, generated artifacts, and
proofs. The [guided walkthrough](./docs/walkthrough.md) starts from one order
journey and progressively reveals hidden runtime consequences.

## Current Validation

The candidate core is not published yet. Sprint 9C validation packs the local
`cadenza` release candidate, installs that package artifact with this repo's
development dependencies in an isolated copy, and runs:

```bash
npm run typecheck
npm test
npm run build
```

The distributed artifact is reproducible from the installed core runtime
module and the pinned adapter lock digest:

```bash
npm run build:distributed-artifact
```

Its `core_artifact_digest` binds the executable
`@cadenza.io/core/dist/index.mjs` bytes loaded by Chamber. The npm tarball has
its own package-provenance digest in the distributed release manifest; the two
digests are intentionally not interchangeable.

The complete release-consumer proof is:

```bash
npm run validate:release -- ../cadenza
```

It packs the exact local core candidate, installs that artifact into a fresh
consumer, runs type checks, tests, and builds, then verifies reproducible
generation of the distributed pricing artifact. This repository remains a
private npm package and is published as source only.

## Business Flows

- `submit-order`: validation, parallel pricing/inventory/risk decisions,
  deterministic fan-in, payment authorization, stock reservation, durable
  order state, and detached audit consequence.
- `get-order-status`: keyed order-state inquiry.
- `cancel-order`: order read, idempotent stock compensation, and state change.
- `advance-fulfillment`: bounded fulfillment state progression and debounced
  customer notification.
- `prove-composition-conflict`: deliberate terminal conflict demonstrating an
  explicit composition failure rather than an arbitrary result.

Ephemeral payment confirmation and throttled carrier work cover specialized
task behavior for actual domain reasons.

## Current Limitations

The full business suite runs locally against the public core. The distributed
proof executes the canonical pure-pricing slice; it does not claim every
provider and stateful branch crossed every runtime boundary in one run.

## Release Status

`0.1.0-rc.1` is a proof-consumer release candidate with no production support
SLA. It owns no framework contract and is not a deployment installer.
