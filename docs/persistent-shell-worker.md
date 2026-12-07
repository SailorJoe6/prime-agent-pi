# Saved-session persistent shells (PAPI-25)

On POSIX, saved sessions can explicitly keep a local shell job outside the
Python kernel and daemon lifetime:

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
persistent command. These Python handles have no persistent PID, signal, kill,
listing, or browsing API. These handles do not issue ordinary transient-job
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
the client secret. The original read-only request is a completion wait. PAPI-26 adds the separately
authenticated explicit stop described below; neither request executes commands. Waiting is acknowledged after registration. Disconnect or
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

The PAPI-25 slice exposes read-only recovery. PAPI-26 daemon reads and explicit
stop are described below; Python handles remain read-only. The
persistent result currently captures the direct shell's exit and output byte
boundary, not transient BashHandle's foreground fence or descendant cleanup.
A descendant can write after the direct shell exits; those bytes are outside
the completed result. Use a foreground toy/job for this checkpoint. Disk output
is currently unbounded; displayed output uses the existing bounded head/tail
buffer. Host/power failure and worker-crash recovery are not claimed.

Separate disposable kernel and daemon stop/start tests prove original-ID
recovery, output on both sides of shutdown, exact exit and one execution. The
daemon cases reopen the same saved session after both the original daemon and
Python kernel exit. They cover a still-running job and a job that completes
while the daemon is stopped. An ordinary transient job loses its connection
during shutdown, while the opted-in job remains recoverable. A saved Python
value also survives reopening; no session migration is introduced.

This is graceful isolated shutdown/start evidence, not daemon crash or power
failure recovery, cross-version runtime execution, or untested platform coverage.
No live runtime restart, activation, release or completed task acceptance is
implied.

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

Slice-3 validation: 11 focused tests passed, including the 8-test worker suite,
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

### Isolated daemon stop/start evidence

The new daemon cases carry the `kernel-heavy` tag and run in the existing
serial `test:kernel` CI lane. The existing `test:process` (CI process-smoke),
`test:process-stress` (nightly) and regular Vitest entries can also collect and
run this file without caller-supplied Python paths. Collection alone does not
bootstrap or reject missing pins. Before resident-worker tests run, their suite
hook installs the three checkout-local paths in the actual Vitest worker, then
awaits the supported bootstrap CLI in a separate child. Only that preparation
child clears the Python override; its venv and source remain explicitly local.
A missing checkout source or failed preparation fails the suite before any
daemon launch. The interpreter pin remains set in the test worker throughout.
The suite restores its inherited environment after testing.

The project-local `prime-agent-runtime/.kernel-venv` stays separate from the
locked `uv` development `.venv`. The shared supervisor helper rejects missing,
mismatched or unavailable runner paths immediately before launch, clears
inherited internal worker/session bindings, and pins all three paths after
caller overrides. Old cases, new cases and replacement supervisors therefore
use the same local environment without shared fallback. The `test:kernel`
script also explicitly pins its preparation and Vitest commands. `test:ci`
excludes this file; it is not daemon-file entry coverage. These corrections do
not retroactively isolate earlier runs.

