# PAPI-200 project-settings boundary assessment

## Classification

**Demonstrated defect**, assessed on 2026-12-16. The original assessment slice changed documentation only. Its results below describe the unfixed source, not the repair candidate or established upstream parity. See the repair validation section for later evidence.

The public `SettingsManager.create`, `reload`, `setProjectExtensionPaths`, `flush`, and `drainErrors` paths were exercised against disposable benign files. No provider, credential, daemon, or real user settings were used.

### Source basis

- Episode base: `976fe8c569a001ad87d6d524364a3345471fc927`.
- `packages/coding-agent/src/core/settings-manager.ts`: blob `8347d7a44456221a55f7ba55318c0416109b1f09`.
- `packages/coding-agent/src/utils/atomic-file.ts`: blob `8b4076048541972093b9a1ed64865509284c7c85`.
- Both blobs are identical in comparison candidate `68d4a501c8986806ddc662f95a7f7f5f8d4a0208`.
- The branches differ: the Episode base includes PAPI-317; the comparison candidate includes PAPI-318, PAPI-192 and the PAPI-316 seal. The compared utility directory differs in `child-process.ts`; neither assessed storage blob differs. Later integration still needs validation against its actual target.
- Required outcome: released upstream v0.10.3 change `91b90f1dc1a2d420170f51c3e68e9766ca581c08`, as recorded in PAPI-200. This assessment runs Pi, not upstream Rust.

## Results

Run platform: macOS ARM64, Node `v22.14.0`. Every recorded create, reload and save error array was empty. The probe exited 0; that means the observation completed, **not** that the required boundaries passed.

| Fixture | Create/reload | Save observation | Classification |
| --- | --- | --- | --- |
| Missing ordinary settings | Empty project settings | Created settings with `extensions: ["after"]` | Working baseline |
| Internal file symlink | Loaded `["before"]` | Replaced link with regular file containing `["after"]`; intended target remained `["before"]` | Defect: internal write-through lost |
| Internal parent-directory symlink | Loaded `["before"]` | Updated intended target to `["after"]`; parent link retained | Supported baseline to preserve |
| Outside file symlink | Loaded outside `["before"]` | Replaced link with regular file; outside target bytes unchanged | Defect: outside read accepted; save not refused |
| Outside parent-directory symlink | Loaded outside `["before"]` | Changed outside target to `["after"]`; parent link retained | Defect: outside read and write accepted |
| Valid JSON, 4,194,304 bytes | Loaded extension string of length 4,194,285 on create/reload; bytes unchanged | Separate save fixture persisted exactly 4,194,304 bytes | Inclusive boundary baseline |
| Valid JSON, 4,194,305 bytes | Loaded extension string of length 4,194,286 on create/reload; bytes unchanged | Separate save fixture persisted exactly 4,194,305 bytes | Defect: oversized read and save accepted |

All linked fixtures retained unrelated `theme: "keep"` in the saved lexical document. The size fixtures use ASCII, which is valid UTF-8; their byte lengths were asserted before use. Save lengths include the storage path's actual pretty-printed JSON format. Outside means outside the disposable project, still inside the probe-owned temporary root. Temporary fixture trees were removed in `finally`.

No refusal occurred. This run therefore cannot claim unchanged target bytes **on refusal**, repaired behavior, or AC1/AC2 completion. Windows link privileges, Linux, dangling links, concurrent link replacement and other platforms were not tested. This is not a general filesystem race-hardening assessment.

## Finite repair scope for a later slice

Limit the repair to project `FileSettingsStorage` and its existing settings-manager regression suite:

1. Resolve the intended project settings target, including supported internal file and parent-directory links. Require the resolved target to remain inside the physical project root before reading or writing. Preserve ordinary and missing-path creation.
2. Lock/read/write the intended internal target so atomic replacement updates that target without replacing the supported file link. Refuse outside targets through existing settings error reporting without changing their bytes.
3. Enforce an inclusive 4-MiB UTF-8 document limit for existing reads and serialized saves before replacement. Preserve the previous file when a save exceeds the limit.
4. Prove refusal, target-byte preservation, internal-link retention/write-through, exact boundary behavior, unrelated-field retention, and unchanged global/custom/in-memory behavior in the existing suite. Run production RED/restoration/GREEN, repository checks, and applicable ordering validation before claiming repair.

