import { spawn } from "node:child_process";
import { appendFile, mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_SESSION_DIR } from "../src/config.js";
import { canonicalSessionPath } from "../src/core/session-lease.js";
import { getSessionArtifactsRoot, SessionManager } from "../src/core/session-manager.js";
import {
	listPersistentShells as listCatalogShells,
	persistentShellCatalogRoots,
	readPersistentShellOutput as readCatalogOutput,
	readPersistentShellInventory,
	stopPersistentShell as stopCatalogShell,
} from "../src/modes/daemon/persistent-shell-service.js";
import { RlmSpawnLedger, withPassiveRlmDescendantInfos } from "../src/modes/daemon/rlm-ledger.js";
import * as childProcess from "../src/utils/child-process.js";
import { persistentShellTestPython } from "./fixtures/persistent-shell-runtime.js";

const runtime = fileURLToPath(new URL("../../../prime-agent-runtime", import.meta.url));
let python: string;
let temp: string;
let artifacts: string;
let fixtureRoots: Map<string, string>;
const listPersistentShells = (known: ReadonlySet<string>, sessionDir?: string) =>
	listCatalogShells(known, sessionDir, fixtureRoots);
const readPersistentShellOutput = (session: string, shell: string, sessionDir?: string) =>
	readCatalogOutput(session, shell, sessionDir, fixtureRoots);
const stopPersistentShell = (session: string, shell: string, sessionDir?: string) =>
	stopCatalogShell(session, shell, sessionDir, fixtureRoots);

async function completed(
	sessionId: string,
	shellId: string,
	output: string,
	artifactRoot = artifacts,
	catalog = join(temp, "sessions"),
): Promise<string> {
	fixtureRoots.set(sessionId, join(artifactRoot, sessionId, "persistent-shells"));
	const record = join(artifactRoot, sessionId, "persistent-shells", sessionId, shellId);
	await mkdir(record, { recursive: true });
	await writeFile(
		join(record, "request.json"),
		JSON.stringify({ schemaVersion: 1, sessionId, shellId, creatingCatalog: canonicalSessionPath(catalog) }),
	);
	await writeFile(join(record, "output"), output);
	await writeFile(
		join(record, "result.json"),
		JSON.stringify({
			schemaVersion: 1,
			sessionId,
			shellId,
			exitCode: 7,
			duration: 0.25,
			outputBytes: Buffer.byteLength(output),
		}),
	);
	return record;
}

