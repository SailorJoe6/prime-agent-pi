---
id: PAPI-202
title: Verify first-run onboarding preserves the chosen model route
status: In Planning
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-12T04:36:00Z'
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
- [ ] #1 First-run provider choice accurately distinguishes default Prime setup from an already selected user model and does not replace the user route when continuing.
- [ ] #2 Offline onboarding choices preserve selected provider/model in both default and user-model cases, with truthful Pi-branded explanation and no inferred account entitlement.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bind the v0.10.3 #4031 outcome to Pi’s actual first-run onboarding flow. Separate the startup-ready existing-user shortcut from the post-login provider picker. Read the model selection helper and picker together; generic Continue copy is source evidence, not yet a demonstrated route change or actual rendered outcome.
2. Extend an existing onboarding suite with deterministic offline cases. Drive the real runOnboardingFlow, post-login model-selection helper and real provider picker/Continue action. Use synthetic successful Prime authentication and controlled model registry/host boundaries, with no OAuth/provider calls or user credentials. For no startup model, verify the available Prime default is applied and retained; for an explicit non-Prime startup route that legitimately reaches the picker, verify the same provider/model is preserved with no selection or persistence side effect from Continue. Observe the actual rendered distinction and truthful explanation without requiring verbatim upstream branding or inferring account entitlement. Keep the existing ready-model shortcut distinct. If source or fixture evidence cannot reach the selected-path case legitimately, report that mapping gap rather than changing eligibility to force it.
3. Run the focused cases against unchanged source, preserve first unexpected failure, and classify exact observed behavior. Separate truthful-copy failure from any proven route mutation; propose only the smallest reviewed repair, with no provider, account, or default policy changes. If safe, show a targeted negative control and exact restoration. Run relevant existing suites, seeds 17/83 where ordering is relevant, test policy and the full check. No live login or release claim.
<!-- SECTION:PLAN:END -->
