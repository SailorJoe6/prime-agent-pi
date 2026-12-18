---
id: PAPI-206
title: Verify Windows multiline input is one paste event
status: In Progress
assignee: []
created_date: '2026-12-07T17:27:00Z'
updated_date: '2026-12-18T17:26:00Z'
labels: []
milestone: m-3
dependencies: []
references:
  - https://github.com/PrimeIntellect-ai/prime-agent/releases/tag/v0.10.3
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/blob/efb25e2be62507f8a13a157545d031da213abac9/CHANGELOG.md
  - >-
    https://github.com/PrimeIntellect-ai/prime-agent/commit/84b4aaf9d95ddd3fa95c2e617484cdc4590f3cdb
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/tui/src/terminal.ts
  - >-
    https://github.com/SailorJoe6/prime-agent-pi/blob/e5c4410a5555fec75e1410d86511af48abe0cbdc/packages/tui/src/components/editor.ts
  - docs/product-contract.md
documentation:
  - doc-2
  - docs/product-contract.md
type: spike
ordinal: 206000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
First stable v0.10.3. Outcome: Supported Windows Bash terminal multiline paste is delivered as one paste, not per-line prompt submissions. Pi analogue at e5c4410a5555fec75e1410d86511af48abe0cbdc: packages/tui/src/terminal.ts, packages/tui/src/components/editor.ts. Evidence limit: Bracketed-paste tests do not by themselves settle raw Windows terminal framing; no supported Windows source/path proof was established here. Read-only intake; no reproduction/test execution or confirmed Pi defect is claimed. Preserve documented extensibility, Python callers, state, selected provider/account and existing live task ownership.

Follow docs/product-contract.md. Preserve the public v0.9.8 Pi extensibility surface, Python-first behavior, existing state and integrations. This is same-release parity intake, not implementation authority. No automatic provider/account fallback or compatibility break is authorized. Validate future work with offline disposable fixtures; this daily audit ran no tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Supported Windows Bash terminal multiline paste is delivered as one paste, not per-line prompt submissions.
- [ ] #2 Use captured benign input framing in an offline terminal/editor boundary fixture, covering bracketed and supported raw multiline paste without fixed delays or changing the documented Bash-only support target.
- [ ] #3 Record exact source/fixture evidence and classify already safe, architecture-specific N/A, or demonstrated defect with finite separately reviewable repair scope; do not implement based on source resemblance alone.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bind v0.10.3 #3755 to the documented Pi Windows Bash paths. Upstream reads Win32 console records through crossterm; Pi consumes a byte stream. Use retained benign captures only if their host and chunk boundaries are known; distinguish those from source-backed synthetic byte fixtures. Do not port the Rust input coalescer or assume the Windows boundary is already safe.
2. In existing TUI suites, exercise ProcessTerminal/StdinBuffer through the real editor with deterministic input chunks and a submission witness. Test one bracketed paste split at its framing boundaries, a raw multiline chunk backed by the Pi Windows source/tests, and ordinary typed Enter (including a split control). Assert one paste/insertion, no submission until an independent Enter, and preservation of text including an internal blank line. Only test raw split delivery as Windows evidence if a supported capture supplies that framing. No fixed time waits, real PTY, Windows launcher, or provider.
3. Preserve exact fixture/source and any first unexpected failure. Use a targeted negative control and exact source restoration if the scoped invariant passes. Run the affected existing suites and policy/full checks once admitted. Report byte-boundary results separately from Windows end-to-end coverage; if no retained supported-host capture is found, leave that AC evidence gap explicit rather than declaring full parity, a defect, or architecture N/A. Propose a repair only for a demonstrated supported-path failure.

2026-12-18 bounded continuation (same PAPI-206, direct source work under Conversation supervision): preserve the retained e4e44ef baseline/dirty fixture unchanged. In a separate current-main candidate, add one unconditional Windows job to existing CI and a small stock Win32 console/Git Bash/Node input fixture. Use normal Node RAW_VT and existing optional koffi untouched. Capture actual TTY/raw/console modes, observed input chunks and production ProcessTerminal/StdinBuffer/Editor behavior for benign source-backed equivalent bracketed input plus independent Enter. Use event acknowledgements, not sleeps or parser-timeout readiness. Do not force flags, omit helpers, create a fake legacy host, add dependencies, or claim GUI clipboard capture. Review exact source before one separately authorized existing-workflow candidate dispatch; do not merge to main, publish, activate, or acquire paid infrastructure. Record ordinary CI and the new Windows job independently. Original ACs remain unchanged/open; unbracketed synthetic controls do not settle supported raw-host framing.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
At Pi e4e44efb542bbb5365cd0fc6daea0ed79802517d, synthetic input through ProcessTerminal, StdinBuffer and Editor verified that split bracketed framing and a single raw multiline chunk each produce one paste, retain the internal blank line and submit only after a separate Enter. Split ordinary typing is a control. Removing raw-paste recognition produced premature submissions while both controls passed; production source was restored byte-for-byte. Terminal 14/14, adjacent 249/249, policy and full repository checks passed. The full terminal file also passed 14/14 in each of two seeded orders (17 and 83) of the three new cases; the original fixture order and bytes are restored.

