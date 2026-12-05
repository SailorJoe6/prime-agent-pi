# Persistent shell worker foundation (PAPI-25)

This is an internal implementation checkpoint, not a supported user API.
`bash(command)` is unchanged. `bash(command, persistent=True)` and saved-session
reattachment are not available yet. No daemon command, capability, startup path,
or legacy session format changes in this slice.

## Durable execution boundary

`prime-agent-runtime/src/rlm/_persistent_shell.py` separates command execution
and result capture from the initiating Python process. `prepare(root, session_id,
command)` creates a fresh shell ID under `root/session_id/shell_id`. The caller
supplies the existing saved-session ID; preparation never starts a command.
The record directory is private on POSIX, with request/output/result files
created mode `0600`. These files contain command text and output, not an
independent persisted copy of the environment.

A detached Python worker executes a prepared request:

```text
python -m rlm._persistent_shell ROOT SESSION_ID SHELL_ID
```

The launcher must detach the worker from its transient lifecycle. The tests use
`start_new_session=True`; the live kernel and daemon do not launch this worker
in this slice. The worker inherits its launch environment and applies the
existing noninteractive shell environment. Preparation captures the configured
shell, command prefix, and working directory.

An exclusive `claimed` file precedes command execution. A second worker cannot
execute the same record. A failed or crashed claimant leaves an unavailable
record; recovery must not remove the claim or rerun the command automatically.
Output goes directly to the record's `output` file, independently of launcher
pipes. After the shell exits, the worker syncs output and atomically publishes
`result.json` with the session ID, shell ID, exit code, elapsed duration, and
output byte boundary. Optional `started`/`completed` lines on worker stdout are
observations only; a closed launcher pipe does not prevent result publication.

`load_completed(record)` reads the completed result without launching or
signalling anything. It checks the recorded identity and result fields. Missing,
malformed, foreign, or truncated results are unavailable (`None`). The reader
uses the existing bounded head/tail output buffer, even though the disk output
is currently unbounded. A new Python interpreter can read the same result.

## Limits and remaining implementation

This worker captures the direct shell's exit, not the ordinary BashHandle
foreground fence, cancellation behavior, or descendant cleanup. A descendant
can write after the shell exits; such bytes are outside the recorded result
boundary. This internal checkpoint must not be exposed as a BashHandle
replacement until those semantics are integrated.

No live process identity is persisted or trusted. There is no live attachment,
signal, kill, listing, or browsing API. A process ID alone must not become
control authority in a later slice. Missing completion does not establish
whether a worker is still alive. Worker death and host/power failure recovery
are not claimed, and no automatic relaunch is allowed.

Remaining PAPI-25 work includes the explicit public opt-in, existing-session
bootstrap binding, identity-safe live attachment/control, optional capability
negotiation, teardown integration, and disposable kernel/daemon restart tests.
All task acceptance criteria remain open. PAPI-26 browsing/control surfaces
remain separate.

## Validation

From `prime-agent-runtime`:

```sh
uv run python -m unittest test.test_persistent_shell test.test_bash.BashTest.test_await_returns_result -v
```

The process-boundary tests gate a toy job through a local socket on port `0`.
They verify launcher exit while the job is still running, output before/after
that exit, a fresh-interpreter completed-result read, exact nonzero exit status,
a single launch under competing workers, and completion with a closed launcher
pipe. Other cases check unavailable records and session path confinement. They
use unique temporary paths and no provider APIs or live daemon.

Recorded slice validation: the six focused tests passed. The five-test worker
suite also passed in shuffled order with seeds `17`, `43`, and `91` (Python
`random.Random(seed).shuffle` on the flattened `unittest` suite; stop on the
first failure). Five disposable-source negative controls each failed the
corresponding test: force exit code `0`, remove exclusive record creation,
ignore session identity, propagate a closed notification pipe error, and bypass
session path validation. The repository `npm run check` includes the required
`npm run check:test-policy`.

Current execution evidence is macOS arm64, Python 3.11. This does not establish
kernel/daemon restart acceptance, Windows lifecycle support, or release parity.
