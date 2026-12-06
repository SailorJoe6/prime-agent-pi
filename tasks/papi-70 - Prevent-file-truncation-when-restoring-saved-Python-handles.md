---
id: PAPI-70
title: Prevent file truncation when restoring saved Python handles
status: In Design
assignee: []
created_date: '2026-12-06T16:57:00Z'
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