This is offline byte-boundary evidence. A capture or equivalent evidence binding raw chunk boundaries to a supported Windows Bash terminal is still missing. No Windows end-to-end behavior, defect, inapplicability, or full parity is established. Keep In Progress and leave all ACs open. No native write is proposed beyond review of this Notes draft.

Original evidence SHA-256: 2890889b067be7b701a55d0fd222d87621cb4eef7c3f93cbb72d73aa790945ad. Order evidence SHA-256: b2c56f98ecdbfbb52cb696b4b62130d9ad8b6a86ab16c1436025bc764902bc1e.

The regression fixture remains unstaged in the retained PAPI-206 worktree: packages/tui/test/terminal.test.ts, SHA-256 85aa9e19c1e341eba9c5275afb5bf47ea731031d95091b2f4c723ed01b0c78ac. It is not committed or present on main. The results bind the e4e44efb production baseline plus that fixture; no source publication or runtime activation is claimed.

2026-12-18: Joe has no Windows PC; his machine is not required. Existing standard GitHub-hosted Windows infrastructure is the bounded next validation route. Parent authorized this direct source preparation/implementation phase only; no Windows run or all-AC closure is claimed. New isolated source worktree: /Users/jlanders/worktrees/prime-agent/papi-206-windows-console-evidence, branch JLanders/papi-206-windows-console-evidence, base 00494910dc2ca8ab501a14434450f3b6c0c4bd2c. The older retained fixture SHA-256 85aa9e19c1e341eba9c5275afb5bf47ea731031d95091b2f4c723ed01b0c78ac stays untouched. Read-only source review corrected an invalid proposal: Node v22.24.0 TTYWrap::SetRawMode selects RAW_VT; optional koffi subsequently ORs VT input into console mode, never clears it. Removing koffi cannot establish a modern raw fallback and is not authorized. Source-backed equivalent injection must be labelled separately from real clipboard capture and from raw supported-host proof. Any actual mode, chunk, feasibility or parser failure must be preserved without retry-to-green or weakening timeouts. All three ACs remain unchecked and status remains In Progress.

2026-12-18 Windows evidence continuation: First run 50344815110 attempt 1, head 74f652450a279d52e80a322d35c6ca20939a3699, Windows job 155306525260 failed before paste delivery: real OSC10/OSC11 startup replies arrived after premature READY and the strict first-input matcher rejected them. Preserve the canonical failure/receipt as a harness readiness failure, not a demonstrated product paste defect. Same-reviewer-approved source 200151db0f65b7df583522740182957702e9d8f6 (tree a100d606378cd6b02b75f57fffeccf55602464b4) waits for both actual replies and production probe completion before READY. No production input change or weakened paste/submit oracle. Portable terminal tests 15/15, targeted notification negative control failed as intended with exact restoration, both three-case table orders passed, and full checks/normal hooks passed.

Distinct new-source run 50347997807 attempt 1, combined head 743dd09d189e8fe50bee71c237af81b66ef39728 (tree fc271d0c6d86fca6d99b508a345c2ad0e597247a), Windows job 155317565093 succeeded. Receipt chronology: actual OSC10/11 input, production probe completion, READY, input mode 520/output 7, then injection. Windows image 20261213.340.1, conhost 10.0.26100.34029, Git Bash 5.3.20, Node 22.24.0/libuv 1.51.0, koffi 2.16.2, real stdin/stdout TTY and raw=true were recorded without mode overrides. The whole bracketed queue arrived in one actual chunk; the split end marker arrived in two pieces. Each produced one paste, retained the internal blank line and made no submission until an independent Enter, then submitted the full text once. Split ordinary typing and separate Enter also passed. This is benign source-backed console-record equivalence, not GUI clipboard capture, supported unbracketed/raw-host framing proof, universal chunking proof or all-AC closure. Complete job log and artifact 17249507069 were acquired once. ZIP SHA-256 6ca3331ee7ba0aae64ee8869caf5ade544fd99922f0e9f2db4023403060daeee; receipt SHA-256 f06566e0d7e6c07186bdb6f87d92a6d95731e425560f2d5dfa02b4f255474c90. Source hashes match reviewed bytes, including PowerShell CRLF checkout normalization.

Ordinary CI is separate. First run 50344815110 ended with two additional normal failures: supervisor-completion job 155306650502 reported ENOTEMPTY in PAPI-41 directory cleanup at 4685-daemon-client-modes.test.ts:67; darwin-x64 job 155306650704 reached artifact upload, then CreateArtifact failed with ENOTFOUND. These failures remain preserved, not retried. New-run ordinary CI was still pending at note preparation; its initial native watch hit an observation-only unexpected EOF and was reattached to the same run without redispatch/rerun. Keep In Progress and all three original ACs unchecked. No main merge, runtime activation, support narrowing, product defect claim or release/parity qualification follows from these receipts.
<!-- SECTION:NOTES:END -->
