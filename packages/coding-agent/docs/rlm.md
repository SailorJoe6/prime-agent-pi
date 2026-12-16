# RLM Programming Model

Prime Agent is built around a recursive language model (RLM) runtime: the model works inside a persistent Python control environment and composes capabilities as code. Provider calls, session persistence, child lifecycles, scheduling, and safety policy remain in the TypeScript host; the Python REPL is the model-facing programming surface.

## RLM Loop

```mermaid
flowchart LR
    task["Task + working context"]
    parent["Parent model"]
    kernel["Persistent Python kernel"]
    data["Files · data · shell commands"]
    skills["Python-backed skills"]
    children["rlm.spawn(...) child agents"]
    answer["Answer or next turn"]

    task --> parent
    parent -->|"Python call"| kernel
    kernel <-->|"inspect · search · transform"| data
    kernel <-->|"call functions"| skills
    kernel -->|"spawn focused work"| children
    children -->|"agent messages · files"| parent
    kernel -->|"admission handle"| parent
    parent --> answer
```

The parent keeps its own context focused while Python holds working state and child agents receive only the context needed for their subtasks.

## Core Invariants

### 1. Execution is programmatic

The default RLM runtime exposes one built-in model tool: `ipython`. Reading and editing files, running project commands, transforming results, invoking skills, and delegating work all begin from that persistent kernel instead of separate built-in tool calls.

Python state survives across tool calls and compaction. Variables, imports, functions, parsed results, and task handles remain available on later turns:

```python
from pathlib import Path

config_files = list(Path(".").rglob("*.toml"))
large_files = [path for path in config_files if path.stat().st_size > 10_000]
```

Run a project's normal commands through its own environment with `bash()`:

```python
result = await bash("npm run check")
print(result.output)
```

For a long command, keep the live handle and let the turn end instead of blocking:

```python
checks = bash("npm test")
checks.pid
```

When an unawaited handle's process group finishes, Prime Agent sends a "Background command finished" notice with its PID and foreground exit code. A busy agent receives it as steering at the next safe turn boundary, without interrupting a running tool. An idle agent resumes to handle it. While the handle runs, timer-driven goal and autonomous continuations pause instead of re-prompting the waiting agent; the last handle settling is the wake-up — its completion notice, when one is owed, is delivered first, then the held continuation resumes behind it. `await handle` and `handle.poll()` still return the foreground result before shell background jobs finish. The kernel stays resident until the process group is reaped, including for handles awaited in their creating cell. The message asks the agent to inspect the saved handle with `poll()`, `output()`, or `tail()` and continue the task. Without a bounded-wait opt-in, `await bash(...)` waits for the result and does not send a second notice.

For an ordinary command, use `completion_aware=True` to wait up to one second
when completion delivery is available:

```python
from rlm import BashSnapshot

result = await bash("npm run check", completion_aware=True)
if isinstance(result, BashSnapshot):
    checks = result.handle
    print(result.output)  # Output so far; result.exit_code is None.
    # End the turn. On completion, inspect checks.poll() or await checks.
else:
    print(result.exit_code, result.output)
```

An explicit numeric `yield_after` takes precedence over the one-second default.
It accepts positive finite seconds, capped at 300. For runtimes that support
`yield_after` but not `completion_aware`, use the existing explicit form, such
as `await bash(cmd, yield_after=10)` (the upstream v0.10.1 baseline). If the
runtime version is unknown, check `inspect.signature(bash)` before passing the
new keyword, or start a background handle with `bash(cmd)` as shown above.

At the bound, a still-running command returns a snapshot with `running=True`,
elapsed `duration`, and the same live handle. The command keeps running and
sends its existing owner-session completion notice after the cell ends. Short
commands return the unchanged `BashResult` without a second notice. Without
`completion_aware=True`, omitting `yield_after` (or passing `None`) retains
completion-waiting behavior. Standalone runtimes and hosts without the
completion handler also wait for the final result, even when bounded waiting is
requested. The same fallback applies when a handle has no completion notifier
on its originating cell's event loop, such as a handle created through
`await asyncio.to_thread(bash, command, yield_after=10)` or inside a worker's
temporary `asyncio.run` loop. A temporary loop can cancel its notifier on
shutdown, so registration there does not enable bounded waits. No daemon
protocol or session-record format changes are needed.

