---
id: PAPI-200
title: Verify project settings enforce link and size boundaries
status: In Progress
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-16T05:59:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/91b90f1dc1a2d420170f51c3e68e9766ca581c08
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/settings-manager.ts
  - docs/product-contract.md
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dcdcbcaf1778963ba539dd0714b2de46eb5e9fbb/docs/project-settings-boundary-assessment.md
documentation:
  - doc-2
  - docs/product-contract.md
  - docs/project-settings-boundary-assessment.md
modified_files:
  - docs/project-settings-boundary-assessment.md
type: spike
ordinal: 200000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Verify the v0.10.3 project-settings outcome from released upstream 91b90f1dc1a2d420170f51c3e68e9766ca581c08 (contained in tag efb25e2be62507f8a13a157545d031da213abac9): reject links outside the project and documents over 4 MiB, preserve supported internal links, and save through them to the intended internal target.

Current Pi source evidence: primary main 976fe8c569a001ad87d6d524364a3345471fc927 and comparison candidate 68d4a501c8986806ddc662f95a7f7f5f8d4a0208 have identical settings-manager.ts (blob 8347d7a44456221a55f7ba55318c0416109b1f09) and atomic-file.ts (blob 8b4076048541972093b9a1ed64865509284c7c85). SettingsManager.create/load and project setters/flush reach FileSettingsStorage.withLock, which currently reads the project lexical path without a containment or 4-MiB check and atomically writes to that lexical path. This is a potential gap on the actual public path, not runtime defect proof. Complete the disposable-fixture design assessment and publish its classification and finite repair scope before any production patch; already-correct or architecture-specific N/A results need evidence, not unnecessary changes.

Follow docs/product-contract.md. Preserve public v0.9.8 settings APIs, supported internal-link write-through, global/custom/in-memory storage behavior, Python-first extensibility, Orca/Claw integration, state, rollback, and the selected provider/account. Limit any demonstrated repair to project storage boundaries and relevant tests/docs. No generalized trusted-project framework, P194 trust activation, or P27 option-field changes. The isolated Episode starts from primary main 976fe8c, not comparison candidate 68d; report integration-relevant basis differences. No product-main merge, install, activation, release, tag, or cleanup is authorized.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Project settings reject links outside the project and oversized files, retain supported internal links and write through to their intended internal target.
- [ ] #2 Disposable inside/outside symlink and 4-MiB-boundary fixtures preserve target bytes on refusal and avoid replacing a valid internal link; report platform limitations explicitly.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Start with fixture-only assessment in the canonical isolated PAPI-200 Episode from primary main 976fe8c569a001ad87d6d524364a3345471fc927. Before allocating resources, recheck the complete owned environment/physical-cost forecast and host fit against the task's 2-GiB plus controls/reserve budget. Use its own documented Node/npm project environment, cache and TMP; never borrow dependencies, user state, credentials, live providers or shared daemon/kernel.
2. Exercise the actual SettingsManager create/reload/project-write/flush/error-reporting paths with unique disposable benign settings trees: ordinary creation; supported internal file and parent-directory links; links resolving outside the project; and valid UTF-8 documents at 4 MiB and one byte above for reads and saves. Check intended target contents, unchanged outside bytes on refusal, and that valid internal links remain links. Record exact source/fixture evidence and platform limitations in this native task. Classify already correct, architecture-specific N/A, or demonstrated defect and publish the finite necessary repair scope BEFORE any production patch. If already correct/N/A, report that evidence without patching.
3. For a demonstrated defect only, make the least project-scoped storage change that resolves the intended internal target, enforces project containment and the 4-MiB document boundary, and locks/reads/writes that target without replacing supported links. Preserve ordinary/missing-path creation, unrelated fields, global/custom/in-memory behavior, public API and existing save/error semantics. The proposed storage technique is revisable; no trust framework, P194 work or P27 option edits. Coordinate the shared settings-manager.ts integration through Root/Builder.
4. Put observable regressions in the existing settings-manager test suite. Run every modified test directly from packages/coding-agent with the documented tsx/Vitest command. Demonstrate meaningful production RED, exact restoration, then GREEN. Run full npm run check and standalone npm run check:test-policy with complete output. For concurrency/ordering changes, use concrete events or fake clocks and repeated shuffle seeds, stopping on the first failure. No npm test/build/dev, live providers, skipped/conditional CI, sleep/poll readiness or retry-to-green. Close resources in finally and report all failures/coverage limits.
5. Update only necessary settings documentation and the coding-agent changelog fragment. Keep this native task's evidence and plan current through the short exact-task publication slot, preserving other task bytes/staging. Normally commit/push the isolated candidate for independent eligible GPT-6.1 review on the same openai-codex route; avoid all 6.2. Report exact basis/head, AC evidence and differences relevant to later integration into 68d. Keep Done held until actual evidence and review acceptance. Do not merge, install, activate, release, tag, clean up, or interfere with Builder's build/P35.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Implementation admission: the owning Conversation has conditional authority for the isolated PAPI-200 assessment-first Episode from primary main 976fe8c, not Builder 68d. First slice is disposable benign fixture evidence only; publish the classification and finite necessary repair scope before any production patch. Already-correct/N/A needs evidence, not an unnecessary patch.

Existing physical forecast is 1792 MiB within the 2-GiB task allowance, plus separate 128 MiB controls and 128 MiB host reserve. MiB allocation: checkout/COW/metadata 64; code Git/history/object growth 192; independent task clone/history 128; owned dependencies 512; tools/runtime 416; owned npm cache/unpack/TMP 288; fixtures/check artifacts/logs 192. Count all attributable physical bytes; use the Episode-owned project environment, dependencies, cache and TMP, with no borrowed environment, user state, kernel bootstrap, live providers or cleanup credits. Recheck actual cost before further allocation and report a genuine combined shortfall.