Do not add a trust framework, P194 activation, P27 option changes, or a public API change. Coordinate the shared source file with the owning Conversation before a production patch. See [the product contract](product-contract.md).

## Reproduction and environment

The assessment used an Episode-owned environment under `.npm/papi-200`, not another checkout's dependencies. Node came from `https://nodejs.org/dist/v22.14.0/node-v22.14.0-darwin-arm64.tar.gz`; its SHA-256 matched the distribution's `SHASUMS256.txt`:

```text
e9404633bc02a5162c5c573b1e2490f5fb44648345d64a958b17e325729a5e42
```

The minimal fixture tooling had `tsx@4.23.1` and `proper-lockfile@4.1.2`, matching the repository's selected versions. Installed runtime dependencies were `esbuild@0.28.2`, `@esbuild/darwin-arm64@0.28.2`, `graceful-fs@4.2.12`, `retry@0.12.0` and `signal-exit@3.0.7`. These were fixture-only installs, not a change to repository manifests or lockfiles. Bootstrap used the distribution's npm 10.9.2; owned npm 11.19.0 was then installed for repository commands. The full repository dependency tree was not installed.

`PATH` selected the owned Node distribution. `TMPDIR` and npm cache pointed into `.npm/papi-200/tmp` and `.npm/papi-200/cache`; npm user configuration was an owned empty-home configuration. Root `node_modules` contained only links to this Episode's own tooling modules. The probe imports unchanged repository source through tsx, without stubbing storage or copying production code.

The pre-allocation forecast remained 1,792 MiB (64 checkout/COW/metadata, 192 Git growth, 128 task clone/history, 512 dependencies, 416 runtime/tools, 288 cache/TMP, 192 fixtures/logs), plus separate 128-MiB controls and 128-MiB reserve. Host free space was about 67.8 GiB. After environment allocation and fixture execution, `du -sk .` reported 392,320 KiB (383.1 MiB), including the independent task clone and retained runtime archives. This counts retained allocation without cleanup credits; it is not a promise about later full checks. Recheck costs before later allocation.

Save the following manual assessment program as `.npm/papi-200/probe.ts`. It intentionally records behavior rather than asserting that the unfixed implementation is safe. With the owned tools and environment described above, run from the checkout root:

```sh
node .npm/papi-200/tooling/node_modules/tsx/dist/cli.mjs .npm/papi-200/probe.ts
```

The complete observed JSON is retained locally at `.npm/papi-200/logs/assessment.json`; the table above records all nine fixture outcomes. The program below reproduces them without that local artifact. It is a manual assessment, not a CI regression or repair validation.

