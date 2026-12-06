---
id: PAPI-70
title: Prevent file truncation when restoring saved Python handles
status: In Planning
assignee: []
created_date: '2026-12-06T16:57:00Z'
updated_date: '2026-12-06T17:02:00Z'
labels: []
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3749
documentation:
  - docs/product-contract.md
priority: high
type: bug
ordinal: 70000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
## Outcome
Prevent snapshot restore from truncating existing files when saved Python bindings contain closed write-mode file handles, including handles nested inside ordinary containers.

## Reproduced defect
At exact Prime Agent Pi v0.10.0 source 169f689b6e147b66cd84ddc911907d4c29b3ccf3, prime-agent-runtime/src/rlm/repl.py serializes and restores such handles through dill. A disposable 20-byte notes.txt becomes empty after _snapshot_state/_restore_state; restore reports success and no failed names. Bounded repair d33d0444e5889310ce6119f0073adee593af265e does not change repl.py. Reproduction used only temporary files, dill0.4.1 and the project runtime. Retained evidence: /tmp/papi-1-released-fix-audit-20261205/file-restore-reproduction.json and reproduce-file-restore.py.

Upstream #3749 first ships in v0.10.2. That later release date is provenance, not a claim that v0.10.2 feature parity gates v0.10.0. This is independently proven local data loss in the v0.10.0 candidate.

## Scope and constraints
Use the smallest justified snapshot/restore protection that preserves file bytes and does not reacquire unsafe writable handles while loading saved state. Preserve existing supported session/snapshot semantics and report unsupported bindings truthfully. Do not mechanically port Rust or weaken normal restore diagnostics. Read full affected source and existing regression suite before implementation. Prove regression red without protection using only disposable files; run modified tests directly and required checks. Keep public v0.9.8 TypeScript extensibility, Orca, Prime Claw, Python-first and state compatibility per docs/product-contract.md. No real credentials, provider calls or user sessions in tests. No install, activation, restart or release publication. Release inclusion is coordinated separately under PAPI-68; this task does not authorize changing its release pin or identity.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A deterministic temp-only regression reproduces file truncation without the fix and proves direct and nested closed write-mode handles cannot truncate existing bytes during normal snapshot restore.
- [ ] #2 Restore preserves safe bindings and reports any rejected/unsupported bindings accurately; tests cover ordinary snapshot roundtrip and failed restore behavior without weakening production safety.
- [ ] #3 Modified focused tests and required repository checks pass; exact source, failed-before and passing-after evidence and compatibility limits are recorded.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Create an isolated Orca checkout at exactly 33fe25948315baf8b238be48d6886f73fc078844 (release/pi-0.10.0.3). Read full repl.py and its existing snapshot regression suite before edits; leave other checkouts and owned Episodes untouched.
2. Add temp-only regressions for direct and nested closed write-mode handles, ordinary safe snapshot roundtrip and truthful failure diagnostics. Run against unchanged production source and retain the failing result.
3. Implement the smallest snapshot/restore protection that prevents unsafe writable handle reopening, including old saved payloads where applicable, while preserving safe bindings and existing diagnostics. Record any unsupported binding limits rather than claiming destructive success.
4. Run the modified focused tests directly in the project-native runtime, relevant regression suite, npm run check and npm run check:test-policy. Retain first failures, demonstrate green with protection and add the coding-agent changelog fragment.
5. Publish exact code/test/evidence and native task updates for parent independent review/integration; leave Done, merge, release identity, activation and restart to the authorized parent/operator.
<!-- SECTION:PLAN:END -->
