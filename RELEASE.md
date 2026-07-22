# Release Policy

Releases are explicit, reviewed operations. Merging to `main` does not publish
source, tags, or release assets.

## Release Candidate Posture

- This repository is public source proof but remains a private npm package.
- Its version does not imply compatibility with any Cadenza repository.
- The distributed-foundation manifest binds its exact source, core package,
  generated artifact, tests, and toolchain.
- GitHub publication requires the separately approved publication operation.
- Known limitations and proof coverage are release artifacts.

## Required Evidence

A release must pass clean dependency installation, typecheck, business tests,
build, deterministic artifact generation, documentation checks, and the
approved cross-repository release validation.