```typescript
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { SettingsManager } from "../../packages/coding-agent/src/core/settings-manager.js";

const cap = 4 * 1024 * 1024;
const root = mkdtempSync(join(process.env.TMPDIR!, "papi-200-fixtures-"));
const digest = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
const errors = (manager: SettingsManager) => manager.drainErrors().map(({ scope, error }) => ({ scope, message: error.message.replaceAll(root, "<fixture>") }));
const results: object[] = [];
function setup(name: string) {
 const project = join(root, name, "project");
 const agent = join(root, name, "global");
 const path = join(project, ".prime/agent/settings.json");
 mkdirSync(dirname(path), { recursive: true });
 mkdirSync(agent, { recursive: true });
 return { project, agent, path };
}
try {
 for (const kind of ["ordinary", "internal-file", "internal-parent", "outside-file", "outside-parent"]) {
  const { project, agent, path } = setup(kind);
  let target = path;
  if (kind.endsWith("file")) {
   target = join(kind.startsWith("internal") ? project : dirname(project), "target.json");
   writeFileSync(target, JSON.stringify({ extensions: ["before"], theme: "keep" }));
   symlinkSync(target, path);
  } else if (kind.endsWith("parent")) {
   const destination = join(kind.startsWith("internal") ? project : dirname(project), "config");
   mkdirSync(destination);
   rmSync(dirname(path), { recursive: true });
   symlinkSync(destination, dirname(path));
   target = join(destination, "settings.json");
   writeFileSync(target, JSON.stringify({ extensions: ["before"], theme: "keep" }));
  }
  const before = kind === "ordinary" ? undefined : digest(target);
  const manager = SettingsManager.create(project, agent);
  const createPaths = manager.getExtensionPaths();
  const createErrors = errors(manager);
  await manager.reload();
  const reloadPaths = manager.getExtensionPaths();
  const reloadErrors = errors(manager);
  manager.setProjectExtensionPaths(["after"]);
  await manager.flush();
  const saveErrors = errors(manager);
  const lexical = JSON.parse(readFileSync(path, "utf8"));
  const physical = JSON.parse(readFileSync(target, "utf8"));
  assert.deepEqual(lexical.extensions, ["after"]);
  if (kind !== "ordinary") assert.equal(lexical.theme, "keep");
  results.push({ kind, createPaths, createErrors, reloadPaths, reloadErrors, saveErrors,
   lexicalPaths: lexical.extensions, targetPaths: physical.extensions,
   targetUnchanged: before === undefined ? null : digest(target) === before,
   fileLinkRetained: lstatSync(path).isSymbolicLink(), parentLinkRetained: lstatSync(dirname(path)).isSymbolicLink() });
 }
 for (const size of [cap, cap + 1]) {
  const { project, agent, path } = setup(`read-${size}`);
  const prefix = '{"extensions":["';
  const suffix = '"]}';
  const content = prefix + "x".repeat(size - Buffer.byteLength(prefix + suffix)) + suffix;
  assert.equal(Buffer.byteLength(content), size);
  writeFileSync(path, content);
  const before = digest(path);
  const manager = SettingsManager.create(project, agent);
  const createLength = manager.getExtensionPaths()[0]?.length;
  const createErrors = errors(manager);
  await manager.reload();
  results.push({ kind: "read-size", size, createLength, createErrors,
   reloadLength: manager.getExtensionPaths()[0]?.length, reloadErrors: errors(manager),
   fileUnchanged: before === digest(path) });
 }
 for (const size of [cap, cap + 1]) {
  const { project, agent, path } = setup(`write-${size}`);
  writeFileSync(path, "{}");
  const manager = SettingsManager.create(project, agent);
  const value = "x".repeat(size - Buffer.byteLength(JSON.stringify({ extensions: [""] }, null, 2)));
  assert.equal(Buffer.byteLength(JSON.stringify({ extensions: [value] }, null, 2)), size);
  manager.setProjectExtensionPaths([value]);
  await manager.flush();
  const saved = readFileSync(path);
  results.push({ kind: "write-size", requestedSize: size, savedSize: saved.byteLength,
   persisted: JSON.parse(saved.toString()).extensions[0] === value, saveErrors: errors(manager) });
 }
 console.log(JSON.stringify({ platform: process.platform, architecture: process.arch, node: process.version, results }, null, 2));
} finally {
 rmSync(root, { recursive: true, force: true });
}
```

## Validation for the assessment slice

- Manual assessment: exit 0, nine fixture outcomes above.
- `node .npm/papi-200/npm-tool/node_modules/npm/bin/npm-cli.js run check:test-policy`: passed against the Episode base.
- No tracked production or test code changed. Full `npm run check`, the existing regression suite and production RED/GREEN were not run in this documentation-only assessment; they remain required for a repair.

## Repair candidate validation

**Historical first candidate, superseded:** independent review of published
`1f482117f3cb1992cdb51f0111d6e7245123158f` found a material wrong-target defect.
The passing tests below missed it; their completion conclusion is not current
acceptance evidence. See the intended-target revision below.

The later repair stays inside project `FileSettingsStorage`. It resolves the
physical project root and intended target on each operation, including missing
paths and internal dangling file links. Containment uses path components, not a
text prefix. The target receives the lock, reads and atomic writes. Supported
internal links remain links. Existing project reads are checked before reading
and again against the returned byte count; serialized saves are checked before
replacement, including the late first-write reread. The limit is inclusive at
4,194,304 UTF-8 bytes. Public signatures and global/custom/in-memory behavior
are unchanged.

The existing `settings-manager.test.ts` now includes 17 boundary cases. They cover
internal file/parent links and missing internal file targets; outside file/parent
links at create, reload and save; a dangling outside target; a symlinked project
root; exact-limit and one-byte-over reads/saves with non-ASCII UTF-8; preservation
of unrelated fields and target bytes on refusal; a deterministic rival first
write; and unrestricted global/custom storage. Existing ordinary missing-directory
creation coverage also passes. No mocks, real credentials or provider calls are
used. Temporary fixture trees are removed by the existing test teardown.

