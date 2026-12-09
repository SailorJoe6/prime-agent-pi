---
id: PAPI-277
title: Require global consent before automatic trace uploads
status: In Design
assignee: []
created_date: '2026-12-09T17:13:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/ddf4acf1ac65ca34f31fc9f37d490904d463e7f1
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 277000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Project/runtime settings may disable but never enable trace sharing without global consent; only global onboarding flags/choice suppress onboarding. Do not conflate trace upload consent with general telemetry opt-out propagation. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/settings-manager.ts:807-808 reads merged onboarding flags; :1039-1040 reads merged agentTraces enabled

Deduplication / scope boundary:
- PAPI-50 Done CLI telemetry controls differ
- PAPI-138/PAPI-212 In Design opt-out propagation are older separate outcomes
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Temporary global/project/runtime matrix proves uploads are off without global true, project/runtime false overrides global true, and project true cannot enable uploads.
- [ ] #2 Project onboarding flags or trace choice cannot suppress first-run global consent; existing global completed/shown legacy fallback works, and no real trace is sent.
<!-- AC:END -->
