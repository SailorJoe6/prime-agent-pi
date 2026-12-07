---
id: PAPI-157
title: Resolve released model-scope removal against Pi compatibility
status: In Design
assignee: []
created_date: '2026-12-07T17:23:00Z'
labels: []
milestone: m-7
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/064b1f6d70cda234fb7487cc21c5ed83f1e1f2cd
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 157000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Full Pi command-registry.ts explicitly exposes --models; settings-manager.ts contains enabledModels; picker scope APIs and v0.9.8 extension surface need full review. Upstream stable removes --models, ignores enabledModels, removes Alt+S.

Concrete compatibility investigation, not N/A or authorized removal. Compare all-model discoverability/cycling with preserved v0.9.8 callers/settings/extensions. Propose compatible default behavior; any unavoidable interface/state break goes to Joe before implementation.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Document every preserved scope public entry and affected saved setting/extension caller with exact .6 provenance.
- [ ] #2 Define parity-compatible all-model picker/cycling behavior without silently deleting existing APIs.
- [ ] #3 Obtain explicit operator decision if a genuine compatibility conflict cannot be adapted.
<!-- AC:END -->
