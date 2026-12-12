---
id: PAPI-188
title: Verify OAuth refresh stays single-flight through persistence
status: Done
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-12T07:11:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/5504a55c0dcc7874abaed5d229d0c097c71875b4
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/auth-storage.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 188000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Concurrent credential lookups do not reuse a spent refresh token while the first refresh is committing and reloading its replacement. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/auth-storage.ts. Evidence limit: The current storage lock suggests coordination but commit/reload timing was not exercised; PAPI-56 live pickup and .4 rejected-token recovery are different outcomes. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Concurrent credential lookups do not reuse a spent refresh token while the first refresh is committing and reloading its replacement.
- [x] #2 Gate token response and storage commit separately; two concurrent lookups use one refresh and obtain the committed revision, including error and peer-newer controls.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bind the first-stable v0.10.3 #3417 invariant to Pi AuthStorage public credential lookup and its storage lock, not to upstream's implementation mechanism. Identify the exact synthetic provider and storage fixture seams in the existing auth-storage suite. Keep rejected-token recovery and live credential pickup out of scope.
2. Exercise two concurrent public lookups against a shared disposable storage backend with independent deferred barriers for faux refresh response and storage commit. Assert one refresh, no early observable credential return while commit is held, and both lookups returning the committed revision. Add finite error and peer-newer controls with synthetic credentials only; no network or real account state. Tie any claim about actual storage to the exercised backend; a gated adapter alone does not prove cross-process locking.
3. Run the focused invariant on unchanged production; preserve the first unexpected failure and propose a bounded repair only if a defect is established. If safe, show a targeted negative and exact restoration, then run the modified suite, seeds 17/83, policy and full check. No production policy or live-provider change.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
First stable upstream v0.10.3 #3417 (5504a55c0dcc7874abaed5d229d0c097c71875b4). The original Pi baseline showed early completion during the held commit with the original file and one refresh; its return value was not logged. The later negative control with only the production fix reverted did capture the refreshed synthetic value before persistence; exact restoration passed. The peer write was explicitly ordered after lock release and before the caller reload. No duplicate refresh, spent-token reuse, file-lock failure, cross-process behavior, live-provider behavior, or release qualification was demonstrated.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed same-instance OAuth lookups exposing refreshed credentials before a successful storage commit. Verified within one process using synthetic credentials and the real file backend: same-instance and distinct-instance lookups returned the committed revision with one refresh in each successful case. A replace failure preserved the prior file, and a separately ordered peer-write control recovered a newer committed revision. All 64 auth-storage tests passed directly, with shuffle seeds 17 and 83, and after formatting. Repository and test-policy checks passed. The exact three-path fix is on main at 3a0ff42c61554a3f0e9ea5479bf62924bd36b780.
<!-- SECTION:FINAL_SUMMARY:END -->
