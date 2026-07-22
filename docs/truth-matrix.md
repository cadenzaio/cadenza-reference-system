# Business And System Truth Matrix

Date: 2026-07-22

## Business Truth

| Claim | Assertion | Current result |
| --- | --- | --- |
| Eligible order is accepted | total is EUR 140.00, payment authorized, inventory reserved, order state accepted | passing |
| Blocked order is rejected | explicit risk reason and no reservation | passing |
| Submission is idempotent | duplicate mutation key returns the same state without a second reservation | passing |
| Cancellation compensates | reservation is released once and order becomes cancelled | passing |
| Status inquiry is current | keyed actor read returns committed order state | passing |
| Fulfillment is bounded | accepted to picking to packed to shipped, then no further transition | passing |
| Detached audit is secondary | audit record is produced without entering inquiry output | passing |
| Conflict is explicit | incompatible terminal carrier choices return `composition_failed` | passing |
| Specialized pressure behavior is purposeful | exact ephemeral confirmation, per-account throttle, latest-state debounce | passing |

## System Truth

| Claim | Required evidence | Current result |
| --- | --- | --- |
| Authority starts from empty PostgreSQL | all migrations with checksums; handoff-ready and operational states | passing in Sprint 9C Linux proof |
| Business source materializes in a Chamber | exact artifact and adapter measurements | passing for reference artifact `sha256:a36e4c7c...680b20` in measured gVisor Chamber |
| Execution crosses Cells without topology in business code | authenticated route and remote result | passing: source Cell routed exact pricing entry task to target Cell and returned EUR 140.00 |
| Actor survives owner loss | committed version, fenced reassignment, hydration, continued mutation | passing in Sprint 9C complementary Linux proof |
| Evidence preserves trace and custody | graph, distribution, transport, batch, ledger, generation provenance | passing in Sprint 9C scale proof |
| Stem loss is fenced | one epoch-2 takeover with immutable reason | passing in Sprint 9C scale proof |
| Demand capacity resupplies | dormant to running, drain, dormant, fresh generation | passing in Sprint 9C scale proof |
| Failure is fail-closed | PostgreSQL role outage defers authority work and recovers without false success | passing in Sprint 9C scale proof |
| Cleanup is complete | no Cell, Chamber, launcher, supply process, gVisor container, or bundle | passing after scale and definitive reference proofs |

The matrix distinguishes reusable substrate evidence from the stronger claim
that exact reference-owned source ran through that substrate. The distributed
claim is intentionally bounded to the pure pricing slice; it does not imply
that every local provider and stateful branch ran in one distributed test.
