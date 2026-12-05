---
id: PAPI-19
title: Select prompt additions by resolved model
status: In Progress
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-05T21:38:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/1e894a62c20f07311b39130fde6088fa72cecb5c
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/6cd28f90e2391441850485c94b3ff099f579ef7a/packages/coding-agent/src/cli/args.ts
documentation:
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/dfba53a40c277c8341930024b014ffbdaf7e1e68/docs/upstream-feature-inventory.md#providers-model-selection-and-web-search
  - docs/model-prompts.md
modified_files:
  - package-lock.json
  - packages/coding-agent/package.json
  - packages/coding-agent/src/core/model-prompts.ts
  - packages/coding-agent/test/model-prompts.test.ts
  - docs/model-prompts.md
  - packages/coding-agent/.changes/papi-19-model-prompts.md
type: feature
ordinal: 19000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Apply ordered shipped/user rules during prompt composition. Keep ordinary append, custom prompts, model selection and extension hooks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A matching model gets its additions once with user-file precedence; an unmatched model gets none.
- [ ] #2 An invalid map or missing file produces a diagnostic outside model context and leaves the model usable.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add a small TypeScript resolver for the upstream `model-prompts.toml` format (`[[rule]]`, `match`, `files`), with a bundled default map (empty as in the referenced upstream commit) and an optional map under Pi’s existing agent directory. Match the resolved provider/model ID and its slash-delimited suffixes with case-insensitive globs, not the raw CLI selector. Process shipped rules before user rules, in declaration order; include each normalized relative file once at its first match and prefer agent-directory content over the bundled file of the same name.
2. Validate both maps and their file references independently of whether a rule matches. Reject paths escaping the agent directory and non-regular files. A missing optional user map is normal; invalid maps or missing/unreadable referenced files disable only the model additions and report an actionable diagnostic outside model context. Keep diagnostics out of prompt text and machine-readable stdout.
3. Compose the additions once in the default system prompt using the existing resolved-model and prompt paths. Build from the unchanged base on rebuild or model change so stale additions cannot carry over. Preserve upstream custom-prompt replacement behavior, ordinary append, and existing extension hook order and overrides. Share resolution with offline `prime-agent prompt` where a model identity is available, without adding provider calls or changing model selection or the preview output schema.
4. Use temporary maps/files and faux-provider request capture to prove ordered matching, user precedence, deduplication, unmatched and model-change behavior, continued usable requests and out-of-context diagnostics on errors, plus append/custom/extension compatibility. Cover offline preview and clean JSON where wired. Document the config and error behavior, add a coding-agent changelog fragment, and run affected tests and `npm run check`.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Slice 1: implement the standalone model-prompt resolver and deterministic file-backed tests. This slice does not wire prompt composition or offline preview; acceptance criteria remain unchecked until request-path integration is proven.

Slice 1 complete: standalone resolver at packages/coding-agent/src/core/model-prompts.ts. Supports ordered shipped/user TOML rules, resolved provider/model suffix globs, normalized-name deduplication, user-file precedence, regular UTF-8 file validation, containment checks, and separate diagnostics. No session/CLI integration yet; both acceptance criteria intentionally remain unchecked. Code commit: 28fbdba55238d0026a6c5e99c6cd73b4ae0a95b2. Documentation: docs/model-prompts.md. Dependency smol-toml 1.9.1 was published 2026-10-09, satisfying the seven-day minimum.

Evidence: from packages/coding-agent, `npx tsx ../../node_modules/vitest/dist/cli.js --run test/model-prompts.test.ts` passed all 28 tests. Stubbing the resolver caused 21/26 failures; restoring it passed. Independent read-only review found descending invalid glob ranges were not rejected. Fixed that supported configuration error; two regression cases fail when the fix is temporarily removed and all 28 pass with it restored. Final `npm run check` passed, including test policy, TypeScript, installer, 31 push-guard cases, and browser-smoke check. No network providers or paid tokens used in tests.

Remaining: wire into default prompt/rebuild/model changes and offline preview; route diagnostics outside model context/stdout; prove custom prompt/append/extension compatibility and provider request capture. No lifecycle, activation, merge or release performed.
<!-- SECTION:NOTES:END -->
