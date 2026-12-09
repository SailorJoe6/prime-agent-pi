---
id: PAPI-249
title: Bind explicit Python interpreters to selected skill package sources
status: In Design
assignee: []
created_date: '2026-12-09T17:11:00Z'
labels: []
milestone: m-9
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.8
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/821925f705ce9f20ac8a9d5a0ff1ec834d89d01c/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/bb7321e52f2f3dd3002b963ea669acae41bfcafa
documentation:
  - doc-5
  - docs/product-contract.md
type: bug
ordinal: 249000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Current readiness probes import by name and generated preimport uses importlib.import_module. An explicitly selected interpreter can satisfy readiness from a different installed homonym; upstream loads selected package_path source for both readiness and bootstrap. First stable upstream v0.10.8 (821925f705ce9f20ac8a9d5a0ff1ec834d89d01c); keep separate from earlier milestone tasks. Follow docs/product-contract.md; preserve public extensions, Python-first execution, existing settings/credentials/sessions and integrations. Intake only; no reproduction or test execution in this audit.

Pi source reviewed: a39e91e9449c357695646aae9fc9bd85005cc96d.
- packages/coding-agent/src/core/kernel/bootstrap.ts:512-519 missingPythonSkillImportLabels calls pythonImports by importName
- packages/coding-agent/src/core/tools/ipython.ts:184 generated import_module(_prime_agent_skill_name)

Deduplication / scope boundary:
- PAPI-91 .5 distribution switching differs; separate .8 explicit-interpreter/probe source binding
- PAPI-123 skill prewarming differs
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 With PRIME_AGENT_KERNEL_PYTHON and an installed homonym, selected package source and relative imports supply actual skill behavior and origin.
- [ ] #2 Broken selected source is reported unavailable rather than silently falling back to installed homonym; no selected source preserves normal import behavior.
- [ ] #3 Preloaded homonym submodules are not mixed with selected package; maintain existing same-name precedence, wrappers, public Python skills and isolation.
<!-- AC:END -->
