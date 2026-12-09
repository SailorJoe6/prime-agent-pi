---
id: PAPI-248
title: Assess Node 24 action pins and authenticated preview metadata reads
status: In Design
assignee: []
created_date: '2026-12-09T17:11:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/a29a8a970487d23ba5a9bab3e5f2a17933aec77b
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 248000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream pins Actions to verified Node 24 SHAs and fetches beta.json by API asset URL with authenticated octet-stream download. Pi workflows differ; audit only applicable active Pi actions/read path rather than adopting upstream nightly/release workflow or changing release authority. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- .github/workflows/ci.yml and standalone-binaries.yml active Pi workflows
- scripts/pi-publication-decision.ts enforces Pi identity and immutable release inventory
- No .github/workflows/nightly.yml in Pi

Deduplication / scope boundary:
- PAPI-61 Done release pipeline baseline does not authorize upstream workflow import
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Inventory active Pi action versions and exact SHAs; identify stale/unsupported runtime or mutable references and assess verified compatible pins under dependency age policy.
- [ ] #2 Any applicable private/authenticated preview metadata read uses the asset API correctly and fails safely; no need to add a nonexistent rolling beta reader.
- [ ] #3 Record bounded maintenance recommendations or exact no-analogue evidence; no publication trigger/permission changes, no live release operations.
<!-- AC:END -->
