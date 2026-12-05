---
id: PAPI-19
title: Select prompt additions by resolved model
status: Ready for Merge
assignee: []
created_date: '2026-11-22T22:18:00Z'
updated_date: '2026-12-05T22:16:00Z'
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
  - packages/coding-agent/src/cli/prompt-command.ts
  - packages/coding-agent/src/core/agent-session.ts
  - packages/coding-agent/src/core/system-prompt.ts
  - packages/coding-agent/test/public-command.test.ts
  - packages/coding-agent/test/suite/agent-session-prompt.test.ts
type: feature
ordinal: 19000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Apply ordered shipped/user rules during prompt composition. Keep ordinary append, custom prompts, model selection and extension hooks.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A matching model gets its additions once with user-file precedence; an unmatched model gets none.
- [x] #2 An invalid map or missing file produces a diagnostic outside model context and leaves the model usable.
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

Integration slice complete at code commit 873889c30636a82089b71ec63aa2c0e868aaac4e, published on JLanders/prime-agent-papi-19-episode-540a2f71. Default system prompts now compose additions before project resources and ordinary append; custom replacement prompts bypass additions. Rebuilds use actual serving identity, including set/cycle model changes, direct and hook-injected image routing, backup retries and return to primary. Existing extension hooks can extend or replace the composed prompt. Offline preview resolves explicit --model locally and preserves exact saved provider/model identity; output schema is unchanged. Invalid maps and missing files suppress additions, not requests, with diagnostics on stderr outside model context and machine-readable stdout.

Acceptance evidence: test/suite/agent-session-prompt.test.ts uses suite/harness.ts and faux-provider request captures to prove ordering, normalized-name deduplication, user-file precedence, unmatched/changed models without stale additions, usable requests after invalid map/missing file, and append/custom/extension compatibility. The shipped/user precedence capture wraps the real resolver with shipped fixture inputs because production shipped defaults are empty. Direct/hook-injected image requests and backup/primary transitions are captured too. test/public-command.test.ts proves offline canonical CLI identity, exact saved defaults, custom/append behavior, diagnostics and clean JSON. Both acceptance criteria are now checked on this evidence; publication is not merge acceptance.

Validation: npm run check passed, including test-policy, TypeScript, installer, 31 push-guard cases and browser-smoke. From packages/coding-agent, `env -u OPENAI_API_KEY npx tsx ../../node_modules/vitest/dist/cli.js --run test/suite/agent-session-prompt.test.ts test/suite/agent-session-model-extension.test.ts test/suite/agent-session-retry-events.test.ts test/image-model-override.test.ts test/model-prompts.test.ts --sequence.shuffle --sequence.seed=17` passed all 164 tests; seed 41 passed all 164 as well. `npx tsx ../../node_modules/vitest/dist/cli.js --run test/public-command.test.ts` passed all 112 tests, as did shuffled seeds 17 and 41. No live provider calls or paid tokens.

Regression sensitivity: disabling runtime additions forwarding caused five failures; using the session instead of serving image identity caused two failures. Offline forwarding removal failed three selector cases; removing custom bypass or restoring saved-default alias matching failed their regression. All fixed bytes were restored before final runs. Independent same-provider openai-codex/gpt-6.2-astra review found serving-image and saved-identity defects; both were fixed and rechecked, with no remaining findings.

Validation qualifications: initial extended image tests lacked catalog assets (eight failures). Generated real ignored catalog assets with npm run catalog:assets (1369 models, 42 transports, 69 MCP services). Then one existing image test failed because inherited OPENAI_API_KEY made its assumed-unusable model usable. The identical failure was reproduced with original HEAD runtime; no unrelated test was changed. Removing that key only from the test process produced both complete 164-test passes. No lifecycle status, merge, main, release, repair, activation or restart was performed.

Owner review of 873889c30636a82089b71ec63aa2c0e868aaac4e: AC #1 is not accepted yet. During an event-gated tool call on alpha, public setModel(beta) led to provider captures (alpha,A), (alpha,B), (beta,B); expected (alpha,A), (alpha,A), (beta,B). The active loop pins its serving model but reads the refreshed live prompt. Keep model selection available; make additions follow the model actually serving each request. Prove this with a deterministic faux-provider capture, retaining AC #2 fail-open diagnostics and existing prompt/routing compatibility. Prior Episode evidence is retained; review the repaired candidate independently before merge readiness.

AC #1 repair candidate: code commit 92bc661d7bdbf6d1b23f8d0cc04faf3c4cd27f55 on JLanders/prime-agent-papi-19-episode-540a2f71 rebases the composed prompt base at the provider request boundary to the actual serving model, before semantic request recording. Public setModel remains available during the active loop; no agent-core or protocol change. Existing custom-prompt bypass, append, extension wrappers/full replacements, image routing, backup/restoration and AC #2 stderr/fail-open diagnostics remain covered.

Deterministic event-gated faux-provider regression in test/suite/agent-session-prompt.test.ts: against unchanged production 873889c30636a82089b71ec63aa2c0e868aaac4e it failed with (alpha,A), (alpha,B), (beta,B). With the repair it proves (alpha,A), (alpha,A), (beta,B), beta is publicly selected while the alpha tool is pending, append and extension wrapper occur once, and requests complete. Uses suite/harness.ts and deferred tool completion, not sleeps or live provider calls.

Repair validation: direct test/suite/agent-session-prompt.test.ts passed 37/37. npm run check passed (test-policy, TypeScript, installer, 31 push-guard cases and browser-smoke). From packages/coding-agent, `env -u OPENAI_API_KEY npx tsx ../../node_modules/vitest/dist/cli.js --run test/suite/agent-session-prompt.test.ts test/suite/agent-session-model-extension.test.ts test/suite/agent-session-retry-events.test.ts test/image-model-override.test.ts test/model-prompts.test.ts test/public-command.test.ts --sequence.shuffle --sequence.seed=17` passed 277/277; seed 41 also passed 277/277. Used generated real ignored catalog assets; inherited OPENAI_API_KEY was unset only for test processes. No paid provider calls.

This records repair evidence, not acceptance of AC #1 or merge readiness. The owner's nonacceptance finding above remains in force pending independent review of this new candidate. Publication-only continuation made no further implementation, lifecycle, main, release, repair-ref, activation, restart or ownership changes.
<!-- SECTION:NOTES:END -->
