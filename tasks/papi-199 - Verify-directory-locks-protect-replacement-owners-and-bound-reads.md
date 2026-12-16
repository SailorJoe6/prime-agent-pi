---
id: PAPI-199
title: Verify directory locks protect replacement owners and bound reads
status: In Progress
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-16T01:32:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/45cd308efb176f1c10888d06016768c26f193398
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/utils/dir-lock.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 199000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Verify the released v0.10.3 outcome: reclaim or release must not delete a replacement owner's lock, and owner-record input must have bounded resource use. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, Orca/Prime Claw integration, existing state and rollback, and the selected provider/account.

Released evidence: stable, non-draft v0.10.3 is efb25e2be62507f8a13a157545d031da213abac9 and contains 45cd308efb176f1c10888d06016768c26f193398. Its Rust lock implementation is outcome evidence, not a requirement to copy its mtime/expiry mechanism. Current Pi primary 976fe8c569a001ad87d6d524364a3345471fc927 and comparison candidate 68d4a501c8986806ddc662f95a7f7f5f8d4a0208 have identical packages/coding-agent/src/utils/dir-lock.ts and packages/coding-agent/test/atomic-persistence.test.ts; validation on primary does not qualify the other candidate.

Source classification before fixtures: readOwnerRaw uses unbounded readFileSync for both ordinary owner files and legacy directory/pid records. This is an applicable bounded-input gap, not yet an executed fixture result. Preserve the existing dev+ino capture, open-inode pin, moved-aside identity verification/restoration and zero-inode fail-safe rather than rewriting reclaim. Direct callers are acquireBootstrapLock/release in packages/coding-agent/src/core/kernel/bootstrap.ts and launchReplacementSupervisor/finally in packages/coding-agent/src/modes/daemon/daemon-mode.ts. They judge PID liveness rather than Rust stale-after expiry. Classify their reachable release interleavings before deciding whether a release repair applies. Other consumers use proper-lockfile; this utility assessment alone does not establish their safety or parity.

Finite proposed repair: bound owner input for ordinary files and legacy pid records; treat excess input as unreadable/held, without probing a truncated PID or deleting the lock. Preserve absent versus unreadable handling, valid owner behavior, current API and on-disk format. A single opened descriptor with bounded short-read accumulation (for example, 256 bytes plus one overflow byte) is a revisable technique, not another acceptance criterion. No lock framework, platform expansion, unrelated refactor or mechanical Rust adaptation.

Use benign offline disposable fixtures to demonstrate and classify already safe behavior, architecture-specific N/A, and actual defects, then record the finite repair scope before production changes. No fixture or test has run for this design. No real credentials, provider calls, live lock paths, shared daemon changes, merge, installation, activation or release is authorized by this task publication.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Stale reclaim/release never deletes a newer lock, and an oversized owner record is rejected with bounded resource use.
- [ ] #2 Controlled two-owner reclaim/release interleavings preserve the newer lock; oversized owner input is bounded, and identity-unavailable filesystems fail safe without widening platform scope.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. In the canonical isolated Episode based on primary 976fe8c569a001ad87d6d524364a3345471fc927, recheck the referenced released source and current utility/callers. Record exact source paths, supported-platform limits and the fixture-based disposition for reclaim, release and owner input in this task. Use actual Pi reachability and PID liveness; do not turn Rust expiry or resemblance into a defect.
2. Extend the existing packages/coding-agent/test/atomic-persistence.test.ts suite with small disposable ordinary-file and legacy directory/pid fixtures. Cover owner-input boundary/overflow and bounded short reads; deterministic two-owner replacement interleavings; identity-unavailable and read-error fail-safe behavior. Observe real lock survival and acquisition outcomes, with controlled events rather than sleeps or polling. Characterize the actual bootstrap and daemon release callers without invoking shared locks or daemons. Establish the current defect before production edits and record its finite repair scope; retain evidence for already-safe/N/A paths.
3. Repair only demonstrated applicable gaps. The minimum expected change is bounded readOwnerRaw input for both formats, conservative held behavior on excess/unreadable data and reliable descriptor cleanup. Keep existing identity-aware reclaim protections and public API/state format. A separate release change needs a supported reachable failing fixture, not path-only source resemblance. Revise implementation means if simpler evidence supports the same three outcomes; do not add a framework or extra acceptance gates.
4. Run each modified test file directly from packages/coding-agent using npx tsx ../../node_modules/vitest/dist/cli.js --run test/atomic-persistence.test.ts (and any other modified existing caller suite). Prove meaningful RED by restoring/stubbing the exact production behavior, then restore the candidate and prove GREEN. Run the focused concurrency/ordering coverage with multiple shuffle seeds, stopping on the first failure; fix rather than retry to green. Run npm run check:test-policy and full npm run check from the Episode root, retaining complete output. Do not run npm test, npm run build or npm run dev. Use the Episode's owned dependencies/cache/TMP; no live providers, credentials or shared runtime state.
5. Add a concise coding-agent changelog fragment for any user-visible repair. Publish the code candidate and exact source/fixture, RED/GREEN, shuffle and check evidence through native task notes; keep the three AC unchanged and do not mark Done until their evidence and an independent eligible same-provider review of that actual candidate are accepted. Preserve existing public integrations and platform limits. Hold merge, activation, packaging and release for their separate operator authority.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Episode constraints from accepted readiness: own physical footprint forecast 1920 MiB within 2048 MiB (192 checkout/all attributed code Git history and growth; 1024 owned Node dependencies/binaries; 384 dedicated npm cache/download expansion; 128 owned TMP/fixtures/check artifacts; 192 independent task clone/objects/history), plus separate 128 MiB controls/logs/transcripts/review and 128 MiB untouched host free reserve. Count all physical/COW/history/runtime-tool use; no borrowed/shared dependencies or deletion/reset credits. Use the Episode's own Node/npm environment, cache and TMP; npm ci --ignore-scripts avoids unrelated Python bootstrap, then use normal project hooks. No live providers, credentials, shared locks/daemons/user state or global configuration changes. First demonstrate and classify benign disposable fixtures as already safe, architecture-specific N/A or demonstrated defect, and publish finite repair scope before production changes. Preserve existing identity-aware reclaim/API/platform behavior. Keep the openai-codex provider and gpt-6.1-sol model; actual managed MEDIUM default is accepted, MAX is not a gate. Obtain independent eligible 6.1 review of the actual candidate. No main merge, activation, installation, release, tag or Episode cleanup authority.
<!-- SECTION:NOTES:END -->
