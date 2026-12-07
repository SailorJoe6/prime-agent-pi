---
id: PAPI-213
title: Verify raw terminal links are inert in untrusted output
status: In Design
assignee: []
created_date: '2026-12-07T17:27:00Z'
labels: []
milestone: m-4
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8980e66f2f07762d62a6c1d73b347a4cac5275cc/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/b4ffcd76ec56dd2988c97be032122bb8c47c3a87
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/tui/src/utils.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/tui/src/components/markdown.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/components/tool-execution.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 213000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4. Outcome: Raw OSC8 from model/file/tool/message/shell text does not become a clickable terminal link; renderer-created approved markdown links remain functional. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/tui/src/utils.ts, packages/tui/src/components/markdown.ts, packages/coding-agent/src/modes/interactive/components/tool-execution.ts. Evidence limit: The TUI utility/parser was read only partially for this invariant; existing markdown URL support is not sanitization proof. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Raw OSC8 from model/file/tool/message/shell text does not become a clickable terminal link; renderer-created approved markdown links remain functional.
- [ ] #2 Use benign terminal-link markers through actual text renderers and assert raw OSC8 is stripped/inert without disabling intentional renderer-owned links or extension formatting.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