Run the modified daemon file from `packages/coding-agent` (the suite prepares
its local venv if needed):

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run --tagsFilter='kernel-heavy || !kernel-heavy' test/daemon-supervisor-process.test.ts
```

The all-case tag expression above includes every case, including existing
process stress coverage. Use `--tagsFilter=kernel-heavy -t PAPI-25` for the two restart
cases only, adding `--sequence.shuffle --sequence.seed=N` for a recorded seed.
The CI lanes retain their existing separate stress selector.

The `PAPI-25` table in
`packages/coding-agent/test/daemon-supervisor-process.test.ts` starts real
source daemons under a temporary agent directory and socket. A local faux
provider emits real `ipython` calls; it uses no external provider or credentials.
It starts a persistent event-gated foreground toy and an ordinary transient toy,
then requests shutdown and observes the owned daemon exit, original kernel
absence, and transient socket closure. A second daemon reopens the exact saved
session. Recovery uses the original shell ID and returns both output lines,
exit `7`, and a launch count of exactly one. The second table case releases the
toy and observes its atomic result publication before starting the new daemon.
Readiness uses socket, process and filesystem events, not readiness sleeps or
polling. Numeric process IDs are observed read-only, never used as recovered
signal authority.

Historical validation before the runner correction passed 15 selected
daemon-file cases and both restart cases with serial shuffle seeds `17`, `43`,
`91`; eight existing process-stress cases were excluded. The launcher only
removed ambient internal/RLM/owner keys. It did not globally pin Python, venv
or source, and manifest assignments applied only to bootstrap preparation, not
Vitest. Only the new cases pinned their own interpreter/source. These passes
are not proof of whole-run isolation. A disposable-source recovery-only negative
control failed both new cases at the public Python error; restoring that change
passed both. Historical worker passes, protocol passes and repository checks
remain separately qualified evidence, not fresh runner-isolation proof.

After the correction, a native pre-test probe verified the local executable,
`sys.prefix` and checkout `rlm` source origin. The fresh full-file run passed all
23 cases with an all-case tag expression, including all eight stress cases.
Both restart cases then passed serial shuffle seeds `17`, `43`, `91`. The
fresh worker file passed all eight tests, including public malformed/foreign/
truncated-record rejection with byte invariance and the unrelated invalid-proof
endpoint with no control request. At that checkpoint, removing the runner's
venv pin caused the module guard to reject collection before any test ran.
Owner review then found that this unconditional guard also broke existing
entries which did not pass those pins. It was replaced by suite-local
preparation and a pre-launch guard as described above. Exact commands,
environment, preflight and outputs are retained separately from historical
runs. Repository `npm run check` passed without formatting changes, including
required test-policy, types, installer, push-guard and browser-smoke checks.
An initial empty tag-filter command failed CLI expression parsing before any
tests ran; the corrected all-case expression is shown above.

After the supported-entry correction, default collection succeeded without any
caller pins and started no bootstrap or daemon. The exact `test:process` entry
passed its 13 default-selected cases; the exact nightly `test:process-stress`
entry passed its eight selected cases. The actual `test:kernel -- -t PAPI-25`
command passed both restart cases. Together these entry runs exercised all 23
daemon-file cases; they are not a full multi-file kernel-lane pass. The remaining
kernel tests were filtered by the focused name selector. Both restart cases
also passed serial shuffle seeds `17`, `43`, `91` through `test:process`, with
caller pins unset. These filters are validation selections, not disabled tests.
Process-boundary tracing recorded checkout-local pins on initial and replacement
daemons, and local venv/source paths on bootstrap preparation. A separate native
preflight confirmed the executable, `sys.prefix` and checkout runtime origin.
The existing prepared local bootstrap venv was used; a new empty-venv install
and untested-platform behavior are not claimed.

A disposable copy with the old module guard restored failed collection; removing
that guard in the same copy restored collection. A separate copy with a missing
bootstrap entry failed its suite hook before any daemon or Python child launched.
An initial copied-layout attempt lacked `tsconfig.base.json` and failed transform
before reaching the guard; that inconclusive attempt is retained separately.
No production behavior was stubbed for these entry checks. Repository
`npm run check` passed again after the entry correction, including required
test-policy, without formatting fixes.

Earlier development attempts had environment and fixture failures, including an
inherited worker binding, missing Python defaults, and a deadline spanning both
daemon starts. Those results are not the final validation. The pre-isolation
launches were not globally isolated from the operator's shared kernel bootstrap.
Read-only inspection found shared runtime files modified during that test window;
the owner independently corroborated rebuild evidence. No before snapshot or
retained bootstrap log establishes the exact earlier state or all effects. No
rollback was attempted. The corrected runner and project-local fixture do not
establish that those earlier attempts were isolated.

The unavailable-record table now also exercises public `recover_shell()` for
malformed, foreign and truncated completed records. It verifies rejection and
unchanged record bytes, then verifies the valid completed result and rejection
from a different saved-session binding. The unrelated endpoint case remains a
benign invalid-proof listener; recovery sends no wait/control request.

The earlier private worker suite also covers exclusive execution, absent stdout,
closed notification pipes, original completed-result reading and invalid paths
confined to an outer disposable fixture. Its launcher-exit ordering is not
kernel/daemon restart evidence. Current execution evidence is macOS arm64,
Python 3.11; it is not coverage of untested platforms or release parity.

## PAPI-26 read-only runtime bridge (first slice)

The private runtime CLI can inspect one existing artifact root and durable
session ID without loading a saved session or starting a Python session kernel.
From `prime-agent-runtime`, using the same local runtime environment:

```sh
uv run python -m rlm._persistent_shell --inventory /absolute/persistent-shells SESSION_ID
uv run python -m rlm._persistent_shell --output /absolute/persistent-shells SESSION_ID SHELL_ID
```

These operations never create records or launch the recorded command. Inventory
returns `schemaVersion: 1` and `shells`, with `sessionId`, `shellId` and `state`
for each direct shell record. `completed` requires matching durable completion
metadata and a regular output file at least as long as its recorded byte boundary;
`exitCode` and `duration` accompany that state. Inventory checks metadata and
file length, not output contents, so it does not scan every completed output.
`running` means the exact worker authenticated and no valid completed result was
observed at that checkpoint. It is a sampled state, not a guarantee that the
shell has not exited during the read. A record without verified completion or a
verifiable worker is `unavailable`, not running or ownerless. Missing owner
directories return an empty inventory; other directory read failures return an
error rather than a successful empty result.

Selected output requires exact session/shell IDs and uses the existing bounded
output reader. A completed read uses `result.json`'s original byte boundary,
including when completion becomes visible during authentication. A live read is
a bounded snapshot. Another worker at a stale record's port cannot authenticate
with that record's secret. Responses contain no request token, endpoint, command
text or private record path. An unavailable selected read exits nonzero with a
generic JSON error. Relative roots and non-directory owner entries also fail
with that error. Existing positional worker launch arguments and public
Python callers remain unchanged.

This is an internal local read-only bridge, not a daemon wire or public Python
API. It does not yet provide daemon discovery, owner/orphan joins, UI counts,
roster/dock navigation, refresh notifications or explicit stop. No daemon
capability, schema revision or startup requirement changes in this slice.
Authentication is serial with the existing five-second per-endpoint failure
bound; a future daemon integration must not block interactive startup on this
scan. Same-user writable session records retain the existing trust model.

Validation uses the existing `test.test_persistent_shell` suite. The new
process-boundary case runs two real workers with distinct output and no session
kernel, reads inventory and selected output, rejects a foreign worker endpoint,
and observes one job's completion while the other remains live. A deterministic
regression publishes completion during authentication and checks that later
output bytes do not enter the completed result. Daemon/UI/stop acceptance
criteria remain open; these tests do not establish full PAPI-26 completion.

First-slice validation on macOS arm64 / Python 3.11.11 passed all 10 worker-file
cases using `uv run python -m unittest test.test_persistent_shell -v`. The same
10 cases passed in shuffled order for seeds `17`, `43`, `91` (Python
`random.Random(seed).shuffle()` on the loader's test-name list, serial unittest
execution, stop on the first failed seed). Disposable runtime copies failed the
new cases when inventory returned no rows, HMAC verification was bypassed, or
the post-authentication completion check was removed. Further controls failed
when the absolute-root or regular-output-file checks were removed. The live source was not
mutated for these controls. `npm run check` passed, including required
test-policy; no formatting fixes were applied. This is local worker/bridge
validation, not daemon, UI, release or cross-platform proof.

## PAPI-26 optional daemon reads

The daemon offers explicit read-only `list_persistent_shells` and
`get_persistent_shell_output` requests behind the negotiated `persistent_shells`
server capability. Clients must check that capability before sending either
request. A daemon without it remains usable; the optional shell read is simply
unavailable. Older clients need not send the new commands. This additive wire
change does not make shell discovery part of startup or session attachment.

Inventory uses the existing app-managed persistent-shell records and the private
runtime bridge. It associates owners by durable session ID, including saved or
idle owners, without opening a session kernel. Discovery follows the daemon's
configured saved-session artifact root and the existing nested RLM child layout,
not caller-supplied filesystem paths. Shell discovery, owner joins, output and
stop share the same selected catalog: an explicit configured session directory,
or the session directory resolved for the configured agent directory. A custom
agent directory does not silently fall back to the ambient agent catalog. The
app-managed bridge runs with Python isolated mode (`-I`), retaining the selected
interpreter’s installed runtime while excluding ambient `PYTHONPATH`, user-site
packages and the working directory from import lookup. It does not bootstrap or install Python;
explicit reads fail if the configured runtime is unavailable. A verified record
without a known owner is an orphan. Unavailable records are not proof of a live orphan. Route IDs,
labels, cwd and numeric process IDs are not shell ownership or control authority.

Selected output requires the exact durable session ID and shell ID. It retains
the worker authentication and completed-result output boundary described above.
Wire responses contain shell identity, state and bounded selected output, not
private record locations, worker endpoints or authentication secrets. Read
failures remain errors rather than a successful empty inventory.

This slice does not add stop commands, roster/dock counts, navigation, refresh
subscriptions, remote access or a general process interface. No runtime
activation, daemon restart, release or full-task acceptance is implied.

Daemon-read validation on macOS arm64 passed all 21 service cases and all 112
cases across `daemon-client.test.ts`, `daemon-protocol.test.ts` and
`daemon-supervisor-lazy-subagents.test.ts`. The three existing suites also passed
shuffled seeds `17`, `43`, `91`; the service suite passed shuffled seeds `26`
and `2602` after the native fixture setup correction (`2602` includes the final
shared helper). Offline completed-record fixtures prove selected session/job
output isolation, completion byte boundaries, owner/orphan distinctions,
nested child discovery and custom saved-session roots. An actual temporary
daemon socket exercises inactive and resident owner joins, legacy listing,
selected output and generic failures without worker/kernel hydration. Client
fixtures cover old schema/missing capability degradation with no unsupported
wire request. This is not stop, UI or live-worker daemon integration proof.

From `packages/coding-agent`, run the modified files directly:

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run test/persistent-shell-service.test.ts
npx tsx ../../node_modules/vitest/dist/cli.js --run test/daemon-client.test.ts test/daemon-protocol.test.ts test/daemon-supervisor-lazy-subagents.test.ts
```

