# Business Architecture

The reference system is deliberately split into small workflows rather than
one oversized graph.

```mermaid
flowchart LR
  submit["submit-order intent"] --> validate["validate submission"]
  validate --> price["price"]
  validate --> inventory["check inventory actor"]
  validate --> risk["assess risk provider"]
  price --> join["compose decision"]
  inventory --> join
  risk --> join
  join --> payment["authorize payment provider"]
  payment --> reserve["reserve inventory actor"]
  reserve --> order["record order actor"]
  order -. detached .-> audit["audit consequence"]

  status["get-order-status intent"] --> orderRead["read order actor"]
  cancel["cancel-order intent"] --> cancelRead["read order"]
  cancelRead --> release["release inventory"]
  release --> mark["mark cancelled"]
  advance["advance-fulfillment intent"] --> transition["advance order state"]
  transition -. excluded result .-> notify["debounced notification"]
```

Payment, risk, and shipping are capability-shaped provider interfaces. Their
implementation and credentials are not serialized into business definitions.
Order and inventory state are accessed only through actor-bound tasks. No
business module names a Cell, Chamber, route, database, credential, transport,
placement, or evidence ledger.