The managed openai-codex/gpt-6.1-sol/MEDIUM implementation default is accepted; retain the selected provider/account and avoid 6.2. MAX is not a requirement. Obtain Root's short exact-task writer slot through the owning Conversation before later native task-content publications. No main merge, install, activation, release, tag, cleanup, P194/P27 option-field work, or interference with Builder/Source P35 is authorized.

Owner-relayed Root policy update (2026-12-16): no global writer slot is required for this same nonblocked Episode content-only publication in its verified independent clone. This supersedes earlier writer-slot mechanics only; lifecycle and scope limits remain unchanged. No same-task concurrent Conversation write is planned.

Assessment-only slice (2026-12-16), unchanged production base 976fe8c569a001ad87d6d524364a3345471fc927. Classification: DEMONSTRATED DEFECT. Public SettingsManager.create/reload/setProjectExtensionPaths/flush/drainErrors ran against nine unique disposable benign fixtures on macOS ARM64, owned Node22.14.0 + own tsx4.23.1/proper-lockfile4.1.2. Ordinary creation worked. Internal parent link remained a link and updated its intended target. Internal file-link save replaced the link and left its target unchanged. Outside file and parent links loaded outside settings without errors; outside parent save changed outside target; outside file save replaced the link (outside bytes unchanged), not a refusal. Exact4,194,304-byte valid UTF-8 JSON read and save worked;4,194,305-byte read and save also succeeded without errors. No rejection occurred, so no claim of target-byte preservation on refusal or AC1/AC2 completion. Temporary fixture trees closed/removed in finally; no real user settings/providers/credentials/daemon used.

Finite necessary repair scope for a later slice: project FileSettingsStorage only; resolve intended target under physical project root, reject outside before read/save, preserve internal file/parent-link write-through and missing ordinary creation, lock/read/write intended target, bound existing reads and serialized saves inclusively at4MiB before replacement, retain error reporting and previous bytes on refusal. Preserve global/custom/in-memory/public APIs and unrelated settings fields. Put observable refusal/link/size regressions in existing settings-manager suite with production RED/restoration/GREEN and full checks. No trust framework, P194 activation, P27 options or other production work in this slice.

Evidence/reproduction and complete manual probe: docs/project-settings-boundary-assessment.md in assessment commit dcdcbcaf1778963ba539dd0714b2de46eb5e9fbb. Source blobs8347d7a44456221a55f7ba55318c0416109b1f09(settings-manager) and8b4076048541972093b9a1ed64865509284c7c85(atomic-file) match comparison68d4a501c8986806ddc662f95a7f7f5f8d4a0208. Basis differs:976fe8c includesPAPI-317;68d includesPAPI-318/PAPI-192/PAPI-316 seal; child-process utility differs. Later integration must validate its actual basis. Platform coverage limited to macOS ARM64; no Windows/Linux/concurrent-link-race claim.

Validation: manual probe exit0(records observed defects, not safety success), standalone check:test-policy passed, git diff --check passed. No tracked production/test code changed; full npm run check and regression RED/GREEN not run in this documentation-only assessment. Environment and physical forecast rechecked before allocation:1792MiB plus separate128MiB controls+128MiB reserve; host free~67.8GiB. Post-run du -sk . =392320KiB(~383.1MiB) including task clone, retained owned runtime archives/tooling; no cleanup credits. Owned environment/cache/TMP under .npm/papi-200; no borrowed dependencies or user state. Recheck actual cost before later allocation. Status stays In Progress; this slice stops after assessment publication, with no production patch.

Repair slice admitted by the same owning Conversation after assessment acceptance. Implemented project-only physical-root/target resolution (including missing descendants/internal dangling targets), containment refusal, inclusive 4-MiB existing-read/serialized-save checks, and lock/atomic-write through the resolved internal target. No public signatures, global/custom/in-memory storage rules, lifecycle status, P194/P27 fields or runtime/transport settings changed. Candidate is not yet published or independently accepted.

Validation checkpoint: owned Node22.14.0 + npm11.19 npm ci completed (429 packages); install reported deprecated @types/diff and six install-script approval warnings, no install failure. Actual owned tree 939484KiB (~917.5MiB), owned dependencies394544KiB, owned .npm437856KiB; retained forecast1792MiB + separate128controls+128reserve fits host free53855MiB; no borrowed environment or deletion credit. Existing settings-manager suite extended with17 project-boundary cases. Exact original source SHA256 00700c3db9b9f32e4a3ba2d3793b24b912280f52494b2866273f2e35696b76e5 produced13 real regression failures (98passed), then candidate restored byte-for-byte (SHA256427d1442da7d11660557e9b87b4a580f2ec15634a6360adef551e56132def810). Four already-working control cases also failed under a deliberate project-storage exception, followed by exact candidate restoration. Initial GREEN of both settings-manager.test.ts and settings-manager-bug.test.ts:116/116 passed. Strengthened reload-value assertion afterward; final GREEN/shuffled runs and required full checks are pending. RED logs under owned .npm/papi-200/validation (not committed); deterministic benign temporary fixtures, no live provider. Coverage so far macOS ARM64 only; no adversarial concurrent-link-swap or untested-platform claim. AC1/2 remain unchecked until final evidence; Done held for independent review.
<!-- SECTION:NOTES:END -->
