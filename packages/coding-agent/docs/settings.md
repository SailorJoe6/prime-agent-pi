# Settings

Prime Agent uses JSON settings files with project settings overriding global settings.

| Location | Scope |
|----------|-------|
| `~/.prime/agent/settings.json` | Global (all projects) |
| `.prime/agent/settings.json` | Project (current directory) |

Edit directly or use `/settings` for common options.

Project settings files must resolve inside the physical project root. Internal
file and directory symlinks are supported: saves update the internal target and
keep the link. Directory spellings that identify the same physical directory on
the filesystem are treated as equivalent; paths are not blindly lowercased.
Relative link targets follow directory links before interpreting `..`, including
when the intended file does not exist yet. Links outside the project are refused,
including links to missing targets. Project reads and serialized saves are limited to 4 MiB (4,194,304 UTF-8
bytes, inclusive). A refused load or save is reported through settings errors;
it does not replace the target file. Global settings and custom storage backends
are not subject to these project-only limits.

## All Settings

### Model & Thinking

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `defaultProvider` | string | - | Default provider (e.g., `"anthropic"`, `"openai"`) |
| `defaultModel` | string | - | Default model ID |
| `subagentDefaultModel` | string | - | Model selector (`"provider/id"`) used when `rlm.spawn` does not pin a model; unset inherits the parent model |
| `imageModel` | string | none | Model (`"provider/model-id"` or a bare id) that serves turns attaching images when the session model does not accept image input |
| `defaultThinkingLevel` | string | `"medium"` | `"off"`, `"minimal"`, `"low"`, `"medium"`, `"high"`, `"xhigh"`, `"max"` |
| `thinkingBudgets` | object | - | Custom token budgets per thinking level |

`subagentDefaultModel` applies only to spawned subagents whose `rlm.spawn` call omits `model=`. An explicit `model=` per spawn always wins, and an unset setting keeps the inherit-parent behavior. If the configured default is unavailable, unauthenticated, or expired, the spawn fails with that error instead of silently falling back.

When `defaultThinkingLevel` is unset, new sessions start at `"medium"` reasoning, clamped to the levels each model supports.

`imageModel` routes image turns on text-only session or subagent models. When a
turn attaches images and the selected model has no image input, that turn (and
its retries and post-compaction continuations) is served by the configured
image-capable model instead; the session model selection stays unchanged, and
the routed assistant messages record the model that served them. Later
image-free turns return to the session model, where images already in the
transcript appear as "(image omitted: model does not support images)"
placeholders. With no `imageModel` set (default), image turns on a text-only
model fail with an actionable error instead of silently dropping the images:
switch the session model with `/model` or configure `imageModel`. Set
`images.blockImages: true` to drop images everywhere instead of routing or
refusing.

### Autonomous Runs

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `autonomous.maxContinuations` | number or `"unlimited"` | `3` | Continuation budget for autonomous runs |
| `autonomous.maxTurns` | number or `"unlimited"` | `12` | Turn budget for autonomous runs |
| `autonomous.maxTokens` | number or `"unlimited"` | `80000` | Token budget for autonomous runs |
| `autonomous.timeoutMs` | number or `"unlimited"` | `1800000` | Wall-clock budget in milliseconds |

```json
{
  "autonomous": {
    "maxContinuations": "unlimited",
    "maxTokens": 1000000
  }
}
```

These are the persisted defaults for the same limits as the `--autonomous-*` CLI flags and `/autonomous on` budget flags. Set them once so every autonomous run starts with your budget instead of the built-in defaults; explicit flags on a given run still win. Invalid values are ignored per-field, falling back to the built-in defaults.

#### thinkingBudgets

```json
{
  "thinkingBudgets": {
    "minimal": 1024,
    "low": 4096,
    "medium": 10240,
    "high": 32768
  }
}
```

### UI & Display

Conversation output starts at the `chatDetail` level (default `details`). Ctrl+O cycles overview -> details -> all output and saves the choice, so new, resumed, and attached chats open at the level you last picked. The old `hideThinkingBlock` setting no longer controls visibility.

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `theme` | string | detected | Theme name (built-ins: `"prime"`, `"dark"`, `"light"`; or custom). Unset uses `"prime"` on dark terminals and `"light"` on light terminals |
| `quietStartup` | boolean | `false` | Hide startup header |
| `treeFilterMode` | string | `"user-only"` | Default filter for `/tree`: `"default"`, `"no-tools"`, `"user-only"`, `"labeled-only"`, `"all"` |
| `chatDetail` | string | `"details"` | Conversation detail level: `"overview"`, `"details"`, or `"all"`. Ctrl+O updates it |
| `editorPaddingX` | number | `0` | Horizontal padding for input editor (0-3) |
| `autocompleteMaxVisible` | number | `5` | Max visible items in autocomplete dropdown (3-20) |
| `showHardwareCursor` | boolean | `false` | Show terminal cursor |

