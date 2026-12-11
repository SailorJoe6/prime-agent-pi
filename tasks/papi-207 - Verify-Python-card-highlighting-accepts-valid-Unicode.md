---
id: PAPI-207
title: Verify Python card highlighting accepts valid Unicode
status: Done
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-11T15:44:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/10f646da5e689c6ddc03394760a8a119dd5bf3e7
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/components/ipython-cell.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 207000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Python card highlighting/rendering does not crash on valid non-ASCII source while retaining existing numbered edit diffs. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/modes/interactive/components/ipython-cell.ts. Evidence limit: Inventory establishes Pi already renders diffs; it does not establish the distinct highlighter crash is architecture-specific or safe. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Python card highlighting/rendering does not crash on valid non-ASCII source while retaining existing numbered edit diffs.
- [x] #2 Render targeted valid multibyte Python source/diff fixtures through the actual card; no panic, invalid slicing or changed extension tool display. Record architecture-specific N/A if the Rust offset failure has no analogous path.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Verify the upstream v0.10.3 Unicode outcome (10f646da) offline in the existing `packages/coding-agent/test/ipython-cell-preview.test.ts` suite. Render the real expanded `IPythonCellComponent` using the real preloaded Python highlighter and truecolor. Use valid Python containing BMP characters such as é and 界 and a non-emoji supplementary-plane character such as 𐐀 inside a string or comment. Exercise a normal-width render and one deterministic narrow wrap; check visible source text survives in order without truncating a code point or introducing a replacement character. Assert observable Python syntax color so an unhighlighted fallback cannot pass by itself. The upstream Rust highlighter also tested non-ASCII header whitespace; do not claim a Python header with NBSP is valid source or infer Pi safety from language/runtime differences.
2. Separately pass a synthetic `.py` edit through the same card's actual expanded edit-diff path, with a nondefault starting line and distinct Unicode old/new lines. Check the file change summary, numbered removed/added rows and intact Unicode, independent of the source block assertions. Keep the existing adjacent presentation checks; add at most one real neighboring non-Python tool display assertion if the existing suite does not establish that scope. No kernel, PTY capture, provider, live account, project data, or extension execution is needed.
3. Prove assertions detect visible Unicode loss and numbered-row loss with narrow temporary mutations specific to those render paths; retain exact failing bytes/logs, restore production byte-for-byte, and run the modified component suite directly plus any modified neighbor. Run focused seeds 17 and 83 if fixture ordering applies, test policy and the full repo check. Stop at the first unexpected failure. Record exact fixtures and the classification (already safe, architecture-specific N/A with special care to distinguish Rust mechanism from actual Pi behavior, or demonstrated defect). Any production repair requires separately bounded scope; this task verifies behavior only.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Verified that the existing Pi Python cell card safely highlights and renders valid BMP and supplementary Unicode, including a raw string with a backslash, at normal and narrow widths. A separate synthetic Python edit preserved Unicode in the numbered removed and added rows and retained the file-change summary. Negative controls detected loss of a supplementary character and wrong diff line numbers; production bytes were restored exactly. All eight component tests passed, including adjacent preview and Bash presentation; the three focused cases also passed with seeds 17 and 83. Test policy and the full repository check passed. Only the regression tests were committed and published to main at 72cc6a794d60a5d70bfd7b017e1858a302cbef2a. No production repair, live kernel, provider, terminal capture, or release qualification is claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
