# Running tool card timing (PAPI-33)

Interactive built-in tool cards show elapsed time from each call's live
`tool_execution_start`, including calls that emit no output. The existing shared
working pulse repaints these values; there is no timer per card or timing protocol.
Overlapping calls use independent monotonic starts. Queued/replayed cards without
a live start do not gain a live clock.

Bash uses its panel header. IPython places live timing before the code preview.
The built-in edit renderer shows a timing row above its own shell while running.
That row disappears on settlement, leaving edit's existing completed/error layout
unchanged. Custom edit renderers without built-in replay metadata keep their own
layout. IPython still uses the result's `durationMs` for completed cell duration;
this is not a background shell lifetime clock.

Coverage: `packages/coding-agent/test/interactive-mode-streaming.test.ts` exercises
quiet tools on a virtual terminal with deferred execution and fake time, frozen
abort/reopen behavior, and staggered built-in card start/update/end events. The
PAPI-33 table checks 80-column live rendering, independent clocks, settlement,
and IPython's supplied final duration. No daemon or persistence changes.

Run the focused coverage from `packages/coding-agent`:

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run test/interactive-mode-streaming.test.ts --sequence.shuffle --sequence.seed=33
npx tsx ../../node_modules/vitest/dist/cli.js --run test/interactive-mode-streaming.test.ts --sequence.shuffle --sequence.seed=2033
```

Run `npm run check` from the repository root (includes `check:test-policy`).
