---
id: PAPI-50
title: Inspect and change effective telemetry settings from the CLI
status: In Planning
assignee: []
created_date: '2026-11-22T22:19:00Z'
updated_date: '2026-11-29T19:00:00Z'
labels: []
milestone: m-0
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/763094e1b6a7c17450ee8399b06cda1853847ca5/crates/pa-cli/src/public_command.rs
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/cli/command-registry.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/core/telemetry.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#commands-installation-and-terminal-controls
type: feature
ordinal: 50000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
v0.10.0 telemetry command vs command registry, telemetry implementation. No real transmission, credentials or telemetry store; keep Pi settings/defaults. Independent of mirror.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Status explains effective state under fixture settings/opt-out.
- [ ] #2 Disable persists and next invocation reports disabled.
- [ ] #3 Explicit opt-out still wins over saved enable.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Adapt released v0.10.0 (`763094e1b6a7c17450ee8399b06cda1853847ca5`, `crates/pa-cli/src/public_command.rs`): register `prime-agent telemetry [status|on|off]`, defaulting to status, with standard help and invalid-argument handling. Dispatch before session/daemon startup. Use a telemetry-specific entry and dispatch case away from the shared PAPI-51/PAPI-52 update sections.
2. Load Pi settings for the current project and configured agent directory. Report enabled/disabled and the effective source using the same precedence as the existing runtime: PI_OFFLINE, DO_NOT_TRACK, valid PRIME_AGENT_TELEMETRY override, then the existing settings/default. Reuse or share the current decision rather than duplicating it. `on`/`off` change only global `telemetry.enabled` through the settings manager. Await persistence and surface write failure; report the resulting effective value even if an override makes it differ from the saved preference. Do not change defaults, project restrictions, settings paths, live daemon state or mirror behavior. Do not open credentials, telemetry state/logs, or send events.
3. In the public-command tests, use a dedicated telemetry block and disposable global/project settings plus controlled environment. Prove default/status read-only behavior, effective state and opt-out explanation, durable off and fresh invocation, saved on still blocked by explicit opt-out, preservation of unrelated settings, and no send/client/session or telemetry-store activity. Exercise usage failures and detect false success on failed persistence. Run all changed Vitest files directly, with regression failure evidence, plus `npm run check` and `npm run check:test-policy`.
4. Document command usage and precedence in the existing telemetry settings docs. Add a coding-agent changelog fragment and update only the telemetry-specific parity inventory wording (leave prompt, mirror and updater claims alone). Report exact tests and candidate; do not merge, release, activate, restart the daemon or clean up Episode resources.
<!-- SECTION:PLAN:END -->
