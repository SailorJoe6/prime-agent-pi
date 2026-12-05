# Saved-session persistent shells (PAPI-25)

On POSIX, saved sessions can explicitly keep a local shell job outside the
Python kernel lifetime:

```python
h = bash(command, persistent=True)
shell_id = h.shell_id
```

After reopening the same saved session, recover the original job by its ID:

```python
from rlm import recover_shell
h = recover_shell(shell_id)
result = await h
print(result.exit_code, result.output)
```

Recovery never launches the command again. Keep the shell ID as an ordinary
string; recovery does not deserialize a process handle. `poll()` reads a
completed result or returns `None`. `output()` reads a bounded snapshot from a
completed result or an authenticated live worker. Awaiting waits for completion
without polling. Cancellation detaches that waiter; it does not terminate the
persistent command. There is no persistent PID, signal, kill, listing, or
browsing API in this slice. These handles do not issue ordinary transient-job
completion follow-ups.

`bash(command)` is unchanged, including ordinary cancellation, background
notices, foreground fencing and shutdown cleanup. Persistence requires an
explicit saved-session binding and currently rejects unsupported platforms and
unsaved sessions instead of silently running transiently. Legacy session files
and Python snapshot formats are unchanged. Missing shell records never block
ordinary startup or restore; explicitly recovering an unavailable live job
raises `RuntimeError` rather than relaunching it.

## Saved-session binding and worker boundary

`AgentSession._rlmKernelEnv()` supplies the existing saved-session ID and a root
under `getSessionArtifactDir()/persistent-shells`, only when that saved artifact
directory exists. An assigned RLM working directory is not a saved-session
binding. Unsaved sessions explicitly clear both environment values, overriding
ambient inherited bindings. The Python opt-in reads the paired
`PRIME_AGENT_PERSISTENT_SHELL_ROOT` and
`PRIME_AGENT_PERSISTENT_SHELL_SESSION_ID` lazily; ordinary Bash does not use them.
Records remain at `root/session_id/shell_id`. No session ID is generated or
changed for persistence.

`prime-agent-runtime/src/rlm/_persistent_shell.py` creates a private request and
launches a separate OS-session worker. The worker has disconnected stdin, a
dedicated one-time readiness pipe, and discarded stderr. A release byte gates
command execution after readiness; EOF before that release means no command
runs. The local reaper is installed under the same pipe-closing guard, including
thread startup. This bounds interruption before release, not every interruption
after the command is released. The stdout pipe is closed after readiness;
optional worker notifications tolerate the closed pipe.
Neither command output nor worker notifications inherit the kernel's protocol
streams. Command output goes directly to the private disk record. The creating
interpreter reaps only its own local `Popen`, never a recovered numeric PID.
The worker is deliberately absent from transient kernel cleanup enrollment.

An exclusive claim precedes command execution. A second worker cannot execute
the same request. After the direct shell exits, the worker syncs output and
atomically publishes `result.json`, including original session/shell identity,
exit code, duration, and output byte boundary. A crashed claimant is unavailable,
not permission to remove its claim or rerun its command. A completed reader
checks identity and result fields and rejects malformed/truncated results.
Private files use mode `0600`, directories `0700` on POSIX. They contain command
text, output and a worker authentication secret; treat them as session data.

## Live read-only identity

The worker binds a loopback socket on port `0` and writes an identity-bound
endpoint record. Before live recovery/output or awaiting, the client sends a
fresh random challenge and requires the worker's HMAC proof using the private
request secret. Reused ports or unrelated listeners cannot satisfy a stale
record merely by occupying its address. A completion subscriber must also prove
the client secret. The only request is a completion wait; it has no signal or
execution operation. Waiting is acknowledged after registration. Disconnect or
await cancellation releases the subscription's sockets and thread independently
of command completion; it does not stop the job. Missing, foreign,
unreachable or unverifiable endpoints fail closed. Completed results remain
readable without the worker. No PID or process-group number is saved or trusted
for attachment/control. Files owned and writable by the same user are trusted
session state, not a boundary against malicious same-user replacement.

This is kernel-to-local-worker transport, not a daemon protocol change: no
command, event, response shape, startup requirement or protocol/schema revision
changes. Any future optional daemon wire support must use negotiated capability
and compatibility tests; none is needed for this environment binding.

## Limits

This slice exposes read-only recovery, not PAPI-26 shell browsing/control. The
persistent result currently captures the direct shell's exit and output byte
boundary, not transient BashHandle's foreground fence or descendant cleanup.
A descendant can write after the direct shell exits; those bytes are outside
the completed result. Use a foreground toy/job for this checkpoint. Disk output
is currently unbounded; displayed output uses the existing bounded head/tail
buffer. Host/power failure and worker-crash recovery are not claimed.

The disposable kernel restart test proves original-ID recovery, output before
and after kernel shutdown, exact exit and one execution. It does **not** prove
daemon restart. Separate disposable daemon restart, transient cleanup and
broader stale-record/platform cases remain before full PAPI-25 acceptance.
No live runtime restart, activation, release or completed acceptance is implied.

## Validation

From `prime-agent-runtime`, run the modified files directly:

```sh
uv run python -m unittest test.test_persistent_shell test.test_repl -v
```

The kernel regression uses real `python -m rlm.repl` processes, a temporary
saved-session binding, TCP port `0` and explicit toy gates. First output is
flushed before readiness. The original kernel exits before the fresh kernel
recovers the live job and releases second output. The recovered await receives
the durable result, not a second execution. Ordinary unsaved kernel execution
still works and rejects persistent opt-in. A separate unrelated endpoint test
proves stale live recovery refuses an invalid worker proof without sending a
wait/control request or starting the recorded command.

Current validation: 11 focused tests passed, including the 8-test worker suite,
two new real-kernel cases and the ordinary Bash await case. The full host
`agent-session-recursion.test.ts` passed 99/99 with `RLM_DEPTH=0`; the initial
subagent run had an existing depth expectation failure under inherited depth 1,
not a new-test failure. The host's saved/unsaved cases also passed shuffled seeds
`17`, `43`, `91`. Repository `npm run check` passed including test-policy.

The complete modified `test_repl.py` was run: 122 tests, one failure and three
errors. The same four old tests reproduce on an exact unchanged-HEAD source
overlay: `test_import_rlm_defers_the_event_loop_stack`,
`test_sigint_during_the_deferred_boot_stays_fatal`,
`test_papi_14_factory_actions_revalidate_exact_run_while_cell_waits`, and
`test_papi_14_inspects_live_factory_graph_while_cell_waits`. The first two involve
existing eager factory/asyncio boot behavior; the other two report existing
factory settings failures. They were not skipped, weakened or repaired in this
slice. This is not a claim that the full REPL suite passes.

Negative controls failed their targets when production behavior was removed:
host binding fields removed (both saved/unsaved cases observed foreign ambient
values), recovery stubbed to fail in a disposable source copy, worker HMAC
verification bypassed, and worker pre-release gate bypassed. The latter two used
only disposable fixtures and source copies. The original-ID assertions and
recorded-command inputs were unchanged for the production-recovery mutant.

The earlier private worker suite also covers exclusive execution, absent stdout,
closed notification pipes, original completed-result reading and invalid paths
confined to an outer disposable fixture. Its launcher-exit ordering is not
kernel/daemon restart evidence. Current execution evidence is macOS arm64,
Python 3.11; it is not coverage of untested platforms or release parity.
