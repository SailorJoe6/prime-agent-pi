---
id: PAPI-191
title: Verify refinement failures retain provider and output-limit reasons
status: In Planning
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-09T13:35:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c0325bd6314c3104756de4eb33895d52304d9dea
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/coding-agent/src/core/refinement/refinement.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 191000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Refinement/review failures distinguish provider rejection from output-limit truncation and identify the relevant model/limit without collapsing to a generic JSON error. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/coding-agent/src/core/refinement/refinement.ts. Evidence limit: The source conversion to proposals/reviews was inspected for usage, not classified error propagation; generic parsing errors can conceal the released reason. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Refinement/review failures distinguish provider rejection from output-limit truncation and identify the relevant model/limit without collapsing to a generic JSON error.
- [ ] #2 Offline provider-error, truncated structured response and genuinely malformed JSON fixtures produce distinct nonsecret actionable diagnostics and do not apply partial edits.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Compare released v0.10.3 #3814 (c0325bd6314c3104756de4eb33895d52304d9dea) with Pi's refinement proposal and auto-review callers on the verified start commit. Pi already classifies provider errors and length before parsing; distinguish that existing behavior from missing model/cap detail and from caller-level reason loss. Treat specific paths as hypotheses until checked.
2. Use the existing offline refinement and AgentSession faux-provider suites. Cover terminal provider rejection, length with a parseable-looking partial payload, and malformed normal-stop JSON in proposal/review. Capture the actual request maxTokens and selected model, assert distinct nonsecret reasons, no partial edit or review result, and PAPI-84 usage counted once per settled response. Exercise compaction review through the real nonserialized session event; keep serialized direct as a known-path control and assess speculative interval behavior separately against its supported caller contract.
3. Only where the fixtures demonstrate a gap, report the selected provider/model and actual requested token cap for an explicit length stop, or route a lost actionable reason through existing refine_failed handling. Keep parsing diagnostics distinct without changing parser acceptance, output sizing, retry/cooldown, cancellation, routing/account, usage, public TS/Python APIs, or wire/schema. Do not copy upstream Rust internals or expose response bodies or credentials.
4. Run each changed suite from the coding-agent package root with offline faux providers, plus relevant budget/usage and serialized review regressions, and npm run check. Record exact baseline and final evidence per path (already safe, not applicable, or repaired), add a changelog fragment if user-visible behavior changes, and push an exact feature candidate for independent review before any integration.
<!-- SECTION:PLAN:END -->
