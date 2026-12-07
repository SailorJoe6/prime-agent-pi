---
id: PAPI-194
title: Verify project opening cannot activate executable resources silently
status: In Design
assignee: []
created_date: '2026-12-07T17:27:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/6abb29e69323ea5bd9f725c94f6e9f4a39366de8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/9cf0d47e2f1775379af9b105ef1f9d5e9f7dd25d
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/settings-manager.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/resource-loader.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/kernel/bootstrap.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/mcp/mcp-manager.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 194000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Opening an untrusted repository does not execute project-controlled settings, Python skill installation or project-declared MCP servers without the applicable Pi trust/compatibility decision. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/settings-manager.ts, packages/coding-agent/src/core/resource-loader.ts, packages/coding-agent/src/core/kernel/bootstrap.ts, packages/coding-agent/src/core/mcp/mcp-manager.ts. Evidence limit: Public Pi extension/resource loading is explicitly preserved. Upstream disabling/removal is not permission to break it; no actual startup executable path comparison was performed. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Opening an untrusted repository does not execute project-controlled settings, Python skill installation or project-declared MCP servers without the applicable Pi trust/compatibility decision.
- [ ] #2 Use benign execution markers in disposable repositories to identify automatic paths and existing user choices; specify an adapted boundary or bring unavoidable extension/workflow compatibility conflicts to Joe, not silent disabling.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->