Before the bound, cancelling a first owned await still kills and confirms the
process group; cancelling an await of a released background handle only stops
waiting. A yielded handle is background work. Each later await uses its same
configured bound; use `poll()` to inspect a finished result without waiting.
Persistent shells (`persistent=True`) keep their existing behavior and do not
use these bounded-wait options.

Reading the finished result withdraws the notice. Any read from a live cell counts -- `await handle`, `handle.poll()`, `handle.output()`, `handle.tail()` -- so a notice that is still queued is dropped and a notice that was not sent yet is never sent. Reads that no cell receives do not count: a detached watcher polling the handle between turns leaves the notice in place, because that notice is the only wake-up an idle session gets, and an `asyncio.as_completed` or `create_task` wrapper that resolves with no live cell waiting for it does not count either. A notice the agent already received is never retracted.

Each `bash()` call is its own process, while Python state, `os.chdir(...)`, and `os.environ[...]` changes persist in the kernel and apply to later `bash()` calls. Prime Agent extensions may intentionally add custom tools, but the built-in RLM design does not require a separate model tool for every capability.

### Python cell limits

The built-in `ipython` tool accepts an optional `timeout` in seconds. Explicit
numeric inputs are truncated and clamped to 1–180 seconds. The clock starts at
cell dispatch, excluding kernel startup and queue wait, and counts Python,
host-request and shell awaits. AgentSession-built tools use the existing
`pythonCellTimeoutMs` setting (default `60000` milliseconds) for code-only calls.
`0` disables deadlines, including explicit per-call overrides. Positive settings
are truncated and clamped to 1–2147483647 milliseconds, without the per-call
180-second ceiling; invalid, negative or non-finite settings use the default.
Settings follow the existing new-session and `/reload` lifecycle, not a new
hot-reload mechanism.

On expiry, the tool sends a targeted interrupt and allows one second for the
cell to finish. Cooperative interruption keeps earlier variables and partial
output. An unresponsive kernel is killed before the next tool call provisions
a replacement. Live state is lost; saved namespace restoration is best-effort
when configured. The timed-out cell is never replayed. Raw Python errors remain
in result details, alongside the limit, elapsed time and forced-settlement flag.
The interactive cell card and replay place timeout/reset status before the code
preview and optional counts/duration in the collapsed summary. Long previews are
truncated after this status; very narrow panes can still truncate the summary.
Expand the card for the limit, recovery consequences and next-step guidance,
alongside partial output and raw Python errors.

Interruption does not roll back Python changes or external effects. An admitted
host operation may still finish: inspect its outcome before retrying. User
cancellation takes precedence during timeout grace and keeps the existing
busy-kernel Wait/Kill behavior. A cell limit does not background the cell,
return a `BashSnapshot`, enable `yield_after`, or change persistent-shell waits.

For tool integrators, `IpythonToolOptions.cellTimeoutMs` supplies an opt-in
millisecond default; `0` disables it and per-call overrides. Unconfigured
factories and direct manager calls have no automatic default. Bootstrap and
state operations retain their existing internal bounds.

### 2. Subagents are native RLM calls

The `rlm` object is preloaded in the kernel. Spawn a child with `rlm.spawn`, which requires a `name`:

```python
handle = await rlm.spawn("Review the authentication flow for security issues", name="auth-reviewer")
print(handle.rlm_child_id, handle.name, handle.session_dir, handle.model)
```

The call returns immediately after task admission with a child handle; it never waits for or returns the child's answer. The TypeScript host creates a normal child `AgentSession` with an independent context and session directory. The child inherits the parent model, provider configuration, skills, tools, retry policy, and resource loader unless the call requests another configured model.

