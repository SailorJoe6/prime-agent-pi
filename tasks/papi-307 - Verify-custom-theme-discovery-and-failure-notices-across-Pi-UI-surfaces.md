---
id: PAPI-307
title: Verify custom-theme discovery and failure notices across Pi UI surfaces
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/1827bfc7806059e722c3a8a1c75fe705379b593c
documentation:
  - doc-5
  - docs/product-contract.md
type: spike
ordinal: 307000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pi already has custom JSON theme/resource APIs; upstream explicitly matches TS filename-stem selection. Do not replace the public TUI/theme surface with Rust machinery. Verify the released remainder: configured/CLI/package themes in chat/settings/config/agents, unknown/invalid warning and responsive first paint, plus races with settings/reload.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/resource-loader.ts:722-798 loadThemes
- packages/coding-agent/src/modes/interactive/theme/theme.ts:797-875; initTheme and setTheme
- packages/coding-agent/src/modes/interactive/interactive-mode.ts:8492,11476
- packages/coding-agent/src/modes/agents-view/agents-view-mode.ts
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A file named mytheme.json is selectable by stem regardless of JSON display name via existing custom discovery/settings/package/CLI paths, and applies in supported chat/settings/config/agents surfaces.
- [ ] #2 Unknown/corrupt themes produce a visible nonfatal fallback warning; builtins/custom resolving never block first usable frame on package lookup.
- [ ] #3 A delayed startup resolution cannot overwrite a newer committed setting/reload; canceled preview restores the right theme, failed persistence restores row/paint, and /reload refreshes discovery. Record already-equivalent cases and finite actual gaps.
<!-- AC:END -->
