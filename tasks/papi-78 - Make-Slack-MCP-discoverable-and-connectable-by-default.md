---
id: PAPI-78
title: Make Slack MCP discoverable and connectable by default
status: In Design
assignee: []
created_date: '2026-12-06T19:07:00Z'
labels: []
milestone: m-1
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/pull/3660
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/c3f4ac87bff4816ab9c7084a4e4ec122d6fb5f17
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent-catalog/tree/39386892056a676feb7cff071807abb72cbb4e96
type: feature
ordinal: 78000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Upstream stable v0.10.1 includes Slack as a discoverable built-in MCP connector (#3660, c3f4ac87bff4816ab9c7084a4e4ec122d6fb5f17). Pi source 4bd5f3d11a0576ee06aff0c1ea7d7e120d6bb651 with the real catalog revision 39386892056a676feb7cff071807abb72cbb4e96 (MCP SHA-256 522afc14718342083874517e0040c38f9b7a131ebfcd84c3ad9e78879605737c) generates and lists 69 services, but Slack is absent from both list and search; Vercel is a positive control. Upstream compiles the Slack row independently of its downloaded catalog. Pi accepts that metadata shape but does not supply Slack-specific registration wiring. Deliver discoverable Slack MCP and a supported connection path using a legitimate, authorized desktop OAuth registration. Reuse PAPI-48 fixed callback support where appropriate. Do not copy credentials, commit generated snapshots, change other services, or build or publish packages. The finding applies to the exact checked source and input; other catalog revisions and live OAuth were not tested.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 On the normal generated/production catalog path with no user overrides, the real service listing and Slack search show exactly one eligible Slack connector. Demonstrate absence before the fix and presence after it with pinned catalog provenance and another service as a control.
- [ ] #2 The Slack connection uses the supported Slack-hosted MCP endpoint and an authorized pre-registered client with its registered redirect; deterministic offline tests verify authorization and token exchange use the same redirect and do not fall back to dynamic registration or another port. No live secrets in source, catalog fixtures, or tests.
- [ ] #3 Preserve existing catalog and OAuth behavior for other connectors. Record test and review evidence and any unresolved real-registration or live-service coverage limits explicitly.
<!-- AC:END -->