async function livePair() {
	fixtureRoots.set("owner", join(artifacts, "owner", "persistent-shells"));
	const driver = spawn(
		python,
		[
			"-u",
			"-c",
			`
import json, shlex, socket, subprocess, sys
from pathlib import Path
from rlm._persistent_shell import prepare, launch, load_completed, stop_shell, _bind_catalog
root = Path(sys.argv[1])
_bind_catalog(str(root), "owner", sys.argv[2])
listeners, gates, records, workers = [], [], [], []
try:
    for label in ("first", "second"):
        listener = socket.socket()
        listener.bind(("127.0.0.1", 0))
        listener.listen(1)
        listener.settimeout(10)
        listeners.append(listener)
        toy = "import socket,sys; s=socket.create_connection(('127.0.0.1'," + str(listener.getsockname()[1]) + ")); s.sendall(b'ready'); s.recv(1); print(" + repr(label) + "); sys.exit(7)"
        record = prepare(root, "owner", "exec " + shlex.quote(sys.executable) + " -c " + shlex.quote(toy))
        records.append(record)
        workers.append(launch(record, quiet=True))
        gate, _ = listener.accept()
        gates.append(gate)
        assert gate.recv(5) == b"ready"
    print(json.dumps({"shellIds": [r.shell_id for r in records]}), flush=True)
    sys.stdin.readline()
finally:
    for gate in gates:
        try: gate.sendall(b"x")
        except OSError: pass
        gate.close()
    for listener in listeners: listener.close()
    for record, worker in zip(records, workers):
        try: worker.wait(timeout=10)
        except subprocess.TimeoutExpired:
            stop_shell(record)
            worker.wait(timeout=10)
    results = [load_completed(r) for r in records]
    print(json.dumps({"results": [{"exitCode": r.exit_code, "output": r.output} for r in results]}), flush=True)
`,
			join(artifacts, "owner", "persistent-shells"),
			join(temp, "sessions"),
		],
		{
			cwd: runtime,
			env: { ...process.env, PYTHONPATH: join(runtime, "src") },
			stdio: ["pipe", "pipe", "pipe"],
		},
	);
	const reader = createInterface({ input: driver.stdout });
	const lines = reader[Symbol.asyncIterator]();
	let errors = "";
	driver.stderr.on("data", (chunk: Buffer) => {
		errors += chunk.toString();
	});
	const exited = new Promise<void>((resolveExit, reject) => {
		driver.once("error", reject);
		driver.once("exit", (code) =>
			code === 0 ? resolveExit() : reject(new Error(`fixture exit ${code}: ${errors}`)),
		);
	});
	let finished = false;
	try {
		const ready = await Promise.race([
			lines.next(),
			exited.then(() => {
				throw new Error("fixture exited before readiness");
			}),
		]);
		if (ready.done) throw new Error(`fixture missing readiness: ${errors}`);
		const { shellIds } = JSON.parse(ready.value) as { shellIds: [string, string] };
		return {
			shellIds,
			async finish() {
				finished = true;
				driver.stdin.end("finish\n");
				const result = await lines.next();
				await exited;
				if (result.done) throw new Error("fixture missing completion");
				return (JSON.parse(result.value) as { results: { exitCode: number; output: string }[] }).results;
			},
			async close() {
				if (!finished) driver.stdin.end();
				try {
					await exited;
				} finally {
					reader.close();
				}
			},
		};
	} catch (error) {
		driver.stdin.end();
		try {
			await exited;
		} finally {
			reader.close();
		}
		throw error;
	}
}

