---
id: PAPI-303
title: Share durable ordered board posts within a session tree
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/dec12c62d48f5d5c9251fd69ff3e026b73a64c81
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 303000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Provide rlm.board.post/read for parent, descendants and siblings on one durable tree-scoped board. Pi has no board module/host surface. Use Pi state locations and ancestry; a depth-0 fork gets its own board. This ticket owns board storage and post/read foundation; claims and votes are separate same-release outcomes.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- prime-agent-runtime/src/rlm/__init__.py:public namespace (no board)
- packages/coding-agent/src/core/rlm-runtime.ts:host handler registry
- packages/coding-agent/src/core/session-manager.ts:header ancestry/current name
- packages/coding-agent/src/core/agent-session.ts:runtime wiring
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Root/child/grandchild (including unflushed child and inline/daemon lanes) resolve one board; independent roots/depth-0 forks remain isolated; pathless sessions receive actionable refusal.
- [ ] #2 Posts carry durable author identity/current rename, monotonic seq and topic; keyed same-topic upsert gets fresh seq and preserves omitted metadata; read filters and page/high-water semantics match released API.
- [ ] #3 Concurrent processes lose no posts; bounded retention (2000 posts, read pages <=500), atomic storage, malformed-store error and restart preserve valid prior state without resetting it.
<!-- AC:END -->
