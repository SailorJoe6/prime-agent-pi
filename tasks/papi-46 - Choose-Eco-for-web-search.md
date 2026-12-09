---
id: PAPI-46
title: Choose Eco for web search
status: In Planning
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-09T05:33:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/6aaa3a25518b1d01389540eabb4e3a89bca666bb
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/settings-manager.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#providers-model-selection-and-web-search
type: feature
ordinal: 46000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.3 added Eco; search settings, key slot/guidance and Python skill. Keep Serper default and Python caller/result contract. No external search.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Selected Eco with both dummy keys uses only Eco and returns title/link/snippet from recorded data.
- [ ] #2 With only the other key, show setup guidance for Eco.
- [ ] #3 On an Eco error report it without fallback to Serper.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add global `webSearchProvider` (`serper` by default, `eco` opt-in) to Pi settings and expose it in `/settings`. Add a separate `eco` credential labeled You.com Eco (web search) in Pi’s existing `/login` → MCP Connections flow. Use `YOU_API_KEY` when nonblank, otherwise the stored Eco key; preserve `SERPER_API_KEY` and stored `serper` precedence. Show provider-specific setup guidance in Pi’s existing surfaces.
2. Carry the selection through bundled-skill discovery and kernel setup using the existing settings, credential, and skill-loader paths. Automatic discovery uses only the selected credential; preserve explicit enable/disable and custom skill behavior. Pass the selected route to the bundled Python skill and inject only its resolved stored key when needed. Document when a fresh session is needed and how to load the bundled skill explicitly for missing-key guidance.
3. Use upstream `6aaa3a25` as the wire reference: one Eco GET with its own key; map `results.web` title/url/description into the existing title/link/snippet formatter. Keep `await websearch(...)`, defaults, output limits, and the Serper default/result behavior. A missing Eco key gives Eco setup guidance without a request; errors identify Eco and never fall back. Do not fetch result links.
4. Validate offline using recorded responses and dummy credentials: both keys with Eco selected give one Eco request and expected text; only Serper configured gives Eco guidance and zero requests; Eco error gives an Eco error and no Serper request. Cover default Serper and the settings/credential/discovery/kernel handoff in the existing focused TypeScript and Python test suites; prove the new regressions fail before the fix, run modified suites and `npm run check`. Update settings/help, the bundled skill docs, and the coding-agent changelog fragment. No live search, telemetry port, release, or activation.
<!-- SECTION:PLAN:END -->