Spawn independent children in separate calls and end the turn instead of awaiting completion:

```python
api_review = await rlm.spawn("Review the public API", name="api-reviewer")
test_review = await rlm.spawn("Review the test coverage", name="test-reviewer")
integration_audit = await rlm.spawn("Run the slow integration audit", name="integration-audit")
```

Results arrive only through explicit `agent_message` replies or files, never as an `rlm.spawn()` return value. Children reply when an answer is needed:

```python
await agent_message.send(message, receiver_role="parent")
```

The parent can follow up with a retained child:

```python
await agent_message.send(
    "Check the newly added regression test.",
    receiver_role="child",
    receiver_name=api_review.name,
)
```

#### Child handles and lifecycle

An admission handle contains `rlm_child_id`, `name`, `session_dir`, and `model`. Child usage is attributed to the parent session while remaining distinguishable in context-tree reporting.

The parent-scoped child registry survives compaction, kernel restart, and parent restoration:

```python
children = await rlm.list_subagents()
for child in children:
    print(child.session_name, child.status, child.active_session_id)
```

Successfully completed daemon-backed children remain addressable while their parent session is open. Delete a child only when its context is no longer needed:

```python
await rlm.delete_subagent(children[0])
```

The default recursion depth allows a root agent to create children. Raising the configured depth allows descendants to recurse further.

#### Child finalization failures

A terminal non-deletion child run releases its settlement even if usage-attribution finalization or tracking cleanup throws. Quiescence can therefore finish without waiting on an orphaned settlement. Unexpected finalization failures are reported through the `coding-agent.rlm` diagnostic logger; settlement does not mean cleanup succeeded. Detached deletion still waits for its stronger cleanup guarantees before settlement.

This guards a source-identified failure path. It does not establish the cause of the October 27–28, 2026 daily-sweep stalls.

### 3. Skills add programmatic capability

Prime Agent supports the Agent Skills markdown format and extends it with Python-backed skills. Both use `SKILL.md` for discovery, routing, and instructions. A Python-backed skill also contains a Python package that Prime Agent installs into the kernel environment and exposes by import name.

For a skill named `release-audit`, the model can call:

```python
report = await release_audit(repository=".", target_version="0.4.0")
```

This makes Python-backed skills a superset of instruction-only skills: they can provide guidance, scripts, references, dependencies, typed callables, and optional shell commands. They may also call `rlm.spawn(...)` themselves when a capability needs recursive delegation.

Only skill metadata is placed in the startup prompt. The agent loads the full `SKILL.md` when the task matches, then inspects and calls the documented Python API. See [Skills](skills.md) for discovery, packaging, and the built-in skill-creation workflow.

### 4. State is designed to outlive one turn

The RLM programming model assumes useful work may take many turns or continue after the terminal UI closes:

- automatic compaction summarizes older context while preserving recent messages and kernel state;
- daemon-backed workers keep active sessions running after clients detach;
- child registries and session artifacts make subagents recoverable;
- heartbeats and scheduled prompts re-enter a session later;
- persistent goals continue until the objective is complete or the user changes their state; and
- autonomous mode adds bounded continuations and optional quality gates.

See [Long-Running and Background Agents](long-running-agents.md) for these lifecycle features.

## Host Bridge

Python skills use typed host requests for capabilities whose authoritative state belongs outside the kernel. For example, the `goal`, `agent_message`, `rlm_heartbeat`, and `compact` skills call `rlm.host_request(...)`; the TypeScript host validates the request and owns the state transition.

This keeps credentials, provider execution, transcript writes, worker routing, and scheduling out of Python while retaining a programmatic model interface.

## Trust Model

The Python kernel runs model-generated Python and project commands with the worker's operating-system permissions. It is a durable control environment, not a security sandbox. Review third-party Python skills and use an external sandbox or restricted environment for untrusted repositories and instructions.

For implementation details, see [RLM Runtime Architecture](rlm-runtime.md).
