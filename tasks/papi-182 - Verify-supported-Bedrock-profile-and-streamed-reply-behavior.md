---
id: PAPI-182
title: Verify supported Bedrock profile and streamed reply behavior
status: In Design
assignee: []
created_date: '2026-12-07T17:26:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.2
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/ea9d9602ec0938d9e454e8963107cd85af1565c6/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/100e7053374b2bac188387652397820564cf92df
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/ai/src/providers/amazon-bedrock.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 182000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.2. Outcome: Supported credential_process/config-file profiles and region selection produce a nonempty streamed reply through the existing AWS SDK route. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/ai/src/providers/amazon-bedrock.ts. Evidence limit: PAPI-58 covers cache-point eligibility only. SDK delegation makes Rust signer code nonportable, not proof of all profile/env/stream invariants. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Supported credential_process/config-file profiles and region selection produce a nonempty streamed reply through the existing AWS SDK route.
- [ ] #2 Use a benign isolated credential helper plus local SDK/provider fixtures to verify AWS_CONFIG_FILE/AWS_SHARED_CREDENTIALS_FILE and region inputs, signed request construction where observable, and emitted stream content; no AWS calls or real credentials.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
