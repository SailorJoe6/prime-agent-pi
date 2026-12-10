---
id: PAPI-317
title: Prevent duplicate transcript rows after compaction refresh
status: In Design
assignee: []
created_date: '2026-12-10T04:21:00Z'
labels: []
milestone: m-2
dependencies: []
references:
  - >-
    .backlog/tasks/papi-178 -
    Verify-compaction-row-identity-and-queued-branch-routing.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/7e3117ba85718ff618d104dd828f92cfa6d20640
  - >-
    PAPI-178 manual-compaction-ui/evidence.json SHA-256
    e602ba10c0c804aa2334b84ef0af1dd9286d869ce425b54b83b7657c0061e56a
documentation:
  - docs/product-contract.md
type: bug
ordinal: 317000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PAPI-178 showed one durable queued prompt appearing twice in the interactive transcript after manual compaction: the refreshed context included it and the buffered message event added it again. Correct the shared UI rebuild boundary without dropping unseen rows or collapsing distinct prompts with identical text. This is a display defect, not duplicate persistence or provider dispatch. The timing fixture exercises the in-process components; it does not establish daemon transport behavior or natural late capture by the stock in-process adapter.

Preserve existing session state, public Pi extension APIs, Python callers, and selected provider/account and authentication. No automatic fallback, compatibility break, or new state framework. Validate offline with synthetic sessions and faux provider responses.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 After real manual compaction, a queued prompt appears once whether the rebuilt context includes it or its buffered event supplies it. Test both orders and confirm one durable row and one provider dispatch.
- [ ] #2 Two distinct rows with identical text remain visible in order. Existing rename and refinement outcome rows preserve their identity and order; metadata-only rename does not add another visible row.
<!-- AC:END -->
