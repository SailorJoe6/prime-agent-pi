---
id: PAPI-202
title: Verify first-run onboarding preserves the chosen model route
status: Done
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-12T05:27:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/b71a01879640bd1ac37e79ac84b0d130de63673a
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/modes/interactive/auth-flows.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 202000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: First-run provider choice accurately distinguishes default Prime setup from an already selected user model and does not replace the user route when continuing. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/modes/interactive/auth-flows.ts. Evidence limit: Exact upstream copy need not be duplicated or rebrand Pi; the user-selected-route behavior behind that copy is not yet verified. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 First-run provider choice accurately distinguishes default Prime setup from an already selected user model and does not replace the user route when continuing.
- [x] #2 Offline onboarding choices preserve selected provider/model in both default and user-model cases, with truthful Pi-branded explanation and no inferred account entitlement.
- [x] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bind the v0.10.3 #4031 outcome to Pi’s actual first-run onboarding flow. Separate the startup-ready existing-user shortcut from the post-login provider picker. Read the model selection helper and picker together; generic Continue copy is source evidence, not yet a demonstrated route change or actual rendered outcome.
2. Extend an existing onboarding suite with deterministic offline cases. Drive the real runOnboardingFlow, post-login model-selection helper and real provider picker/Continue action. Use synthetic successful Prime authentication and controlled model registry/host boundaries, with no OAuth/provider calls or user credentials. For no startup model, verify the available Prime default is applied and retained; for an explicit non-Prime startup route that legitimately reaches the picker, verify the same provider/model is preserved with no selection or persistence side effect from Continue. Observe the actual rendered distinction and truthful explanation without requiring verbatim upstream branding or inferring account entitlement. Keep the existing ready-model shortcut distinct. If source or fixture evidence cannot reach the selected-path case legitimately, report that mapping gap rather than changing eligibility to force it.
3. Run the focused cases against unchanged source, preserve first unexpected failure, and classify exact observed behavior. Separate truthful-copy failure from any proven route mutation; propose only the smallest reviewed repair, with no provider, account, or default policy changes. If safe, show a targeted negative control and exact restoration. Run relevant existing suites, seeds 17/83 where ordering is relevant, test policy and the full check. No live login or release claim.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
First stable upstream v0.10.3, b71a01879640bd1ac37e79ac84b0d130de63673a (#4031). The original Pi prompt did not distinguish the two routes in the real rendered picker, although Continue retained the correct provider and model in both tested paths. Reverting only the copy reproduced two render failures and left five controls passing, including the ready-model shortcut and the unavailable and failed-default cases. Exact source restored. The production change is limited to copy based on the actual current provider and model; no selection, settings, account, eligibility or provider policy changed. Candidate evidence SHA-256 9845a5fe677b495bdd94bee93f0a3190638348404d5b31b05bac044f4ea84e07.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Clarified which model route Continue uses during first-run provider setup. The prompt identifies the active Prime default or explains that the current model is kept. It stays neutral when no model is available or applying the default fails. The offline tests used the actual onboarding flow, selection helper, provider picker and Continue action. Both routes and the in-memory settings and flush behavior were preserved. All seven completion tests passed directly, in each of seeds 17 and 83, and after exact restoration from the negative control. Both adjacent startup tests, test policy and the full repository check passed. Published to main at a1ade9cd52af2f159c1589ab11c92f6f1ed61e85. No live sign-in, account entitlement, disk durability or release qualification is claimed.
<!-- SECTION:FINAL_SUMMARY:END -->
