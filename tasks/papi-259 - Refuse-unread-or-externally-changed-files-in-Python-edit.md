---
id: PAPI-259
title: Refuse unread or externally changed files in Python edit
status: In Design
assignee: []
created_date: '2026-12-09T17:12:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/3b8f40e6cbc0b899ef15a7233985512a36b49b38
documentation:
  - doc-5
  - docs/product-contract.md
type: feature
ordinal: 259000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable upstream v0.10.8. Guard the existing edit skill inside the REPL against unread files and mtime/size changes after read. Keep standalone edit and ignored runtime/library paths usable; bootstrap/snapshot reads must not count as agent inspection. Follow docs/product-contract.md; preserve public v0.9.8 extensibility, Python-first behavior, settings, credentials, sessions, Orca and Prime Claw. Intake only; no Pi defect reproduction or implementation is claimed.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/skills/edit/src/edit/__init__.py:29-44 immediately reads and writes without guard
- prime-agent-runtime/src/rlm/repl.py; no file_guard.py in Pi runtime
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A real disposable REPL refuses unread-file edits and external-change edits without changing bytes; explicit read/re-read permits the same replacement.
- [ ] #2 Sequential edits after one read refresh guard state; canonical aliases share state; bootstrap/snapshot I/O cannot authorize editing; standalone skill still works.
<!-- AC:END -->
