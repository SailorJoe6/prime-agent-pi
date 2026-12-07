---
id: PAPI-142
title: Load and convert shareable typed machine directories safely
status: In Design
assignee: []
created_date: '2026-12-07T17:22:00Z'
labels: []
milestone: m-7
dependencies:
  - PAPI-12
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.6
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/aa94b4eb40c3045e04a27f7208de9b00518d51d5
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/460b76fb807e4e69548baca01b0c5a99f6a9bf00
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: feature
ordinal: 142000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream boundary: v0.10.5 033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe -> v0.10.6 51f4ce239eb087b742ace5b17c0c7548550e8677. Actual Pi assessment HEAD: e5c4410a5555fec75e1410d86511af48abe0cbdc.

Full Pi cli/factory-command.ts only accepts list/import/export through Python; full registry agrees no validate/compile/convert. Upstream pa-factory README fully read. PAPI-12 covers MACHINE.md, not directories.

Support machine.toml directory graphs, prompts/context/rubrics/python paths and one library scan; validate/compile/convert, null guards as unguarded edges, refuse two joins to one target. Reject any resource symlink escaping machine root. Listing must not bootstrap a session kernel; a lightweight Python-first implementation remains allowed.

Follow docs/product-contract.md: preserve public v0.9.8 extensibility, Orca/Prime Claw, Python-first execution and existing user state; adapt behavior, not Rust internals. This is research/intake, not completion evidence. No tests or runtime probes ran in this pass.

Additional .6 baseline corrections: folder name must equal declared name and a broken higher-priority directory still shadows lower library entries; refuse import hidden by directory; refuse unsupported conversion params rather than drop; load python node by file path; validate rubric placeholders, identifier/non-keyword output names, retries ranges and max_transitions bound; settings factory.enabled must agree with TUI.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Directory and existing MACHINE.md machines are discoverable/runnable; compile emits valid canonical spec.
- [ ] #2 Convert preserves null transitions and refuses unsupported double joins without partial output.
- [ ] #3 Escaping symlink resources are refused; factory list needs no session-kernel startup.
<!-- AC:END -->
