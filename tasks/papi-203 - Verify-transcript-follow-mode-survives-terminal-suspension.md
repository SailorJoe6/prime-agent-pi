---
id: PAPI-203
title: Verify transcript follow mode survives terminal suspension
status: Done
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-12T03:26:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c49d276bdc2f6445d8af23d3896a761232b3d391
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/interactive-mode.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/tui/src/terminal.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 203000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: After supported terminal suspend/resume, a transcript that was following output continues following subsequent output. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/modes/interactive/interactive-mode.ts, packages/tui/src/terminal.ts. Evidence limit: No suspend lifecycle/viewport trace was run; ordinary scrolling support is not this outcome. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 After supported terminal suspend/resume, a transcript that was following output continues following subsequent output.
- [x] #2 Drive controlled suspend/resume events with tail-follow and manually scrolled controls; preserve intentional non-follow state and terminal restoration without a real user terminal.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. At the current published Pi base, compare the v0.10.3 change c49d276bdc2f6445d8af23d3896a761232b3d391 with Pi’s actual suspend/resume path. Upstream fixed Rust sparse-layout state; verify the equivalent user outcome, not a mechanical port. Pi’s existing suspend test covers calls to a fake UI, while existing fullscreen tests cover viewport behavior without suspension.
2. In the existing suspend test suite, drive actual InteractiveMode.handleCtrlZ, the captured SIGCONT callback, and the real TUI fullscreen viewport on a disposable virtual terminal. Stub process signal registration/delivery and hold the incidental timer; never signal a real process group or use a user terminal. With stable transcript markers, confirm the terminal returns from alternate screen and restores it, then append output: tail-follow must continue to show the newest marker, and intentional manual scrolling must remain non-following. Assert rendered rows and viewport state at concrete render barriers, outside signal callbacks. Windows is an existing unsupported suspend control, not a parity claim.
3. Run the focused behavior fixture against unchanged production first. Preserve the first unexpected failure with exact inputs and outputs; if it demonstrates a defect, record the specific state transition and finite repair proposal before any production edit. If already safe, prove the regression detects a deliberate break at the actual state seam and restore original source bytes; run affected suites and seeds 17/83 plus repository checks. Close with version/source mapping, exact evidence and limited classification; no full PTY, live provider or release claim.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
First stable v0.10.3, upstream c49d276bdc2f6445d8af23d3896a761232b3d391 (#3888). Upstream repaired Rust layout state; Pi verified the equivalent user-facing outcome without porting that implementation. On unchanged Pi, tail-follow passed but the manually scrolled viewport reset from rows 16–24 to 21–29 and started following again. The repair saves the manual top row through Ctrl-Z resume and lets the first compose clamp it. Terminal alternate screen and mouse restoration, tail-follow, manual scroll on append, the shrink case, and existing failed-suspend cleanup passed within the tested scope. Omitting saved-anchor forwarding broke both manual cases but not tail-follow; exact candidate bytes were restored. Candidate evidence SHA-256 e5044b8bed0e150d1bfa4e25ae53eefb3dd297f6fda874fe73f1fbb42869b904. No real process signal, user terminal, provider call or live activation.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed manually scrolled transcripts jumping to the bottom after terminal suspend and resume. A transcript following new output still follows after resume. A manually scrolled transcript retains its position, with clamping when the transcript shrinks, and subsequent output does not turn following back on. Verified with the real Ctrl-Z handler, captured SIGCONT callback and fullscreen virtual terminal. Six suspend tests passed directly and on each shuffle seed (17 and 83), 12 adjacent fullscreen tests passed, and test policy and the full repository check passed. Published to main at e4e44efb542bbb5365cd0fc6daea0ed79802517d. This was an offline virtual-terminal verification, not a physical terminal test or release qualification.
<!-- SECTION:FINAL_SUMMARY:END -->