This Episode had no `node_modules`, so validation used the same project's
installed canonical-checkout Vitest CLI by absolute path, from the Episode
package directory. Fixtures await `uv run --locked` against the checkout-local
runtime with `UV_PROJECT_ENVIRONMENT` pinned to its `.venv`; they do not invoke
shared kernel bootstrap. A disposable runtime copy with no `.venv` passed all
21 service cases with `UV_OFFLINE=1`, using cached dependencies. Collection no
longer assumes a previously prepared interpreter. This proves cached offline
preparation, not an uncached dependency download or an untested platform.

Disposable-source negative controls failed when selected output projection or
durable ownership was removed, when unsupported reads falsely returned an empty
inventory, and when the supervisor omitted saved catalog owner IDs. The live
source was not mutated for these controls. One early client test failed because
hello readiness was not command-write completion; it now awaits the concrete
write event. Initial missing-runner and copied-layout dependency errors occurred
before behavioral assertions and are not negative-control proof. Final
`npm run check` passed, including required test-policy, with no formatting fixes.

## PAPI-26 explicit local stop

The optional `stop_persistent_shell` daemon command requires the separate
`persistent_shell_stop` capability and schema revision 38. Protocol version 7
and the startup schema fingerprint are unchanged. `stopDaemonPersistentShell`
returns unavailable locally when the capability or schema is missing, without
sending an unsupported request. Existing list/output support remains separately
negotiated. Stop is a mutating supervisor-only command, never a worker or
read-only-client operation, and is not used during startup.

Stop takes only the exact durable session ID and shell ID. The daemon discovers
the selected record beneath its own saved-session artifact tree and invokes the
private `--stop ABSOLUTE_ROOT SESSION_ID SHELL_ID` bridge. It does not accept a
PID, process-group ID, remote host, arbitrary record path or worker address.
Missing, completed, mismatched, unavailable and unverifiable selections fail
without signaling a job. Old live workers that do not implement stop reject it;
their existing read/wait behavior stays usable.

The bridge verifies the worker's fresh HMAC proof before sending an
operation-specific client proof and exact selection identity on that same local
connection. Only that worker may stop its own still-running child process group.
Group signaling and direct-child reaping share a lock; no saved or caller-supplied
numeric process identity is trusted. The worker uses SIGKILL for explicit stop,
not graceful shutdown or a caller-selected signal. A success response contains
only `sessionId`, `shellId` and `stopped: true`, after durable result publication.
The original selected output remains readable. A repeated completed selection
is rejected. Transport failure after a request may leave its outcome unknown;
clients must inspect current state rather than automatically retry.

Public Python handles and their cancellation semantics are unchanged. Legacy
records are not migrated. The existing same-user writable session-state trust
model still applies. This does not provide a general process interface, stop
escaped/detached descendants, add roster/dock UI or activate a live runtime.


Stop-slice validation on macOS arm64 / Python 3.11.11 passed all 12 runtime
worker-file cases and all 140 cases across the service and three wire suites.
The runtime file passed shuffled seeds `26`, `2601`, `2602`; the four integrated
TypeScript files passed shuffled seeds `2604`, `2605`. Offline event-gated toys
prove one selected stop terminates its owned group (including a foreground
in-group descendant), while the other job remains responsive and exits normally.
Missing/unlaunched records, wrong IDs, wrong tokens, a foreign endpoint (even
with its copied token), a wait proof used for stop, and completed selections
are rejected. The service tests exercise the real private runtime bridge;
socket tests verify negotiation, completed-selection rejection, unchanged
output and legacy reads without starting a kernel. A read-only independent
source review found no concrete safety or compatibility defect; it was not an
independent rerun of the live fixtures.

Disposable-source controls failed their intended assertions when group kill was
replaced by direct-child kill, exact worker selection checks were removed, the
service falsely reported stop without contacting the worker, or the client
returned the wrong selection identity. These used owned offline toys only;
production source was not reverted for controls. Initial implementation attempts
caught a child OS-session regression and an incorrect completed-stop test
assumption; both were corrected before final validation. A copied-control module
resolution error and a chained relative-directory command error occurred before
behavioral assertions. The corrected standalone commands passed. An existing
asyncio slow-task diagnostic appeared in one successful runtime shuffle.

