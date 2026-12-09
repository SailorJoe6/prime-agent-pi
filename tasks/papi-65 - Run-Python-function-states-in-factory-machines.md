---
id: PAPI-65
title: Run Python function states in factory machines
status: In Progress
assignee: []
created_date: '2026-11-26T20:37:00Z'
updated_date: '2026-12-09T07:56:00Z'
labels: []
milestone: m-3
dependencies:
  - PAPI-13
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe/CHANGELOG.md#L62-L66
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe/CHANGELOG.md#L76-L77
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#factory-workflows-sessions-and-terminal-controls
type: feature
ordinal: 65000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Track the v0.10.3 runtime additions to factory execution and feedback.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A bounded tag/count graph passes declared outputs between agent states and an isolated Python function state; the diagram identifies Python states.
- [ ] #2 Ordinary state exits do not wake the parent once per state. Supported longer settle output and trailing bare JSON still bind declared ports.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Target released v0.10.3 (`efb25e2be62507f8a13a157545d031da213abac9`): `fc52926a6` (Python states), `8a912aff4` (quiet children), `5b472783e` and `bba5bcf3f` (settle binding). Build on PAPI-13. Keep PAPI-66 navigation/cost and later factory features out.

1. Extend the shared machine validation and Python scheduler (`factory_spec.py`, `factory.py`) for mutually exclusive `python: {import, callable}` and agent states. Pass declared inputs as a dict to an explicitly trusted local function in a short-lived Python subprocess, then validate and route its declared outputs via existing ports and transitions. Use existing run bounds and stop/failure handling; a Python state does not create an agent session. Show `(py module.callable)` in the existing factory diagram. Document how to use it with trusted local modules only; a separate process is not a sandbox.
2. Check the existing `factory_child` path through the Python bridge and Pi session host before changing it. Have ordinary factory children use their final answer as state output rather than messaging the parent; preserve collection of answers and failures without a parent wake per state. Leave ordinary non-factory notifications and deliberate messages alone. Align capture with the supported 65,536-character collect bound where Pi currently truncates, and extend `_capture_outputs` to accept a trailing bare JSON object without regressing fenced or text outputs. Preserve existing factory loopback and failure routing.
3. Prove both criteria offline: use a bounded tag/count graph with faux agent states and a benign local subprocess fixture; assert declared-port flow and diagram label. Exercise invalid output and stop/failure behavior, quiet factory settlement with a non-factory control, and long fenced JSON and prose followed by bare JSON. Run affected factory Python suites in the runtime environment, focused Pi host and diagram tests from the package root, and `npm run check`. Update the factory docs and coding-agent changelog fragment; record verified coverage and limits on the task.
<!-- SECTION:PLAN:END -->