### Update Checks

Prime Agent Pi checks tagged manifests from [Prime Agent Pi Releases](https://github.com/SailorJoe6/prime-agent-pi/releases). Startup checks only metadata and never install anything. Managed native updates verify the tagged installer and selected archive against the release checksums before replacing the active release.

Stable is the default when `updateChannel` is unset. Use `prime-agent update --preview` or `/update --preview` to opt in to previews, or `--stable` to return to stable. Pi saves the preview preference as `"nightly"` so it still works after a rollback to v0.9.8. An existing `"nightly"` preference selects Pi previews, and `--nightly` remains an alias for `--preview`. Running a preview build does not by itself opt in to future previews.

Set `PI_SKIP_VERSION_CHECK=1` to disable the Prime Agent version update check. Use `--offline` or `PI_OFFLINE=1` to disable startup network operations, including update checks and package update checks.

### Pseudonymous usage analytics

Prime Agent sends pseudonymous, aggregate usage and performance events to Prime Intellect. These events include version and operating-system category, onboarding outcome and duration, execution mode (`interactive`, `print`, `json`, `rpc`, or `acp`), run outcomes, TTFT and latency, prompt and turn counts, token usage, tool success counts, retries, and compactions.

Every event also carries a small platform descriptor, used to decide which prebuilt binaries Prime Agent has to ship:

| Property | Values |
|----------|--------|
| `os_family` | `linux`, `darwin`, `win32`, ... |
| `architecture` | `arm64`, `x64`, ... |
| `install_method` | `bun-binary`, `homebrew`, `npm`, `pnpm`, `yarn`, `bun`, `unknown` |
| `libc` | `glibc`, `musl`, `none` (not Linux), `unknown` |
| `libc_version` | glibc runtime version such as `2.39`, else `unknown` |
| `cpu_baseline` | `avx2`, `no_avx2` (both measured on x86_64), `avx2_assumed` (Intel Macs, inferred), `not_applicable` (not x86_64), `unknown` |
| `os_release` | kernel version such as `6.8.0-45-generic` or `24.6.0` |
| `os_product_version` | macOS product version such as `15.6`; `unknown` elsewhere |

Most of these are coarse platform categories shared by millions of machines. `os_release` is the one exception: it is the raw kernel release string, capped at 64 characters. Stock kernel names such as `6.8.0-45-generic` are shared widely, but custom or self-built kernels can embed organization-, user-, or machine-specific labels in that string, so `os_release` is not guaranteed to be non-identifying. The remaining fields contain no hostname, username, path, serial number, or other hardware identifier.

Prime Agent does not send prompts, responses, thinking, tool arguments or results, command text, filenames, paths, repository information, environment variables, credentials, raw error messages, hostnames, usernames, emails, or hardware identifiers. A random installation ID is stored as `telemetry.json` in the configured agent directory (normally `~/.prime/agent/`).

Telemetry can be disabled globally or for an individual project. Project settings can only further restrict telemetry: they cannot re-enable a global opt-out or suppress the global one-time disclosure.

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `telemetry.enabled` | boolean | `true` | Send pseudonymous aggregate usage and performance events |
| `telemetry.localMirror` | boolean | `false` | Also write enabled telemetry events to a local JSON-lines log (global settings only) |

Disable analytics with any of:

```json
{
  "telemetry": {
    "enabled": false
  }
}
```

```bash
PRIME_AGENT_TELEMETRY=0 prime-agent
DO_NOT_TRACK=1 prime-agent
prime-agent --offline
```

Use `prime-agent telemetry` (or `prime-agent telemetry status`) to see effective telemetry for the current directory. `prime-agent telemetry on` and `prime-agent telemetry off` save only the global `telemetry.enabled` preference and report the effective state separately. They do not start a session, send events, or change the local mirror.

`--offline` (or `PI_OFFLINE`) takes priority, followed by `DO_NOT_TRACK`, then a valid `PRIME_AGENT_TELEMETRY` value, then Pi settings (enabled by default). In the settings fallback, a project opt-out still wins over a saved global `on`. The command does not reconfigure running sessions.

`PRIME_AGENT_TELEMETRY_ENDPOINT` overrides the ingestion endpoint for development and self-hosted deployments.

To inspect the events locally, set `"telemetry": { "localMirror": true }` in your global settings. Unlike upstream v0.10.0, Pi leaves the mirror off until you opt in. Only the JSON boolean `true` enables it; project settings cannot opt in. New telemetry clients pick up changes to this setting. The mirror does not change remote delivery settings. If telemetry is effectively disabled, the mirror does not write even events that were already queued.

The configured agent directory contains `telemetry.jsonl`, with one UTF-8 JSON record per event. Before writing a batch, if the active log is already at least 5 MiB, Pi moves it to `telemetry.jsonl.1`, replacing the previous backup. A batch can take the active file past 5 MiB; rotation happens before the next nonempty batch. Both files are private (`0600` on Unix; agent-directory ACLs elsewhere). Turning the mirror off leaves existing files alone. It does not replay them when turned back on.

### Warnings

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `warnings.anthropicExtraUsage` | boolean | `true` | Show a warning when Anthropic subscription auth may use paid extra usage |

```json
{
  "warnings": {
    "anthropicExtraUsage": false
  }
}
```

### Compaction

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `compaction.enabled` | boolean | `true` | Enable auto-compaction |
| `compaction.thresholdPercent` | number | `95` | Automatic trigger percentage (1–100, fractions allowed); bounded by retention and response headroom |
| `compaction.reserveTokens` | number | `16384` | Tokens reserved for LLM response |
| `compaction.keepRecentTokens` | number | `20000` | Recent tokens to keep (not summarized) |

```json
{
  "compaction": {
    "enabled": true,
    "thresholdPercent": 95,
    "reserveTokens": 16384,
    "keepRecentTokens": 20000
  }
}
```

The effective threshold is the requested percentage of the model window, raised to `keepRecentTokens + 2 * reserveTokens + 1` and capped at `contextWindow - reserveTokens`. The headroom cap wins when the bounds conflict. Invalid percentages are treated as unset; a valid project value overrides global, otherwise the valid global value or `95` applies. See [Compaction](compaction.md#when-it-triggers).

### Harness refinements

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `harnessRefinements` | boolean | `true` | Global-only master switch for refinement generation, application, and context injection |

Use **Harness refinements** in `/settings` or set `"harnessRefinements": false` in `~/.prime/agent/settings.json` to disable refinements. Project settings cannot override this choice. Running sessions, including existing attached-daemon workers, read the persisted global switch at refinement and context gates; no session restart is needed. Disabling it keeps existing harness entries and `autoRefine` preferences intact. Saved harness entries, including memory, skills, and subagent entries, are omitted from the context digest while disabled. Typed refinement notices retained in history are also omitted from newly assembled model requests. This does not erase earlier assistant prose or requests already sent to a provider. Re-enabling it makes the saved entries and preferences available again. Direct harness CRUD and native bundled tools remain available.

### Branch Summary

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `branchSummary.reserveTokens` | number | `16384` | Tokens reserved for branch summarization |
| `branchSummary.skipPrompt` | boolean | `false` | Skip "Summarize branch?" prompt on `/tree` navigation (defaults to no summary) |

### Retry

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `retry.enabled` | boolean | `true` | Enable automatic agent-level retry on transient errors |
| `retry.maxRetries` | number | `3` | Maximum agent-level retry attempts |
| `retry.baseDelayMs` | number | `2000` | Base delay for agent-level exponential backoff (2s, 4s, 8s) |
| `retry.provider.timeoutMs` | number | SDK default | Provider/SDK request timeout in milliseconds |
| `retry.provider.maxRetryDelayMs` | number | `60000` | Max server-requested retry delay before failing (60s) |

When a provider requests a retry delay longer than `retry.provider.maxRetryDelayMs` (e.g. a usage-limit reset hours away), auto-retry stops immediately with an informative error instead of waiting. Set to `0` to disable the cap.

### Wait-for-usage and provider recovery

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `retry.provider.waitForUsage.enabled` | boolean | `true` | Bounded wait-for-recovery loop for quota exhaustion and provider unavailability |
| `retry.provider.waitForUsage.baseDelayMs` | number | `1000` | First ping delay (doubles per ping) |
| `retry.provider.waitForUsage.maxDelayMs` | number | `300000` | Per-ping ceiling (5m) |
| `retry.provider.waitForUsage.maxAttempts` | number | `30` | Abort bound: maximum recovery pings |
| `retry.provider.waitForUsage.maxWaitMs` | number | `900000` | Abort bound: maximum total wait (15m) |
| `retry.provider.waitForUsage.pauseUntilReset` | boolean | `true` | Park quota-blocked sessions until the provider-reported reset instead of dying mid-task |
| `retry.provider.waitForUsage.maxPauseMs` | number | `86400000` | Abort bound: maximum single park (24h; clamped to 7d) |
| `retry.provider.waitForUsage.maxParks` | number | `8` | Abort bound: maximum parks per quota episode |
| `providerBackupModel` | string | none | Backup model ("provider/model-id" or bare id) used while the primary is quota-blocked or unavailable |

The wait loop runs under the `retry.enabled` master switch: with retries
disabled, no waits run either.

When a request fails with quota/subscription exhaustion (429s, usage limits), the
session waits for usage to come back: it pings the provider with exponential
backoff and jitter (1s doubling to a 5m ceiling) and resumes automatically when
the provider recovers. If the provider reports a reset time (Retry-After header
or "Try again in ~90 min" style text), the resume is scheduled exactly then
instead of pinging. Quick retries still run first for transient errors (5xx,
overload, network, and 404 routing blips); the wait loop takes over when they
are exhausted. Every wait shows attempts and the next check countdown in the
status line, and both abort bounds (`maxAttempts`, `maxWaitMs`) are hard stops:
waits never hang. When a reported reset time exceeds `maxWaitMs`, the wait gives
up immediately with an informative error instead of pinging pointlessly — raise
`maxWaitMs` to wait out long subscription windows.

When `pauseUntilReset` is on (the default) and such a reset is reported — e.g.
the ChatGPT-plan "Try again in ~7272 min" 429 — the session does not die
mid-task: it parks. The turn ends cleanly with a "parked until ..." status, the
park/resume transitions are recorded in the session log, and one durable
one-shot scheduled job (visible via `/cron`) wakes the session at the reset
time — or sooner when `maxPauseMs` caps the park. While parked the session
itself makes no model calls. The wake delivers an
in-context marker telling the model the pause happened and to continue the
interrupted task; that turn's single model call probes the quota. If the quota
is back, the task resumes with its context. If not, the session re-parks with
the newly reported reset, bounded by `maxPauseMs` per park and `maxParks` per
quota episode; when the budget is spent, it aborts exactly like the bounded
wait it replaced. Parks apply at the session level (subagents included), only
for quota failures with a provider-reported reset, and only when no backup
model took over; a `maxPauseMs` above 7 days is clamped. Set
`pauseUntilReset: false` to keep the pre-park behavior of failing immediately.

`providerBackupModel` routes failed turns to a user-defined backup model
instead of waiting while the primary is quota-blocked or unavailable. It is
disabled by default and takes precedence over same-model failover when it can
serve the failed turn. When set, the retry status line shows an explicit
"retrying on backup model X" indicator, the switch is recorded in the session
log, and the session returns to the primary model automatically (the next turn
probes the primary again). If the backup reference cannot be resolved to an
available, authenticated model, the normal retry path runs instead.

To allow a turn to retry the **same model ID** through a different provider,
set `retry.failover.providers` in your global settings, for example:

```json
{"retry": {"failover": {"providers": ["alternate-provider/model-id"]}}}
```

Use exact `provider/model-id` references in the order you want them tried.
Only configured, policy-allowed routes for the active model ID are eligible.
A text-only route can serve a text request, but not one that includes images
in the prompt or history. Credentials alone never opt a provider in. A switch happens
after that provider's `retry.maxRetries` budget is spent, with at most eight
retry decisions across the chain, including switches. A 404 that specifically
rejects tool use ends the failover chain; ordinary routing 404s remain retryable.
Quota errors can report a reset in the error text if there is no Retry-After.
Delays above the configured cap do not trigger a switch. The next turn starts on the
original route. If no eligible alternate is listed, the existing retry,
wait and park behavior is unchanged.

```json
{
  "retry": {
    "enabled": true,
    "maxRetries": 3,
    "baseDelayMs": 2000,
    "provider": {
      "timeoutMs": 3600000,
      "maxRetryDelayMs": 60000,
      "waitForUsage": {
        "enabled": true,
        "baseDelayMs": 1000,
        "maxDelayMs": 300000,
        "maxAttempts": 30,
        "maxWaitMs": 900000,
        "pauseUntilReset": true,
        "maxPauseMs": 86400000,
        "maxParks": 8
      }
    }
  },
  "providerBackupModel": "anthropic/claude-opus-4-7"
}
```

### Diagnostics

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `requestTiming` | boolean | `false` | Log per-request provider timing phases to the diagnostic log (see [Development: Request timing](development.md#request-timing)); `PI_REQUEST_TIMING=1` also enables it |

### Message Delivery

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `steeringMode` | string | `"one-at-a-time"` | How steering messages are sent: `"all"` or `"one-at-a-time"` |
| `followUpMode` | string | `"one-at-a-time"` | How follow-up messages are sent: `"all"` or `"one-at-a-time"` |
| `transport` | string | `"auto"` | Preferred transport for providers that support multiple transports: `"sse"`, `"websocket"`, `"websocket-cached"`, or `"auto"` |

### Terminal & Images

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `terminal.showImages` | boolean | `true` | Show image type and dimensions in terminal |
| `terminal.clearOnShrink` | boolean | `false` | Clear empty rows when content shrinks (can cause flicker) |
| `images.autoResize` | boolean | `true` | Resize images to 2000x2000 max |
| `images.blockImages` | boolean | `false` | Block all images from being sent to LLM |

### Shell

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `shellPath` | string | - | Custom shell path (e.g., for Cygwin on Windows) |
| `pythonCellTimeoutMs` | number | `60000` | Built-in AgentSession Python-cell wall-time limit in milliseconds. `0` disables deadlines, including per-call overrides. Positive values are truncated/clamped to 1–2147483647; invalid, negative or non-finite values use the default. Applies on new-session/runtime rebuild, including `/reload`. |
| `shellCommandPrefix` | string | - | Prefix for every bash command (e.g., `"shopt -s expand_aliases"`) |
| `npmCommand` | string[] | - | Command argv used for npm package lookup/install operations (e.g., `["mise", "exec", "node@20", "--", "npm"]`) |

```json
{
  "npmCommand": ["mise", "exec", "node@20", "--", "npm"]
}
```

`npmCommand` is used for all npm package-manager operations, including installs, uninstalls, and dependency installs inside git packages. Use argv-style entries exactly as the process should be launched. When `npmCommand` is configured, git package dependency installs use plain `install` to avoid npm-specific flags in wrappers or alternate package managers.

Normally the package manager's global modules location is queried using `root -g`. As a special case, if the first element of `npmCommand` is `"bun"`, the modules location will instead be queried with `pm bin -g`.

### Daemon

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `idleEvictionMinutes` | number or `"off"` | `90` | Idle threshold in minutes for whole-tree worker eviction and individual idle-child passivation; `"off"` disables both. |

`idleEvictionMinutes` is a global daemon policy and is read only from `~/.prime/agent/settings.json`. Set it to a positive number to configure the idle threshold.

### Sessions

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `sessionDir` | string | - | Directory where session files are stored. Accepts absolute or relative paths, plus `~`. |

```json
{ "sessionDir": ".prime/agent/sessions" }
```

When multiple sources specify a session directory, precedence is `--session-dir`, `PRIME_AGENT_SESSION_DIR`, the legacy `PRIME_AGENT_CODING_AGENT_SESSION_DIR`, then `sessionDir` in `settings.json`.

### Model Cycling

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `enabledModels` | string[] | - | Model patterns for Alt+M cycling (same format as `--models` CLI flag) |

```json
{
  "enabledModels": ["claude-*", "gpt-4o", "gemini-2*"]
}
```

### Daemon Model Admission

Set `allowedModels` in the global `settings.json` in the daemon's agent directory
(`~/.prime/agent/settings.json` by default). The daemon ignores `allowedModels`
in project settings.

```json
{
  "allowedModels": ["openai-codex/*", "anthropic/claude-sonnet-4-6"]
}
```

Use case-insensitive exact names or globs. A pattern can match the full
`provider/model-id` or the bare model ID, including any slashes in that ID.
Ordinary `*` can span slashes. A recursive directory wildcard `**/` matches
zero or more directory segments: `provider/**/model` also matches `provider/model`.
Use brace alternatives such as `provider/{other,**/model}` to allow either
`provider/other` or a `model` at any directory depth.
Whitespace around patterns is trimmed and blank entries are ignored. A missing
file or key, `null`, `[]`, or a list of only blank strings leaves admission unrestricted.

Unlike `enabledModels`, which only controls cycling, `allowedModels` checks the
model selected by the daemon at startup, restore, or a built-in model change.
The daemon reads the current global policy at each built-in selection, so edits
apply without a session restart. Built-in image overrides, RLM child models,
and auxiliary models used for summaries and refinement must also pass the check.
The daemon explains refusals and does not substitute a different model. If the
file cannot be read or parsed, is not a JSON object, or `allowedModels` is neither
`null` nor an array of strings, fix the global settings file and retry. Extension
registration is unchanged.

### Markdown

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `markdown.codeBlockIndent` | string | `"  "` | Indentation for code blocks |

### Resources

These settings define where to load extensions, skills, prompts, and themes from.

Paths in `~/.prime/agent/settings.json` resolve relative to `~/.prime/agent`. Paths in `.prime/agent/settings.json` resolve relative to `.prime/agent`. Absolute paths and `~` are supported.

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `packages` | array | `[]` | npm/git packages to load resources from |
| `extensions` | string[] | `[]` | Local extension file paths or directories |
| `skills` | string[] | `[]` | Local skill file paths or directories |
| `prompts` | string[] | `[]` | Local prompt template paths or directories |
| `themes` | string[] | `[]` | Local theme file paths or directories |
| `enableSkillCommands` | boolean | `true` | Register skills as `/skill:name` commands |
| `enableBuiltinSkills` | boolean | `true` | Load built-in skills shipped with prime-agent |
| `webSearchProvider` | `"serper"` or `"eco"` | `"serper"` | Global provider choice for bundled web search |
| `bundledSkills.websearch` | boolean | automatic | Load the built-in `websearch` skill when the selected provider has a key; `true`/`false` overrides automatic availability |

Arrays support glob patterns and exclusions. Use `!pattern` to exclude. Use `+path` to force-include an exact path and `-path` to force-exclude an exact path.

Use **Web search provider** in `/settings` to opt into You.com Eco. Store its key in `/login` → **MCP Connections** → **You.com Eco (web search)**. For Serper, use the existing **Serper (web search)** entry. A nonblank `YOU_API_KEY` (Eco) or `SERPER_API_KEY` (Serper) overrides the corresponding stored key. Search uses only the selected provider and does not fall back on errors.

When `bundledSkills.websearch` is unset, a fresh session includes the bundled skill only if the selected provider has a key. Set `true` to include it even without a key and get setup guidance when called, or `false` to omit it even with a key. Project settings override the global `bundledSkills.websearch` flag, but the provider choice is global. This gate applies only to the bundled skill, not user or project skills with the same name. Open a fresh session after changing the provider or credential availability. `enableBuiltinSkills: false` and `--no-skills` still disable built-in discovery.

Disable the built-in `websearch` skill while keeping normal skill discovery enabled:

```json
{
  "bundledSkills": {
    "websearch": false
  }
}
```

#### packages

String form loads all resources from a package:

```json
{
  "packages": ["pi-skills", "@org/my-extension"]
}
```

Object form filters which resources to load:

```json
{
  "packages": [
    {
      "source": "pi-skills",
      "skills": ["brave-search", "transcribe"],
      "extensions": []
    }
  ]
}
```

See [packages.md](packages.md) for package management details.

## Example

```json
{
  "defaultProvider": "anthropic",
  "defaultModel": "claude-sonnet-4-20250514",
  "defaultThinkingLevel": "xhigh",
  "theme": "dark",
  "compaction": {
    "enabled": true,
    "thresholdPercent": 95,
    "reserveTokens": 16384,
    "keepRecentTokens": 20000
  },
  "retry": {
    "enabled": true,
    "maxRetries": 3
  },
  "enabledModels": ["claude-*", "gpt-4o"],
  "warnings": {
    "anthropicExtraUsage": true
  },
  "packages": ["pi-skills"]
}
```

## Project Overrides

Project settings (`.prime/agent/settings.json`) override global settings. Nested objects are merged:

```json
// ~/.prime/agent/settings.json (global)
{
  "theme": "dark",
  "compaction": { "enabled": true, "reserveTokens": 16384 }
}

// .prime/agent/settings.json (project)
{
  "compaction": { "reserveTokens": 8192 }
}

// Result
{
  "theme": "dark",
  "compaction": { "enabled": true, "reserveTokens": 8192 }
}
```
