# Feature-To-Purpose Matrix

Date: 2026-07-22

This matrix prevents nominal feature coverage from replacing meaningful use.
Every authored primitive has a domain reason. Substrate features are included
only where the reference system needs them and are validated separately from
local business truth.

| Feature | Business need | Authored definition | Expected outcome | Evidence | Failure scenario |
| --- | --- | --- | --- | --- | --- |
| Task | Express one named unit of business work | validation, pricing, risk, payment, reservation, cancellation, fulfillment | each unit has bounded input, output, and purpose | business acceptance tests and runtime snapshot | malformed input or provider denial |
| Intent | Give callers request/response business contracts | `submit-order`, `get-order-status`, `cancel-order`, `advance-fulfillment` | explicit composed response | `business-flows.test.ts` | responder execution or composition failure |
| Signal | Detach consequences that do not own the response | `orders.decision.recorded`, `orders.cancelled`, exact payment confirmation | audit and confirmation continue without becoming response fields | audit and ephemeral tests | no observer or lost external confirmation |
| Actor | Keep durable keyed business state behind ordinary tasks | order keyed by `orderId`; inventory keyed by `warehouseId` | idempotent state mutation and later read | acceptance and replay tests | owner loss is a distributed system-truth proof |
| Helper | Reuse deterministic domain calculation without creating a graph node | `helper.orders.calculate-total` | integer-money total | accepted-order assertion | invalid lines rejected before calculation |
| Global | Bind immutable business configuration explicitly | `global.orders.commercial-policy` | stable currency and minimum-order rule | pricing result | below-minimum rejection |
| Unique task | Join parallel business decisions once | `task.orders.compose-decision` | pricing, inventory, and risk become one deterministic decision | accepted and rejected submissions | incompatible terminal writes produce explicit failure |
| Ephemeral task | Wait for one exact external acknowledgement | payment confirmation bridge | promise resolves once and task disappears | `specialized-tasks.test.ts` | unrelated tagged signal cannot resolve it |
| Throttled task | Protect a rate-sensitive carrier account | shipping-label creation keyed by carrier account | one active call per account | provider concurrency counter | burst of same-account labels |
| Debounced task | Avoid noisy customer updates during rapid state changes | fulfillment notification | only latest burst state is sent | notification assertion | picking/packed/shipped burst |
| Relationship contribution policy | Run a consequence without adding it to the response | fulfillment notification edge | notification completes but does not enlarge business result | graph relationship and tests | large consequence context is excluded |
| Composition conflict | Reject ambiguous graph output | two shipping-carrier terminal branches | `composition_failed` with `/selectedCarrier` conflict | conflict acceptance test | completion order never chooses a winner |
| Tags | Group source and resource authority without legacy routines | domain, classification, and criticality tags | authority can select and govern the order slice | `src/authority/reference-authority.ts` | policy cannot infer authority from business payload |
| Policy | Permit narrow effects and deny raw credential disclosure | inventory write allow; raw payment-token read deny | capability decisions remain outside task implementation | authority descriptor and distributed policy proof | denied capability fails closed |
| Source slices | Materialize business definitions as governed authority | pure order-pricing artifact plus order submission, order state, and fulfillment descriptors | exact source can be placed independently | deterministic artifact test and distributed projection | revoked, stale, or component-drifted artifact is rejected |
| Capability provider | Keep third-party mechanics and credentials outside callable source | deterministic payment, risk, and shipping interfaces | tasks receive decisions, not credentials or clients | provider acceptance tests | payment denial and provider outage |

## Scope Boundary

The local suite proves the full authored behavior and core primitive
composition. The Linux system suite owns containment, placement, routing,
evidence custody, fencing, supply, and actor-owner recovery. It additionally
loads the exact reference-owned pure pricing artifact and routes its entry task
across two Cells; external payment/risk providers and the full stateful order
journey remain covered by the complementary local and substrate proofs.
