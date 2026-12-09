---
id: PAPI-246
title: Assess bounded shell and factory activity encoding under large histories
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
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c85c1b242e5f2242cacede668b4bd6ab01fee622
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 246000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream replaces repeated whole-frame json.dumps eviction loops with bounded/logarithmic encoding while preserving retention priorities. Current Pi runtime does not expose those exact activity frame-cap helpers; trace Pi shell/factory UI bridges before deciding applicability, not Rust-only because this change is Python. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/bash.py has no activity_request/_cap_activity_rows helpers
- prime-agent-runtime/src/rlm/factory.py has no _cap_factory_frame/_run_activity helpers
- packages/coding-agent/src/modes/agents-view/factory-activity.ts and persistent-shell-store.ts are Pi UI leads

Deduplication / scope boundary:
- PAPI-26 Done shell inventory and PAPI-148 factory browse are baseline, not encoding performance scope
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Identify actual Pi polling/serialization boundaries for large shell histories and factory runs with exact source references.
- [ ] #2 Disposable large and escaped-Unicode fixtures prove bounded payload/work and preserved newest output/running rows; unsheddable live factory graph fails honestly.
- [ ] #3 If analogous quadratic work exists, specify a finite repair with deterministic work-count/size proof; otherwise record concrete no-analogue evidence without adding a new wire-cap subsystem.
<!-- AC:END -->
