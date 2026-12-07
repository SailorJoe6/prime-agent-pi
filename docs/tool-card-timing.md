# Running tool card timing (PAPI-33)

Interactive built-in tool cards show live elapsed time, including calls that
emit no output. The existing shared working pulse repaints these values; there
is no timer per card or timing protocol. Overlapping calls use independent
monotonic starts.

The new stock edit clock starts when this UI receives `tool_execution_start`.
An attach/resync snapshot of streaming tool arguments does not confirm execution,
and neither more arguments nor argument completion starts this clock. The UI
waits for an execution-start event; elapsed time then measures from receipt of
that event, not the snapshot or an earlier remote start. The UI captures receipt
time before serializing the event behind earlier argument rendering. The first displayed elapsed time includes both that queue
interval and any remaining renderer loading time; card state still changes in
event order. This change does not alter the existing Bash/IPython snapshot timing
behavior or add durable timing.

Bash uses its panel header. IPython places live timing before the code preview.
The built-in edit renderer shows a timing row above its own shell while running.
That row disappears on settlement, leaving edit's existing completed/error layout
unchanged. Custom edit renderers keep their own layout, including SDK definitions
that inherit built-in replay metadata but override either renderer. Only the
stock edit renderer pair receives the new row. IPython still uses the result's
`durationMs` for completed cell duration; this is not a background shell lifetime
clock.

Coverage: `packages/coding-agent/test/interactive-mode-streaming.test.ts` exercises
quiet tools on a virtual terminal with deferred execution and fake time, frozen
abort/reopen behavior, and staggered built-in card start/update/end events. The
PAPI-33 table checks 80-column live rendering, independent clocks, settlement,
and IPython's supplied final duration. Rendered regressions also cover SDK renderer
overrides and argument snapshots, including execution starting during renderer
loading, with fake time advanced between the start event and loader completion.
A regression drives the real subscription listener while argument rendering waits
for a deferred loader. It checks receipt-based elapsed time, ordered card creation,
and settlement. No daemon or persistence changes.

Run the focused coverage from `packages/coding-agent`:

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run test/interactive-mode-streaming.test.ts --sequence.shuffle --sequence.seed=33
npx tsx ../../node_modules/vitest/dist/cli.js --run test/interactive-mode-streaming.test.ts --sequence.shuffle --sequence.seed=2033
```

Run `npm run check` from the repository root (includes `check:test-policy`).