Failure sensitivity was checked against real production source:

- Restored the original source exactly (SHA-256
  `00700c3db9b9f32e4a3ba2d3793b24b912280f52494b2866273f2e35696b76e5`).
  The modified full file produced 13 failures and 98 passes. Failures exposed
  actual link, outside-path and size behavior, not import or environment errors.
- Restored the candidate exactly (SHA-256
  `427d1442da7d11660557e9b87b4a580f2ec15634a6360adef551e56132def810`).
  Both focused files passed, 116 tests total.
- The four already-working controls also failed when project storage was
  deliberately made to throw. The candidate was then restored byte-for-byte.
- Strengthened the oversized-reload assertion to check retention of a prior
  value. Both focused files passed with shuffle seeds 17 and 29, stopping after
  each run to inspect its result. A final direct run after the style correction
  passed all 116 tests. No failing run was retried to obtain green.

From `packages/coding-agent`:

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/settings-manager-bug.test.ts
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/settings-manager-bug.test.ts --sequence.shuffle --sequence.seed=17
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/settings-manager-bug.test.ts --sequence.shuffle --sequence.seed=29
```

From the root, using the owned npm 11.19.0 CLI:

```sh
node .npm/papi-200/npm-tool/node_modules/npm/bin/npm-cli.js run check
node .npm/papi-200/npm-tool/node_modules/npm/bin/npm-cli.js run check:test-policy
```

Both checks passed with complete output retained locally under
`.npm/papi-200/validation`. The first full check exited 0 but reported one
`useTemplate` info in the test; it was corrected, then the full check passed with
no diagnostics. Type checking, test policy, installer, 31 push-guard cases and
browser smoke all completed. The local RED logs are not required to reproduce
the test behavior and are not committed.

The repair validation used the same owned Node 22.14.0 and a full `npm ci`
installation from the unchanged repository lockfile. npm reported a deprecated
`@types/diff` stub and six unapproved install-script notices; installation and
required checks still completed. No dependency version or allowlist was changed.
The full owned tree measured 943,784 KiB (921.7 MiB), including 394,544 KiB of
root dependencies and 442,148 KiB under `.npm/papi-200`. The forecast remains
1,792 MiB plus separate 128-MiB controls and 128-MiB reserve; no deletion credit
or borrowed environment was used.

Executed coverage remains macOS ARM64 only. Linux, Windows link privileges and
Android were not exercised. Path resolution and size checks are not a claim of
an OS sandbox or protection against hostile concurrent symlink replacement.
Independent candidate review and actual-basis integration validation remain
outstanding; this report does not establish whole-release upstream parity.


## Intended-target revision

This revision resolved the directory-link-plus-`..` defect. Its unqualified
completion conclusion was later superseded by the accepted case-equivalence
finding below; the target-selection correction remains in place.

The owner accepted one bounded revision after independent review superseded its
initial clean conclusion. A benign all-internal fixture showed the first
candidate loading and modifying an unrelated existing JSON while leaving the
intended target absent. This is a target-selection/data-preservation defect,
not a hostile concurrent-link-swap or OS-sandbox requirement.

The existing settings-manager suite now adds two public-path cases: the intended
file is missing or already exists. A directory alias points to `physical/nested`;
the settings file link contains `../../alias/../generated.json`. Native reads
establish the intended location before `SettingsManager.create`,
`setProjectExtensionPaths`, `flush` and `reload` exercise actual storage. Both
cases verify intended data, retained link spelling, unrelated bytes and errors.
The tests use only disposable files and the existing teardown.

The private project resolver now resolves each parent before interpreting its
next component. Raw link contents are not passed through lexical normalization
before their directory links are followed. `.`/`..` require an existing directory
before traversal; ordinary missing descendants remain creatable. This fixes the
observed behavior without changing public APIs, lock/write handling, limits,
error reporting, global/custom/in-memory storage or the atomic-file utility.
It does not claim a separate Node bug or assign the original failure to one
unproved runtime route through `realpathSync` versus `path.resolve`.

Failure sensitivity and restoration:

- Exact reviewed source SHA-256
  `427d1442da7d11660557e9b87b4a580f2ec15634a6360adef551e56132def810`
  with the entire changed test file produced two real wrong-theme failures and
  111 passes. Both cases read `unrelated`, not the intended/missing value.
- After authoring the correction, temporarily restored those exact reviewed
  bytes. Selecting just the two new cases again produced the same failures;
  111 other cases were deselected by the command, not skipped in source.
- Restored the corrected source byte-for-byte, SHA-256
  `5cf5fc5b71abbe76034d4ad33652e0f5b4ed3e649411490758dc90042abe1c8d`.
  The complete changed file passed 113 tests. Both focused files passed 118;
  serial shuffle seeds 17 and 29 each passed 118, inspected in order with no
  retry-to-green. Prior original-source RED evidence above remains historical;
  unrelated mutations were not repeated.

Commands from `packages/coding-agent`:

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts -t "PAPI-200 follows a link"
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/settings-manager-bug.test.ts
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/settings-manager-bug.test.ts --no-file-parallelism --sequence.shuffle --sequence.seed=17
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/settings-manager-bug.test.ts --no-file-parallelism --sequence.shuffle --sequence.seed=29
```

