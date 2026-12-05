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

`launch(record)` starts a prepared request in a new OS session, with disconnected
stdin. It returns a `Popen` owned only by the initiating process; that object is
not saved or trusted during recovery. A fresh interpreter reads the original
record with `load_completed`, without calling `prepare` or `launch` again.
This launcher is internal and is not wired into kernel or daemon teardown.

The equivalent worker entry point is:

```text
python -m rlm._persistent_shell ROOT SESSION_ID SHELL_ID
```

The internal launcher uses `start_new_session=True`; the live kernel and daemon
do not launch this worker in this slice. The worker inherits its launch
environment and applies the
existing noninteractive shell environment. Preparation captures the configured
shell, command prefix, and working directory.

An exclusive `claimed` file precedes command execution. A second worker cannot
execute the same record. A failed or crashed claimant leaves an unavailable
record; recovery must not remove the claim or rerun the command automatically.
Output goes directly to the record's `output` file, independently of launcher
pipes. After the shell exits, the worker syncs output and atomically publishes
`result.json` with the session ID, shell ID, exit code, elapsed duration, and
output byte boundary. Optional `started`/`completed` lines on worker stdout are
observations only; a closed pipe or absent stdout does not prevent result
publication. These events do not authorize process control.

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
They hold the launcher on an input gate until the toy has flushed its first
output and announced readiness. Only then do they release and await launcher
exit; a separate toy gate releases the second output. This establishes output
ordering across launcher exit, not kernel or daemon restart. Both an inherited
stdout pipe and a missing stdout descriptor exercise `launch(record)`, original
saved-session/shell identity, a fresh-interpreter completed-result read, exact
nonzero exit, and one command launch. Other cases cover competing workers,
closed notification pipes, unavailable records and session path confinement.
Invalid path inputs stay within an outer disposable fixture even if validation
is disabled. Tests use unique temporary paths and no provider APIs or live daemon.

The original slice-1 test did not order its first output before launcher exit;
its earlier pass was completion-after-exit evidence only. The input gate above
corrects that test and its claim.

Recorded slice validation: the six focused tests passed. The five-test worker
suite also passed in shuffled order with seeds `17`, `43`, and `91` (Python
`random.Random(seed).shuffle` on the flattened `unittest` suite; stop on the
first failure). Five disposable-source negative controls each failed the
corresponding test: force exit code `0`, remove exclusive record creation,
ignore session identity, propagate a closed notification pipe error, and bypass
session path validation. The repository `npm run check` includes the required
`npm run check:test-policy`.

Slice 2 reran the same six focused tests and all three shuffle seeds after
adding the internal launcher and correcting the gates. Three disposable-source
negative controls failed their target tests: restore the old absent-stdout
error, disable the launcher's OS-session detachment, and bypass session path
validation. The last control used only the corrected outer fixture; the earlier
slice-1 path control was not valid evidence of fixture isolation. Repository
`npm run check` passed, including `check:test-policy`.

Current execution evidence is macOS arm64, Python 3.11. This does not establish
kernel/daemon restart acceptance, Windows lifecycle support, or release parity.
