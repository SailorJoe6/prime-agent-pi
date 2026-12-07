---
id: PAPI-217
title: Verify Python runtime dependency fixes cover released advisories
status: In Design
assignee: []
created_date: '2026-12-07T17:27:00Z'
labels: []
milestone: m-4
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.4
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/8980e66f2f07762d62a6c1d73b347a4cac5275cc/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/6cfce8a6f1968dbefbed068a866b98dfd971f797
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/prime-agent-runtime/pyproject.toml
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/prime-agent-runtime/uv.lock
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/kernel/bootstrap.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 217000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.4. Outcome: The installed runtime dependency resolution addresses the released mcp, PyJWT and opentelemetry-api advisories on supported kernel setup paths. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: prime-agent-runtime/pyproject.toml, prime-agent-runtime/uv.lock, packages/coding-agent/src/core/kernel/bootstrap.ts. Evidence limit: Rust minimum-version changes do not prove current Pi lock/install constraints vulnerable or safe; no dependency resolver or installed runtime was executed. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership. Current source read: uv.lock pins mcp 2.0.0, PyJWT 2.13.0, opentelemetry-api 1.44.0; pyproject permits mcp>=2,<3. These are below released patched floors (2.2, 2.15, 1.45.1). Exact advisory applicability and production bootstrap resolution still require the bounded check.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The installed runtime dependency resolution addresses the released mcp, PyJWT and opentelemetry-api advisories on supported kernel setup paths.
- [ ] #2 Read exact locked versions and advisory ranges plus bootstrap constraints, record applicable/safe dispositions, and specify only necessary dependency updates under the seven-day policy; no blanket dependency bump or live install.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