The same owned Node 22.14.0, npm 11.19.0, installed dependencies/cache/TMP were
reused without reinstalling or changing dependencies. Before allocation the
owned tree was 943,584 KiB (~921.5 MiB), with 49,634 MiB host space available;
forecast remains 1,792 MiB plus separate 128-MiB controls and 128-MiB reserve.
No borrowed environment or deletion credit. Local complete logs use the
`revision-` prefix under `.npm/papi-200/validation`.

Coverage remains macOS ARM64 only, not the full suite, other platforms, a
sandbox or hostile concurrent link replacement. The original `976fe8c` basis is
unchanged; later actual-basis integration still requires checks. The revised
candidate awaits independent review; lifecycle status remains In Progress.

Full repository `check` and standalone `check:test-policy` passed using the root
commands above. The complete check inspected 939 files, formatted only the new
test layout, and completed type checking, installer, 31 push-guard cases and
browser smoke with no diagnostics. A final focused run after formatting passed
all 118 tests. `git diff --check` passed. No full test-suite or live-provider run
is claimed.


## Filesystem case-equivalence revision

Independent review of `4e6b35baaf97b784a3bda8b1e07e3449ba3007c2` found one
supported-path defect on the actual case-insensitive macOS filesystem. An
internal settings link used `mixedproject` where the project root was spelled
`MixedProject`. Native read-through and matching device/inode values established
that it reached the contained target, but public settings loading returned no
theme and saving was refused as outside. The owner accepted one bounded
correction; prior unqualified completion/AC1/2 claims were reopened first in the
native task, without changing its In Progress lifecycle status.

The existing component-based containment check now also recognizes the physical
project root by matching its device/inode to an existing resolved target ancestor
when the spellings compare outside. Missing descendants are still checked through
their existing ancestors. This is a project-only containment correction, not
blanket lowercasing, a new resolver or a trust framework. The component resolver,
including link-before-`..` handling, is unchanged. So are lock/read/write handling,
the inclusive 4,194,304-byte checks, public APIs and global/custom/in-memory rules.

Two cases in the existing suite exercise file and parent-directory links. Both
create their own `MixedProject` and `mixedproject` directories, determine native
directory identity, and unconditionally run public create/write/flush/reload.
On an insensitive filesystem they must load and update the contained target
without replacing the link. On a sensitive filesystem those directories are
distinct: the same operations must refuse the outside target and preserve its
bytes. There is no environment-gated return or source skip. Native reads and file
identity, retained link spelling, unrelated bytes, unrelated JSON fields and
settings errors are checked. Existing teardown removes the disposable tree.

Failure sensitivity and restoration on this macOS ARM64 host:

- Exact reviewed production SHA-256
  `5cf5fc5b71abbe76034d4ad33652e0f5b4ed3e649411490758dc90042abe1c8d`
  produced two substantive missing-theme failures and 113 passes in the whole
  changed file. Native read/identity assertions succeeded before those failures.
- After authoring the correction, restored those exact reviewed bytes and ran
  just the two new cases. Both failed for the same reason; 113 other cases were
  deselected by CLI, not skipped in source.
- Restored the corrected production bytes exactly, SHA-256
  `044415f6e7d69cda265653de8d9056af9b47903df89a7da999cbde760b4ba9c6`.
  The whole changed file passed 115 tests. Both focused files passed 120 tests;
  serial shuffle seeds 17 and 29 each passed 120, inspected in order. Valid
  historical RED/control evidence above was reused without unrelated mutations.

