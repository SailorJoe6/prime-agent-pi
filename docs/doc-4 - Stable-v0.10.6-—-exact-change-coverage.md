---
id: doc-4
title: Stable v0.10.6 — exact change coverage
type: other
created_date: '2026-12-07T17:29:00Z'
updated_date: '2026-12-07T17:29:00Z'
---
# Stable v0.10.6 exact change coverage

Canonical index: doc-2. Source `51f4ce239eb087b742ace5b17c0c7548550e8677` compared only with prior stable `033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe`. Release ID 463998274, published 2026-11-30T21:59:53Z; body empty. Pi assessed `e5c4410a5555fec75e1410d86511af48abe0cbdc`.

All 117 release-note lines, 143 adjacent merged commit labels and 111 folded fragments are routed below. This is complete intake-label routing, not exhaustive review of every source file or proof of applicability. The 800-path, 7,309,695-byte adjacent diff was read as research input; SHA-256 `348a25d4d30690c902c715dfd0b2ef32a47b86237c331ecafd0f3c6344574080`. The API's 300-file page was not treated as complete. Fragment source is release parent `59cbf3d0db5ed472310f01e50e97bb2fdf7e5353`.

Each linked new task records its Pi analogue and exact remaining source/fixture question. No test/probe/build ran. Of 75 new records, 20 are feature specifications, 5 source-supported fixes and 50 applicability spikes; the obsolete `machine` dispatcher question was conservatively changed from bug to spike. Older PAPI-18/24/31/76 evidence is preserved, not widened. Existing functioning Pi behavior wins over stale inventory status. Superseded transient sleep/subprocess declines and waiting keepalives are not requirements.

Source: https://github.com/PrimeIntellect-ai/prime-agent/blob/51f4ce239eb087b742ace5b17c0c7548550e8677/CHANGELOG.md
Adjacent diff: https://github.com/PrimeIntellect-ai/prime-agent/compare/033eea1705c5ae953fe7cd7a5e7e7c45317e0dfe...51f4ce239eb087b742ace5b17c0c7548550e8677.diff

## Exact note routing