Run the runtime file from `prime-agent-runtime` with
`uv run python -m unittest test.test_persistent_shell -v`. Run the four files
from `packages/coding-agent` with the existing same-project Vitest CLI:

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run test/persistent-shell-service.test.ts test/daemon-client.test.ts test/daemon-protocol.test.ts test/daemon-supervisor-lazy-subagents.test.ts --sequence.shuffle --sequence.seed=2604
```

The Episode used the canonical checkout's absolute CLI path because it has no
`node_modules`, as described above. The final `npm run check` passed, including
test-policy, types, installer, 31 push-guard cases and browser smoke, without
formatting changes (the first check formatted the two service files). Commands,
outputs and control logs are retained at
`/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-stop-validation-0fechztn`.
This is bounded local stop evidence, not UI acceptance, full PAPI-26 completion,
a live daemon restart/activation, release or cross-platform proof.

## PAPI-26 shell roster and dock

Agents view and the chat dock count the same daemon inventory by the durable
`(sessionId, shellId)` pair. Duplicate records count once. Completed shells
remain browsable but do not count as running. Per-owner counts include saved,
idle sessions. Verified orphans are separate from unverified records; an
unavailable record is not proof of a running orphan. Ordinary live activity
flags are not added to these shell counts.

In Agents view, the configurable `app.shells.open` action (default `Ctrl+B`)
opens shells for the selected durable owner. `app.shells.all` (default `Alt+B`)
opens the full shell inventory, including orphans. Use Up/Down to select a
shell and Enter to read its output. `app.shells.refresh` (default `Ctrl+R`)
refreshes inventory. `app.shells.owner` (default Right) returns to the roster
and selects the durable saved/live owner, not a runtime route or a similarly
named row.
`app.shells.stop` (default `Ctrl+X`) explicitly stops only the selected verified,
running app-managed shell through the existing negotiated stop helper. It does
not stop a session or accept a PID. Escape returns to the session roster.

Shell operations require the optional `persistent_shell_catalog` capability
(schema revision 39; protocol 7 and startup fingerprint unchanged). A saved-roster
catalog read issues an opaque approval bound to that socket and selected session
catalog. Inventory, selected output and explicit stop carry that approval, not a
filesystem root, worker endpoint or PID. Agents view uses its saved-roster
context; the dock uses its attached session's daemon-approved catalog. A custom
client catalog therefore remains selected even when the supervisor default is
different. Missing, unknown, foreign-connection and expired approvals fail closed;
there is no fallback to the supervisor or ambient catalog. A daemon without this
optional binding leaves shell features unavailable, without blocking startup or
ordinary roster/session behavior. Refresh obtains approval in the background
through the existing negotiated saved-session page command with `limit: 1`, not
an unpaged catalog transfer. Without page support, binding stays unavailable;
there is no full-catalog fallback. Changing catalog clears a previous shell
selection and output.

Catalog approval alone is not artifact membership. Session directories with the
same parent share an artifact root. For new root-session shells, the host derives
the canonical catalog from the actual saved SessionManager. The existing managed
bootstrap optionally latches it to the current shell root and session ID after
snapshot restore, including reload and repair bootstrap. Only a matching tuple
adds the private `creatingCatalog` request field when a new record is prepared.
Snapshot, ambient environment, matching headers and inherited placement are not
catalog authority. Nested contexts without an independently established root
catalog remain unbound. Missing hooks, unsupported contexts and mismatched tuples
preserve ordinary synchronous start and recovery without the optional field.

Inventory, selected output and explicit stop check the exact request's catalog
against the socket-approved canonical catalog before worker or output access.
Discovery traverses only the existing artifact layout; it does not scan sibling
catalogs or linked transcripts. Bound foreign records are excluded. An unproven
record is withheld and marks inventory coverage incomplete, rather than hiding
unrelated verified rows or confirming zero; selected unproven records cannot
be read or stopped through this UI. A positively bound,
verified record without a visible owner remains an orphan. Record age alone is
not an eligibility rule. Existing records, bytes, paths, IDs and Python recovery
remain unchanged; no migration or backfill is performed.

The creating-catalog binding itself is a forward-only additive private request
field and an internal `--inspect` bridge action, not a daemon wire change. Its
original protocol 7/schema 39 checkpoint retained the startup fingerprint. The
optional incomplete-coverage wire extension is described below. The existing
runtime source-content fingerprint changes automatically with the Python source.
Old runtime hooks may be absent and old bridges may lack inspection: optional
browsing is then unavailable, not a startup requirement. Public TypeScript and
Python calls and worker identity validation/HMAC are unchanged.

Shell rows put the shell ID and state before owner metadata so jobs remain
distinguishable at normal terminal widths. Following an owner clears the local
scope and resolves the exact durable owner in the global roster, including an
unloaded saved owner. It does not open chat or hydrate a kernel.

Inventory refresh runs in the background while the view is open, without
starting a session kernel or delaying interactive startup. A successful empty
inventory clears counts; a failed refresh retains prior information with a
failure indication rather than presenting it as current empty state. An initial
dock failure also shows an unavailable notice; a confirmed empty inventory stays
quiet. Valid selected output remains visible across unchanged inventory refreshes,
while selection changes and late replies retain their identity fences. Older
daemons without the optional capabilities leave shell features unavailable
locally. Output and stop requests capture exact durable identity; late replies
cannot switch the selected target. A stop transport failure is not automatically
retried. Inventory, not a live kernel notification, reconciles shell exits.

These controls cover local app-managed persistent shells only. They do not
browse arbitrary processes or remote hosts. UI fixture validation is separate
from live-daemon integration, runtime activation, release and cross-platform
proof.

UI-slice validation on macOS arm64 / Node 25.6.0 used offline owned fixtures.
The shared store passed 13 cases, the roster/browser passed 90, and the dock
suites passed 51. Combined runs also include the existing daemon-connection and
keybinding-migration suites: all six files passed 278 tests under shuffle seeds
`2611` and `2612`; the final unshuffled run also passed all 278. Final
`npm run check` passed test-policy, types, installer, push-guard and browser smoke
without formatting fixes. Store-only seeds `261`/`262`, roster-only seeds `26`/`2601`
and dock seeds `17`/`83` passed separately. Each seeded series stops on its
first failure; these are repeated passing evidence, not retry-to-green runs.

Disposable source copies failed intended assertions when durable deduplication,
stale-output guards, owner counts, inventory coalescing or view-disposal guards
were removed. No production source was reverted for these controls. Initial
attempts corrected test fixtures (daemon hello shape and an existing rebind
stub); missing local runner/copy dependencies failed before assertions and are
not negative-control proof. The shared project's installed Vitest CLI was used
from the Episode package root, without installing dependencies. Full commands,
outputs and controls are retained at
`/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-ui-validation-1rf_lr0o`.

The UI fixtures exercise negotiated command identity, rendered counts, selected
output/stop routing, saved-owner navigation, deferred replies, timer cleanup,
failed-versus-empty refresh, hidden idle owners and old-daemon degradation.
They do not prove a live GUI/daemon integration or repeat the worker process
stop proof; that earlier slice has separate evidence above. No live runtime
activation/restart, release, Backlog mutation or full-task acceptance is claimed.

### Defensive revision validation

A later offline revision kept shell identity/state visible at 80 columns, followed
out-of-scope idle and saved owners without opening chat, retained selected output
through unchanged refresh, exposed initial dock failure, and bound shell actions
to the configured catalog. Its bridge uses isolated Python imports. A positive
origin fixture observes the installed checkout runtime and standard library in
the real bridge process, without placing import payloads in ambient directories.
The catalog socket fixture uses benign completed records and a bridge stub; it
proves root selection, not a new live-stop integration.

All ten focused suites passed 427 tests directly and under sequential shuffle
seeds `2631` and `2632`. These include all six modified test files plus the
existing client, protocol, connection and keybinding suites. Benign disposable
source controls failed when the corresponding behavior was removed; production
source was not reverted. One import-control copy initially lacked sibling source
aliases and failed before test assertions. Final repository checks and complete
commands, outputs and controls are recorded at
`/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-defensive-validation-37x__3kr`.
This remains offline macOS arm64 / Node 25.6.0 evidence, not live activation,
release, cross-platform proof or full-task acceptance. No Backlog write occurred.


### Client-selected catalog binding validation

Shell reads and stop use the same daemon-approved catalog as the client saved
roster, including explicit session-directory and attached-session selections
that differ from the supervisor and ambient catalogs. This is a capability-gated
wire extension: optional catalog approval metadata and shell-command identities,
with schema revision 39, protocol 7 and the startup fingerprint unchanged.
New clients send no optional shell requests to older daemons without binding
support. Unbound legacy shell requests fail unavailable on the new supervisor;
ordinary legacy roster and saved-session listing remain usable.

Ten offline suites passed 433 tests directly and under sequential shuffle seeds
`2651` and `2652`, stopping on a failed run rather than retrying. The actual
supervisor socket fixtures use distinct client, supervisor and ambient catalogs,
including same-ID records with different output. Missing, unknown and
foreign-socket approvals reject all three operations. Empty client catalogs do
not fall back. The benign bridge stub records stop routing with a fixture marker;
it does not terminate a process or prove new live-daemon stop integration. The
existing owned-worker service cases also passed, without changing the worker.
Four disposable source controls failed the intended inventory, output,
stop-marker and catalog-change selection assertions. No production source was
reverted. The first run exposed two old test-fixture assumptions about request
ordering and capabilities; both were corrected before the final runs. The first
repository check also caught an assignment-expression lint error; the final
`npm run check` passed all checks without formatting fixes. Full commands,
outputs and controls: `/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-client-catalog-b5g323md`.

This is offline macOS arm64 / Node 25.6.0 evidence, not independent acceptance,
live GUI/deployed-daemon, cross-platform, activation or release proof. No native
task write or lifecycle change occurred during this revision.


### Shared-artifact-root membership validation

Shell actions now require attributed membership, not just a catalog token or an
artifact root. Exact saved paths and surviving ledger-linked headers identify
members. Established child namespaces beneath a proven member retain genuine
orphans. A missing transcript filename cannot prove identity; unattributed
legacy records and ambiguous same-ID records remain unavailable without being
moved or rewritten. Global resident IDs alone are not membership evidence.
Binding refresh reuses negotiated one-row saved-session pages; it does not
transfer an unpaged saved catalog to the client. Server catalog work is not a
new performance guarantee. No wire/schema/startup change is needed.

All ten offline suites passed 441 tests directly and under sequential shuffle
seeds `2677` and `2678`, stopping on failure rather than retrying. The four
modified test files ran in full. Eight socket rows cover shared and distinct
roots, explicit and attached contexts, empty and populated selected catalogs,
foreign resident IDs, ambiguous duplicate IDs, unattributed legacy records and
attributed nested orphans. Selected output and stop routing remain exact. The
socket stop stub writes a fixture marker only; existing owned-worker service
cases passed without changing the runtime worker. Repeated binding requests
verify `limit: 1`, current context and no full-catalog fallback when page support
is unavailable.

Six disposable source controls failed intended assertions for inventory, output
and stop membership, ambiguous-ID rejection, inherited orphan preservation and
binding request shape. No production source was reverted. Development attempts
caught nested traversal pruning, path-alias handling and obsolete UI fixture
assumptions; the final audit removed filename-based identity inference. A type
narrowing error and lint infos were fixed. The final binding control also fixes
its initial cleanup-only unhandled rejections. Final `npm run check` passed all
checks on 933 files without formatting fixes. Full commands and outputs are in
`/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-membership-7oja16hb`.

This is Episode-reported benign offline evidence, not independent acceptance,
live GUI/deployed-daemon integration, cross-platform proof, activation or release.
No native task write, lifecycle change, new allocation or extra dispatch occurred.


### Catalog attribution correction and remaining provenance gap

Shell-ineligible saved IDs are filtered individually. Public saved-session ID
rules and the Python worker's stricter component validation are unchanged.
Eligible records remain readable when another saved session uses an ID outside
the shell component syntax. Live ledger children follow roster membership:
the parent must be an existing file, but need not have a readable saved row.
A child still needs its own readable header; filenames alone do not prove IDs.
Connected deleted-child attribution is retained.

This checkpoint does **not** complete the attribution repair. The existing
sibling-directory scan remains, including its dependency on unrelated directory
access. Existing shell requests and results identify the session and shell,
not their creating session catalog. A unique result in a partial scan cannot
prove exclusive catalog provenance. The previous shared-root validation is not
proof that unknown provenance or inaccessible catalogs are safe.

Removing that scan alone would weaken ambiguity handling. Adding provenance
for future records while withholding older records in shared namespaces can
reduce existing UI visibility, even when an owner transcript survives. That
legacy-visibility tradeoff needs owner disposition before a broader repair;
this checkpoint neither migrates old records nor treats unknown provenance as
new authorization. Local worker authentication/stop, negotiated compatibility,
one-row binding refresh, navigation and refresh behavior are unchanged.


The corrected service file passed all 29 tests directly. It and the unchanged
supervisor socket suite passed all 57 tests directly and at each of sequential
shuffle seeds `2691` and `2692`, stopping on failure rather than retrying.
Two disposable-source controls failed the targeted cases when individual ID
filtering or support for ledger children without visible parent rows was
removed. Production source was not reverted. An initial fixture incorrectly
removed the parent file entirely; the native roster correctly excluded that
edge. The corrected fixture uses an existing empty parent file, with no readable
saved row. This is not a new missing-parent-file membership guarantee.

`npm run check` passed on 933 files without formatting fixes, including required
test-policy, types, installer, 31 push-guard cases and browser smoke. Commands,
full outputs and controls: `/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-attribution-3pnz99xr`.
This is partial offline macOS arm64 evidence, not independent repair closure,
a completed provenance repair, live activation, cross-platform proof or release.
No Backlog write occurred.


### Forward-only managed catalog binding checkpoint

The optional host-generated bootstrap now binds newly created root-session
requests to their canonical creating catalog. The earlier header/lineage-based
membership claims above are historical evidence, not proof for legacy records.
Unproven records remain recoverable through Python but unavailable for optional
browsing/control. Unknown inventory is not reported as a confirmed empty catalog.

On macOS arm64 / Node 25.6.0, the eleven focused TypeScript files passed all
479 cases: ten files passed 367 directly, and the unchanged connection file
passed 112 directly. All eleven then passed together under sequential shuffle
seeds `2711` and `2712`, stopping on failure. Every modified test file ran in
full, including all kernel-heavy provisioner cases. The native worker file
passed all 12 cases directly and under each of serial shuffle seeds `2711` and
`2712`. Existing worker validation, authenticated stop and PAPI-25 recovery
were not changed.

Actual saved AgentSession bootstrap and synchronous producer fixtures cover
fresh handles/IDs, snapshot restore, reload/rebinding, unbound/mismatched tuples,
ordinary recovery with unchanged request bytes, and actual runtime switch, new
and fork paths. Unsaved and nested host contexts do not inherit catalog authority.
Two independently approved socket catalogs cover inventory, exact output and
stop routing with shared artifact parents. The stop marker proves routing only,
not termination. Existing real owned-worker stop cases passed separately.
The existing repair path retains the same generated bootstrap; protocol-repair
fault injection, live GUI/deployed-daemon and cross-platform behavior were not
validated in this checkpoint.

A disposable host copy omitted only the bootstrap catalog value. The positive
producer assertion failed because `creatingCatalog` was absent. Restoring the
exact copied host source made that same assertion pass. Production source was
not reverted. Early development runs caught non-canonical macOS fixture paths,
a missing fixture flush before fork, and test-result typing errors; these were
corrected before final validation. An initial combined command misspelled the
unchanged connection filename; its 112 cases ran directly afterward and were
included in both complete seeded runs. The initial temporary worker shuffle
script lacked the project import path and failed before collection; adding the
native project cwd corrected the runner. No failed run was retried unchanged.

Full commands, outputs, source hashes and control evidence are retained at
`/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-bootstrap-binding-oifexjx3`.
This is Episode-reported offline evidence, not independent repair acceptance,
Ready, runtime activation, merge or release. No native task write occurred.

### Internal bootstrap authority and current attached catalog

Catalog authority is not a public `IpythonToolOptions` or factory/provisioner
option. Ordinary public SDK construction with a shell root and session ID stays
unbound for optional browsing, while synchronous start and original-ID recovery
remain usable. The managed AgentSession privately supplies its saved-manager
bootstrap through the provisioner's bootstrap override, including after restore,
reload and runtime replacement. No public catalog setter or per-call RPC is added.

Initial saved opens use a genuinely supplied explicit session directory, otherwise
the saved file's directory rather than the supervisor default. New unsaved opens
retain the configured default. When saved-session metadata reports a resident
manager replacement, the existing worker descriptor follows the new manager's
catalog, including replacement of a file-less manager. Summary pulls and roster
updates apply the same identity/catalog rule in either order. Initial explicit
directory precedence is preserved only until replacement; independent explicit
roster selection remains unchanged. The existing `session_replaced` state supplies
the actual manager directory even when a resume keeps the same durable ID and
transcript path. Ordinary summary or roster refresh alone does not erase an
initial explicit directory. A connected ready resident root is a known shell
owner only when its current durable identity and canonical effective catalog both
match. Its transcript need not be inside that explicit catalog. Saved/passive
owner joins and genuine orphans remain separate; record membership is still
checked before ownership projection. This changes no
daemon command, event or response shape, capability, schema revision or startup
fingerprint;
the existing negotiated catalog and page support remains required. No kernel is
started to refresh the dock.

The final eleven focused TypeScript files passed 484 cases directly and under
sequential shuffle seeds `2771` and `2772`. The existing roster metadata suite
also passed all 30 cases directly. Public provisioner, definition and tool
construction use ordinary root/ID options, start synchronously and recover the
same output without rewriting requests. Actual managed bootstrap tests retain
catalog binding, restore/reload, switch/new/fork and unsupported-context checks.
The new dock table drives the public connection through real in-process worker
handlers and actual manager replacement. Native summary/roster updates select
the new catalog once, exclude prior-catalog records, and keep explicit prior
selection usable, including an initial custom launch directory. Its inventory
bridge is a benign fixture; it starts no new daemon or session kernel.

The unchanged native worker file passed 12 cases directly and under serial
shuffle seeds `2731` and `2732`. These remain separate worker termination and
recovery checks, not a new deployed-daemon stop claim. Disposable controls
exercise public unbound construction, current-catalog metadata updates and
managed bootstrap omission. Production source was never reverted for controls.
The first switch-fixture attempts missed capability advertisement/cleanup and
retained an old roster row; the corrected relay uses the native replacement
delta. One later restoration run failed in `uv` setup before its assertion:
the disposable copy shared the Episode development venv through a symlink.
The runner now uses its own locked offline venv; native preflight revalidated
the Episode interpreter, prefix and checkout source. That failure is retained,
not counted as a passing control or retried unchanged. No shared user runtime
was selected by this runner.

Commands, complete logs, controls and source hashes are retained at
`/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-internal-current-um7x3knh`.
This is offline macOS arm64 / Node 25.6.0 / Python 3.11.11 evidence, not independent
repair acceptance, live GUI/deployed-daemon validation, cross-platform coverage,
activation, merge or release. No task content or lifecycle state was written.


### Effective attached-catalog correction

The follow-up six-row table exercises initial saved opens outside the default
catalog, with and without a genuine explicit directory, and file-less resident
replacement. Each runs summary-first and roster-first acceptance through the
existing launch configuration, real in-process runtime replacement, public
connection and dock. Both saved catalogs share an artifact parent. The current
record appears once, the prior catalog stays out of the attached view, and
independent explicit prior selection remains usable. Worker spawn/channel and
inventory inspection are benign fixture transports; this is not a deployed
worker or GUI test.

The full modified file passed all 34 cases. Twelve focused TypeScript files,
including all kernel-heavy provisioner cases and the existing roster metadata
suite, passed 518 cases directly and under sequential shuffle seeds `2791` and
`2792`. The unchanged native worker file passed all 12 cases directly. Repository
`npm run check` passed, including required test-policy, types, installer,
31 push-guard cases and browser smoke, with no formatting fixes on the final
source. Three disposable
controls failed the intended initial-catalog (2), file-less replacement (2),
and summary-first acceptance (3) cases; restoring the exact source passed all
six cases after each control. Production source was never reverted. The copy
used its own locked offline runtime environment, not a shared venv link.

Initial fixture attempts refused missing supervisor ownership before assertions,
then exposed an absent descriptor directory and missing fake startup-close
notification. Those setup failures were corrected, not counted as negative
controls. The first repository check formatted the table and found that the
shared helper's parameter required unused summary fields; narrowing it to the
consumed identity fields resolved the error. No production behavior was weakened
for fixture setup, no failed run was retried unchanged, and no timeout increased.

This correction changes existing configuration values and private descriptor
updates, not daemon wire shapes, capabilities, schema/protocol versions or the
startup protocol fingerprint. Python runtime source, worker validation, HMAC,
PAPI-25 bytes/paths/IDs and the closed SDK bootstrap fix are unchanged. PAPI-21
saved-header cwd precedence remains intact. No kernel hydration or required
startup RPC was added. Full logs, commands, source hashes and controls are in
`/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-effective-catalog-qcf0c_9_`.
This remains Episode-reported offline evidence, not independent closure,
live GUI/deployed-daemon, installed-runtime matrix, protocol injection,
cross-platform, release or activation proof. No task write or lifecycle change
occurred.


### Same-file resume and resident ownership correction

The existing replacement event's current-manager directory now refreshes the
attached catalog even when durable ID and transcript path do not change.
Ordinary summary/roster refresh preserves an initial explicit override. Known
resident roots join only by current durable identity and selected canonical
effective catalog, including transcripts outside that catalog. A record in a
previous explicit catalog remains an orphan when no owner is known there.
No daemon wire shape, capability, schema/protocol version, startup fingerprint,
Python worker, managed bootstrap or public SDK surface changed.

The extended eight-row offline table retains saved, explicit and file-less
starts in both metadata orders. It adds actual same-file manager replacement,
unchanged ID/path assertions, attached inventory and rendered dock counts,
rendered resident counts and actual roster follow selection, and independent
prior-catalog selection with genuine orphan classification. Its worker channel
and shell inspection are benign fixtures, not deployed daemon/GUI proof.

All thirteen focused TypeScript files passed 628 cases directly and under each
of sequential shuffle seeds `2811` and `2812`, including the full 36-case modified
file, existing supervisor monitor and kernel-heavy provisioner cases. The
unchanged native worker file passed 12 cases directly. Three disposable-source
controls failed the intended same-file replacement (2), resident ownership (4)
and selected-catalog restriction (2) rows; exact restoration passed all eight
rows after each. The copy used its own locked offline venv; production was never
reverted. No timeout increase, unchanged retry-to-green or shared-venv mutation
was used.

Two development attempts corrected fixtures: a store snapshot field access,
then an empty session intentionally hidden from the roster. They are not
production-control evidence. The first repository check formatted the two
modified TypeScript files and passed. Final `npm run check` passed all required
checks on 933 files without fixes, including test-policy, types, installer,
31 push guards and browser smoke. Full commands, logs, controls and hashes:
`/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-resume-resident-3y2m59y3`.

This is Episode-reported offline macOS arm64 / Node 25.6.0 / Python 3.11.11
evidence, not independent closure, deployed GUI/daemon, installed-runtime matrix,
protocol injection, other-platform, release or activation proof. Routing is not
termination. No task content or lifecycle state changed.


### Incomplete inventory coverage

Optional `persistent_shell_coverage` support at schema revision 40 lets a client
send `list_persistent_shells` with `includeIncomplete: true`. That response adds
an explicit boolean `incomplete` alongside `shells`. Protocol 7 and the startup
fingerprint remain unchanged; no startup or attachment dependency is added.
The command-option compatibility gate requires both the capability and schema.
New clients omit this option on older daemons and retain their complete-only
behavior. New daemons keep complete-only behavior for older clients: if ordinary
unbound records exist, a legacy list fails rather than silently reporting a
partial or empty inventory. Existing output and stop shapes are unchanged.

With the option enabled, an ordinary request missing `creatingCatalog` is not
catalog evidence. It stays hidden, marks coverage incomplete, and cannot be read
or stopped by the browser. Bound foreign members stay excluded. Verified members
retain their counts, output, explicit stop and owner navigation. The roster and
dock mark their counts incomplete; an unknown-only inventory shows an incomplete
notice, not a confirmed empty catalog or zero. Truly complete empty inventories
retain the existing quiet dock state. Malformed request identity/schema/catalog
values, filesystem errors and bridge failures are not converted to incomplete
success. Existing record bytes, paths, IDs, worker authentication and Python
start/recovery are unchanged. No inference, backfill, foreign transcript scan,
registry, kernel hydration or runtime activation is introduced.


Mixed-coverage validation on macOS arm64 / Node 25.6.0 / Python 3.11.11 passed
all 344 cases in the seven modified test files, then all 647 cases in thirteen
focused files directly and under sequential shuffle seeds `2831` and `2832`.
The unchanged native worker file passed 12 cases directly. Existing suites
retain public unbound SDK producers, managed bootstrap, catalog replacement,
selected-action isolation, owner/orphan joins, generation fences and no-kernel
refresh coverage.

New ordinary legacy, public-producer and nested-producer fixtures keep bound
live rows usable alongside withheld requests, exclude a proven foreign record,
and preserve request bytes. Real local workers verify exact selected stop and
peer completion. The existing in-process manager/connection table additionally
checks mixed coverage, rendered resident counts, dock coverage, selected
output/stop routing and actual owner follow; its bridge action markers are not
termination proof. Store and dock cases distinguish mixed/unknown-only,
complete-known and confirmed-empty states. Wire fixtures exercise both
compatibility directions; malformed request cases remain errors.

Two disposable-source controls failed the intended assertions: restoring
whole-inventory failure for missing catalog provenance failed four service
cases, and dropping coverage metadata in the client failed two store cases.
Exact restoration passed all four and two cases respectively. The copy used its
own locked offline runtime environment; production was never reverted. There
were no unexpected test failures or retries. The first repository check passed
and formatted twelve files; final `npm run check` passed 933 files with no fixes,
including test-policy, types, installer, 31 push guards and browser smoke.
Commands, logs, controls and source hashes: `/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-mixed-inventory-n6q9c8xb`.

This is Episode-reported offline evidence, not independent repair closure,
deployed GUI/daemon, installed-runtime matrix, protocol injection, cross-platform,
release or activation proof. No task content or lifecycle state changed.


### Dock totals while inventory is unknown

The shell dock shows inventory status without running, orphan or unverified
numbers while a read is loading, failed or unavailable. This includes missing
capability or catalog access and refreshes of unknown-only coverage. Retained
rows do not establish current totals in those states. A successful complete
response can confirm zero; successful partial responses retain explicitly
incomplete verified counts and their existing rows and actions. Browser status
and empty-state handling are unchanged. This is a presentation-only correction;
service, wire, catalog membership and selected-action checks are unchanged.

The modified agents-view suite passed all 103 cases. Six focused UI, store and
client/protocol compatibility files passed 282 cases directly and at each of
sequential shuffle seeds `2851` and `2852`. Deferred inventory replies gate the
loading checks without sleeps or readiness polling. First unsupported, missing
catalog and failed reads omit numbers. Refresh cases retain initial, unknown-only,
complete-empty, complete-known and partial-known states without advertising
current totals during loading, error or unavailability. Successful partial rows
and actions, known positive counts and complete-empty zeros remain covered.

Restoring the original numeric fallback in a disposable copy failed all nine
targeted cases; exact production-source restoration passed all nine. The
production checkout was never reverted. No unexpected test failures or retries
occurred. The first `npm run check` passed and formatted the test file. Full
commands, outputs, source hashes and control patch: `/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-dock-presentation-gnvcu221`.
This is offline macOS arm64 / Node 25.6.0 fixture evidence, not independent
acceptance, deployed daemon/GUI, installed-runtime matrix, other-platform,
release or activation proof. No task content or lifecycle state changed.


### Shell observations after daemon disconnect

The registered agents-view daemon-close callback invalidates shell inventory
before shutdown or reconnect handling. Browser and dock show unavailable
inventory, not a confirmed empty catalog or current totals. Selected output and
actions are cleared. Pending catalog, inventory, output and stop replies from
the old connection cannot restore these observations. A disconnected refresh
sends no request. Reconnection alone does not make inventory current; a fresh
successful connected inventory read is required. Normal complete and qualified
partial reads retain their existing rows, counts and selected actions.

This changes only agents-view/store presentation and generation guards. No
service, wire, worker, capability, schema, RPC, timer or startup behavior changed.

Eight new cases use the actual registered close callback after complete empty
and positive inventories, through shutdown and deferred reconnect. Fresh
connected reads restore current totals; deferred old catalog, inventory, output
and stop replies cannot do so. The modified full view suite passed 111 cases.
Six focused view/store/status/summary/client/protocol files passed 290 cases
directly and at each of sequential shuffle seeds `2871` and `2872`. Deferred
events gate ordering; no sleeps, readiness polling or larger timeouts were added.

A disposable control removing close-callback invalidation failed all eight
intended cases. Exact source restoration passed all eight (103 other cases
deselected for this filtered control, not conditional CI exclusions). All 1395
tracked source paths matched before mutation; production was never reverted.
The first development run passed 107/111: four new fixtures attempted selected
output before initial inventory was loaded. Preloading inventory corrected the
fixture without changing production selection guards; the next full file passed.
An exact-string edit attempt matched no bytes and made no change. No unchanged
retry-to-green or shared environment mutation was used.

The first `npm run check` passed and formatted the modified test file. The final
check passed 933 files without fixes, including test-policy, types, installer,
31 push-guard cases and browser smoke. Full commands, failures, controls and
source hashes: `/var/folders/4_/twy0wz3s1mq650wnqzn1b8rr0000gq/T/papi-26-disconnect-726733w6`.
No worker or broad historical rerun is claimed. This is offline macOS arm64 /
Node 25.6.0 fixture evidence, not independent acceptance, deployed daemon/GUI,
installed-runtime combinations, protocol injection, other-platform, release or
activation proof. No task content or lifecycle state changed.
