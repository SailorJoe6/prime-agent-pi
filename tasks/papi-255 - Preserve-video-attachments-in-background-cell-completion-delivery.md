---
id: PAPI-255
title: Preserve video attachments in background cell completion delivery
status: In Design
assignee: []
created_date: '2026-12-09T17:11:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-114
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/8728faa550f6fb0f8a0a134946675ef67c1229e7
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 255000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream carries video through rich background completion messages and model conversion instead of image-only extraction. Pi currently has image-only content; keep this .8 completion fix separate from earlier .6 video feature baseline. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/tools/ipython.ts:714-784 image-only extraction/current content union
- packages/coding-agent/src/core/agent-session.ts background notice delivery
- packages/ai/src/types.ts existing image/text content baseline

Deduplication / scope boundary:
- PAPI-114 .6 video capability/attach baseline is dependency, not .8 fix
- PAPI-27 slow-cell completion baseline differs
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 After video baseline exists, backgrounded MP4/WebM cell completion reaches supported model as video blocks, with same data/MIME and no text-only inbox loss.
- [ ] #2 Foreground/background media conversion agrees; mixed image/video order and stored completion reload preserve usable content.
- [ ] #3 Unsupported model placeholders/image blocking stay honest and text/image extension contracts remain compatible.
<!-- AC:END -->