From `packages/coding-agent`:

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts -t "PAPI-200 honors filesystem case equivalence"
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/settings-manager-bug.test.ts
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/settings-manager-bug.test.ts --no-file-parallelism --sequence.shuffle --sequence.seed=17
npx tsx ../../node_modules/vitest/dist/cli.js --run test/settings-manager.test.ts test/settings-manager-bug.test.ts --no-file-parallelism --sequence.shuffle --sequence.seed=29
```

Reuse the root check and standalone test-policy commands above. Complete local
logs have the `case-` prefix under `.npm/papi-200/validation`. The same owned
Node 22.14.0, npm 11.19.0, dependencies/cache/TMP were reused with no reinstall,
borrowed environment or dependency changes. Before allocation, the full owned
tree measured 944,152 KiB and host free space 53,044 MiB. Retained forecast:
1,792 MiB task plus separate 128-MiB controls and 128-MiB reserve; no deletion
credit.

Executed coverage is macOS ARM64 on its actual case-insensitive filesystem.
The case-sensitive assertion branch has not been executed here; Linux, Windows
and Android remain untested. No full-suite, live-provider, OS-sandbox or hostile
concurrent-link-swap coverage is claimed. The Episode retains the original
`976fe8c` basis; later integration into current main still needs actual-basis
validation. Candidate review and lifecycle acceptance remain with the owner.

Full repository `check` and standalone `check:test-policy` passed with complete
output retained. Check inspected 939 files, formatted the new test import, and
completed type checking, installer, 31 push-guard cases and browser smoke with
no diagnostics. The final post-format focused run passed all 120 tests;
`git diff --check` passed. These runs do not establish independent acceptance.


## Refusal-state test correction

The owner accepted one **test/evidence-only** correction after review of
`e47fb36df06a13f16c5ba7281b3964ee7cba48c0`. The first clean review conclusion
was superseded for a test defect, not a production defect. In the two
case-equivalence cases, the distinct-directory (`sameRoot=false`) branch
incorrectly expected empty project settings after a setter, flush and refused
reload. `saveProjectSettings` stores the extensions in memory before returning
on a load error; a failed reload retains that state. The correct expectation is
`{ extensions: ["./updated.ts"] }`, not `{}`. No production behavior was changed
or in-memory state cleared to satisfy the old assertion.

The six existing outside-file/parent-link cases now also check the retained
pre-/post-reload state, project errors, unchanged outside bytes and retained
link spelling. Their load cases exercise the relevant outside-state behavior
on this actual Mac without requiring a case-sensitive filesystem. Reload/save
cases additionally retain the previously loaded local theme. The positive
case-equivalence expectation and earlier link-before-`..` tests are unchanged.
No new test file, platform resource, source skip or conditional return was added.

A targeted check temporarily applied the old empty-state expectation to the two
actual outside-load fixtures after reload. Both failed with the concrete retained
`extensions` value; four other selected outside cases passed and 109 cases were
CLI-deselected. The corrected test bytes were restored exactly, and both focused
files passed 120 tests. This demonstrates the false assertion on real outside
fixtures, **not** a production RED or execution of the case-sensitive branch.
Valid earlier production RED/restoration/GREEN evidence remains above; no
production mutations were repeated. Production SHA-256 remains
`044415f6e7d69cda265653de8d9056af9b47903df89a7da999cbde760b4ba9c6`.

Validation with the same owned Node 22.14.0/npm 11.19.0 environment:

- Direct modified file: 115 passed.
- Both focused files: 120 passed.
- Serial shuffle seeds 17 and 29: 120 passed each, inspected in order.
- Full repository `check` and standalone `check:test-policy`: passed with complete
  output retained. Check formatted only the new ternary layout, inspected 939
  files with no diagnostics, and completed type checking, installer, 31 push-guard
  cases and browser smoke. A final post-format direct run passed all 115 tests.
- `git diff --check`: passed. No full test-suite run is claimed.

Use the direct/focused/serial commands in the previous section. The targeted
assertion check used the same direct command with `-t "refuses an outside"`.
Complete local logs use `test-state-` under `.npm/papi-200/validation`.
Before allocation the owned tree measured 944,352 KiB and host free space
53,145 MiB. The retained forecast is 1,792 MiB task plus separate 128-MiB
controls and 128-MiB reserve; no reinstall, borrowing or deletion credit.

Coverage remains actual macOS ARM64, case-insensitive filesystem. Real outside
fixtures ran, but the `sameRoot=false` case-equivalence branch itself did not;
no Linux, Windows, Android, case-sensitive-filesystem, full-suite, sandbox or
hostile-race coverage is claimed. Production remains on the original `976fe8c`
basis. Independent candidate acceptance and actual-current-main integration
validation remain outstanding; lifecycle stays In Progress.


## Combined-main readiness validation

The owner and Root accepted test-only candidate
`576f1bce324c80abdcc0a136dc5d6b10478060ba` with production
`e47fb36df06a13f16c5ba7281b3964ee7cba48c0` after personal and actual
GPT-6.1 Sol/MAX independent review. This supersedes the preceding owner-review
wait, not the historical fixture observations or platform limits.

One newly authorized private-branch intake combines that accepted candidate
with published main `be76f0cad197e04d7098c0d798ac27a9c4736050` (tree
`2daf317bc0344e92f1207cc3105c72843472c1ba`) by an ordinary non-squash merge.
The merge parents are the accepted `576f1bce3` candidate and `be76f0cad`.
Original Episode base `976fe8c569a001ad87d6d524364a3345471fc927`, integration
branch `main`, operation, branch, worktree, provider and account remain unchanged.
This is not a merge into product main or release/activation authority.

The only conflict was adjacent additions in `settings-manager.test.ts`.
Both complete test groups were retained, with their closing delimiters aligned:
P200 project-boundary tests are unchanged, and all 59 incoming lines of the P27
Python-timeout group remain unchanged. The shared source and settings docs
merged automatically. The only source difference from the accepted P200
candidate is the incoming P27 getter normalization/truncation/clamp. Accepted
project-storage logic, including link-before-`..`, native case equivalence,
containment, inclusive 4-MiB checks and refusal-state behavior, is unchanged.
The historical whole-module SHA is not the integrated module SHA.

Against the intake target, exactly the five existing P200 paths differ:
this assessment, the P200 changelog fragment, settings documentation,
`src/core/settings-manager.ts`, and `test/settings-manager.test.ts` under
`packages/coding-agent`. All other target content is identical, retaining its
runtime/daemon/UI/auth/session outcomes, contract, Pi-only fixes ledger,
version metadata and `test:kernel` script. The P27 timeout getter, full test
group, documentation and runtime fields remain present. `atomic-file.ts` and
dependency lockfile are unchanged. No P27 functionality or other main behavior
was altered to obtain green.

Validation ran against the actual combined tree using the commands above:

- Whole `settings-manager.test.ts`: 136 passed.
- Both focused files: 141 passed.
- Serial shuffle seeds 17 and 29: 141 passed each, inspected in order.
- Full repository `check`: passed, 939 files with no fixes or diagnostics,
  including type checking, test policy, installer, 31 push-guard cases and
  browser smoke.
- Standalone `check:test-policy` and `git diff --check`: passed.

Complete local output is under `.npm/papi-200/validation/intake-*.log`.
Accepted historical production RED/restoration, directory-link-plus-`..`,
case-equivalence and false-test-assertion evidence was reused, not repeated.
No new production mutation, probe, reviewer or runtime environment was added.
The owned Node 22.14.0/npm 11.19.0/dependencies/cache/TMP were reused without
reinstallation or borrowing. After checks the owned tree measured 945,076 KiB,
including 441,848 KiB owned `.npm` and 68,116 KiB task clone. Retained task
forecast is 1,792 MiB within 2 GiB, plus separate 128-MiB controls and 128-MiB
host reserve; existing holds remain and no deletion credit was used.

Executed coverage is actual macOS ARM64 on a case-insensitive filesystem,
including real outside fixtures. The case-sensitive branch, other platforms,
full suite, live providers, sandbox and hostile-race coverage are not claimed.
This establishes bounded combined-candidate evidence only. Native status stays
In Progress and existing AC states stay unchanged. Final merge/tree/publication
identifiers are recorded in the native task; owner review and product-main
publication remain separate. No main merge/push, release, tag, installation,
activation or cleanup was performed.
