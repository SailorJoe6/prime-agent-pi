# Pi-only product fixes

This is the central ledger of verified product fixes maintained downstream in
Prime Agent Pi. It separates Pi-only fixes from released-upstream parity work.
See the [product contract](product-contract.md) and
[release engineering](pi-release-engineering.md). Published tags and assets stay
immutable; this ledger does not rename historical releases or claim qualification.

## Revision counter and release history

The first three public version components name the released upstream parity
milestone. The fourth component is the carried Pi revision counter, not a fixed
suffix. The published prior identity is **`0.10.2.5`**, encoded internally as
`0.10.2+pi.5`. PAPI-316 proposes **`0.10.2.6`** / **`0.10.2+pi.6`** for the
accepted-main candidate; it is not qualified or published. Workspace npm versions
remain `0.9.8`. The proposed counter carries forward 5; it does not reset or
retrospectively recount the historical inventory.

- The accepted baseline counter is **3**, as published in
  [`pi-v0.10.0.3`](https://github.com/SailorJoe6/prime-agent-pi/releases/tag/pi-v0.10.0.3).
  That number alone does not establish three independently verified fix entries.
- The two additional PAPI-80 product repair categories below advance the carried counter **3 → 5**.
  Those specific additional repairs were **new in published `0.10.1`** and are **carried forward in the
  `0.10.2.5` source**, not newly added a second time. No individual ordering of
  those categories into revision 4 versus 5 is asserted.
- [`pi-v0.10.1`](https://github.com/SailorJoe6/prime-agent-pi/releases/tag/pi-v0.10.1)
  omitted the carried fourth component. Its actual tag, source
  `e64c50608e3e5c51d23cfc40c5acab46071e4147`, and assets remain unchanged.
  The corrected future identity is not a retrospective retag.
- Test-fixture, CI-placement and qualification-environment repairs are not
  automatically additional Pi-only product-fix increments.

The entries below are a minimum useful verified inventory, **not a claim that the
historical inventory or baseline-counter mapping is complete**. Carry-forward
means the behavior is retained in the release source; use the actual
[Releases](https://github.com/SailorJoe6/prime-agent-pi/releases) and each release's
qualification evidence to determine published and tested status.

## Verified product fixes

The bounded provenance review reconciled **198 commits** from
`7d442aafa985f9342134fac16c2ef41f03fb45c1` through
`e64c50608e3e5c51d23cfc40c5acab46071e4147` by task/change group. It inspected
production deltas, native task references and the
[upstream feature inventory](upstream-feature-inventory.md). Local means a locally
identified or authored repair, not exhaustive proof that no analogous upstream
defect ever existed. Historical backfill does not renumber Joe's accepted counter;
a discovered commit or ledger group is not an independently assigned revision ID.

The historical behaviors below were retained and qualified in published
`0.10.2.5`, source
[`8c05c7f93ec2fbee207ab069ba97eff64b726ebb`](https://github.com/SailorJoe6/prime-agent-pi/commit/8c05c7f93ec2fbee207ab069ba97eff64b726ebb),
with CI run [48230124250](https://github.com/SailorJoe6/prime-agent-pi/actions/runs/48230124250).
Those immutable receipts do not qualify the PAPI-316 candidate's new bytes.
The older ledger's pre-publication "pending" wording is not its current status.

## PAPI-316 candidate provenance and limits

The frozen accepted source is
[`47eb52aa3229c37cf2559e9c05d15662df478fe1`](https://github.com/SailorJoe6/prime-agent-pi/commit/47eb52aa3229c37cf2559e9c05d15662df478fe1),
not a recreation of the public release checkout. Reconcile only the necessary
semantic carries from `3d44c7d32d142efc39134cc469f132907be44cd4`,
`ef760567dda25fe4926447d8e0584ad26aa358ff`,
`e64c50608e3e5c51d23cfc40c5acab46071e4147`,
`9085945b6a14aacef8af138e8c1020f85a8abd75` and
`8c05c7f93ec2fbee207ab069ba97eff64b726ebb`. Preserve their authorship and
provenance rather than treating merge commits or fixture changes as new fixes.

Canonical main subsequently accepted PAPI-317 at
[`976fe8c569a001ad87d6d524364a3345471fc927`](https://github.com/SailorJoe6/prime-agent-pi/commit/976fe8c569a001ad87d6d524364a3345471fc927).
Its queued-row correlation repair, optional capability and schema-45 maps must
survive ordinary integration. The frozen-base candidate has not yet integrated
that change. Its additive pending-next-turn field targets schema 46, retaining
protocol 7 and the startup fingerprint; combined compatibility tests remain
required. These are source states, not reserved schema numbers or qualification.

The `0.10.2.6` identity is proposed only. Source checks do not establish targeted
regression, native process, eight-target CI, CLI/TTY continuity or Python-kernel
qualification. No candidate publication, installation, activation or main merge
follows from this ledger. The accepted `0.10.2` parity milestone remains unchanged;
newer accepted-main features do not establish `0.10.3` or `0.10.8` parity.

### Historical fix inventory (published revision 5)

### `saved-session-cwd` — restore the saved project directory

On daemon restart, restore a saved session in its recorded project directory
instead of the supervisor's startup directory. Preserve explicit caller overrides
and the saved project's `AGENTS.md` instructions and `.agents/skills` commands.
The OS worker-launch directory and worker-facing session directory are distinct;
the supervisor must not persist its own legacy directory as the saved session's.

- **Original source:** [`39688f7427bedddd80893338709afc9a2d8b0702`](https://github.com/SailorJoe6/prime-agent-pi/commit/39688f7427bedddd80893338709afc9a2d8b0702).
- **First published:** [`cwd-fix-v0.9.6-r1`](https://github.com/SailorJoe6/prime-agent-pi/releases/tag/cwd-fix-v0.9.6-r1).
- **Ports:** [`c094b9eea32173d7c4dd0c0a444a332ebac8f5d8`](https://github.com/SailorJoe6/prime-agent-pi/commit/c094b9eea32173d7c4dd0c0a444a332ebac8f5d8)
  in `cwd-fix-v0.9.7-r1`, and
  [`a1faacd53ac4473a75de1d434afaf50945c2f647`](https://github.com/SailorJoe6/prime-agent-pi/commit/a1faacd53ac4473a75de1d434afaf50945c2f647)
  in `cwd-fix-v0.9.8-r1`. These are ports of **one fix**, not three fixes.
- **Evidence:** original source patch and regression tests in
  `agent-session-config.test.ts`, `daemon-supervisor-monitor.test.ts` and
  `daemon-supervisor-process.test.ts`; the legacy release records preserve their
  actual positive and unpatched negative-control results.
- **Current status:** retained and qualified in published `0.10.2.5`. Its exact
  slot in the accepted baseline counter 3 remains unverified; PAPI-316 retention
  and qualification are separate from that published evidence.

### `source-launcher-symlinks` — launch through symlinks

Source launches work through absolute or relative symlinks, including a
`prime-agent` command found on `PATH`. The launcher resolves its script's real
path before locating the checkout instead of treating the symlink directory as
that checkout.

- **Introducing source:** [984583321c445a40db1e2ecd6b2c1b740466e7db](https://github.com/SailorJoe6/prime-agent-pi/commit/984583321c445a40db1e2ecd6b2c1b740466e7db).
- **First published:** `pi-v0.10.0.3`; retained through `pi-v0.10.1` and the
  published, qualified `0.10.2.5`; PAPI-316 candidate qualification is separate.
- **Evidence:** [launcher](../prime-agent.sh),
  [change fragment](../packages/coding-agent/.changes/source-launcher-symlink.md),
  and [direct/absolute/relative-chain regression coverage](../packages/coding-agent/test/source-launcher.test.ts).
- **Origin limit:** local launcher-defect repair established by the bounded
  source/task record; upstream-equivalent absence was not exhaustively audited.

### `rlm-finalization-settlement` — settle after a child cleanup error

RLM quiescence no longer hangs when terminal child finalization throws. Resolve
the run's settlement in `finally` and log unexpected cleanup failures, rather
than leaving waiters blocked by that failure.

- **Introducing source:** [a3eadae403320eaa13e91ec2295bd58ad005e32d](https://github.com/SailorJoe6/prime-agent-pi/commit/a3eadae403320eaa13e91ec2295bd58ad005e32d).
- **First published:** `pi-v0.10.0.3`; retained through `pi-v0.10.1` and the
  published, qualified `0.10.2.5`; PAPI-316 candidate qualification is separate.
- **Evidence:** non-deletion finalization in
  [agent-session.ts](../packages/coding-agent/src/core/agent-session.ts) and
  PAPI-2's source-identified TypeScript path.
- **Origin and causation limits:** local settlement hardening, not an upstream
  Rust patch port. Adjacent upstream reports do not prove the same defect, and
  the cause of the historical October 27–28 wedge remains unproven.

### `deferred-factory-boot` — retain deferred Python startup

Installing the factory API no longer breaks deferred Python kernel startup.
Keep `asyncio` behind type-checking and deferred event creation instead of
constructing an `asyncio.Event` while importing the runtime package.

- **Introducing source:** [d33d0444e5889310ce6119f0073adee593af265e](https://github.com/SailorJoe6/prime-agent-pi/commit/d33d0444e5889310ce6119f0073adee593af265e).
- **First published:** `pi-v0.10.0.3`; retained through `pi-v0.10.1` and the
  published, qualified `0.10.2.5`; PAPI-316 candidate qualification is separate.
- **Evidence:** [factory.py](../prime-agent-runtime/src/rlm/factory.py) and
  PAPI-68's diagnosis of the eager import introduced while adapting PAPI-13's
  factory API to retained Pi boot deferral.
- **Classification:** the upstream factory feature itself is not a Pi-only
  fix. Daemon-reservation and HarnessState fixture repairs in the same source
  commit are not additional product fixes.

### `semantic-request-ownership` — keep side questions and child requests separate

Do not record side-question work in the main session's semantic request history.
Do not attach a parent's request ID to a child's requests. Apply serving-model
prompt transformation inside the semantic wrapper so compaction and request
records describe the request actually served, rather than a different outer
prompt representation.

- **Earlier related repair:** [`b375361bd13dbe749662abc8f3f2cb383f070c4b`](https://github.com/SailorJoe6/prime-agent-pi/commit/b375361bd13dbe749662abc8f3f2cb383f070c4b),
  first published in `pi-v0.10.0.3`, moved failover context observation inside
  the semantic wrapper so later wrappers could unwrap the real inner stream.
- **Additional PAPI-80 repair:** [`3d44c7d32d142efc39134cc469f132907be44cd4`](https://github.com/SailorJoe6/prime-agent-pi/commit/3d44c7d32d142efc39134cc469f132907be44cd4)
  moved serving-model prompt transformation inside that wrapper. This specific
  additional repair was first published in `pi-v0.10.1`, source
  `e64c50608e3e5c51d23cfc40c5acab46071e4147`; the whole repair family did not
  first appear in `0.10.1`.
- **Evidence:** [original changelog fragment](https://github.com/SailorJoe6/prime-agent-pi/blob/3d44c7d32d142efc39134cc469f132907be44cd4/packages/coding-agent/.changes/papi-80-semantic-request-ownership.md),
  [session behavior](../packages/coding-agent/src/core/agent-session.ts),
  [semantic wrapper](../packages/coding-agent/src/core/semantic-edges.ts), and
  [session records](../packages/coding-agent/src/core/session-manager.ts).
- **Current status:** retained and qualified in published `0.10.2.5`. The
  PAPI-316 semantic carry is not yet qualified. The additional PAPI-80 repair is one of the two categories
  in the directed counter change 3 → 5, not a new `0.10.2.5` fix.

### `daemon-client-pending-context` — preserve queued context without reviving abandoned roots

When leaving and reopening an otherwise empty session, preserve pending
next-turn context and registered cron or heartbeat work. Returning from a fresh,
untouched, unscoped empty root must not resurrect its abandoned row. Preserve
prior navigation, named or saved sessions, scoped sessions, local drafts and
legitimate return anchors instead of treating all empty sessions as disposable.

- **Introduced by PAPI-80:** [`3d44c7d32d142efc39134cc469f132907be44cd4`](https://github.com/SailorJoe6/prime-agent-pi/commit/3d44c7d32d142efc39134cc469f132907be44cd4).
- **First published:** `pi-v0.10.1`, source
  `e64c50608e3e5c51d23cfc40c5acab46071e4147`.
- **Evidence:** [original changelog fragment](https://github.com/SailorJoe6/prime-agent-pi/blob/3d44c7d32d142efc39134cc469f132907be44cd4/packages/coding-agent/.changes/papi-80-semantic-request-ownership.md),
  [daemon connection](../packages/coding-agent/src/modes/agent-connection/daemon-agent-connection.ts),
  [supervisor](../packages/coding-agent/src/modes/daemon/daemon-supervisor.ts),
  [agents view](../packages/coding-agent/src/modes/agents-view/agents-view-mode.ts),
  [interactive mode](../packages/coding-agent/src/modes/interactive/interactive-mode.ts),
  and the [native daemon/client regression suite](../packages/coding-agent/test/suite/regressions/4685-daemon-client-modes.test.ts).
- **Current status:** retained and qualified in published `0.10.2.5`. The
  PAPI-316 semantic carry is not yet qualified. This is the other product category in
  the directed counter change 3 → 5, not newly added again.

## Newly accepted-main repair (not yet integrated or qualified in this candidate)

### `compaction-transcript-row-correlation` — render queued prompts once

PAPI-317 reconciles a manual-compaction transcript refresh with queued user-start
frames by their actual session/event cursor, without deduplicating equal text or
persisting presentation metadata into public messages. Local rendering retains
object identity; optional remote metadata degrades to legacy context reads.

- **Source:** `976fe8c569a001ad87d6d524364a3345471fc927`, independently reviewed
  and accepted on canonical main, with process-local fixture and negative-control
  evidence. This is not a claim about a qualified release or its ongoing CI.
- **Evidence:** that exact source's `interactive-mode-status.test.ts`,
  `agent-connection-daemon.test.ts`, `daemon-mode.test.ts` and
  `daemon-protocol.test.ts` cover local/decoded rows, serving-worker capability
  gating and legacy fallback.
- **Candidate status:** integration and combined regression proof remain pending.
  This inventory records the product behavior without assigning it an invented
  historical revision slot or treating its individual tests as separate fixes.

## Pi distribution and release repairs

These four groups are local distribution/runtime or release-infrastructure
repairs, not additional upstream-parity fixes or newly added agent features.
All first appear in the supplied published history at `pi-v0.10.0.3`, are retained
through `pi-v0.10.1` and published, qualified `0.10.2.5`. Their PAPI-316 retention
and qualification remain separate. Historical backfill does not assign new revision slots.

### `pi-version-identity-and-encoding`

Source and packaged `--version` and update checks use the public Pi identity.
Archives and install/update/rollback validation use its matching npm-valid
encoding. Legacy Node package staging clears copied Pi identity instead of
misidentifying the staged package. Sources: [`aecda18720c481e448c2b37ac6fa673af238787b`](https://github.com/SailorJoe6/prime-agent-pi/commit/aecda18720c481e448c2b37ac6fa673af238787b), [`7bc6f29f691cda22c32e283d707b2e22df641795`](https://github.com/SailorJoe6/prime-agent-pi/commit/7bc6f29f691cda22c32e283d707b2e22df641795) and [`169f689b6e147b66cd84ddc911907d4c29b3ccf3`](https://github.com/SailorJoe6/prime-agent-pi/commit/169f689b6e147b66cd84ddc911907d4c29b3ccf3).

### `pi-update-compatibility-and-repair`

Preview preference remains readable after rollback to legacy Pi. Same-tag repair
recognizes missing Pi metadata instead of accepting a damaged installed target.
Source: [`a8b6aa3338f1863121aafd9ef895e0e8b737c419`](https://github.com/SailorJoe6/prime-agent-pi/commit/a8b6aa3338f1863121aafd9ef895e0e8b737c419). The broader tagged-update capability is a feature, not another
fix entry.

### `pi-discovery-asset-digests`

Release discovery rejects installer or archive SHA-256 values that conflict with
the tagged manifest when GitHub supplies digests. Source: [`bd8bf6337eedf41c629157ddf84dc906ba0b13a4`](https://github.com/SailorJoe6/prime-agent-pi/commit/bd8bf6337eedf41c629157ddf84dc906ba0b13a4), developed
within PAPI-61. This is a Pi release-discovery validation repair, not upstream
parity work.

### `publication-parity-identity`

The release decision rejects mismatched or duplicate upstream parity identities
in stable notes and evidence. Source: [`dd59f93b8d4d60ba248fe3eb46421d53517d05b9`](https://github.com/SailorJoe6/prime-agent-pi/commit/dd59f93b8d4d60ba248fe3eb46421d53517d05b9). This is release-infrastructure
correctness, not an end-user agent fix.

## Upstream parity and unresolved historical classification

The seven selected corrections listed in the published `0.10.0.3` notes are
explicitly **upstream v0.10.0 corrections**. Do not turn their seven release-note
bullets into seven Pi-only fixes. The accepted `0.10.2` parity source is
`05dde4284efe809ce6f90f1853debd0cc13d67d2`, targeting released upstream
`ea9d9602ec0938d9e454e8963107cd85af1565c6`; that is upstream-parity provenance,
not an additional Pi-only fix count.

PAPI-5's configured Codex discovery/launch is an upstream-registry/runtime
adaptation, not an independently Pi-only whole commit. Its provider-family search
and failed-auth-refresh review corrections remain mixed-origin subcases. PAPI-9's
bounded stream-tail behavior is an upstream adaptation; its local Unicode
accounting corrections remain an unresolved subcase, not grounds to classify the
whole commit as Pi-only. Other local review corrections within upstream-parity
tasks remain grouped with those tasks unless a distinct source/origin case
establishes an independent repair. Distribution features, release bumps, merges,
documentation and test/CI repairs are not independent product fixes.

The remaining baseline-counter mapping and classification of other historical
downstream changes are unresolved until their actual patches, tasks and release
records establish them. Record verified additions here without inventing past
releases, assigning unverified counter slots or blocking current qualification on
an unbounded historical audit.

## Release-note use

Use separate **Upstream parity** and **Pi-only fixes** sections. Describe concrete
user-visible behavior and distinguish fixes newly introduced in that release from
those carried forward. Link the ledger at the exact release source and include
the actual source commit, CI run and package-checksum provenance. Do not claim
that a test or CI fixture repair is a new product fix, or that an earlier-source
qualification run tested new release bytes. A notes-only correction to historical
release prose must preserve its prior text and correction provenance; never
silently retag or replace assets.