describe("PAPI-26 persistent shell read-only service", () => {
	beforeAll(async () => {
		python = await persistentShellTestPython();
	}, 120_000);

	beforeEach(async () => {
		temp = await mkdtemp(join(tmpdir(), "persistent-shell-service-"));
		const sessions = join(temp, "sessions");
		artifacts = getSessionArtifactsRoot(sessions);
		fixtureRoots = new Map();
		vi.stubEnv(ENV_SESSION_DIR, sessions);
		vi.stubEnv("PRIME_AGENT_KERNEL_PYTHON", python);
		vi.stubEnv("PYTHONPATH", join(runtime, "src"));
	});
	afterEach(async () => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
		await rm(temp, { recursive: true, force: true });
	});

	it.each(["legacy.id", "legacy id", "legacy-π"])(
		"PAPI-26 filters shell-ineligible saved ID %j without losing eligible records",
		async (id) => {
			const sessionDir = join(temp, "sessions");
			for (const savedId of [id, "eligible"]) {
				const session = SessionManager.create(temp, sessionDir);
				session.newSession({ id: savedId });
				session.flushNow();
			}
			await completed("eligible", "job", "eligible output");
			const saved = await SessionManager.listAll(undefined, sessionDir);
			expect(saved.map((session) => session.id).sort()).toEqual([id, "eligible"].sort());
			const roots = await persistentShellCatalogRoots(sessionDir, saved, []);
			const known = new Set(saved.map((session) => session.id));
			expect((await listCatalogShells(known, sessionDir, roots)).map((shell) => shell.sessionId)).toEqual([
				"eligible",
			]);
			await expect(readCatalogOutput("eligible", "job", sessionDir, roots)).resolves.toMatchObject({
				output: "eligible output",
			});
			await expect(readCatalogOutput(id, "job", sessionDir, roots)).rejects.toThrow(
				"Persistent shell read unavailable",
			);
			await expect(stopCatalogShell(id, "job", sessionDir, roots)).rejects.toThrow(
				"Persistent shell stop unavailable",
			);
		},
	);

	it("PAPI-26 retains a ledger-linked roster child when its parent has no saved row", async () => {
		const sessionDir = join(temp, "sessions");
		await mkdir(sessionDir);
		// An existing parent file with no readable header is not a saved roster row.
		await writeFile(join(sessionDir, "missing-parent.jsonl"), "");
		const childDir = join(artifacts, "missing-parent", "sub-1234abcd");
		const child = SessionManager.create(temp, childDir);
		child.flushNow();
		const id = child.getSessionId();
		await completed(id, "job", "ledger child output", getSessionArtifactsRoot(childDir));
		const ledger = new RlmSpawnLedger(join(temp, "agent"), sessionDir);
		await ledger.appendSpawn({
			childId: "sub-1234abcd",
			parent: join(sessionDir, "missing-parent.jsonl"),
			child: child.getSessionFile()!,
			depth: 1,
			name: "surviving child",
		});
		const saved = await SessionManager.listAll(undefined, sessionDir);
		const roster = await withPassiveRlmDescendantInfos(saved, ledger);
		expect(roster.map((session) => session.id)).toEqual([id]);
		const roots = await persistentShellCatalogRoots(sessionDir, saved, await ledger.edges(true));
		const known = new Set(roster.map((session) => session.id));
		expect(await listCatalogShells(known, sessionDir, roots)).toEqual([
			expect.objectContaining({ sessionId: id, ownership: "owned", ownerSessionId: id }),
		]);
		await expect(readCatalogOutput(id, "job", sessionDir, roots)).resolves.toMatchObject({
			output: "ledger child output",
		});
	});

	it("PAPI-26 requires catalog attribution before inventory, output or stop", async () => {
		await completed("session", "job", "private");
		await expect(listCatalogShells(new Set(["session"]))).rejects.toThrow("Persistent shell read unavailable");
		await expect(readCatalogOutput("session", "job")).rejects.toThrow("Persistent shell read unavailable");
		await expect(stopCatalogShell("session", "job")).rejects.toThrow("Persistent shell stop unavailable");
	});

	it("PAPI-26 stops only the selected authenticated live job through the real bridge", async () => {
		const pair = await livePair();
		try {
			const [first, second] = pair.shellIds;
			expect(await stopPersistentShell("owner", first)).toEqual({
				sessionId: "owner",
				shellId: first,
				stopped: true,
			});
			const shells = await listPersistentShells(new Set(["owner"]));
			expect(shells).toEqual(
				expect.arrayContaining([
					expect.objectContaining({ shellId: first, state: "completed" }),
					expect.objectContaining({ shellId: second, state: "running" }),
				]),
			);
			await expect(stopPersistentShell("owner", first)).rejects.toThrow("Persistent shell stop unavailable");
			const results = await pair.finish();
			expect(results[0].exitCode).toBeLessThan(0);
			expect(results[0].output).toBe("");
			expect(results[1]).toEqual({ exitCode: 7, output: "second\n" });
		} finally {
			await pair.close();
		}
	});

	it("PAPI-26 rejected missing, mismatched, unverifiable and unsafe stops affect neither live job", async () => {
		const pair = await livePair();
		try {
			const [first, second] = pair.shellIds;
			const firstRecord = join(artifacts, "owner", "persistent-shells", "owner", first);
			const endpointPath = join(firstRecord, "endpoint.json");
			const requestPath = join(firstRecord, "request.json");
			const endpoint = await readFile(endpointPath, "utf8");
			const request = await readFile(requestPath, "utf8");
			for (const [session, shell] of [
				["missing", first],
				["owner", "missing"],
				["../owner", first],
				["owner", "../escape"],
			]) {
				await expect(stopPersistentShell(session, shell)).rejects.toThrow("Persistent shell stop unavailable");
			}
			await writeFile(endpointPath, JSON.stringify({ ...JSON.parse(endpoint), shellId: second }));
			await expect(stopPersistentShell("owner", first)).rejects.toThrow("Persistent shell stop unavailable");
			const secondEndpoint = await readFile(
				join(artifacts, "owner", "persistent-shells", "owner", second, "endpoint.json"),
				"utf8",
			);
			await writeFile(endpointPath, JSON.stringify({ ...JSON.parse(secondEndpoint), shellId: first }));
			await expect(stopPersistentShell("owner", first)).rejects.toThrow("Persistent shell stop unavailable");
			const secondRequest = JSON.parse(
				await readFile(join(artifacts, "owner", "persistent-shells", "owner", second, "request.json"), "utf8"),
			) as { token: string };
			await writeFile(requestPath, JSON.stringify({ ...JSON.parse(request), token: secondRequest.token }));
			await expect(stopPersistentShell("owner", first)).rejects.toThrow("Persistent shell stop unavailable");
			await writeFile(endpointPath, endpoint);
			await writeFile(requestPath, JSON.stringify({ ...JSON.parse(request), token: "0".repeat(64) }));
			await expect(stopPersistentShell("owner", first)).rejects.toThrow("Persistent shell stop unavailable");
			await writeFile(requestPath, request);
			expect(await pair.finish()).toEqual([
				{ exitCode: 7, output: "first\n" },
				{ exitCode: 7, output: "second\n" },
			]);
		} finally {
			await pair.close();
		}
	});

	it("PAPI-26 imports the app-managed bridge in isolated Python with positive runtime origins", async () => {
		await completed("session", "job", "isolated output");
		const ambient = join(temp, "ambient");
		await mkdir(ambient);
		vi.stubEnv("PYTHONPATH", ambient);
		const originsFile = join(temp, "origins.json");
		const execute = childProcess.execFileHidden;
		const probe = [
			"import json, pathlib, rlm, runpy, sys",
			"pathlib.Path(sys.argv[1]).write_text(json.dumps({'runtime': rlm.__file__, 'json': json.__file__, 'paths': sys.path, 'isolated': sys.flags.isolated, 'noUserSite': sys.flags.no_user_site, 'ignoreEnvironment': sys.flags.ignore_environment, 'basePrefix': sys.base_prefix}))",
			"sys.argv = sys.argv[2:]",
			"runpy.run_module(sys.argv[0], run_name='__main__')",
		].join("; ");
		// Observe origins inside the real bridge process, retaining its interpreter flags.
		vi.spyOn(childProcess, "execFileHidden").mockImplementation((file, args, options, callback) => {
			const moduleIndex = args.indexOf("-m");
			return execute(
				file,
				[...args.slice(0, moduleIndex), "-c", probe, originsFile, ...args.slice(moduleIndex + 1)],
				options,
				callback,
			);
		});
		expect(await readPersistentShellOutput("session", "job")).toEqual({
			sessionId: "session",
			shellId: "job",
			output: "isolated output",
		});
		const origins = JSON.parse(await readFile(originsFile, "utf8")) as {
			runtime: string;
			json: string;
			paths: string[];
			isolated: number;
			noUserSite: number;
			ignoreEnvironment: number;
			basePrefix: string;
		};
		expect(origins.runtime).toBe(await realpath(join(runtime, "src", "rlm", "__init__.py")));
		expect(origins.json.startsWith(join(origins.basePrefix, "lib"))).toBe(true);
		expect(origins).toMatchObject({ isolated: 1, noUserSite: 1, ignoreEnvironment: 1 });
		expect(origins.paths).not.toContain(ambient);
		expect(origins.paths).not.toContain(process.cwd());
		expect(origins.paths).not.toContain("");
	});

	it("joins saved idle owners and verified orphans and isolates sessions and jobs through the real bridge", async () => {
		const first = await completed("saved-idle", "job-one", "first π\n");
		await completed("saved-idle", "job-two", "second\n");
		await completed("deleted-owner", "job-one", "orphan\n");
		const before = await readFile(join(first, "result.json"), "utf8");
		expect(await listPersistentShells(new Set(["saved-idle"]))).toEqual([
			{
				sessionId: "deleted-owner",
				shellId: "job-one",
				state: "completed",
				ownership: "orphan",
				exitCode: 7,
				duration: 0.25,
			},
			{
				sessionId: "saved-idle",
				shellId: "job-one",
				state: "completed",
				ownership: "owned",
				ownerSessionId: "saved-idle",
				exitCode: 7,
				duration: 0.25,
			},
			{
				sessionId: "saved-idle",
				shellId: "job-two",
				state: "completed",
				ownership: "owned",
				ownerSessionId: "saved-idle",
				exitCode: 7,
				duration: 0.25,
			},
		]);
		expect(await readPersistentShellOutput("saved-idle", "job-one")).toEqual({
			sessionId: "saved-idle",
			shellId: "job-one",
			output: "first π\n",
		});
		expect(await readPersistentShellOutput("saved-idle", "job-two")).toEqual({
			sessionId: "saved-idle",
			shellId: "job-two",
			output: "second\n",
		});
		expect(await readPersistentShellOutput("deleted-owner", "job-one")).toEqual({
			sessionId: "deleted-owner",
			shellId: "job-one",
			output: "orphan\n",
		});
		expect(await readFile(join(first, "result.json"), "utf8")).toBe(before);
	});

	it("finds established nested child artifacts but never arbitrary directory trees", async () => {
		const childSessions = join(artifacts, "parent", "sub-1234abcd");
		await completed("child-uuid", "child-job", "child", getSessionArtifactsRoot(childSessions));
		const grandchildSessions = join(childSessions, "sub-deadbeef");
		await completed("grandchild-uuid", "child-job", "grandchild", getSessionArtifactsRoot(grandchildSessions));
		await completed("outside", "job", "hidden", join(artifacts, "parent", "arbitrary", "session-artifacts"));
		expect(
			(await listPersistentShells(new Set(["child-uuid", "grandchild-uuid"]))).map(({ sessionId, ownership }) => ({
				sessionId,
				ownership,
			})),
		).toEqual([
			{ sessionId: "child-uuid", ownership: "owned" },
			{ sessionId: "grandchild-uuid", ownership: "owned" },
		]);
		expect(await readPersistentShellOutput("grandchild-uuid", "child-job")).toEqual({
			sessionId: "grandchild-uuid",
			shellId: "child-job",
			output: "grandchild",
		});
		await expect(readPersistentShellOutput("outside", "job")).rejects.toThrow("Persistent shell read unavailable");
	});

	it("uses the daemon-selected custom saved-session root instead of the environment root", async () => {
		const selected = join(temp, "selected", "sessions");
		await completed("selected", "job", "selected", getSessionArtifactsRoot(selected), selected);
		await completed("environment", "job", "environment");
		expect((await listPersistentShells(new Set(["selected"]), selected)).map((row) => row.sessionId)).toEqual([
			"selected",
		]);
		expect(await readPersistentShellOutput("selected", "job", selected)).toEqual({
			sessionId: "selected",
			shellId: "job",
			output: "selected",
		});
		await expect(readPersistentShellOutput("environment", "job", selected)).rejects.toThrow(
			"Persistent shell read unavailable",
		);
	});

	it("reads only the selected job even when another record has an unsafe output link", async () => {
		await completed("session", "selected", "selected");
		const other = await completed("session", "other", "other");
		await rm(join(other, "output"));
		await symlink(join(temp, "outside"), join(other, "output"));
		expect(await readPersistentShellOutput("session", "selected")).toEqual({
			sessionId: "session",
			shellId: "selected",
			output: "selected",
		});
	});

	it("honors the durable completion byte boundary, not trailing output bytes", async () => {
		const record = await completed("session", "job", "sealed");
		await appendFile(join(record, "output"), "not-completed");
		expect(await readPersistentShellOutput("session", "job")).toEqual({
			sessionId: "session",
			shellId: "job",
			output: "sealed",
		});
	});

	it.each(["wrong-owner", "truncated", "missing-result"])(
		"does not verify unavailable %s rows as orphans",
		async (damage) => {
			const record = await completed("session", "job", "sealed");
			if (damage === "wrong-owner")
				await writeFile(
					join(record, "result.json"),
					JSON.stringify({
						schemaVersion: 1,
						sessionId: "other",
						shellId: "job",
						exitCode: 0,
						duration: 0,
						outputBytes: 6,
					}),
				);
			if (damage === "truncated") await writeFile(join(record, "output"), "x");
			if (damage === "missing-result") await rm(join(record, "result.json"));
			expect(await listPersistentShells(new Set())).toEqual([
				{ sessionId: "session", shellId: "job", state: "unavailable", ownership: "unverified" },
			]);
			await expect(readPersistentShellOutput("session", "job")).rejects.toThrow("Persistent shell read unavailable");
		},
	);

	it.each(["../escape", "a/b", "a\\b", "", ".", "..", "a\0b"])(
		"rejects unsafe record identity %j",
		async (identity) => {
			await completed("session", "job", "secret");
			await expect(stopPersistentShell(identity, "job")).rejects.toThrow("Persistent shell stop unavailable");
			await expect(stopPersistentShell("session", identity)).rejects.toThrow("Persistent shell stop unavailable");
			await expect(readPersistentShellOutput(identity, "job")).rejects.toThrow("Persistent shell read unavailable");
			await expect(readPersistentShellOutput("session", identity)).rejects.toThrow(
				"Persistent shell read unavailable",
			);
		},
	);

	it.each(["artifacts", "owner", "shell-root", "record", "output"])(
		"rejects a symlink at %s without reading outside the managed tree",
		async (target) => {
			const record = await completed("session", "job", "secret");
			const paths = {
				artifacts,
				owner: join(artifacts, "session"),
				"shell-root": join(artifacts, "session", "persistent-shells"),
				record,
				output: join(record, "output"),
			};
			const path = paths[target as keyof typeof paths];
			const outside = join(temp, "outside");
			await rename(path, outside);
			await symlink(outside, path);
			await expect(listPersistentShells(new Set())).rejects.toThrow("Persistent shell read unavailable");
			await expect(stopPersistentShell("session", "job")).rejects.toThrow("Persistent shell stop unavailable");
			await expect(readPersistentShellOutput("session", "job")).rejects.toThrow("Persistent shell read unavailable");
		},
	);

	it.each(["legacy", "public", "nested"])(
		"PAPI-26 keeps verified live rows usable beside an ordinary unbound %s record",
		async (kind) => {
			const pair = await livePair();
			try {
				const sessionDir = join(temp, "sessions");
				let request: string;
				if (kind === "legacy") {
					const record = await completed("legacy", "unknown", "original output");
					request = join(record, "request.json");
					await writeFile(request, JSON.stringify({ schemaVersion: 1, sessionId: "legacy", shellId: "unknown" }));
				} else {
					const root =
						kind === "nested"
							? join(artifacts, "owner", "sub-1234abcd", "session-artifacts", "public", "persistent-shells")
							: join(artifacts, "public", "persistent-shells");
					request = await new Promise<string>((resolveRequest, reject) => {
						childProcess.execFileHidden(
							python,
							[
								"-I",
								"-c",
								"from pathlib import Path; import sys; from rlm._persistent_shell import prepare; r=prepare(Path(sys.argv[1]), 'public', 'printf ordinary'); print(r.directory / 'request.json')",
								root,
							],
							{ encoding: "utf8" },
							(error, stdout) => (error ? reject(error) : resolveRequest(stdout.trim())),
						);
					});
				}
				const before = await readFile(request);
				await completed("foreign", "foreign", "foreign output", artifacts, join(temp, "other-catalog"));
				const result = await readPersistentShellInventory(new Set(["owner"]), sessionDir, fixtureRoots);
				expect(result.incomplete).toBe(true);
				expect(result.shells).toHaveLength(2);
				expect(result.shells.map((shell) => shell.shellId).sort()).toEqual([...pair.shellIds].sort());
				expect(result.shells.every((shell) => shell.state === "running" && shell.ownerSessionId === "owner")).toBe(
					true,
				);
				const [first, second] = pair.shellIds;
				await expect(readPersistentShellOutput("owner", second)).resolves.toMatchObject({
					sessionId: "owner",
					shellId: second,
				});
				await expect(stopPersistentShell("owner", first)).resolves.toEqual({
					sessionId: "owner",
					shellId: first,
					stopped: true,
				});
				await expect(readPersistentShellOutput("foreign", "foreign")).rejects.toThrow(
					"Persistent shell read unavailable",
				);
				await expect(stopPersistentShell("foreign", "foreign")).rejects.toThrow(
					"Persistent shell stop unavailable",
				);
				const unknown = JSON.parse(before.toString()) as { sessionId: string; shellId: string };
				await expect(readPersistentShellOutput(unknown.sessionId, unknown.shellId)).rejects.toThrow(
					"Persistent shell read unavailable",
				);
				await expect(stopPersistentShell(unknown.sessionId, unknown.shellId)).rejects.toThrow(
					"Persistent shell stop unavailable",
				);
				expect(await readFile(request)).toEqual(before);
				const results = await pair.finish();
				expect(results[0].exitCode).toBeLessThan(0);
				expect(results[1]).toEqual({ exitCode: 7, output: "second\n" });
			} finally {
				await pair.close();
			}
		},
	);

	it("PAPI-26 distinguishes unknown-only coverage from complete, empty and proven-foreign inventories", async () => {
		const read = () => readPersistentShellInventory(new Set(), join(temp, "sessions"), fixtureRoots);
		expect(await read()).toEqual({ shells: [], incomplete: false });
		await completed("foreign", "job", "foreign", artifacts, join(temp, "foreign"));
		expect(await read()).toEqual({ shells: [], incomplete: false });
		const record = await completed("legacy", "job", "legacy");
		await writeFile(
			join(record, "request.json"),
			JSON.stringify({ schemaVersion: 1, sessionId: "legacy", shellId: "job" }),
		);
		expect(await read()).toEqual({ shells: [], incomplete: true });
	});

	it.each(["json", "identity", "schema", "null-catalog", "relative-catalog"])(
		"PAPI-26 does not suppress a malformed %s request as incomplete coverage",
		async (damage) => {
			const record = await completed("legacy", "job", "legacy");
			const request = {
				schemaVersion: damage === "schema" ? 2 : 1,
				sessionId: damage === "identity" ? "wrong" : "legacy",
				shellId: "job",
				...(damage === "null-catalog"
					? { creatingCatalog: null }
					: damage === "relative-catalog"
						? { creatingCatalog: "relative" }
						: {}),
			};
			await writeFile(join(record, "request.json"), damage === "json" ? "{" : JSON.stringify(request));
			await expect(readPersistentShellInventory(new Set(), join(temp, "sessions"), fixtureRoots)).rejects.toThrow(
				"Persistent shell read unavailable",
			);
		},
	);

	it("PAPI-26 withholds unbound legacy records without rewriting bytes or inventing an empty inventory", async () => {
		const record = await completed("legacy", "job", "original output");
		const request = join(record, "request.json");
		await writeFile(request, JSON.stringify({ schemaVersion: 1, sessionId: "legacy", shellId: "job" }));
		const before = await readFile(request);
		await expect(listPersistentShells(new Set(["legacy"]))).rejects.toThrow("Persistent shell read unavailable");
		await expect(readPersistentShellOutput("legacy", "job")).rejects.toThrow("Persistent shell read unavailable");
		await expect(stopPersistentShell("legacy", "job")).rejects.toThrow("Persistent shell stop unavailable");
		expect(await readFile(request)).toEqual(before);
		expect(await readFile(join(record, "output"), "utf8")).toBe("original output");
	});

	it("returns empty only for absent artifacts, and fails generically on scan and runner errors", async () => {
		expect(await listPersistentShells(new Set())).toEqual([]);
		await writeFile(artifacts, "not a directory");
		await expect(listPersistentShells(new Set())).rejects.toThrow("Persistent shell read unavailable");
		await rm(artifacts);
		await completed("session", "job", "secret");
		vi.stubEnv("PRIME_AGENT_KERNEL_PYTHON", resolve(temp, "private-missing-python"));
		await expect(listPersistentShells(new Set())).rejects.toThrow(/^Persistent shell read unavailable$/);
		await expect(readPersistentShellOutput("session", "job")).rejects.toThrow(/^Persistent shell read unavailable$/);
	});
});
