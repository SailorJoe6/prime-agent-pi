---
id: PAPI-292
title: Ship the GLM-5.3 same-cell shell-await guidance
status: In Design
assignee: []
created_date: '2026-12-09T17:14:00Z'
labels: []
milestone: m-9
dependencies:
  - PAPI-19
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/4fb5590f6a3c78e470889dc9ae9dd93654353eac
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 292000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream changes only the glm-5.3*-selected bash-over-subprocess.md rule to await bash inline in the same Python cell, except intentional background jobs. Pi model-prompt resolver supports shipped maps but defaults empty and its AgentSession call supplies no shipped map. This new released content is not PAPI-19 rule-engine completion.

First stable v0.10.8. Follow docs/product-contract.md; preserve all public v0.9.8 extension/TUI APIs, Python callers, existing settings/credentials/sessions, Orca and Prime Claw. This is backlog intake only, not implementation or publication authority. Validate later with offline deterministic fixtures and explicit RED/GREEN evidence; no tests ran in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/model-prompts.ts:100-154 (empty shipped defaults)
- packages/coding-agent/src/core/agent-session.ts:5702
- packages/coding-agent/src/core/prompts/rlm.ts:38

Deduplication / scope boundary:
- PAPI-19 Done: model-prompt rule engine, not shipped GLM content
- PAPI-117 .6: switch correctness, not new rule
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Resolved glm-5.3 variants receive same-cell await bash guidance once; unrelated DeepSeek/Gemini/Claude models do not.
- [ ] #2 Existing user prompt-file precedence and extension prompt hooks remain; explicit intentional background jobs remain possible and legacy bash caller semantics do not change.
- [ ] #3 Prompt preview and live composition use the same selected rule, with user overrides handled by the supported model-prompt contract.
<!-- AC:END -->
