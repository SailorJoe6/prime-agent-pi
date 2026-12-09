---
id: PAPI-42
title: Show the actual Prime serving route
status: Done
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-09T05:27:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/bfad069bf7ce95795886a0b5a74592d672b7f8bb
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/model-registry.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#providers-model-selection-and-web-search
type: feature
ordinal: 42000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.3 labels verified serving routes; catalog metadata and model picker. Display only: do not infer route class, grant, or entitlement from model name; do not change selection.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Hosted and gateway fixture rows display/search by their distinct serving labels.
- [x] #2 An unlabeled row or another provider retains the provider label.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Carry the official Prime Inference catalog `serving` value through the existing parser and catalog-to-model mapping as optional display metadata. Accept only `hosted` or `gateway`; missing, unknown, or malformed values do not drop the row. Preserve metadata for the same route through existing catalog loading. A custom replacement endpoint or unrelated provider must not inherit the official label. Do not infer from model IDs, change authorization, or rewrite generated assets.
2. In the interactive `/model` picker, use one label for both the rendered provider segment and the additional search field: `prime-hosted` or `prime-gateway` when verified, otherwise the existing provider label. Keep provider/ID search and existing row selection, identity, ranking rules, and routing intact. Add the user-facing changelog fragment.
3. Use offline fixtures in the existing catalog, registry, and picker tests. Prove the two labels survive parsing and appear and match search on their respective rows, fallback works for missing/unknown or overridden routes and another provider, and selection still returns the original provider/model. Verify the tests fail with the behavior removed, run changed test files from their package roots, and run `npm run check`. No live probes or release qualification.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Source-only integration verified on canonical main `b791a6f47074da8df9b29aed042f30c7cc07a7b5`; the metadata-only `Legacy-Publication: skip` commit preserves tree `ae8e88012851a272ba778ad1cb3d16641d7fe255`, accepted at `2410a4a780cdf4898f9f15819bee167a8dc5f219`. No release, activation, live probe, or cleanup. No exact-commit Actions run was visible at closeout.

Verified that `/model` renders and searches distinct declared hosted and gateway labels, keeps the provider label for missing or unknown metadata, another provider, or a replacement endpoint, and returns the original selected model. Optional daemon schema 41 keeps protocol 7 and its startup fingerprint; old client/daemon paths use the original catalog or provider label. Initial catalog/picker and transport negative controls failed as intended. Offline passes: 191 catalog/picker/protocol/connection tests, full daemon-mode 133 with a verified local catalog (an earlier full run had stalled and was stopped), parser 9, and 11 focused cases each with shuffle seeds 17/41; `npm run check` passed.

Independent review found that headers-only registration discarded the verified label. The public registry RED reproduced that and the explicit same-URL case; a different URL already correctly fell back. The accepted repair keeps the model object when the URL does not change and leaves header configuration untouched. The initial whole registry run was 67/68: global offline mode disabled discovery before an existing mocked-fetch case could run. After making that fixture use its mock with a test-local offline override and restore, the full registry file passed 68/68, four focused registry/picker cases passed each with seeds 17/41, and the final full `npm run check` passed.
<!-- SECTION:NOTES:END -->
