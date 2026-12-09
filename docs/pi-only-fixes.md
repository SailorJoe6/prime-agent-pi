# Pi-only product fixes

This is the central ledger of verified product fixes maintained downstream in
Prime Agent Pi. It separates Pi-only fixes from released-upstream parity work.
See the [product contract](product-contract.md) and
[release engineering](pi-release-engineering.md). Published tags and assets stay
immutable; this ledger does not rename historical releases or claim qualification.

## Revision counter and release history

The first three public version components name the released upstream parity
milestone. The fourth component is the carried Pi revision counter, not a fixed
suffix. Joe directed the current identity to **`0.10.2.5`**, encoded internally as
`0.10.2+pi.5`; workspace npm versions remain `0.9.8`.

- The accepted baseline counter is **3**, as published in
  [`pi-v0.10.0.3`](https://github.com/SailorJoe6/prime-agent-pi/releases/tag/pi-v0.10.0.3).
  That number alone does not establish three independently verified fix entries.
- The two PAPI-80 product categories below advance the carried counter **3 → 5**.
  They were **new in published `0.10.1`** and are **carried forward in the
  `0.10.2.5` source**, not newly added a second time. No individual ordering of
  those categories into revision 4 versus 5 is asserted.
- [`pi-v0.10.1`](https://github.com/SailorJoe6/prime-agent-pi/releases/tag/pi-v0.10.1)
  omitted the carried fourth component. Its actual tag, source
  `e64c50608e3e5c51d23cfc40c5acab46071e4147`, and assets remain unchanged.
  The corrected future identity is not a retrospective retag.
- Test-fixture, CI-placement and qualification-environment repairs are not
  automatically additional Pi-only product-fix increments.

The entries below are the verified initial inventory, **not a claim that the
historical inventory or baseline-counter mapping is complete**. Carry-forward
means the behavior is retained in the release source; use the actual
[Releases](https://github.com/SailorJoe6/prime-agent-pi/releases) and each release's
qualification evidence to determine published and tested status.

## Verified fixes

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
- **Current status:** retained in the prepared `0.10.2.5` merge source; candidate
  commit and qualification are pending. Its exact slot in the accepted baseline
  counter 3 remains unverified.

### `semantic-request-ownership` — keep side questions and child requests separate

Do not record side-question work in the main session's semantic request history.
Do not attach a parent's request ID to a child's requests. Apply serving-model
prompt transformation inside the semantic wrapper so compaction and request
records describe the request actually served, rather than a different outer
prompt representation.

- **Introduced by PAPI-80:** [`3d44c7d32d142efc39134cc469f132907be44cd4`](https://github.com/SailorJoe6/prime-agent-pi/commit/3d44c7d32d142efc39134cc469f132907be44cd4).
- **First published:** `pi-v0.10.1`, source
  `e64c50608e3e5c51d23cfc40c5acab46071e4147`.
- **Evidence:** [changelog fragment](../packages/coding-agent/.changes/papi-80-semantic-request-ownership.md),
  [session behavior](../packages/coding-agent/src/core/agent-session.ts),
  [semantic wrapper](../packages/coding-agent/src/core/semantic-edges.ts), and
  [session records](../packages/coding-agent/src/core/session-manager.ts).
- **Current status:** retained in the prepared `0.10.2.5` merge source; candidate
  commit and qualification are pending. This is one of the two product categories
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
- **Evidence:** [changelog fragment](../packages/coding-agent/.changes/papi-80-semantic-request-ownership.md),
  [daemon connection](../packages/coding-agent/src/modes/agent-connection/daemon-agent-connection.ts),
  [supervisor](../packages/coding-agent/src/modes/daemon/daemon-supervisor.ts),
  [agents view](../packages/coding-agent/src/modes/agents-view/agents-view-mode.ts),
  [interactive mode](../packages/coding-agent/src/modes/interactive/interactive-mode.ts),
  and the [native daemon/client regression suite](../packages/coding-agent/test/suite/regressions/4685-daemon-client-modes.test.ts).
- **Current status:** retained in the prepared `0.10.2.5` merge source; candidate
  commit and qualification are pending. This is the other product category in
  the directed counter change 3 → 5, not newly added again.

## Upstream parity and unresolved historical classification

The seven selected corrections listed in the published `0.10.0.3` notes are
explicitly **upstream v0.10.0 corrections**. Do not turn their seven release-note
bullets into seven Pi-only fixes. The accepted `0.10.2` parity source is
`05dde4284efe809ce6f90f1853debd0cc13d67d2`, targeting released upstream
`ea9d9602ec0938d9e454e8963107cd85af1565c6`; that is upstream-parity provenance,
not an additional Pi-only fix count.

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
