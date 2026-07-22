# Contributing

Cadenza Reference System accepts contributions that improve its realistic
outside-in business proof and public teaching value.

## Before You Start

- Read `README.md`, `AGENTS.md`, and the linked architecture walkthrough.
- Open an issue before changing business scope, authority descriptors,
  dependencies, security boundaries, or release-proof responsibilities.
- Keep framework contracts in their authority repositories. This repository
  consumes Cadenza and owns no framework meaning.
- Do not move Cell, Chamber, transport, placement, credential, or persistence
  mechanics into authored business logic.

## Development

Use the validation commands in `README.md`. Business behavior changes require
business-outcome tests. Generated artifacts must be reproduced by their owning
script and checked for deterministic output.

## Developer Certificate Of Origin

Every commit must include a Developer Certificate of Origin 1.1 sign-off:

```text
Signed-off-by: Your Name <your.email@example.com>
```

Use `git commit -s`. The sign-off certifies the contribution under the terms at
<https://developercertificate.org/>.

## Pull Requests

- Explain the business purpose and affected proof boundary.
- Identify package, compatibility, or authority-descriptor impact.
- Include validation results and known limitations.
- Keep unrelated changes out of the pull request.

By participating, you agree to follow [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
