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

No timer runs by default. This hook does not change extension events, daemon
messages, session transcripts, or the interactive display.
