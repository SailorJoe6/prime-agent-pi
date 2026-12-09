---
id: doc-1
title: Daily upstream parity intake — Backlog-only mission
type: guide
created_date: '2026-12-06T17:56:00Z'
updated_date: '2026-12-09T01:54:00Z'
---
# Daily upstream parity intake: Backlog-only mission

Joe authorized this mission on 2026-12-06. The Prime-Agent Maintainer (saved session `01a0fd58-b543-752c-b93e-fcee665580a3`) and its daily workers maintain Backlog ONLY. They are not implementers and must not delegate implementation. This supersedes the old cwd-fix monitor's maintenance, publication and installation authority.

## Required daily outcome

Every day, including weekends, the worker checks in with the exact supervising session at start and finish, audits published stable PrimeIntellect-ai/prime-agent releases from v0.10.0 onward, and reconciles them with Backlog milestones and tickets. Missing release milestones MUST be created together with ALL tickets necessary to reach that release's parity. Existing milestones must also be checked for missing coverage. A milestone alone, an umbrella placeholder or a report that tickets are missing does not satisfy intake.

For every upstream-released bug fix, track the fix if the same bug affects TypeScript/Pi. For every new or updated upstream-released feature, track equivalent behavior whenever feasible in TypeScript/Pi. Preserve the Pi plugin architecture, Prime Agent's pre-Rust public extensions to it, Python-first behavior and existing user state. Orca/Prime Claw compatibility is an expected consequence, not a separate special-case product goal. Adapt behavior, not Rust implementation details. Evidence must support non-applicability or infeasibility; unknowns need explicit investigation tickets, not silent exclusion.

## Strict release boundaries

Each fix or feature belongs to the milestone for the FIRST stable upstream version that released that particular behavior/change, even when the underlying defect existed earlier. NEVER introduce or assign a later release's fix or feature to an earlier milestone or claim it as part of an earlier Pi parity release. For example, v0.10.5 work cannot be included in v0.10.2. Later updates/regressions to an older feature get separate tickets in their own release milestone. Split mixed-release scope rather than widening an earlier ticket; preserve completed history and report existing violations. Cross-release dependencies do not authorize pulling work backward.

## Authority and records

Use the native Backlog CLI and the existing `.backlog` task-store branch. Deduplicate against all task statuses and archived history. New tickets use `In Design`, concrete observable acceptance criteria, exact upstream release/commit references, Pi applicability and milestone membership. Preserve live implementation ownership, plans, acceptance checks and terminal status; do not close milestones or declare parity from ticket counts. Document coverage (including justified N/A and unresolved cases) in Backlog and publish only the worker's own task-store changes through normal Git operations, never force pushes.

No product source/test/config changes, coding, implementation agents/Episodes, merging, version bumps, tags, GitHub issues/PRs/comments, product releases, Rust mirroring, installation, activation, restart, migration or resource cleanup are authorized. Read-only code/source inspection is allowed to assess applicability. Product policy and all separate holds remain in force.

Orca automation `3fad9b2d-3a91-42f2-8550-ac6971935b2a` runs daily at 09:00 America/Los_Angeles in `/Users/jlanders/code/prime-agent`, using a fresh Prime Agent session. Never invoke the retired `maintain-downstream-cwd-fix` workflow. The older TypeScript cwd monitor remains disabled. No immediate audit is dispatched by this setup.

## Completed daily-worker cleanup

The supervising Conversation owns cleanup after every daily worker has delivered its results and those results have been accepted and preserved. This is a standing duty, not something Joe must request per run. Before reporting the run fully closed, verify the exact worker saved/active IDs and all owned descendants have no active tools, Bash jobs, queued/unfinished actions or outstanding scheduled work. If busy, wait for natural completion rather than interrupting it.

Use supported native lifecycle commands to stop only the exact completed worker tree, and close only that run's Orca terminal identified by the automation run's exact tab/pane/PTY record. Re-list after Orca restarts; never choose by title or close all terminals in the shared workspace. Verify the worker/descendants are no longer live and the exact terminal is gone. Preserve saved transcripts, published Backlog evidence and Orca run history. If identity or termination is uncertain, report cleanup pending instead of claiming success. Never delete the shared worktree, Backlog data, unrelated sessions, Episode resources or the automation itself. This narrow completed-worker cleanup is authorized lifecycle housekeeping, not product implementation authority.

Before its final check-in, the daily worker must settle its own research children/jobs, complete its goal, remove only its own monitoring heartbeats, and include cleanup-ready identity and descendant/job status in the completion receipt. It must then end its turn without further work or waiting for a routine reply; the supervisor performs final stop/terminal retirement after quiescence. No extra cleanup automation or duplicate schedule is needed.
