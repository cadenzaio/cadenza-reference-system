# Cadenza Reference System Agent Contract

This repository is a clean consumer of the public Cadenza authoring surface.

- Keep business definitions focused on domain logic and workflow shape.
- Do not import Cadenza internals or encode Cell, Chamber, route, credential,
  placement, transport, or persistence mechanics in `src/domain/`.
- Keep deterministic boundary providers in `src/providers/`.
- Keep deployment authority descriptors in `src/authority/`; they may describe
  policy, tags, and source slices but must not become business logic.
- Treat `@cadenza.io/core` as an external package. Local release-candidate
  validation may install a packed artifact without changing package authority.
- Acceptance tests must assert business outcomes. System-truth evidence belongs
  in separate tests and reports.
