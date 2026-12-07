# Live tool elapsed progress

Local callers of `agentLoop`, `runAgentLoop`, and their continue variants can set
`AgentLoopConfig.onToolExecutionProgress` to observe quiet and streaming tools.
The callback receives `{ toolCallId, toolName, elapsedMs }` roughly once per
second while a tool body is running. Elapsed time uses a monotonic clock and
excludes argument validation and before/after-tool hooks.

Progress is best effort. A slow observer can miss ticks; an observer failure
cannot change a tool result. No new callbacks begin after the tool body settles
or the call is aborted. A callback already in flight is not awaited or canceled
at settlement. Partial results still arrive as `tool_execution_update` events.

No timer runs for this callback by default. It does not replace any existing
tool events or change extension tool hooks.

## Interactive tool panels

Standard interactive tool panels and the default IPython cell show elapsed
time from the moment the UI observes the call start. They refresh with the existing working animation,
including when a tool emits no partial output. The live time stops updating
when the tool ends.

If cancellation interrupts a running tool body, the tool result records the
body’s monotonic elapsed milliseconds. Reopening the session displays the
recorded duration and aborted status without running the tool again. Old
transcripts without this metadata retain their previous display. Timing is
separate from tool output and does not change how tools are canceled.

Daemon-backed clients use recovered timing only when the daemon advertises
`tool_result_interruption`. Older clients and daemons continue to render the
existing tool result without recovered timing; this metadata is not required
to attach to a session. The schema 34 client can reuse the exact schema 33
daemon at ordinary startup when the app and protocol versions match. This
exception does not change feature negotiation or admit other stale schemas.
