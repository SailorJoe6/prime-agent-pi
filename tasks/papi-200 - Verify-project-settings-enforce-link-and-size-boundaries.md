---
id: PAPI-200
title: Verify project settings enforce link and size boundaries
status: In Progress
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-16T07:00:00Z'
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
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/1f482117f3cb1992cdb51f0111d6e7245123158f
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/commit/4e6b35baaf97b784a3bda8b1e07e3449ba3007c2
documentation:
  - doc-2
  - docs/product-contract.md
  - docs/project-settings-boundary-assessment.md
  - packages/coding-agent/docs/settings.md
modified_files:
  - docs/project-settings-boundary-assessment.md
  - packages/coding-agent/docs/settings.md
  - packages/coding-agent/src/core/settings-manager.ts
  - packages/coding-agent/test/settings-manager.test.ts
  - packages/coding-agent/.changes/papi-200-project-settings-boundaries.md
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

Current revision: the prior directory-link-plus-dotdot correction is resolved, but the newly accepted filesystem case-equivalence defect supersedes unqualified completion/AC1/2 claims. Correct only that supported-path defect using actual filesystem semantics, preserve outside refusal and previous fixes, prove public-path RED/restoration/GREEN, run required focused/serial/full checks, then publish one bounded candidate/task evidence and stop for independent owner review. In Progress; no global writer slot needed for same nonblocked content-only publication.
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

Repair candidate complete for owner review, not lifecycle completion. Project FileSettingsStorage alone now resolves the physical project root and intended internal target before I/O, refuses outside file/parent/dangling targets, retains supported internal links while locking/reading/atomically replacing their target, and enforces inclusive4194304-byte UTF-8 existing-read/serialized-save bounds (including late first-write reread). Missing ordinary creation, unrelated settings fields, existing error reporting, public v0.9.8 signatures and global/custom/in-memory behavior remain covered/unchanged. No atomic-file utility, options/trust activation, transport/runtime, integration branch or other product code changed.

Final proof:17 added boundary cases in existing settings-manager.test.ts. Exact original production source yielded13 real failures; four already-working controls failed under a deliberate project-storage exception; each mutation was exactly restored before GREEN. Both focused files (settings-manager.test.ts/settings-manager-bug.test.ts) passed116/116; shuffle seeds17 and29 each passed116/116, inspected sequentially with no retry; final direct run after the stronger reload assertion and style correction passed116/116. Full npm run check passed, complete output inspected:939files, no diagnostics, test-policy, tsgo, installer,31push-guard cases and browser smoke. Standalone npm run check:test-policy passed. First check exited0 with one useTemplate info; corrected before final clean check. git diff --check passed. Commands and failure sensitivity, exact source hashes, environment and limitations are in docs/project-settings-boundary-assessment.md#repair-candidate-validation; uncommitted local logs .npm/papi-200/validation. No full test-suite or live-provider claim.

AC1/2 now have actual deterministic public-path/refusal/link-retention/UTF-8-boundary proof on macOS ARM64. This is not Linux/Windows/Android validation, an OS sandbox, or hostile concurrent symlink-replacement protection. Existing basis remains976fe8c plus accepted assessmentdcdcbcaf; later integration into Builder68d or newer main requires actual-basis checks. Actual owned tree943784KiB(~921.7MiB), owned dependencies394544KiB and .npm442148KiB; retained1792MiB forecast plus separate128controls+128reserve; no borrowed environment, dependency edits, deletion credit, installed runtime activation or cleanup. Done remains held for independent eligibleGPT6.1 same-route review; no merge/install/activation/release/tag/cleanup performed.

Prepared single-purpose code candidate 1f482117f3cb1992cdb51f0111d6e7245123158f with normal pre-commit checks passing. Code-branch publication follows this independent task checkpoint; the assessment documentation and all required reproduction commands are included in that candidate.

Independent review of published candidate 1f482117f3cb1992cdb51f0111d6e7245123158f superseded its first clean conclusion; owner accepted ONE NEW bounded revision in this same Episode. Benign public SettingsManager.create/setProjectExtensionPaths/flush evidence showed the wrong internal JSON being loaded and modified while the intended internal target stayed absent. All paths are within a disposable project: alias -> physical/nested; settings link ../../alias/../generated.json; intended physical/generated.json initially missing; project/generated.json contains distinct unrelated data. Native read-through yields ENOENT until the intended file exists, then reads its distinct value. This is a material intended-target/data-preservation defect, not a hostile-race or OS-sandbox requirement. Earlier complete-candidate and AC1/2 conclusions are superseded; historical passing tests remain valid but missed this case. AC1/2 reopened for the revision; lifecycle stays In Progress.

Verify actual target semantics without freezing a line-specific diagnosis. Choose the least necessary project-storage correction (correct resolution or safe refusal where support is unnecessary), retaining genuine internal-file/parent write-through and ordinary/missing creation. Add deterministic benign public-path regression in existing suite; meaningful RED against reviewed candidate, exact restoration, GREEN; direct/focused/serial-shuffle tests and full check plus standalone test-policy. No repeated unrelated historical mutation proof. Preserve original scope/APIs/containment/inclusive 4194304-byte read/save/late-first-write/errors and unrelated bytes. Owner retains review/lifecycle authority.