| Note | Exact tagged CHANGELOG change (short label) | Intake / evidence |
| --- | --- | --- |
| 1 | Made inline code easier to spot in the default terminal theme and preserved Markdown emphasis in your prompts. | PAPI-100 |
| 2 | When the live model catalog is unavailable, DeepSeek V4 Flash 0731 on Prime Inference now offers the low and max reasoning levels its route accepts... | PAPI-102 |
| 3 | The agents view (`prime-agent agents`) can search saved sessions' message text: press Ctrl+G in the search bar to switch between titles and message... | PAPI-103 |
| 4 | Fixed queued steering and follow-up messages (such as `[bash-done]` rows) being lost when a queued delivery raced another run starting. | NO NEW TASK — No new ticket: source-level equivalent at Pi agent.ts. continue() checks activeRun, drains queue, calls runPromptMessages -> runWithLifecycle which claims activeRun synchronously before its first await. JavaScript cannot interleave a competing run between those synchronous steps. No runtime tests performed; this proves the upstream Rust lock-wait race is not present at this exact seam, not universal daemon queue correctness. |
| 5 | Fixed OpenAI-compatible providers streaming the start of a reply before the end of the model's thinking when both arrived in one chunk; thinking no... | PAPI-105 |
| 6 | Fixed a goal status change made during a turn (for example `/goal pause`) sometimes not reaching clients until a later turn: the turn end now alway... | PAPI-107 |
| 7 | Accepting a slash-command argument suggestion (e.g. `/tier de ` → `default`) now replaces the typed argument instead of appending to it (`/tier de ... | PAPI-108 |
| 8 | feat: agent inboxes — machine notices (bash completions, factory milestones, child lifecycle terminals, heartbeat fires) and delivered agent messag... | PAPI-110 |
| 9 | inbox notifications now render in the transcript as their own attributed row (the inbox system's envelope line with the notice text always visible ... | PAPI-112 |
| 10 | The inbox read keeps working with a strict filter: an unknown filter field is now a request error instead of a silently empty filter that drains th... | PAPI-110 |
| 11 | Fixed a collected bash notice stranding a restored unread message's inbox notice after a restart. | PAPI-111 |
| 12 | The prompt highlights `@` file references exactly as `@` completion reads them: an unclosed `@"...` stays highlighted to the end of the line, and a... | PAPI-109 |
| 13 | `@` file references now accept single quotes (`@'my file.txt'`) like double quotes, and on macOS/Linux backslash-escaped spaces (`@my\ file.txt`); ... | PAPI-109 |
| 14 | Fixed Stop pressed right after you send a prompt marking an active goal as failed. | PAPI-107 |
| 15 | Fixed an RLM child losing its final answer when its worker crashed right after the answer: `rlm.list_subagents` and the parent's completion notice ... | PAPI-113 |
| 16 | New `attach_video(*paths)` skill: loads short MP4/WebM clips (up to 7.5 MB each, prime-agent's attachment limit) into context. OpenAI-compatible ch... | PAPI-114 |
| 17 | A `--model` or model selection the catalog cannot match exactly now shows a warning (stderr in print mode, a warning row in the chat) instead of si... | PAPI-115 |
| 18 | A session whose turn crashed or was dropped mid-run no longer stays busy for good (every later message used to fail with "Agent is already processi... | NO NEW TASK — No new ticket for Rust dropped-future mechanism: full Pi agent.ts runWithLifecycle wraps executor in try/catch/finally and finishRun releases slot on synchronous throw/rejection. Dropping a JavaScript Promise does not cancel its execution as dropping a Rust future does. Does not certify hung external work; background/lifecycle tickets cover their explicit separate outcomes. |
| 19 | A heartbeat keeps at most one waiting message in the agent inbox: a newer fire replaces the older one, and a fire that lands after its heartbeat wa... | PAPI-111 |
| 20 | Added syntax highlighting for `bash`, `sh`, `shell`, and `zsh` code blocks in chat Markdown. | PAPI-101 |
| 21 | Agent messages routed to the inbox are no longer refused with "too many pending messages" when the recipient has many unread messages. | PAPI-111 |
| 22 | `prime-agent prompt` now prints the prompt a fresh daemon root session gets: it includes a discovered `APPEND_SYSTEM.md` and the image-input line, ... | PAPI-116 |
| 23 | ACP mode supports the steering extension (`_session/steering`, advertised in the `initialize` `_meta`): a client can add a message to the running p... | PAPI-118 |
| 24 | Pausing agent messages no longer deletes inbox messages, a message to a closing session is refused instead of being silently stranded, and clearing... | PAPI-111 |
| 25 | The system prompt now tells agents in agent-inbox sessions that machine notices wait in the inbox and how to read them, and documents `rlm.inbox.re... | PAPI-111 |
| 26 | The python_repl card now shows each message `rlm.inbox.read()` returned, rendered like the row it replaced. The inbox notice header now reads "Agen... | PAPI-112 |
| 27 | feat: the `/model` picker's name column now grows with the terminal, so long model names show in full on wide terminals; names truncate with an ell... | PAPI-119 |
| 28 | Gemini models over OpenAI-compatible providers no longer merge their reasoning text and encrypted reasoning into one record, so the replayed conver... | PAPI-106 |
| 29 | Fixed a headless run that could hang and never finish on a heavily loaded machine while it waited for a turn to end. | PAPI-120 |
| 30 | Bound explicit `wait_for_idle` slices so abandoned waits release worker permits; omitted budgets still allow long waits. | PAPI-120 |
| 31 | MCP connection guidance now directs users to open `/mcp` and select a service in the connections view. | PAPI-121 |
| 32 | Fixed a failed uninstall of a shadowing Python-skill distribution still recording the selected skill as installed, which left the shadowing package... | PAPI-122 |
| 33 | Fixed blocking child collection so selected child tasks start without waiting for the parent turn to end. | PAPI-113 |
| 34 | The installer's kernel pre-warm (`prime-agent --prime-agent-bootstrap`) now also installs the bundled Python skills, so the first session does not ... | PAPI-123 |
| 35 | Reading a finished `bash()` result from any cell or task while a cell runs now drops its `[bash-done]` notice instead of waking the agent later; a ... | PAPI-131 |
| 36 | Fixed a requested abort sometimes losing to a result that was ready in the same poll, so an aborted turn could settle as a normal reply instead of ... | PAPI-124 |
| 37 | `rlm.spawn(kind="decision")` spawns a Decision API child served by the `decisionModel` setting: a JSON decision request (`seq`, `state`, `questions... | PAPI-125 |
| 38 | Decision API children stay out of the user's way: the agents view renders no row for them and never counts them in its subagent readouts, while the... | PAPI-125 |
| 39 | Inbox arrivals now wake an idle agent once per batch: a successful bash completion waits out a 30 s hold, and a delivered row marks the items it sh... | PAPI-111 |
| 40 | A run of inbox notices in the transcript now shows as one dim counter line; Ctrl+O or a click expands it. | PAPI-112 |
| 41 | Enter after fast typing now runs the slash command you typed. Before, it could run a menu row picked for an earlier part of the text, such as `/set... | PAPI-108 |
| 42 | Fixed a session worker sometimes dropping its daemon connection and reconnecting when its session was created while a daemon broadcast was arriving... | PAPI-126 |
| 43 | Fixed the daemon dropping a client command whose bytes arrived in two reads while a response or session event went out, which left the client waiti... | PAPI-126 |
| 44 | `prime-agent machine <...>` now exits at once with a pointer to the matching `prime-agent factory` command (`machine validate` points at `factory i... | PAPI-127 |
| 45 | Fixed kernel Python environment rebuilds deleting the live environment. A rebuild now builds beside the live environment and swaps it in when compl... | PAPI-128 |
| 46 | A bash() call with an invented keyword argument gets a teaching decline, and an interrupt can no longer tear a protocol frame. | PAPI-129 |
| 47 | The kernel owns its SIGINT mask at startup, so a host-blocked SIGINT no longer silences interrupts. | PAPI-129 |
| 48 | A Codex login now returns only after its callback listener has closed. A retry straight after a cancel could otherwise find the port still held. | PAPI-130 |
| 49 | Fixed `/compact` sent as a prompt ignoring `abort_compaction`: the compaction now stops and commits no summary. | PAPI-124 |
| 50 | A Python skill that failed to load into the kernel (for example after `PRIME_AGENT_KERNEL_PYTHON` points at a Python without the bundled skills) no... | PAPI-123 |
| 51 | Python runtime: the kernel owns its SIGINT mask at startup. | PAPI-129 |
| 52 | An await of a still-running `bash()` command now returns a snapshot that says what to do: the command runs in the background (pid, elapsed running ... | PAPI-131 |
| 53 | A goal continuation held behind live background work (a background `bash()` command or a backgrounded cell) now arms a fallback wake: if the work i... | PAPI-132 |
| 54 | Sleeping and long waits in `python_repl` cells are allowed again: a user message or inbox arrival ends the wait early and the cell auto-backgrounds... | PAPI-133 |
| 55 | A cell that awaits its own `bash()` handle is no longer interrupted by that handle's completion; the await resolves with the result. | PAPI-131 |
| 56 | A child session no longer settles as done while a backgrounded cell still runs: the settle gate and `collect`'s wait hold until the cell's completi... | PAPI-135 |
| 57 | The session prompt names where a backgrounded cell's completion arrives: in the inbox when the agent inbox is on, as a `[cell-done]` notification w... | PAPI-133 |
| 58 | `prime-agent update` and `/update` now restart a running daemon with the update restart instead of shutting it down, so attached windows show the u... | PAPI-137 |
| 59 | A backgrounded `python_repl` cell no longer locks the kernel: a new cell runs while the backgrounded cell waits at an await point, and is refused o... | PAPI-134 |
| 60 | Refinement still runs from depth-2 sessions: the daemon's refinement-child spawn never spends the subagent recursion budget. | PAPI-139 |
| 61 | A refinement reply that lands while its parent turn is running parks and applies at the session's next idle boundary, so the refinement notice neve... | PAPI-139 |
| 62 | The spawned refine child keeps the synchronous refiner's model-pass error surface: an output-limit stop fails the refinement with "the model hit it... | PAPI-139 |
| 63 | An explicit `--api-key` now serves only the provider it was configured for; failover backups and `/model` switches to another provider use that pro... | PAPI-141 |
| 64 | The factory machine loader refuses a prompt, context, rubric, or python module that points outside the machine directory through a symlink, instead... | PAPI-142 |
| 65 | Factory machines can be directories with a `machine.toml` graph, typed inputs and outputs, Markdown prompts, rubrics, and Python states. `prime-age... | PAPI-142 |
| 66 | A child of a directory machine hands back its outputs with `await rlm.factory.emit(...)`. Each value is checked against the declared type before an... | PAPI-143 |
| 67 | A foreach entry retries each instance that omitted a required output, not only the last instance to settle. A resumed entry re-admits every omitted... | PAPI-144 |
| 68 | The factory daemon registry keeps a machine's sessions discoverable across a restart. | PAPI-145 |
| 69 | Persisted factory runs re-arm on their own when the kernel boots, so a restarted kernel collects their children without anyone needing to make a fa... | PAPI-145 |
| 70 | Fixed factory budgets around pauses: the run budget no longer counts the time a run sits paused waiting for the owner, and a state budget now measu... | PAPI-146 |
| 71 | Factory runs survive kernel restarts: the run registry persists to the session artifact dir with a journal for in-flight admissions and rehydrates ... | PAPI-145 |
| 72 | A failed factory registry snapshot leaves a trace across a kernel restart: the first failure writes a durable per-run marker, the next boot surface... | PAPI-145 |
| 73 | Fixed terminal factory runs leaving no durable record: each terminal run now writes a tombstone to a bounded retirement ledger, and a post-restart ... | PAPI-145 |
| 74 | Factory output repair waits for confirmed idle task activity, marks missing activity observations UNVERIFIED, and keeps child ownership until retir... | PAPI-144 |
| 75 | A machine state child in a `--print --no-session` run can now hand back its outputs with `rlm.factory.emit`. | PAPI-143 |
| 76 | A machine run no longer waits silently when a finished state's child leaves background work running: the parent is told when the hold starts and wh... | PAPI-147 |
| 77 | The agents view moves message search from Ctrl+F to Ctrl+G. Ctrl+F now opens the machines page for the selected session. | PAPI-103 |
| 78 | The factory page is now the machines page. It lists every machine: bundled, personal, and machine directories. Under each machine, it nests every s... | PAPI-148 |
| 79 | A peer can now message a session driven by `prime-agent -r <id> -p` while its turn runs: print mode runs through the daemon when one is running, an... | PAPI-149 |
| 80 | Session cost totals now come from one supervisor-owned usage ledger, so the title, the agents view, and /context show the same total, and it never ... | PAPI-150 |
| 81 | Attached windows now get the update notice before the daemon stops their sessions, so an update no longer prints "Daemon connection lost; reconnect... | PAPI-137 |
| 82 | Fixed `/share` using one fixed temp file for every session, so two sessions sharing at the same time could delete or upload each other's export. Ea... | PAPI-151 |
| 83 | Fixed `/export` and `/share` sometimes leaving out the session's tools section and system prompt when another request touched the session at the sa... | PAPI-151 |
| 84 | Fixed OAuth login callbacks crashing when a query parameter has a `%` followed by a non-ASCII character. | PAPI-152 |
| 85 | The heartbeat row under a python_repl card that read the inbox no longer brings an extra blank line above it. | PAPI-112 |
| 86 | A submitted prompt is saved to the transcript only once the session admits it: a prompt template is recorded expanded, as the model received it, an... | PAPI-153 |
| 87 | Fixed `abort_compaction` (Esc on the compaction loader) sometimes not cancelling an automatic, overflow-recovery or requested compaction when sent ... | PAPI-124 |
| 88 | One Escape or Ctrl+C on an idle session now stops a backgrounded `python_repl` cell, like the press that stops a foreground cell; a worker whose da... | PAPI-136 |
| 89 | Fixed windows started with telemetry disabled (for example `DO_NOT_TRACK=1`) failing to reattach with "Cannot attach to this active agent while tel... | PAPI-138 |
| 90 | Fixed heartbeat countdowns: the activity dock and the `/heartbeats` view no longer stick at `1s` after a heartbeat fires, and the open `/heartbeats... | PAPI-154 |
| 91 | A backgrounded `python_repl` cell that runs blocking code no longer leaves the session stuck: the `KernelBusy` refusal names the cell that holds th... | PAPI-134 |
| 92 | `prime-agent factory convert` keeps a transition whose `when` is null as an unguarded edge, and refuses a machine with two joins into one state ins... | PAPI-142 |
| 93 | Opening a machine on the machines page no longer resumes interrupted factory runs, and a node's template files no longer time out while the session... | PAPI-148 |
| 94 | Factory specs are checked by one validator in Rust: a factory harness write, a run start, `prime-agent factory import`, and the machine library lis... | PAPI-166 |
| 95 | Fixed the machines page and node view: a node opened before its run is listed now loads its files once the run appears, a machine drill-in that fin... | PAPI-148 |
| 96 | Backgrounded cell completions and factory run milestones now render like a background shell completion: one summary line (`✓ Background cell finish... | PAPI-112 |
| 97 | Print mode (`-p`) through a running daemon now exits 1 with the reason when a `/refine` fails, like print mode without a daemon. | PAPI-139 |
| 98 | Fixed a refinement whose child died without replying never reporting a failure; it now fails visibly and frees the refinement slot at once. | PAPI-139 |
| 99 | Added `--mode a2a`: Prime Agent serves the Agent2Agent (A2A) 1.0 JSON-RPC binding on `127.0.0.1:7800` with a public agent card, SSE streaming, a re... | PAPI-155 |
| 100 | Added `--a2a-clients <file>` for `--mode a2a`: several named A2A clients, each with its own token, and each sees only its own tasks and contexts. A... | PAPI-155 |
| 101 | Main builds again: the refine-crash test reads the tuple return that the rollback fix introduced. | NO NEW TASK — No product ticket: upstream test-only compile fix reads changed tuple return; no user capability to port. Its evidence links can support PAPI-139 work. |
| 102 | Refinement children now run a full agent turn with the normal tools, so they can look things up (the session's full history, its harness stores, fi... | PAPI-139 |
| 103 | Fixed rate limits and other errors that a provider streams inside a successful response (Prime Inference, OpenRouter) ending the turn empty without... | PAPI-156 |
| 104 | The model picker and model cycling always list all available models. The scoped-models feature is gone: the `--models` flag, the `enabledModels` se... | PAPI-157 |
| 105 | Switching a session's model now rebuilds the system prompt for the new model, so the image-input line and per-model prompt additions match the mode... | PAPI-117 |
| 106 | Clicking an edit summary line (`╰─ <path> +N -M`) of a python cell card opens that card's diff rows, and clicking again closes them, without expand... | PAPI-158 |
| 107 | The SSE decoder holds a chunk-final carriage return until the next chunk completes or rules out a CRLF, so a split line ending no longer dispatches... | PAPI-159 |
| 108 | The updater refuses an insecure URL: the release manifest, the installer script and the archive must be https, or plain http only to a loopback host. | PAPI-160 |
| 109 | The `transport` setting now reaches every request of a daemon session: it persisted before, but nothing carried it to the agent, so switching to SS... | PAPI-161 |
| 110 | `images.blockImages` now blocks image prompts at admission, not just image-model routing: with it set, no image reaches any provider, including a s... | PAPI-162 |
| 111 | Reacquiring `get_harness_state()` now refreshes a cached store when its state file changed, so the host `/refine` write is visible; `/refine` also ... | PAPI-140 |
| 112 | `prime-agent shutdown --force` no longer reports a worker record whose pid was reused by another process as a failed stop: the stale worker's socke... | PAPI-163 |
| 113 | `prime-agent update` via the install script also refuses HTTPS-to-HTTP redirects, an insecure update URL fails with that reason instead of a silent... | PAPI-160 |
| 114 | Choosing websocket-cached as the transport keeps the cached connection instead of falling back to plain websocket. | PAPI-161 |
| 115 | `images.blockImages` now also refuses Decision API requests that carry images, and turning it on in a project's `.prime/agent/settings.json` blocks... | PAPI-162 |
| 116 | `rlm.spawn` works again from a client-owned session with no session file (the ACP `--no-session` mode the hosted harness launches): the spawn-ledge... | PAPI-164 |
| 117 | Claude Sonnet 5.5 turns thinking off with `between_tools` instead of `disabled`, which Anthropic rejects with a 400; compaction on that model no lo... | PAPI-165 |

## Adjacent merged commits


- `719177969a7d341d4b3ec2872aa8398247ef62b7` Improve terminal Markdown styling (#4096)
  - PAPI-100
- `4c66e777534c76a0aa9ef0752f15d95bf641e260` chore(deps): refresh Cargo.lock and runtime uv.lock (#4068)
  - PAPI-174
- `839841a9ad0f444a8c8c89a0aa2f2add5888c9b1` fix: correct the DeepSeek V4 Flash 0731 fallback catalog entry (#4057)
  - PAPI-102
- `44da33d6965d6a171001256b97b7265274756087` agents view: Ctrl+F searches saved sessions' message text (#3867)
  - PAPI-103
- `cc372f2936f7714222d2e05c8ed5325201509c34` pa-agent: claim the run slot before draining queued messages (#4035)
  - NO NEW TASK: No new ticket: source-level equivalent at Pi agent.ts. continue() checks activeRun, drains queue, calls runPromptMessages -> runWithLifecycle which claims activeRun synchronously before its first await. JavaScript cannot interleave a competing run between those synchronous steps. No runtime tests performed; this proves the upstream Rust lock-wait race is not present at this exact seam, not universal daemon queue correctness.
- `32ace2b0b637883613d0b31ac30bce30dc63dd02` handle reasoning before content within one completions chunk (#4060)
  - PAPI-105
- `f02758e3c3c0a85fcc00fdb38d502b75133bad5e` daemon: the turn end always publishes the goal change (#4076)
  - PAPI-107
- `3d37212d4d7114cdc8d7616af3737bccbe4270e4` test: the goal pause test waits for its queued continuation (#4077)
  - PAPI-107
- `b5d653f755e0554c5e4fdab533db121db5e818b9` fix(tui): accepting a slash-command argument suggestion replaces the typed argument (#4066)
  - PAPI-108
- `4de2c1aafa64a0853612e833298325add195a181` refactor(kernel): one owner task for provisioner boot, stop, kill and dispose (#4005)
  - PAPI-167
- `1e9c540bdbc66691885d492fcae81d93fff8fa45` ci: unwrap the release PR body paragraphs (#4093)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `24d22d0e6a79548ff88ddf03b3224adaf5036b51` test(pa-cli): remove the installer update e2e sandbox dirs on drop (#4072)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `0ffe40c9e6028d2c6d579734497051898dbdea47` deps: fancy-regex 0.20, toml 1, base64 0.23 (#4069)
  - PAPI-104
- `e7fd2039ac336322e45723003a7da041ec0bcf82` agent inboxes: machine notices accumulate in a durable per-session inbox (#3863)
  - PAPI-110
- `8bb419631f361946162c7f05fc3d53627cc56068` agent inbox: auto-read-on-collection (bash.consumed drains its pushed message) (#3902)
  - PAPI-111
- `c04ef570f82eb03cbc04bbca868da2453cb5e45e` agent inbox: a journal write failure names its memory-only degradation in the notice (#3903)
  - PAPI-110
- `a10c3e2a5e7a1f078fb1cfa53bf7868fa9522eb0` feat: the notification classes route to the inbox (#4052)
  - PAPI-111
- `1c827205f75a8dc3936f54101a4212b3d8457430` fix(inbox): strict read filters, an envelope-aware read handler, and recovered-wake reconciliation (#4098)
  - PAPI-110
- `659bda79e3ab7a46218aef10654a7d73ba56122d` feat(tui): @'...' quoting, closing-quote rule, quote-style keep/switch, unix backslash escapes for @ paths (#3980)
  - PAPI-109
- `6679f881da7e4f70a35ee32fbef9979eac0a2285` daemon: an abort before the provider stream keeps the goal active (#4073)
  - PAPI-107
- `94435a3d4f726c3c913d42ed5ee3eba30e82688e` fix(daemon): keep an RLM child's answer when its worker dies before the settle capture (#4074)
  - PAPI-113
- `2eebeb4f9b6de0aeb9bf109e82b5a3b6f4272773` deps: tokio-tungstenite 0.30, getrandom 0.4, and the RustCrypto 0.11 stack (rsa 0.10) (#4070)
  - NO NEW TASK: Cargo crypto/websocket/random dependency/API adaptation; exact Rust crates absent in Pi TypeScript/Python core. No new portable user behavior claimed; Node crypto already supplies Codex randomness. Do not mechanically copy Rust dependencies.
- `ec6c673719aa27b0f75db648c730da28006e806c` deps: reqwest 0.13 on one shared ring TLS configuration (#4071)
  - NO NEW TASK: reqwest/rustls migration uses explicitly unchanged trust set and ALPN contract; internal ring configuration change, not a new user TLS capability to port. Any actual transport behavior remains under PAPI-161/PAPI-160.
- `262660387317bd13adb09673c29f80d278cc96f1` attach_video: load videos into context (OpenAI video_url) (#3932)
  - PAPI-114
- `69323277a471a171fa7942d493b6dd3502d83b35` docs: unwrap hard-wrapped Markdown prose (#4131)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `63c8c0d794ec6a72de83ffad65c86eca5e559cd2` models: surface the model-resolution warning instead of dropping it (#4136)
  - PAPI-115
- `be86884dd43c3fbee011dd6f8d1f5d346d278309` Remove the daemon parked-seat turn admission; a lost run frees its slot (#4124)
  - NO NEW TASK: No new ticket for Rust dropped-future mechanism: full Pi agent.ts runWithLifecycle wraps executor in try/catch/finally and finishRun releases slot on synchronous throw/rejection. Dropping a JavaScript Promise does not cancel its execution as dropping a Rust future does. Does not certify hung external work; background/lifecycle tickets cover their explicit separate outcomes.
- `52962f4b70aff75028896f9e5625b19c492b7362` fix(inbox): one waiting heartbeat fire per job, admitted against the live job (#4120)
  - PAPI-111
- `d0717f66a798ca78c5c96aadbd9c81bde8dfc7f3` Highlight bash fences in chat markdown (#4097)
  - PAPI-101
- `b8b5c66b07d4896b238bcdf9a6a15817f06ae816` refactor(tui): one Overlay enum owns the frame (#3997)
  - PAPI-173
- `4d583657d93d1e2d8f5ef8193de057cc4284e7dd` test(daemon): wait for the restarted child to go idle before the wake oracle (#4135)
  - PAPI-113
- `c0d837731d2d15d979831dc149b39124c1d66929` fix(inbox): agent messages routed to the inbox are never refused for inbox size (#4122)
  - PAPI-111
- `9c9ff37589aaca26f724e59b21a132547c0bd95a` prompts: build the system prompt from the session's settings and resources; `prompt` dump matches a real session (#4132)
  - PAPI-116
- `bede0c0ed06a54e25f4afb8a28b40a4bcf308520` acp: serve the session steering extension (#4118)
  - PAPI-118
- `c479055a7bf46132b56faa0c2224de8a1fd068f3` fix(inbox): pause keeps inbox mail, clear takes only the unannounced batch, a closing session refuses delivery (#4125)
  - PAPI-111
- `d9136242d0a09edf0a41b17d2495f807efd0ed85` feat(inbox): describe the agent inbox in the prompt, skills, and notices (#4121)
  - PAPI-111
- `783acb5d72a9b23f97fa4a793a67d421b3ec402d` feat(inbox): show what rlm.inbox.read returned in the python_repl card (#4123)
  - PAPI-112
- `bb21eae7bdefda90d695297c405ec85a266672ce` fix(deps): bump url to 2.5.9 for RUSTSEC-2026-0592 (#4158)
  - NO NEW TASK: url crate-only nested blob origin recursion advisory RUSTSEC-2026-0592; this exact Rust dependency/API absent from Pi core. No justification for mechanical Rust lock update.
- `30c75abb8796afc8f3843bf32b7bd5ed1f17448d` test(tui): pin that an @ completion quotes any whitespace in a file name (#3977)
  - PAPI-109
- `67902758843f11ca8970747f54e30110c3bec90a` feat(tui): grow the /model picker name column with the terminal (#4176)
  - PAPI-119
- `b278a3b2a3873bcf0f059a0edb0ec22612c2d254` fix(pa-ai): key streamed reasoning_details by (type, index) (#4156)
  - PAPI-106
- `f09c6538e8aaec34a8883466c98a9ac3dc6f4cef` fix(tui): park the headless loop's closed plan-input arm (#4178)
  - PAPI-120
- `f4d6df49cc9eb6d349ddd8d904252764451efcd1` fix: bound explicit wait_for_idle slices (#4115)
  - PAPI-120
- `523e47817918249c2d85d1d5391560d01fd37e40` fix(mcp): name the command that exists in the MCP skill, the OAuth errors, and the changelog (#4128)
  - PAPI-121
- `a28a821a6da10d49b96005118157fa17bc4044b1` fix: retry a failed shadowing uninstall on the next session (#4095)
  - PAPI-122
- `a0184b5e5b7ede53880a6590afd17f897ef69be4` fix(daemon): release a held child prompt when the child retires (#4139)
  - PAPI-113
- `e7173a70a7685bf4ea1d5216f8755686a8b43b47` ci: keep crate-narrowed tests when a PR also changes docs/, and balance the shards by measured time (#4126)
  - PAPI-123
- `727a6e795080b7911e87772e8e6f523b8ca1de26` feat(inbox): a notice lifecycle so a read command leaves no notice (#4160)
  - PAPI-111, PAPI-123, PAPI-131
- `fda67368b183f284fdf3a2813c27e7f6d354be04` fix: a requested abort wins over a result ready in the same poll (#4102)
  - PAPI-124
- `0557b152bb1337cf662699d00a93520ae5d87edf` [feature] Decision API minimal core: rlm.spawn kind=decision (#3738)
  - PAPI-125
- `0d155791f8e0867118cf3921bc175ce6dd7ffd9b` feat(inbox): wake only for what matters, and fold the rest (#4162)
  - PAPI-111
- `798d97032a3ec6d70142cc75c0420cb2b260f194` feat(inbox): one counter line and a silent-notice prompt rule (#4163)
  - PAPI-112
- `5131d4d1d5b96a1810ea8ab2c56a6fc4a0026253` test(PAPI-151): hold the stub gist upload until the loader frame is captured (#4212)
  - PAPI-151
- `075e5961b1396de1d1bcfbe79924a5149c631be4` fix(tui): Enter on a stale slash menu submits the typed text (#4209)
  - PAPI-108
- `2df9d2b55e243b89ed53dc589c4dda06f5bb8e5e` fix(daemon): a half-received broadcast line survives the registration watch's signal arm (#4207)
  - PAPI-126
- `10ea0d799e9e0585ba96695347c115bf016d3890` test(inbox): address the notice rows by class, not by arrival order (#4208)
  - PAPI-112
- `84ca9d018c3da5b64ca3be937f1efe13cc47c41c` fix(daemon): a half-received client command survives a cancelled read (#4202)
  - PAPI-126
- `444169f5a5ccc12557745038b35625ddef0d54cd` fix(cli): prime-agent machine ... fails fast instead of starting an agent turn (#4194)
  - PAPI-127
- `df2ad582ab48e0b3ca02296740aa4f90e2759a0d` test(perf): drop prose-matching and duplicate tests (#4174)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `7a0c81d703abd15738a020b262e98946a8e9ec85` test(telemetry): drop prose-matching and duplicate tests (#4173)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `6bfaf9b96e012637f9166b113a009f597b55ec47` test(types): drop prose-matching and duplicate tests (#4175)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `627ca6c4fb9155fad1a25fbe59fd754d048bc00c` fix(kernel): rebuild the venv beside the live one and never delete it (#4191)
  - PAPI-128
- `3085b841d45c3d5cf2ac4cdfb543b12cfa812e5d` async L1: reject long sleeps and direct process calls before a cell runs (#4113)
  - PAPI-133
- `c08d903512929878a516595df5d76c2a47336ac3` async L2: stop long cells at the time limit and explain bad bash() arguments (#4107)
  - PAPI-129
- `31bd73967d97552a9c13cb6e46bb6b0b061f0dfe` async L3: let the kernel receive SIGINT and send one notice after a 60-second busy turn (#4108)
  - PAPI-129
- `969c946031ad35bb5ef65fe5508d342d036a051f` build: skip the empty doctest unit in every crate (#4169)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `26e79b2fc068ac562ec68cd89dfdb6a49b1b8bb9` fix(ai): the Codex login returns only after its callback listener closed (#4210)
  - PAPI-130
- `1c126216ea30255748e186f75fa0369f05f634e5` fix: abort_compaction cancels a /compact prompt (#4218)
  - PAPI-124
- `82ab7832fc5ce6618c9aa444b2d7690f8b2e0cc8` test(agent): drop duplicate and restating tests (#4203)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `cf91e5d2df35770a34ff9bcbea8a2f169bc759d2` async L4: show waiting updates for background commands (#4109)
  - PAPI-131
- `2a2f53d1d45ec85eac74e045769e09d961e8e33f` fix(kernel): raise the import error when an unavailable skill is used (#4188)
  - PAPI-123
- `edded79ed7c409d8d78f86931f52b6842e39afd0` test(models): drop prose-matching and duplicate tests (#4204)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `2bc4cc61f9b3025d25ae3d0f4b2df504e6824393` async L5: fix child status tokens across processes, add tests and the changelog (#4110)
  - PAPI-168
- `14c9b69306120c0d1fdc08c61856c8065aef9a89` async R1: every degraded await bash() carries the end-the-turn directive (#4161)
  - PAPI-131
- `6e54ea97d9fad19c7acfd9c4db951c1ad848b0b4` test(ai): drop prose-matching and duplicate tests (#4205)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `db181426f7605542331a4725aff54ac57d90e330` async R2: goal gates wait behind live and orphaned background shells (#4164)
  - PAPI-132
- `b0c4359df973051d72ea03dca7c9dd7391900333` async R3: sleep re-allowed; steers background running cells; remove the public-only decline, span guard, and turn-held notice (#4165)
  - PAPI-133
- `ea103f36f4724728a2686d1210933665cc6f1d4e` async R4: ACP prompts steer, child settle counts background work, an awaited handle keeps its result (dev #17, #20) (#4166)
  - PAPI-131, PAPI-135
- `c95d65c41c1d67a40e9555766c070bf029d65351` async R6: remove the [waiting] keepalive (#4167)
  - PAPI-131
- `32b18d64b1bbf4e457d2e65fa008f9c4db7c683f` async R7: the runtime suite passes when the runner ignores SIGINT (#4168)
  - PAPI-129
- `fcea6c0a3b8c70ed29864175d560284bc59d3fe2` async R8: the cell-wait line names where a backgrounded cell's completion arrives (#4183)
  - PAPI-133
- `19194ccb8af27495292f460fd10b3a16ef2a72f9` test(tui): hold WaitIdle while a picked-up queued message is preparing (#4222)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `be11f2e809700764f587d8f153b3a71db1d91505` fix(update): restart a running daemon with the update restart on installer updates (#4223)
  - PAPI-137
- `fd1e6a08edcce82f3f0b1492b153c552ea146feb` test(cli): open the threshold run before it settles in the program-status route (#4221)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `e44e9ae9dff2f6c410e84edb4a7dce2dea610d54` feat(kernel): run a new cell beside a backgrounded cell that awaits (#4217)
  - PAPI-134
- `c83ae783a4c3baf575c9220457652f9c4fe6e00e` refine: run refinement as a spawned refine child (#3831)
  - PAPI-139
- `6e4b69da29d8518f8acde86becd9c70910e7a296` fix(auth): an explicit --api-key serves only its own provider, and a 401 on it hints at a stored subscription (#4157)
  - PAPI-141
- `aa94b4eb40c3045e04a27f7208de9b00518d51d5` feat(factory): a machine can be a directory, compiled once (#4142)
  - PAPI-142
- `7d4058ba240d2c847a5e158a918e2f8027bf7531` feat(factory): typed outputs and inputs for machine directory states (#4143)
  - PAPI-143
- `23dab0e5e2d8abefcad31c8caafeb0c3bfe9f192` feat(daemon): the factory run registry and overview, ported from dev (#4153)
  - PAPI-145, PAPI-172
- `388dcb5abf947bdcb5f286b0dc2cc3a0129090a0` feat(factory): dev kernel executor and durable runs, ported (#4154)
  - PAPI-144, PAPI-145, PAPI-146, PAPI-171
- `9d35949739812c409c430b44dd9098d1833acf67` fix(factory): a --no-session print child can emit its outputs (#4192)
  - PAPI-143
- `f87e5dcc7610cc42fe37625c545e71a22b45d802` fix(factory): announce the background-job hold after a settled emit (#4193)
  - PAPI-147
- `223af1e430d472a51f01b762b1ae77d015c04f92` feat(tui): pa-tui baseline sync 1/3 - session views, chrome and key bindings from dev (#4184)
  - PAPI-148, PAPI-170, PAPI-171, PAPI-172
- `2e5d856ea23d76ec570bed43c515578baa42e9a4` feat(tui): pa-tui baseline sync 3/3 - headless tests from dev (#4186)
  - PAPI-148, PAPI-169, PAPI-171, PAPI-172
- `45ca05cfbd30d299bef193464ffabbca771c0fbb` feat(tui): pa-tui baseline sync 2/3 + 3/3 - tool cards, markdown, headless tests (#4185, #4186)
  - PAPI-148, PAPI-169, PAPI-171, PAPI-172
- `48246141c6a7d8e9855d0a555024cc9895eb8129` feat(tui): the machines library page and node view on the pa-tui baseline (#4179, #4196)
  - PAPI-148
- `cc23528cb3b6ef6443fa5a6b564fb1750440f088` test(pa-daemon): retry the inbox e2e supervisor connect (#4241)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `76216b27412dc5c5846b44804501b31ddb3f82a8` fix(print): run print mode through the daemon client when a daemon is running (#4206)
  - PAPI-149
- `4bf10f811c6872a57c028513aaefda31386abe7e` fix(ci): lifecycle checks follow the machines page (#4260)
  - PAPI-148
- `88b0ba4139f4c7dc266b8f156914c015e869673f` make session cost totals supervisor-owned and monotonic (#4061)
  - PAPI-150
- `f0b1e1b9e0cb673ba73318312af8b46863937126` fix(update): announce the update restart before the workers stop (#4225)
  - PAPI-137
- `49ac362d3c0e59a3b5a93a8975b43e053f5fdd8c` fix(tui): give each /share export its own temp folder (#4227)
  - PAPI-151
- `832ace90fdfbbdf3748e2d810750e174c0e0d376` fix(daemon): the session export waits for the session lock instead of skipping (#4228)
  - PAPI-151
- `67d0ea69b8e96ca1fa7a2bb7c34ad91fedcf8064` fix(ai): OAuth callbacks no longer panic on a % before a multi-byte character (#4229)
  - PAPI-152
- `8a148f47752619f19dfd01c8fab8bc2ac6967dd4` fix(inbox): clearing agent messages deletes every waiting inbox agent message again (#4198)
  - PAPI-111
- `5928c809c4d6a13fd8e6664e573ef05f3fe18573` fix(tui): the heartbeat row under a python_repl card drops its extra leading blank (#4201)
  - PAPI-112
- `3ad050593b2f72f33a4ee2194425b16029b27457` persist user rows only after the session admits the prompt (#4042)
  - PAPI-153
- `337232f308f288a3bed5089163bda02d07c81729` test: wait until the daemon socket accepts a connection, in one shared helper (#4230)
  - NO NEW PRODUCT TASK: test/CI/docs-only change. Preserve Pi native validation policy; do not mechanically port Rust tests or revive superseded behavior.
- `324fb57f9928392c4d58e99897cdd76c4be106c2` fix(daemon): set the compaction abort slot before compaction_start goes out (#4231)
  - PAPI-124
- `4fb2e91f7437cd891cb2bb1544970310a3dafc90` fix: one press stops a backgrounded cell, and a lost supervisor stops it (#4248)
  - PAPI-136
- `32f83edb103fdc57d8fa90d623c95144c6a5156d` fix(daemon): wake a session with the attaching client's telemetry opt-out (#4252)
  - PAPI-138
- `ea04357d445fd9b3ef30818e4a90f0c0bb88fee4` fix: heartbeat countdowns refresh after each fire (#4294)
  - PAPI-154
- `bbcaa2d796884773b008811f5758188d065205c6` fix: name the cell holding the kernel in KernelBusy and stop it with python_repl stop_cell (#4293)
  - PAPI-134
- `460b76fb807e4e69548baca01b0c5a99f6a9bf00` fix(factory): convert keeps null guards and refuses a second join to one target (#4269)
  - PAPI-142
- `8f74871ac5393402da3ad386e4f8ba84eca1f14e` fix(factory): library reads do not re-arm runs and get the long-running bound (#4259)
  - PAPI-148
- `10b857711739a6c5b0aded70d931506f98f730fb` feat(factory): one factory spec validator, in Rust, reached from harness writes (#4292)
  - PAPI-166
- `82c758142ec6aaac9b8aaf639b73fa5d1c40fa2f` fix(tui): machines page and node view state fixes (#4258)
  - PAPI-148
- `2c00fd5e2e3bcf362c284a628efa3aefafe7edff` fix(tui): render backgrounded cell completions and factory milestones as the shell completion row (#4261)
  - PAPI-112
- `4b347d96dccc774dbf99dfe8373afe9d461a2c4c` fix(print): a failed /refine fails a daemon-backed print run (#4271)
  - PAPI-139
- `98dfc81a451f8c33796ceeaceaebe27ee5f187c7` refine: a refine child that dies without replying fails the refinement (#4247)
  - PAPI-139
- `47e35144369ece8a28d0d61fd009604e39859311` a2a: serve the A2A 1.0 protocol as --mode a2a (lean) (#4251)
  - PAPI-155
- `1ad75661b42ec0500cdcce1b01512bc9038455ed` a2a: per-client tokens with owned tasks and contexts; honor acceptedOutputModes (#4296)
  - PAPI-155
- `79f3dc6fb0bde5533380977812905f6667cd3911` fix(daemon): read the rollback tuple in the refine-crash test (#4304)
  - PAPI-139
- `5105499637f588d34fa60d7a3730ef13ed8b9a68` fix(ci): wait for the machine list before navigating in the factory navigation check (#4301)
  - PAPI-148
- `503f0bf14b41b1e5c4634de254450b004d544d91` refine: run the refine child as a full agent turn with the normal tools (#4250)
  - PAPI-139
- `546aacfa3ed50e89bea6bd535909b74f2eb2d189` fix(pa-ai): treat an error chunk in a streamed response as a provider error (#4300)
  - PAPI-156
- `064b1f6d70cda234fb7487cc21c5ed83f1e1f2cd` Remove scoped models (#4316)
  - PAPI-157
- `c3ec7e48044f897a454e32ffd5162d5ffe76527d` fix(pa-core): rebuild the system prompt when the session model changes (#4317)
  - PAPI-117
- `f0b1850746d2176ea150972c3ca2bbef51f7031c` feat(pa-tui): click a python card's edit summary to toggle its diff rows (#4318)
  - PAPI-158
- `dadffb7842bd93287a3a31b12784bf10b60d77b4` fix(pa-ai): a CRLF split across HTTP chunks is one line ending, not two (#4314)
  - PAPI-159
- `a4689cfa31c7164152d323f24eb5cc6181d4b9ab` fix(update): refuse an insecure update URL (#4320)
  - PAPI-160
- `8482a8f33a275ee224a2ae00cfaef5bbe64678dd` fix(daemon): carry the transport setting onto every request that did not pin one (#4321)
  - PAPI-161
- `ad320fef670dfa477f822176fc8a658c88c11843` fix(images): blockImages gates image prompts at admission (#4319)
  - PAPI-162
- `553954e685d83df2bbb4a81075b7bd6e87302bcd` fix(refine): refresh cached harness state and parse control chars in replies (#4322)
  - PAPI-140
- `50dd6995ba97bc43a41f18b745f84026aadfdc17` fix(cli): prune tracked workers whose pid was reused (#4272)
  - PAPI-163
- `9c12556e8804acf405330ec9025d3d8b44d4d868` test(pa-ai): cover the held CR at SSE end of stream (#4329)
  - PAPI-159
- `9d8d01025a16b90b1cfa0e2cfc4b22229685e51f` fix(update): refuse https-to-http redirects in the installer and report a refused update URL (#4330)
  - PAPI-160
- `00aff3c01ba1766effff7ecc2e259baa362f6818` fix(daemon): keep websocket-cached when the transport is set (#4331)
  - PAPI-161
- `d485fb56fe2d0ad942ac7b8a4999512ad818c5c2` fix(images): one blockImages rule, refuse decision images, honest prompt line (#4332)
  - PAPI-162
- `bbad02bd456fade9f579e8d97eef4b19257428cb` fix(daemon): rlm.spawn works from a client-owned parent with no session file (#4326)
  - PAPI-164
- `59cbf3d0db5ed472310f01e50e97bb2fdf7e5353` fix(pa-ai): Sonnet 5.5 turns thinking off with between_tools, not disabled (#4327)
  - PAPI-165
- `51f4ce239eb087b742ace5b17c0c7548550e8677` release: v0.10.6 (#4338)
  - NO NEW TASK: Release commit folds fragments/version; parity cannot be claimed by copying version. No standalone implementation task.



## Folded fragment routing


- [`.changes/a2a-clients.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/a2a-clients.md) → PAPI-155
- [`.changes/a2a-lean.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/a2a-lean.md) → PAPI-155
- [`.changes/abort-broadcast-bias-20261118.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/abort-broadcast-bias-20261118.md) → PAPI-124
- [`.changes/agent-inbox-async-sleep.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/agent-inbox-async-sleep.md) → PAPI-133
- [`.changes/agent-inbox.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/agent-inbox.md) → PAPI-110
- [`.changes/agent-queue-claim-first.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/agent-queue-claim-first.md) → NO NEW TASK — No new ticket: source-level equivalent at Pi agent.ts. continue() checks activeRun, drains queue, calls runPromptMessages -> runWithLifecycle which claims activeRun synchronously before its first await. JavaScript cannot interleave a competing run between those synchronous steps. No runtime tests performed; this proves the upstream Rust lock-wait race is not present at this exact seam, not universal daemon queue correctness.
- [`.changes/async-bg-cell-stop.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/async-bg-cell-stop.md) → PAPI-136
- [`.changes/async-cell-wait-line.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/async-cell-wait-line.md) → PAPI-133
- [`.changes/async-feedback-directive.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/async-feedback-directive.md) → PAPI-131
- [`.changes/async-l2.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/async-l2.md) → PAPI-129
- [`.changes/async-l3.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/async-l3.md) → PAPI-129
- [`.changes/at-path-token-unify.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/at-path-token-unify.md) → PAPI-109
- [`.changes/at-quoted-paths.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/at-quoted-paths.md) → PAPI-109
- [`.changes/block-images-followups.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/block-images-followups.md) → PAPI-162
- [`.changes/ci-build-once-and-narrowing.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/ci-build-once-and-narrowing.md) → PAPI-123
- [`.changes/codex-login-callback-shutdown.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/codex-login-callback-shutdown.md) → PAPI-130
- [`.changes/compaction-abort-slot.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/compaction-abort-slot.md) → PAPI-124
- [`.changes/decision-api-spawn-kind.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/decision-api-spawn-kind.md) → PAPI-125
- [`.changes/export-tools-lock.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/export-tools-lock.md) → PAPI-151
- [`.changes/factory-boot-rearm.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/factory-boot-rearm.md) → PAPI-145
- [`.changes/factory-budget-active-time.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/factory-budget-active-time.md) → PAPI-146
- [`.changes/factory-emit-durability.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/factory-emit-durability.md) → PAPI-145
- [`.changes/factory-loader-symlink.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/factory-loader-symlink.md) → PAPI-142
- [`.changes/factory-persist-marker.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/factory-persist-marker.md) → PAPI-145
- [`.changes/factory-run-tombstones.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/factory-run-tombstones.md) → PAPI-145
- [`.changes/factory-v2-emit.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/factory-v2-emit.md) → PAPI-143, PAPI-144
- [`.changes/factory-v2-machine-dir.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/factory-v2-machine-dir.md) → PAPI-142
- [`.changes/feat-concurrent-backgrounded-cells.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/feat-concurrent-backgrounded-cells.md) → PAPI-134
- [`.changes/feat-refine-subagent.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/feat-refine-subagent.md) → PAPI-139
- [`.changes/fix-auth-reload-on-401-20261122.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-auth-reload-on-401-20261122.md) → PAPI-141
- [`.changes/fix-awaited-handle-wake-20261119.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-awaited-handle-wake-20261119.md) → PAPI-131, PAPI-135
- [`.changes/fix-collect-held-prompts-20261120.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-collect-held-prompts-20261120.md) → PAPI-113
- [`.changes/fix-daemon-client-partial-command.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-daemon-client-partial-command.md) → PAPI-126
- [`.changes/fix-dsv4f0731-fallback-catalog.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-dsv4f0731-fallback-catalog.md) → PAPI-102
- [`.changes/fix-factory-task-quiescence-20261117.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-factory-task-quiescence-20261117.md) → PAPI-144
- [`.changes/fix-gemini-reasoning-details-key.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-gemini-reasoning-details-key.md) → PAPI-106
- [`.changes/fix-headless-lost-wakeup.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-headless-lost-wakeup.md) → PAPI-120
- [`.changes/fix-prompt-compact-abort.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-prompt-compact-abort.md) → PAPI-124
- [`.changes/fix-registration-watch-partial-line.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-registration-watch-partial-line.md) → PAPI-126
- [`.changes/fix-remove-parked-seat.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-remove-parked-seat.md) → NO NEW TASK — No new ticket for Rust dropped-future mechanism: full Pi agent.ts runWithLifecycle wraps executor in try/catch/finally and finishRun releases slot on synchronous throw/rejection. Dropping a JavaScript Promise does not cancel its execution as dropping a Rust future does. Does not certify hung external work; background/lifecycle tickets cover their explicit separate outcomes.
- [`.changes/fix-t0016-print-via-daemon.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-t0016-print-via-daemon.md) → PAPI-149
- [`.changes/fix-t0121-bounded-task-work-hold.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-t0121-bounded-task-work-hold.md) → PAPI-147
- [`.changes/fix-t0133-no-session-emit.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-t0133-no-session-emit.md) → PAPI-143
- [`.changes/fix-t0134-machine-command.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/fix-t0134-machine-command.md) → PAPI-127
- [`.changes/goal-continuation-skip.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/goal-continuation-skip.md) → PAPI-132
- [`.changes/harness-refresh-and-refine-control-chars.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/harness-refresh-and-refine-control-chars.md) → PAPI-140
- [`.changes/heartbeat-timers.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/heartbeat-timers.md) → PAPI-154
- [`.changes/images-block-enforced.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/images-block-enforced.md) → PAPI-162
- [`.changes/inbox-agentmsg-semantics.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/inbox-agentmsg-semantics.md) → PAPI-111
- [`.changes/inbox-agentmsg-uncapped.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/inbox-agentmsg-uncapped.md) → PAPI-111
- [`.changes/inbox-heartbeat-card-spacing.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/inbox-heartbeat-card-spacing.md) → PAPI-112
- [`.changes/inbox-notice-lifecycle.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/inbox-notice-lifecycle.md) → PAPI-131
- [`.changes/inbox-notice-router.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/inbox-notice-router.md) → PAPI-111
- [`.changes/inbox-notice-row.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/inbox-notice-row.md) → PAPI-112
- [`.changes/inbox-notice-ui-prompt.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/inbox-notice-ui-prompt.md) → PAPI-112
- [`.changes/inbox-port-fixes.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/inbox-port-fixes.md) → PAPI-110, PAPI-111
- [`.changes/inbox-tui-cards.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/inbox-tui-cards.md) → PAPI-112
- [`.changes/kernel-venv-combine-20261123.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/kernel-venv-combine-20261123.md) → PAPI-128
- [`.changes/library-reads-no-rearm.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/library-reads-no-rearm.md) → PAPI-148
- [`.changes/machines-a1-daemon-registry.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/machines-a1-daemon-registry.md) → PAPI-145
- [`.changes/machines-library-view.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/machines-library-view.md) → PAPI-148
- [`.changes/machines-page-state-fixes.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/machines-page-state-fixes.md) → PAPI-148
- [`.changes/machines-u0a-tui-views.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/machines-u0a-tui-views.md) → PAPI-103
- [`.changes/mcp-login-guidance-20261120.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/mcp-login-guidance-20261120.md) → PAPI-121
- [`.changes/md-bash-highlight.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/md-bash-highlight.md) → PAPI-101
- [`.changes/models-picker-name-width.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/models-picker-name-width.md) → PAPI-119
- [`.changes/oauth-percent-decode.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/oauth-percent-decode.md) → PAPI-152
- [`.changes/prompt-on-model-switch.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/prompt-on-model-switch.md) → PAPI-117
- [`.changes/reasoning-before-content.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/reasoning-before-content.md) → PAPI-105
- [`.changes/remove-scoped-models.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/remove-scoped-models.md) → PAPI-157
- [`.changes/rsi-async-stack.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/rsi-async-stack.md) → PAPI-129
- [`.changes/sebastian-acp-session-steering.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-acp-session-steering.md) → PAPI-118
- [`.changes/sebastian-cell-done-row.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-cell-done-row.md) → PAPI-112
- [`.changes/sebastian-cost-ledger.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-cost-ledger.md) → PAPI-150
- [`.changes/sebastian-factory-convert-guards.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-factory-convert-guards.md) → PAPI-142
- [`.changes/sebastian-factory-validator-rust.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-factory-validator-rust.md) → PAPI-166
- [`.changes/sebastian-goal-status-error-race.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-goal-status-error-race.md) → PAPI-107
- [`.changes/sebastian-goal-update-terminal-check.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-goal-update-terminal-check.md) → PAPI-107
- [`.changes/sebastian-inbox-heartbeat-fires.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-inbox-heartbeat-fires.md) → PAPI-111
- [`.changes/sebastian-print-refine-exit.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-print-refine-exit.md) → PAPI-139
- [`.changes/sebastian-prompt-builder-facts.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-prompt-builder-facts.md) → PAPI-116
- [`.changes/sebastian-refine-child-crash.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-refine-child-crash.md) → PAPI-139
- [`.changes/sebastian-refine-child-tools.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-refine-child-tools.md) → PAPI-139
- [`.changes/sebastian-stop-cell.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-stop-cell.md) → PAPI-134
- [`.changes/sebastian-surface-model-resolution-warning.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-surface-model-resolution-warning.md) → PAPI-115
- [`.changes/sebastian-user-row-after-admission.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sebastian-user-row-after-admission.md) → PAPI-153
- [`.changes/session-content-search.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/session-content-search.md) → PAPI-103
- [`.changes/share-temp-file.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/share-temp-file.md) → PAPI-151
- [`.changes/shutdown-force-stale-worker-20261125.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/shutdown-force-stale-worker-20261125.md) → PAPI-163
- [`.changes/shutdown-restore-telemetry.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/shutdown-restore-telemetry.md) → PAPI-138
- [`.changes/skill-import-error-guard.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/skill-import-error-guard.md) → PAPI-123
- [`.changes/slash-arg-apply.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/slash-arg-apply.md) → PAPI-108
- [`.changes/slash-stale-selection.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/slash-stale-selection.md) → PAPI-108
- [`.changes/snimu-diff-click.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/snimu-diff-click.md) → PAPI-158
- [`.changes/snimu-inbox-prompts.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/snimu-inbox-prompts.md) → PAPI-111
- [`.changes/sonnet-55-thinking-off.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sonnet-55-thinking-off.md) → PAPI-165
- [`.changes/spawn-no-session-file.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/spawn-no-session-file.md) → PAPI-164
- [`.changes/spawn-replacement-answer-capture.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/spawn-replacement-answer-capture.md) → PAPI-113
- [`.changes/sse-crlf-chunk-boundary.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/sse-crlf-chunk-boundary.md) → PAPI-159
- [`.changes/stream-chunk-error.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/stream-chunk-error.md) → PAPI-156
- [`.changes/style-terminal-markdown.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/style-terminal-markdown.md) → PAPI-100
- [`.changes/transport-reaches-requests.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/transport-reaches-requests.md) → PAPI-161
- [`.changes/transport-websocket-cached.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/transport-websocket-cached.md) → PAPI-161
- [`.changes/unbreak-main-refine-tuple.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/unbreak-main-refine-tuple.md) → NO NEW TASK — No product ticket: upstream test-only compile fix reads changed tuple return; no user capability to port. Its evidence links can support PAPI-139 work.
- [`.changes/update-https-followups.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/update-https-followups.md) → PAPI-160
- [`.changes/update-notice-first.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/update-notice-first.md) → PAPI-137
- [`.changes/PAPI-137.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/PAPI-137.md) → PAPI-137
- [`.changes/update-url-https.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/update-url-https.md) → PAPI-160
- [`.changes/venv-uninstall-fallthrough-20261118.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/venv-uninstall-fallthrough-20261118.md) → PAPI-122
- [`.changes/video-input.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/video-input.md) → PAPI-114
- [`.changes/wait-for-idle-permit-bound-2026-11-18.md`](https://github.com/PrimeIntellect-ai/prime-agent/blob/59cbf3d0db5ed472310f01e50e97bb2fdf7e5353/.changes/wait-for-idle-permit-bound-2026-11-18.md) → PAPI-120



## First-release cautions and source-only exclusions


The #4184/#4186 stack repeats directory/emit/runtime changes in cumulative commit messages. They are not separate first-stable milestones. New concrete unchangelogged outcomes are in PAPI-171, PAPI-172, PAPI-169, PAPI-170, PAPI-167, PAPI-168, PAPI-173 and PAPI-174, plus descriptions under narrower directory/typed/durable/UI proposals. Reapplied earlier-stable fixes (#4031 onboarding, #3888 suspend following, #3988 reconnect, #4050 update copy, #4036 roster width, #4040 OSC8 sanitization, #4002 Ctrl+C accounting, #4003 reconnect-state refactor, #3989 factory paste) are retained protections, not relabeled as first shipped .6. #4069 regex bounds and #4096 styling really first enter this adjacent boundary and are mapped.

Dependency-only Rust upgrades have no mechanical Pi work: reqwest 0.13 shared ring configuration explicitly retains trust roots; RustCrypto/rand/tungstenite adapters target absent Rust APIs; url advisory targets Rust Url::origin recursion. The Python lock refresh is not excluded: exact package/version changes are scoped in PAPI-174. No dependency update or advisory scan ran.



## Editorial adaptations during native intake

- PAPI-173 does not redate the v0.10.4 hidden-editor paste fix as v0.10.6. PAPI-210 owns that earlier unknown; PAPI-173 concerns later settings/async/modal ownership outcomes only.
- PAPI-142/PAPI-166 require consistent validation and no session-kernel startup just to list definitions, not Rust or a prohibition on lightweight Python.
- PAPI-128 preserves the live interpreter and recovery outcomes; no exact directory-swap implementation is mandated.
- PAPI-157 preserves `--models`, `enabledModels` and public picker/extensions pending Joe's explicit decision about any unavoidable conflict. No removal/N/A decision was made.
