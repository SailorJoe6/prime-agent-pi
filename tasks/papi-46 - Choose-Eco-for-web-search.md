---
id: PAPI-46
title: Choose Eco for web search
status: Done
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-12-09T06:04:00Z'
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
- [x] #1 Selected Eco with both dummy keys uses only Eco and returns title/link/snippet from recorded data.
- [x] #2 With only the other key, show setup guidance for Eco.
- [x] #3 On an Eco error report it without fallback to Serper.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add global `webSearchProvider` (`serper` by default, `eco` opt-in) to Pi settings and expose it in `/settings`. Add a separate `eco` credential labeled You.com Eco (web search) in Pi’s existing `/login` → MCP Connections flow. Use `YOU_API_KEY` when nonblank, otherwise the stored Eco key; preserve `SERPER_API_KEY` and stored `serper` precedence. Show provider-specific setup guidance in Pi’s existing surfaces.
2. Carry the selection through bundled-skill discovery and kernel setup using the existing settings, credential, and skill-loader paths. Automatic discovery uses only the selected credential; preserve explicit enable/disable and custom skill behavior. Pass the selected route to the bundled Python skill and inject only its resolved stored key when needed. Document when a fresh session is needed and how to load the bundled skill explicitly for missing-key guidance.
3. Use upstream `6aaa3a25` as the wire reference: one Eco GET with its own key; map `results.web` title/url/description into the existing title/link/snippet formatter. Keep `await websearch(...)`, defaults, output limits, and the Serper default/result behavior. A missing Eco key gives Eco setup guidance without a request; errors identify Eco and never fall back. Do not fetch result links.
4. Validate offline using recorded responses and dummy credentials: both keys with Eco selected give one Eco request and expected text; only Serper configured gives Eco guidance and zero requests; Eco error gives an Eco error and no Serper request. Cover default Serper and the settings/credential/discovery/kernel handoff in the existing focused TypeScript and Python test suites; prove the new regressions fail before the fix, run modified suites and `npm run check`. Update settings/help, the bundled skill docs, and the coding-agent changelog fragment. No live search, telemetry port, release, or activation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Source-only integration verified on canonical main `5b00636081d40d50abc41bda36171693bb848e16`. The `Legacy-Publication: skip` commit preserves reviewed tree `354461a4375cb8fa8d1cb59e6dbd522fa5a079d1` from `c1debc8d2ff9ca44b4719a5ed01f8874023af09d`. No live search, release, activation, or cleanup. No exact-head Actions run was visible at integration.

Eco is opt-in and uses its own credential, even when both keys exist. With only a Serper key it shows Eco setup guidance and sends no request; Eco errors do not fall back. Serper stays the default and the Python caller, result formatting and limits remain unchanged. Review confirmed and accepted four repairs: the real shipped skill keeps the selected route even when loaded explicitly with built-ins disabled; a separate Eco service slot preserves custom model and Serper credentials in login, logout, and discovery; a blank stored key reference gives missing-key guidance; and an empty-message timeout identifies Eco and the timeout kind. Custom websearch skills keep their prior Serper wiring.

Behavioral REDs reproduced incorrect discovery, bootstrap and UI routing and the missing Eco Python behavior on the prior code; repair REDs reproduced explicit loading, credential collision and discovery, blank references and timeout diagnostics. Whole modified files passed: recursion 122/122 offline after fresh disk capacity was available, session services 40/40 under the telemetry fixture’s normal configuration, auth flows 18/18, interactive command usage 31/31 (72/72 UI aggregate before the scoped repairs), and locked offline Python 7/7. The repaired host regressions passed 58 each under shuffle seeds 17/41; final `npm run check` passed after correcting two auth fixture type errors. The earlier broad TS attempt was 129/185 with recursion ENOSPC and six unrelated failures. Two disclosure cases also failed on base with forced offline mode and passed in the normal full services run. The unmodified resource-loader suite stayed 24/28 on both candidate and base, with the same four extension failures. No whole-repository suite pass is claimed.
<!-- SECTION:NOTES:END -->