Before allocation: owned tree 943584KiB (~921.5MiB), .npm441668KiB, dependencies394544KiB, .backlog67120KiB; host available49634MiB. Reuse owned Node22.14/npm11.19 and installed dependencies/cache/TMP. Retain1792MiB forecast plus separate128MiB controls and128MiB reserve; no borrowing or deletion credit.

Intended-target revision candidate 4e6b35baaf97b784a3bda8b1e07e3449ba3007c2 is prepared with normal pre-commit checks passing, on the original 976fe8c basis and same isolated branch/operation/provider route. It supersedes 1f482117f3cb1992cdb51f0111d6e7245123158f for review; no independent acceptance or lifecycle completion claimed. The private project resolver now resolves parents before interpreting each next component and follows raw link contents without premature lexical normalization. Existing directory traversal is required for dot components; ordinary missing descendants remain supported. No public API, global/custom/in-memory storage, lock/atomic-write, 4-MiB check or unrelated utility changes.

Two new deterministic benign public-path cases cover intended target missing/existing through the reviewed directory-link-plus-dotdot fixture. Native read-through establishes the intended location. SettingsManager.create/setProjectExtensionPaths/flush/reload then proves correct target data, unchanged unrelated file bytes and retained link spelling with no errors. Exact reviewed source SHA256427d1442da7d11660557e9b87b4a580f2ec15634a6360adef551e56132def810 produced2 substantive wrong-theme failures/111passes in the entire changed file. A second sensitivity check of just the2newcases on those exact bytes failed identically (111othercases deselected byCLI, no source skip). Corrected source exactly restored SHA2565cf5fc5b71abbe76034d4ad33652e0f5b4ed3e649411490758dc90042abe1c8d. Direct changed file GREEN113; both focused files GREEN118; serial shuffle17/29 each118; final post-format focused118. Reused earlier valid historical RED evidence; no unrelated mutation repeated.

Full npm run check and standalone check:test-policy passed with complete output retained. Check formatted only new test layout, no diagnostics; final normal commit hook repeated all checks with no fixes:939files, typecheck, installer,31push-guard cases, browser smoke. git diff --check passed. Complete reproduction/rationale/limits: docs/project-settings-boundary-assessment.md#intended-target-revision; owned logs .npm/papi-200/validation/revision-*. Source and tests remain bounded to project settings; no framework/runtime/transport/P194/P27 work. Settings docs/changelog updated proportionately.

AC1/2 checked again on revised deterministic evidence, not on the superseded completion claim; prior candidate's unqualified completion conclusion stays superseded. MacOS ARM64 only; no Linux/Windows/Android/full-suite/live-provider/sandbox/hostile-link-swap claim. Original basis retained, so later actual-basis integration validation still required. Final owned tree943728KiB(~921.6MiB), .npm441720KiB and .backlog67208KiB, forecast1792MiB plus separate128controls+128reserve; same owned Node22.14/npm11.19/dependencies/cache/TMP reused, no reinstall/borrowing/deletion credit. Status remains In Progress. Candidate code-branch publication follows this independent task checkpoint; stop for owner independent review afterward. No merge/install/activation/release/tag/cleanup.

Owner accepted ONE NEW bounded correction after completed-candidate review. On the actual case-insensitive macOS filesystem an existing valid internal settings link spelling the project-root component MixedProject versus mixedproject reads natively and has matching dev+inode with the contained target. Public SettingsManager fails to load its theme and refuses save as outside; target bytes remain unchanged. This concrete supported internal-link/physical-containment defect supersedes the unqualified completion/AC1/2 conclusions for candidate 4e6b35baaf97b784a3bda8b1e07e3449ba3007c2. Prior directory-link-plus-dotdot correction remains valid. AC1/2 reopened; lifecycle remains In Progress.

Choose the least necessary project-only correction respecting actual filesystem path equivalence, retaining genuinely outside refusals and link-before-dotdot semantics. No blanket lowercasing or generalized trust/resolver framework. Add benign public create/write/flush/reload regression in the existing suite with substantive reviewed-source RED, exact restoration and GREEN; direct/focused/applicable serial ordering checks, full check and standalone policy, complete output. Reuse valid historical proof; preserve original APIs/global/custom/in-memory/error/link/creation/UTF8-size behavior and unrelated bytes. Same Episode/original976 basis/integrationmain/provider/account/environment; stop after one corrected published candidate/task evidence for independent review. No merge/install/activation/release/tag/cleanup/transport or runtime repair.

Before allocation: owned tree944152KiB, .backlog67628KiB, .npm441724KiB, host free53044MiB. Retained1792MiB forecast plus separate128MiB controls+128MiB reserve fits. Reuse own Node22.14/npm11.19/dependencies/cache/TMP; no reinstall/borrowing/deletion credit.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Prior intended-target revision 4e6b35baaf97b784a3bda8b1e07e3449ba3007c2 remains published, but its unqualified complete/AC1/2 conclusion is superseded by the owner-accepted case-equivalence defect. One bounded correction and regression evidence are pending in this same Episode. Lifecycle remains In Progress; no independent acceptance or merge/activation/cleanup.
<!-- SECTION:FINAL_SUMMARY:END -->
