import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { createServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { cleanupSessionResources } from "@earendil-works/pi-ai";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import {
	type CreateAgentSessionRuntimeFactory,
	createAgentSessionFromServices,
	createAgentSessionRuntime,
	createAgentSessionServices,
} from "../src/core/agent-session-runtime.js";
import type { ExtensionContext } from "../src/core/extensions/types.js";
import type { KernelBootstrapProgressHandler } from "../src/core/kernel/bootstrap.js";
import * as kernelBootstrap from "../src/core/kernel/bootstrap.js";
import {
	type ExecuteResult,
	KernelBusyAfterInterruptError,
	type KernelClient,
	ReplKernelManager,
} from "../src/core/kernel/index.js";
import { createDeferred } from "../src/core/kernel/shared.js";
import { createAgentSession } from "../src/core/sdk.js";
import { SessionManager } from "../src/core/session-manager.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import {
	buildRlmBootstrapCode,
	createIpythonTool,
	createIpythonToolDefinition,
	IpythonKernelProvisioner,
} from "../src/core/tools/ipython.js";
import { getCodingAgentFixtureModel } from "./fixture-models.js";
import { persistentShellTestPython } from "./fixtures/persistent-shell-runtime.js";

let tempDir = "";

function writeFakePython(opts: { sleepSeconds?: number } = {}): { python: string; countRuns: () => number } {
	const python = join(tempDir, "python");
	const countFile = join(tempDir, "runs");
	writeFileSync(
		python,
		[
			"#!/bin/sh",
			`echo run >> "${countFile}"`,
			...(opts.sleepSeconds ? [`sleep ${opts.sleepSeconds}`] : []),
			"exit 42",
			"",
		].join("\n"),
	);
	chmodSync(python, 0o755);
	const countRuns = () => {
		try {
			return readFileSync(countFile, "utf8").split("\n").filter(Boolean).length;
		} catch {
			return 0;
		}
	};
	return { python, countRuns };
}

function okExecuteResult(): ExecuteResult {
	return { stdout: "ok", stderr: "", status: "ok", durationMs: 1 };
}

function createBusyKernelContext(
	select: (title: string, options: string[]) => Promise<string | undefined>,
	options: { throwWorkingMessage?: boolean } = {},
): {
	ctx: ExtensionContext;
	setWorkingMessage: ReturnType<typeof vi.fn>;
} {
	const setWorkingMessage = vi.fn(() => {
		if (options.throwWorkingMessage) {
			throw new Error("stale UI context");
		}
	});
	const ctx = {
		hasUI: true,
		ui: {
			select,
			setWorkingMessage,
		},
	} as unknown as ExtensionContext;
	return { ctx, setWorkingMessage };
}

function writeFakeReplRuntime(
	markerPath: string,
	options: {
		gatedExecute?: boolean;
		factoryReply?: "legacy" | "failed" | "malformed";
		factoryAction?: boolean;
	} = {},
): string {
	const python = join(tempDir, "python-repl");
	const refuse = `emit({ event: "error", id: request.id, ename: "RuntimeError", evalue: "bootstrap refused", traceback: [] });
		emit({ event: "done", id: request.id, status: "error" });`;
	const capabilities = [
		...(options.factoryReply && options.factoryReply !== "legacy" ? ["factory_runs"] : []),
		...(options.factoryAction ? ["factory_action"] : []),
	];
	const executeBranch = options.gatedExecute
		? `waitingCellId = request.id;
		waitingCellFails = true;
		emit({ event: "host_request", id: "fixture-barrier", data: { type: "test_barrier" } });`
		: options.factoryReply || options.factoryAction
			? `emit({ event: "done", id: request.id, status: "ok" });`
			: refuse;
	writeFileSync(
		python,
		`#!/usr/bin/env node
const fs = require("node:fs");
const readline = require("node:readline");
const emit = (event) => process.stdout.write(JSON.stringify(event) + "\\n");
emit({ event: "ready", protocol: 3, python: process.version, capabilities: ${JSON.stringify(capabilities)} });
const input = readline.createInterface({ input: process.stdin });
let waitingCellId;
let waitingCellFails;
let stopped = false;
input.on("line", (line) => {
	const request = JSON.parse(line);
	if (request.type === "restore") {
		emit({ event: "done", id: request.id, status: "ok", restored: [], failed: [] });
		return;
	}
	if (request.type === "snapshot") {
		setTimeout(() => {
			fs.writeFileSync(${JSON.stringify(markerPath)}, "1");
			emit({ event: "done", id: request.id, status: "ok", saved: [], skipped: [], bytes: 0 });
		}, 150);
		return;
	}
	if (request.type === "execute") {
		if (request.code === "wait for test_barrier" || request.code === "fail after test_barrier") {
			waitingCellId = request.id;
			waitingCellFails = request.code.startsWith("fail");
			emit({ event: "host_request", id: "fixture-barrier", data: { type: "test_barrier" } });
			return;
		}
		${executeBranch}
		return;
	}
	if (request.type === "host_reply" && request.id === "fixture-barrier") {
		if (waitingCellFails) {
			emit({ event: "error", id: waitingCellId, ename: "ValueError", evalue: "fixture failure", traceback: [] });
		} else {
			emit({ event: "result", id: waitingCellId, text: "cell result" });
		}
		emit({ event: "done", id: waitingCellId, status: waitingCellFails ? "error" : "ok" });
		waitingCellId = undefined;
		return;
	}
	if (request.type === "factory_action") {
		if (!${JSON.stringify(options.factoryAction === true)}) process.exit(43);
		const valid = request.run_id === "fixture-run" && waitingCellId && request.id !== waitingCellId &&
			((request.action === "stop" && !stopped) || (request.action === "resume" && stopped));
		// An unrelated reply must not settle this action.
		emit({ event: "done", id: "unrelated-action", status: valid ? "error" : "ok" });
		if (!valid) {
			emit({ event: "error", id: request.id, ename: "ValueError", evalue: "action refused", traceback: [] });
		} else {
			stopped = request.action === "stop";
		}
		emit({ event: "done", id: request.id, status: valid ? "ok" : "error" });
		return;
	}
	if (request.type === "factory_runs") {
		if (${JSON.stringify(options.factoryReply ?? "")} === "legacy") process.exit(43);
		emit({ event: "done", id: request.id, status: ${JSON.stringify(options.factoryReply === "failed" ? "error" : "ok")}, runs: ${JSON.stringify(options.factoryReply === "malformed" ? [{}] : [])} });
		return;
	}
	if (request.type === "shutdown") {
		emit({ event: "done", id: request.id, status: "ok" });
		process.exit(0);
	}
});
`,
	);
	chmodSync(python, 0o755);
	return python;
}

describe("IpythonKernelProvisioner", () => {
	it("PAPI-27 kills an uncooperative runtime and starts the next cell without replay", {
		tags: ["kernel-heavy"],
	}, async () => {
		const python = await persistentShellTestPython();
		const entered = createDeferred<void>();
		const release = createDeferred<void>();
		const provisioner = new IpythonKernelProvisioner(tempDir, {
			python,
			env: { PYTHONPATH: resolve(import.meta.dirname, "../../../prime-agent-runtime/src") },
			hostHandlers: {
				test_barrier: async () => {
					entered.resolve();
					await release.promise;
					return {};
				},
			},
		});
		onTestFinished(async () => {
			release.resolve();
			await provisioner.kill();
		});
		const tool = createIpythonToolDefinition(tempDir, { provisioner });
		try {
			await tool.execute("seed", { code: "x = 41" }, undefined, undefined, {} as ExtensionContext);
			const oldManager = provisioner.manager!;
			const child = (oldManager as unknown as { child: ChildProcess }).child;
			const exited = new Promise<void>((resolveExit) => child.once("exit", () => resolveExit()));
			const attempts = join(tempDir, "attempts");
			const code = [
				"from pathlib import Path",
				"from rlm import host_request",
				`with Path(${JSON.stringify(attempts)}).open('a') as attempt: attempt.write('1')`,
				"print('before forced')",
				"while True:",
				"    try:",
				"        await host_request('test_barrier')",
				"    except BaseException:",
				"        print('ignored interrupt')",
			].join("\n");
			const cell = tool.execute("forced", { code, timeout: 1 }, undefined, undefined, {} as ExtensionContext);
			await entered.promise;
			const result = await cell;
			await exited;
			expect(result).toHaveProperty("isError", true);
			expect(result.details).toMatchObject({
				status: "error",
				kernelRestarted: true,
				cellTimeout: { limitMs: 1000, forced: true },
			});
			expect(result.details.stdout).toContain("ignored interrupt");
			expect(oldManager.isDefunct).toBe(true);
			const next = await tool.execute(
				"recovered",
				{ code: "assert 'x' not in globals()\n40 + 2" },
				undefined,
				undefined,
				{} as ExtensionContext,
			);
			expect(next.content).toEqual([{ type: "text", text: "42" }]);
			expect(provisioner.manager).not.toBe(oldManager);
			expect(readFileSync(attempts, "utf8")).toBe("1");
		} finally {
			release.resolve();
			await provisioner.kill();
		}
	});

	it.each([1000, 180000, 240001])(
		"PAPI-27 bounds a real tool cell at %i ms with truthful per-call advice and preserved variables",
		{
			tags: ["kernel-heavy"],
		},
		async (limitMs) => {
			const python = await persistentShellTestPython();
			const entered = createDeferred<void>();
			const release = createDeferred<void>();
			const provisioner = new IpythonKernelProvisioner(tempDir, {
				python,
				env: { PYTHONPATH: resolve(import.meta.dirname, "../../../prime-agent-runtime/src") },
				hostHandlers: {
					test_barrier: async () => {
						entered.resolve();
						await release.promise;
						return {};
					},
				},
			});
			onTestFinished(async () => {
				release.resolve();
				await provisioner.kill();
			});
			const tool = createIpythonToolDefinition(tempDir, { provisioner, cellTimeoutMs: limitMs });
			const controller = new AbortController();
			let cell: ReturnType<typeof tool.execute> | undefined;
			try {
				const short = await tool.execute(
					"short",
					{ code: "x = 41\nx + 1" },
					undefined,
					undefined,
					{} as ExtensionContext,
				);
				expect(short.content).toEqual([{ type: "text", text: "42" }]);
				vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
				const input = {
					code: "from rlm import host_request\nprint('before limit')\nawait host_request('test_barrier')",
					...(limitMs === 1000 ? { timeout: 1 } : {}),
				};
				cell = tool.execute("limited", input, controller.signal, undefined, {} as ExtensionContext);
				await Promise.race([
					entered.promise,
					cell.then(() => {
						throw new Error("Cell settled before the host barrier");
					}),
				]);
				await vi.advanceTimersByTimeAsync(limitMs);
				const result = await cell;
				vi.useRealTimers();
				expect(result).toHaveProperty("isError", true);
				expect(result.details).toMatchObject({
					status: "error",
					stdout: "before limit\n",
					errorEname: "KeyboardInterrupt",
				});
				expect(result.content).toEqual([
					{ type: "text", text: expect.stringMatching(new RegExp(`${limitMs} ms.*limit`, "s")) },
				]);
				const text = result.content
					.filter((part) => part.type === "text")
					.map((part) => part.text)
					.join("\n");
				expect(/larger per-call limit/i.test(text)).toBe(limitMs < 180000);
				expect(text).toMatch(/short cells.*asyncio.*to_thread.*bash\(\)/s);
				expect(text).toMatch(/not rolled back.*host operation may still finish.*before retrying/s);
				expect(result.details.kernelRestarted).toBe(false);
				const next = await tool.execute("next", { code: "x + 1" }, undefined, undefined, {} as ExtensionContext);
				expect(next.content).toEqual([{ type: "text", text: "42" }]);
			} finally {
				vi.useRealTimers();
				controller.abort();
				release.resolve();
				await cell;
				await provisioner.dispose({ snapshot: false });
			}
		},
	);

	it("PAPI-27 preserves a durable wait and its saved identity across deadline recovery", {
		tags: ["kernel-heavy"],
	}, async () => {
		const python = await persistentShellTestPython();
		const connected = createDeferred<Socket>();
		const server = createServer((socket) => connected.resolve(socket));
		server.listen(0, "127.0.0.1");
		await once(server, "listening");
		const address = server.address();
		if (!address || typeof address === "string") throw new Error("Missing worker gate address");
		const selectPython = vi.spyOn(kernelBootstrap, "ensureKernelPython").mockResolvedValue(python);
		vi.stubEnv("PYTHONPATH", resolve(import.meta.dirname, "../../../prime-agent-runtime/src"));
		const sessions = join(tempDir, "deadline-catalog");
		const manager = SessionManager.create(tempDir, sessions);
		manager.flushNow();
		let created: Awaited<ReturnType<typeof createAgentSession>> | undefined;
		let gate: Socket | undefined;
		let shellId = "";
		try {
			created = await createAgentSession({
				cwd: tempDir,
				agentDir: tempDir,
				model: getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5")!,
				sessionManager: manager,
				tools: ["ipython"],
				prewarmIpythonKernel: false,
			});
			const tool = created.session.agent.state.tools.find((candidate) => candidate.name === "ipython");
			if (!tool) throw new Error("Missing ipython");
			const worker = `import socket; s = socket.create_connection(('127.0.0.1', ${address.port})); s.recv(1); s.close(); print('survived'); exit(19)`;
			const seed = await tool.execute("durable-start", {
				code: `import shlex, sys
x = 41
h = bash(shlex.join([sys.executable, '-c', ${JSON.stringify(worker)}]), persistent=True)
print(h.shell_id)`,
			});
			expect(seed).not.toHaveProperty("isError", true);
			shellId = seed.content
				.filter((part) => part.type === "text")
				.map((part) => part.text)
				.join("")
				.trim();
			expect(shellId).toMatch(/^[0-9a-f]{32}$/);
			gate = await connected.promise;
			const record = join(manager.getSessionArtifactDir()!, "persistent-shells", manager.getSessionId(), shellId);
			const request = readFileSync(join(record, "request.json"));
			expect(JSON.parse(request.toString()).creatingCatalog).toBe(realpathSync(sessions));
			const waited = await tool.execute("durable-wait", { code: "await h", timeout: 1 });
			expect(waited).toMatchObject({
				isError: true,
				details: { kernelRestarted: false, cellTimeout: { forced: false } },
			});
			const alive = await tool.execute("durable-after-interrupt", {
				code: `from rlm import recover_shell
assert x == 41
assert recover_shell(${JSON.stringify(shellId)}).poll() is None
x + 1`,
			});
			expect(alive.content).toEqual([{ type: "text", text: "42" }]);
			const attempts = join(tempDir, "durable-timeout-attempts");
			const forced = await tool.execute("durable-force", {
				code: [
					"import asyncio",
					"from pathlib import Path",
					`with Path(${JSON.stringify(attempts)}).open('a') as attempt: attempt.write('1')`,
					"while True:",
					"    try:",
					"        await asyncio.Event().wait()",
					"    except BaseException:",
					"        pass",
				].join("\n"),
				timeout: 1,
			});
			expect(forced).toMatchObject({
				isError: true,
				details: { kernelRestarted: true, cellTimeout: { forced: true } },
			});
			const rebound = await tool.execute("durable-rebind", {
				code: `from rlm import recover_shell
recovered = recover_shell(${JSON.stringify(shellId)})
assert recovered.shell_id == ${JSON.stringify(shellId)}
assert recovered.poll() is None
assert 'x' not in globals()
print('rebound')`,
			});
			expect(rebound.content).toEqual([{ type: "text", text: "rebound\n" }]);
			expect(readFileSync(join(record, "request.json"))).toEqual(request);
			gate.end("x");
			const completed = await tool.execute("durable-complete", {
				code: "r = await recovered\nassert r.exit_code == 19\nassert r.output == 'survived\\n'\nprint(recovered.shell_id)",
			});
			expect(completed.content).toEqual([{ type: "text", text: `${shellId}\n` }]);
			expect(readFileSync(attempts, "utf8")).toBe("1");
		} finally {
			if (gate && !gate.writableEnded) gate.end("x");
			try {
				const tool = created?.session.agent.state.tools.find((candidate) => candidate.name === "ipython");
				if (tool && shellId)
					await tool.execute("durable-cleanup", {
						code: `from rlm import recover_shell
await recover_shell(${JSON.stringify(shellId)})`,
					});
			} finally {
				gate?.destroy();
				selectPython.mockRestore();
				vi.unstubAllEnvs();
				await Promise.all([
					created?.session.disposeAsync({ kernelSnapshot: false }),
					new Promise<void>((resolveClose) => server.close(() => resolveClose())),
				]);
			}
		}
	});

	it("PAPI-27 preserves first-owned Bash kill and reap on a user-cell deadline", {
		tags: ["kernel-heavy"],
	}, async () => {
		const python = await persistentShellTestPython();
		const connected = createDeferred<Socket>();
		const pidReceived = createDeferred<number>();
		const server = createServer((socket) => {
			connected.resolve(socket);
			let received = "";
			socket.on("data", (data) => {
				received += data.toString();
				if (received.includes("\n")) pidReceived.resolve(Number(received.trim()));
			});
		});
		server.listen(0, "127.0.0.1");
		await once(server, "listening");
		const address = server.address();
		if (!address || typeof address === "string") throw new Error("Missing worker gate address");
		const provisioner = new IpythonKernelProvisioner(tempDir, {
			python,
			env: { PYTHONPATH: resolve(import.meta.dirname, "../../../prime-agent-runtime/src") },
		});
		const tool = createIpythonToolDefinition(tempDir, { provisioner });
		let gate: Socket | undefined;
		let cell: ReturnType<typeof tool.execute> | undefined;
		try {
			const worker = `import os, socket; s = socket.create_connection(('127.0.0.1', ${address.port})); s.sendall((str(os.getpid()) + "\\n").encode()); s.recv(1); s.close(); print('unexpected completion')`;
			cell = tool.execute(
				"owned-wait",
				{
					code: `import shlex, sys
await bash(shlex.join([sys.executable, '-c', ${JSON.stringify(worker)}]))`,
					timeout: 1,
				},
				undefined,
				undefined,
				{} as ExtensionContext,
			);
			gate = await connected.promise;
			const pid = await pidReceived.promise;
			expect(Number.isInteger(pid) && pid > 0).toBe(true);
			const result = await cell;
			expect(result).toMatchObject({
				isError: true,
				details: { kernelRestarted: false, cellTimeout: { forced: false } },
			});
			expect(() => process.kill(pid, 0)).toThrowError(expect.objectContaining({ code: "ESRCH" }));
			const next = await tool.execute(
				"owned-next",
				{ code: "40 + 2" },
				undefined,
				undefined,
				{} as ExtensionContext,
			);
			expect(next.content).toEqual([{ type: "text", text: "42" }]);
		} finally {
			if (gate && !gate.writableEnded) gate.end("x");
			try {
				await cell;
			} finally {
				gate?.destroy();
				await Promise.all([
					provisioner.dispose({ snapshot: false }),
					new Promise<void>((resolveClose) => server.close(() => resolveClose())),
				]);
			}
		}
	});

	beforeEach(() => {
		tempDir = mkdtempSync(join(tmpdir(), "prime-agent-provisioner-"));
	});

	afterEach(() => {
		if (tempDir) {
			rmSync(tempDir, { recursive: true, force: true });
			tempDir = "";
		}
	});

	it.each(["provisioner", "definition", "tool"] as const)(
		"PAPI-26 keeps ordinary public %s construction unbound through start and recovery",
		{ tags: ["kernel-heavy"] },
		async (kind) => {
			const python = await persistentShellTestPython();
			const runtime = resolve(import.meta.dirname, "../../../prime-agent-runtime");
			const root = join(tempDir, "public-shells");
			const options = {
				python,
				sessionId: "public-session",
				env: {
					PYTHONPATH: join(runtime, "src"),
					PRIME_AGENT_PERSISTENT_SHELL_ROOT: root,
					PRIME_AGENT_PERSISTENT_SHELL_SESSION_ID: "public-session",
				},
			};
			const managers: ReplKernelManager[] = [];
			const start = ReplKernelManager.prototype.start;
			const capture = vi.spyOn(ReplKernelManager.prototype, "start").mockImplementation(function (
				this: ReplKernelManager,
				...args
			) {
				managers.push(this);
				return start.apply(this, args);
			});
			try {
				const code = [
					"import inspect, json",
					"from pathlib import Path",
					"from rlm import recover_shell",
					"h = bash('printf public', persistent=True)",
					"assert not inspect.iscoroutine(h)",
					"assert (await h).output == 'public'",
					`record = Path(${JSON.stringify(root)}) / 'public-session' / h.shell_id / 'request.json'`,
					"before = record.read_bytes()",
					"assert 'creatingCatalog' not in json.loads(before)",
					"assert recover_shell(h.shell_id).poll().output == 'public'",
					"assert record.read_bytes() == before",
					"print('public unbound and recovered')",
				].join("\n");
				if (kind === "provisioner") {
					const provisioner = new IpythonKernelProvisioner(tempDir, options);
					const manager = await provisioner.ensure();
					expect(await manager.execute(code)).toMatchObject({
						status: "ok",
						stdout: "public unbound and recovered\n",
					});
				} else {
					const result =
						kind === "tool"
							? await createIpythonTool(tempDir, options).execute("public-fixture", { code })
							: await createIpythonToolDefinition(tempDir, options).execute(
									"public-fixture",
									{ code },
									undefined,
									undefined,
									{} as ExtensionContext,
								);
					expect(result).not.toHaveProperty("isError", true);
					expect(result.content).toEqual([{ type: "text", text: "public unbound and recovered\n" }]);
				}
			} finally {
				for (const manager of managers) await manager.shutdown({ snapshot: false, drainHostRequests: true });
				capture.mockRestore();
			}
		},
	);

	it("PAPI-26 binds fresh synchronous requests through the actual saved host bootstrap and clears unsupported contexts", {
		tags: ["kernel-heavy"],
	}, async () => {
		const python = await persistentShellTestPython();
		const runtime = resolve(import.meta.dirname, "../../../prime-agent-runtime");
		const selectPython = vi.spyOn(kernelBootstrap, "ensureKernelPython").mockResolvedValue(python);
		vi.stubEnv("PYTHONPATH", join(runtime, "src"));
		vi.stubEnv("PRIME_AGENT_PERSISTENT_SHELL_CATALOG", join(tempDir, "ambient-is-not-authority"));
		const sessions = join(tempDir, "saved");
		const manager = SessionManager.create(tempDir, sessions);
		manager.flushNow();
		const { session } = await createAgentSession({
			cwd: tempDir,
			agentDir: tempDir,
			model: getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5")!,
			sessionManager: manager,
			tools: ["ipython"],
			prewarmIpythonKernel: false,
		});
		const execute = async (code: string) => {
			const tool = session.agent.state.tools.find((tool) => tool.name === "ipython");
			if (!tool) throw new Error("Missing ipython");
			const result = await tool.execute("catalog-fixture", { code });
			if ("isError" in result && result.isError) throw new Error(JSON.stringify(result.content));
			return result.content
				.filter((part) => part.type === "text")
				.map((part) => part.text)
				.join("");
		};
		try {
			const artifact = manager.getSessionArtifactDir()!;
			const start =
				"import inspect, json\nh = bash('printf original', persistent=True)\nassert not inspect.iscoroutine(h) and hasattr(h, 'shell_id')\noriginal_id = h.shell_id\nassert (await h).output == 'original'\nprint(h.shell_id)";
			const first = (await execute(start)).trim();
			const record = join(artifact, "persistent-shells", manager.getSessionId(), first);
			const request = readFileSync(join(record, "request.json"));
			expect(JSON.parse(request.toString()).creatingCatalog).toBe(realpathSync(sessions));
			const second = (
				await execute("h2 = bash('printf second', persistent=True)\nawait h2\nprint(h2.shell_id)")
			).trim();
			expect(second).not.toBe(first);
			await execute("remembered = 'snapshot marker'");
			await session.reload();
			expect(
				(
					await execute(
						"from rlm import recover_shell\nassert remembered == 'snapshot marker'\nassert recover_shell(original_id).poll().output == 'original'\nprint('restored')",
					)
				).trim(),
			).toBe("restored");
			expect(readFileSync(join(record, "request.json"))).toEqual(request);
			// A mismatched tuple remains an ordinary unbound producer, not an error.
			await execute(
				`from pathlib import Path\nfrom rlm._persistent_shell import prepare\nr = prepare(Path(${JSON.stringify(join(tempDir, "different-root"))}), 'different-session', 'printf unlaunched')\nassert 'creatingCatalog' not in json.loads((r.directory / 'request.json').read_text())`,
			);
			// Re-running the real bootstrap without a host value clears a prior latch.
			await execute(buildRlmBootstrapCode());
			await execute(
				"h3 = bash('printf unbound', persistent=True)\nunbound_id = h3.shell_id\nassert (await h3).output == 'unbound'\nprint(h3.shell_id)",
			);
			const unbound = JSON.parse(
				readFileSync(
					join(
						artifact,
						"persistent-shells",
						manager.getSessionId(),
						(await execute("print(h3.shell_id)")).trim(),
						"request.json",
					),
					"utf8",
				),
			);
			expect(unbound).not.toHaveProperty("creatingCatalog");
			const unboundPath = join(
				artifact,
				"persistent-shells",
				manager.getSessionId(),
				(await execute("print(h3.shell_id)")).trim(),
				"request.json",
			);
			const legacyBytes = readFileSync(unboundPath);
			await session.reload();
			expect(
				(
					await execute("assert recover_shell(unbound_id).poll().output == 'unbound'\nprint('legacy recovered')")
				).trim(),
			).toBe("legacy recovered");
			expect(readFileSync(unboundPath)).toEqual(legacyBytes);
			const rebound = (
				await execute("h4 = bash('printf rebound', persistent=True)\nawait h4\nprint(h4.shell_id)")
			).trim();
			expect(
				JSON.parse(
					readFileSync(
						join(artifact, "persistent-shells", manager.getSessionId(), rebound, "request.json"),
						"utf8",
					),
				).creatingCatalog,
			).toBe(realpathSync(sessions));
		} finally {
			await session.disposeAsync({ kernelSnapshot: false });
			selectPython.mockRestore();
			vi.unstubAllEnvs();
		}
	});

	it("PAPI-26 refreshes catalog binding across actual switch, new and fork runtimes", {
		tags: ["kernel-heavy"],
	}, async () => {
		const python = await persistentShellTestPython();
		const runtimePath = resolve(import.meta.dirname, "../../../prime-agent-runtime");
		vi.stubEnv("PYTHONPATH", join(runtimePath, "src"));
		const selectPython = vi.spyOn(kernelBootstrap, "ensureKernelPython").mockResolvedValue(python);
		const build: CreateAgentSessionRuntimeFactory = async (options) => {
			const services = await createAgentSessionServices({
				cwd: options.cwd,
				agentDir: options.agentDir,
				telemetryDisabled: true,
				resourceLoaderOptions: { noExtensions: true, noSkills: true, noPromptTemplates: true },
			});
			const result = await createAgentSessionFromServices({
				services,
				sessionManager: options.sessionManager,
				model: getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5")!,
				tools: ["ipython"],
				telemetryDisabled: true,
				prewarmIpythonKernel: false,
			});
			return { ...result, services, diagnostics: [] };
		};
		const first = SessionManager.create(tempDir, join(tempDir, "first-catalog"));
		const other = SessionManager.create(tempDir, join(tempDir, "other-catalog"));
		first.flushNow();
		other.flushNow();
		const runtime = await createAgentSessionRuntime(build, {
			cwd: tempDir,
			agentDir: tempDir,
			sessionManager: first,
		});
		const ids = new Set<string>();
		const check = async () => {
			const session = runtime.session;
			const tool = session.agent.state.tools.find((tool) => tool.name === "ipython");
			if (!tool) throw new Error("Missing ipython");
			const result = await tool.execute("context-fixture", {
				code: "h = bash('printf context', persistent=True)\nawait h\nprint(h.shell_id)",
			});
			if ("isError" in result && result.isError) throw new Error(JSON.stringify(result.content));
			const id = result.content
				.filter((part) => part.type === "text")
				.map((part) => part.text)
				.join("")
				.trim();
			expect(ids.has(id)).toBe(false);
			ids.add(id);
			const manager = session.sessionManager;
			const request = JSON.parse(
				readFileSync(
					join(manager.getSessionArtifactDir()!, "persistent-shells", manager.getSessionId(), id, "request.json"),
					"utf8",
				),
			);
			expect(request).toMatchObject({
				sessionId: session.sessionId,
				shellId: id,
				creatingCatalog: realpathSync(manager.getSessionDir()),
			});
		};
		try {
			await check();
			expect(await runtime.switchSession(other.getSessionFile()!)).toEqual({ cancelled: false });
			await check();
			expect(await runtime.newSession()).toEqual({ cancelled: false });
			await check();
			const entry = runtime.session.sessionManager.appendMessage({
				role: "user",
				content: "offline fork fixture",
				timestamp: Date.now(),
			});
			runtime.session.sessionManager.flushNow();
			expect(await runtime.fork(entry, { position: "at" })).toMatchObject({ cancelled: false });
			await check();
		} finally {
			await runtime.dispose({ kernelSnapshot: false });
			selectPython.mockRestore();
			vi.unstubAllEnvs();
		}
	});

	it.each([false, true])(
		"PAPI-26 leaves an unsupported host context unbound (nested=%s)",
		{ tags: ["kernel-heavy"] },
		async (nested) => {
			const python = await persistentShellTestPython();
			const runtimePath = resolve(import.meta.dirname, "../../../prime-agent-runtime");
			vi.stubEnv("PYTHONPATH", join(runtimePath, "src"));
			vi.stubEnv("PRIME_AGENT_PERSISTENT_SHELL_CATALOG", join(tempDir, "ambient-catalog"));
			const selectPython = vi.spyOn(kernelBootstrap, "ensureKernelPython").mockResolvedValue(python);
			const manager = nested
				? SessionManager.create(tempDir, join(tempDir, "nested"))
				: SessionManager.inMemory(tempDir);
			const { session } = await createAgentSession({
				cwd: tempDir,
				agentDir: tempDir,
				model: getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5")!,
				sessionManager: manager,
				rlmDepth: nested ? 1 : 0,
				tools: ["ipython"],
				prewarmIpythonKernel: false,
			});
			try {
				const tool = session.agent.state.tools.find((tool) => tool.name === "ipython");
				if (!tool) throw new Error("Missing ipython");
				const result = await tool.execute("unbound-fixture", {
					code: `import json, os\nfrom pathlib import Path\nfrom rlm._persistent_shell import prepare\nr = prepare(Path(os.environ.get('PRIME_AGENT_PERSISTENT_SHELL_ROOT') or ${JSON.stringify(join(tempDir, "unbound-records"))}), os.environ.get('PRIME_AGENT_PERSISTENT_SHELL_SESSION_ID') or 'unbound', 'printf unlaunched')\nassert 'creatingCatalog' not in json.loads((r.directory / 'request.json').read_text())\nprint('unbound')`,
				});
				expect(result).not.toHaveProperty("isError", true);
				expect(result.content).toEqual([{ type: "text", text: "unbound\n" }]);
			} finally {
				await session.disposeAsync({ kernelSnapshot: false });
				selectPython.mockRestore();
				vi.unstubAllEnvs();
			}
		},
	);

	it("PAPI-14 re-reads global factory settings and controls paused and live runs in one REPL", {
		tags: ["kernel-heavy"],
	}, async () => {
		const runtime = resolve(import.meta.dirname, "../../../prime-agent-runtime");
		const python = process.env.PRIME_AGENT_KERNEL_PYTHON ?? join(runtime, ".venv", "bin", "python");
		const settings = SettingsManager.create(tempDir, tempDir);
		const paused = createDeferred<void>();
		const releaseCell = createDeferred<void>();
		const live = createDeferred<void>();
		const settle = createDeferred<void>();
		let childCount = 0;
		const provisioner = new IpythonKernelProvisioner(tempDir, {
			python,
			env: {
				PYTHONPATH: join(runtime, "src"),
				PRIME_AGENT_CODING_AGENT_DIR: tempDir,
				PRIME_AGENT_FACTORY_SETTINGS_PATH: join(tempDir, "settings.json"),
				PRIME_AGENT_MACHINES_DIR: join(tempDir, "machines"),
				RLM_HARNESS_STATE_DIR: join(tempDir, "harness"),
			},
			hostHandlers: {
				"rlm.run": async ({ kwargs }) => ({
					rlm_child_id: `color-${++childCount}`,
					name: (kwargs as { name: string }).name,
					session_dir: tempDir,
					model: "fixture",
				}),
				"rlm.collect": async ({ targets }) => {
					const [id] = targets as string[];
					if (id === "color-3") {
						live.resolve();
						await settle.promise;
					}
					return { results: [{ rlm_child_id: id, status: "done", settled: true }] };
				},
				test_barrier: async () => {
					paused.resolve();
					await releaseCell.promise;
					return {};
				},
			},
		});
		try {
			const manager = await provisioner.ensure();
			expect(settings.getFactoryEnabled()).toBe(false);
			const checkGate = "await rlm.factory.graph()";
			const disabled = { status: "error", error: { evalue: expect.stringContaining("factory is disabled") } };
			await expect(manager.execute(`from rlm import rlm, host_request\n${checkGate}`)).resolves.toMatchObject(
				disabled,
			);
			await expect(provisioner.readFactoryRuns()).resolves.toEqual({ status: "ok", runs: [] });
			await settings.setFactoryEnabled(true);
			const cell = manager.execute(`
import asyncio
rlm.harness.save_factory("colors", {"run": {"max_children": 1}, "nodes": [
    {"id": "first", "subagent": {"prompt": "Name a color."}},
    {"id": "second", "depends_on": ["first"], "subagent": {"prompt": "Name another color."}},
]})
async def wait_for_state(run_id, state):
    async with asyncio.timeout(10):
        while (await rlm.factory.status(run_id))["state"] != state:
            await rlm.factory.watch(run_id, timeout=10)
a = (await rlm.factory.run("colors", name="palette"))["run_id"]
await wait_for_state(a, "paused")
b = (await rlm.factory.run("colors"))["run_id"]
await wait_for_state(b, "paused")
await host_request("test_barrier")
`);
			const endedBeforeSignal = cell.then((result) => {
				throw new Error(`Cell finished before control signal: ${result.error?.evalue ?? result.status}`);
			});
			try {
				await Promise.race([paused.promise, endedBeforeSignal]);
				const pair = await provisioner.readFactoryRuns();
				expect(pair).toMatchObject({
					status: "ok",
					runs: [
						{
							name: "palette",
							state: "paused",
							machine: { order: ["first", "second"], transitions: [{ to: "second" }] },
						},
						{ name: null, spec_id: "colors", state: "paused" },
					],
				});
				if (pair.status !== "ok" || !pair.runs[0] || !pair.runs[1]) throw new Error("Expected two paused runs");
				const [a, b] = pair.runs;

				// A direct global settings change bypasses the terminal's live-run disable guard.
				await settings.setFactoryEnabled(false);
				await expect(provisioner.actOnFactoryRun(a.run_id, "resume")).resolves.toMatchObject({
					status: "error",
					error: expect.stringContaining("factory is disabled"),
				});
				await expect(provisioner.readFactoryRuns()).resolves.toMatchObject({
					status: "ok",
					runs: [
						{ run_id: a.run_id, state: "paused" },
						{ run_id: b.run_id, state: "paused" },
					],
				});
				await settings.setFactoryEnabled(true);
				await expect(provisioner.actOnFactoryRun(a.run_id, "resume")).resolves.toEqual({ status: "ok" });
				await Promise.race([live.promise, endedBeforeSignal]);
				await expect(provisioner.actOnFactoryRun(b.run_id, "stop")).resolves.toEqual({ status: "ok" });
				await expect(provisioner.readFactoryRuns()).resolves.toMatchObject({
					status: "ok",
					runs: [{ run_id: a.run_id, state: "running", active_nodes: ["second"] }],
				});
			} finally {
				settle.resolve();
				releaseCell.resolve();
				await cell;
			}
			await expect(manager.execute('await wait_for_state(a, "done")')).resolves.toMatchObject({ status: "ok" });
			await expect(provisioner.readFactoryRuns()).resolves.toEqual({ status: "ok", runs: [] });
			await settings.setFactoryEnabled(false);
			await expect(manager.execute(checkGate)).resolves.toMatchObject(disabled);
		} finally {
			await provisioner.dispose({ snapshot: false });
		}
	});

	it.each(["shared", "split"] as const)(
		"PAPI-14 reads %s SDK settings without redirecting kernel resources",
		{
			tags: ["kernel-heavy"],
		},
		async (layout) => {
			const runtime = resolve(import.meta.dirname, "../../../prime-agent-runtime");
			const resourceDir = join(tempDir, "agent");
			const settingsDir = layout === "split" ? join(tempDir, "settings") : resourceDir;
			const agentDir = relative(process.cwd(), resourceDir);
			// Do not let excess ".." segments collapse at the root in both processes.
			const parentSteps = agentDir.split(sep).filter((part) => part === "..").length;
			const cwd = join(tempDir, ...Array<string>(parentSteps).fill("nested"), "project");
			mkdirSync(cwd, { recursive: true });
			const machineDir = join(resourceDir, "machines", "papi-14-personal-fixture");
			mkdirSync(machineDir, { recursive: true });
			writeFileSync(
				join(machineDir, "MACHINE.md"),
				[
					"---",
					"name: papi-14-personal-fixture",
					"description: Offline test machine",
					"version: 1",
					"---",
					"```machine-spec",
					JSON.stringify({
						states: [{ id: "fixture", entry: true, subagent: { prompt: "Format text." } }],
						transitions: [],
					}),
					"```",
					"",
				].join("\n"),
			);
			expect(resolve(cwd, agentDir)).not.toBe(resourceDir);
			const python = process.env.PRIME_AGENT_KERNEL_PYTHON ?? join(runtime, ".venv", "bin", "python");
			// Select the offline fixture interpreter without installing optional bootstrap packages.
			const selectPython = vi.spyOn(kernelBootstrap, "ensureKernelPython").mockResolvedValue(python);
			vi.stubEnv("PYTHONPATH", join(runtime, "src"));
			try {
				const { session } = await createAgentSession({
					cwd,
					agentDir,
					settingsManager: layout === "split" ? SettingsManager.create(cwd, settingsDir) : undefined,
					model: getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5")!,
					sessionManager: SessionManager.inMemory(cwd),
					tools: ["ipython"],
				});
				try {
					const tool = session.agent.state.tools.find((candidate) => candidate.name === "ipython")!;
					const execute = async (code: string) => (await tool.execute("factory-settings", { code })).content;
					await expect(
						execute(
							`import os\nfrom rlm import rlm\nprint(os.path.samefile(os.getcwd(), ${JSON.stringify(cwd)}))`,
						),
					).resolves.toEqual([{ type: "text", text: "True\n" }]);
					const checkGate = "await rlm.factory.graph()\nprint('factory enabled')";
					const disabled = [{ type: "text", text: expect.stringContaining("factory is disabled") }];
					expect(session.settingsManager.getFactoryEnabled()).toBe(false);
					await expect(execute(checkGate)).resolves.toEqual(disabled);
					await session.settingsManager.setFactoryEnabled(true);
					expect(JSON.parse(readFileSync(join(settingsDir, "settings.json"), "utf8"))).toMatchObject({
						factory: { enabled: true },
					});
					await expect(execute(checkGate)).resolves.toEqual([{ type: "text", text: "factory enabled\n" }]);
					await expect(
						execute(
							[
								"from rlm.machine_library import select_factory",
								"from rlm.harness import HarnessState",
								`print(select_factory('papi-14-personal-fixture', HarnessState(${JSON.stringify(join(tempDir, "harness", "state.json"))}))['states'][0]['id'])`,
							].join("\n"),
						),
					).resolves.toEqual([{ type: "text", text: "fixture\n" }]);
					await session.settingsManager.setFactoryEnabled(false);
					await expect(execute(checkGate)).resolves.toEqual(disabled);
				} finally {
					await session.disposeAsync({ kernelSnapshot: false });
				}
			} finally {
				selectPython.mockRestore();
				vi.unstubAllEnvs();
			}
		},
	);

	it.each([
		{ factoryReply: "legacy", status: "unsupported" },
		{ factoryReply: "failed", status: "unavailable" },
		{ factoryReply: "malformed", status: "unavailable" },
	] as const)("PAPI-14 reports a $factoryReply factory read as $status", async ({ factoryReply, status }) => {
		const python = writeFakeReplRuntime(join(tempDir, "unused"), { factoryReply });
		const provisioner = new IpythonKernelProvisioner(tempDir, { python });
		try {
			const manager = await provisioner.ensure();
			await expect(provisioner.readFactoryRuns()).resolves.toEqual({ status });
			await expect(provisioner.actOnFactoryRun("fixture-run", "stop")).resolves.toEqual({ status: "unsupported" });
			await expect(manager.execute("1 + 1")).resolves.toMatchObject({ status: "ok" });
		} finally {
			await provisioner.dispose({ snapshot: false });
		}
	});

	it.each([
		["over budget", 50, 51, false, false, true],
		["at budget", 50, 50, false, false, false],
		["disabled", 0, 51, false, false, false],
		["direct", undefined, 51, false, false, false],
		["internal", 50, 51, true, false, false],
		["interrupted", 50, 51, false, true, false],
		["failure", 50, 51, false, false, false],
	] as const)(
		"PAPI-315 settles %s Python execution without changing its outcome",
		async (label, budget, elapsed, internal, interrupt, advisory) => {
			const python = writeFakeReplRuntime(join(tempDir, "unused"), { factoryAction: true });
			const entered = createDeferred<void>();
			const release = createDeferred<void>();
			const controller = new AbortController();
			let clock = 0;
			const now = vi.spyOn(performance, "now").mockImplementation(() => clock);
			const manager = new ReplKernelManager({
				python,
				cwd: tempDir,
				hostHandlers: {
					test_barrier: async () => {
						entered.resolve();
						await release.promise;
						return {};
					},
				},
			});
			try {
				const failure = label === "failure";
				const cell = manager.execute(failure ? "fail after test_barrier" : "wait for test_barrier", {
					cellAdvisoryMs: budget,
					internal,
					signal: controller.signal,
				});
				await Promise.race([
					entered.promise,
					cell.then(() => {
						throw new Error("Cell settled before the barrier");
					}),
				]);
				const queued = manager.execute("queued short cell", { cellAdvisoryMs: 1 });
				clock = elapsed;
				if (interrupt) controller.abort();
				release.resolve();
				const result = await cell;
				expect(result.status).toBe(interrupt ? "aborted" : failure ? "error" : "ok");
				if (failure) expect(result.error?.evalue).toBe("fixture failure");
				else if (!interrupt) expect(result.result).toBe("cell result");
				if (advisory) expect(result.stderr).toMatch(/bash\(\).*smaller/);
				else expect(result.stderr).toBe("");
				await expect(queued).resolves.toMatchObject({ status: "ok", stderr: "" });
			} finally {
				release.resolve();
				await manager.shutdown();
				now.mockRestore();
			}
		},
	);

	it("PAPI-14 sends both actions to the owning kernel while a cell waits", async () => {
		const python = writeFakeReplRuntime(join(tempDir, "unused"), { factoryAction: true });
		const barrier = createDeferred<void>();
		const release = createDeferred<void>();
		const provisioner = new IpythonKernelProvisioner(tempDir, {
			python,
			hostHandlers: {
				test_barrier: async () => {
					barrier.resolve();
					await release.promise;
					return {};
				},
			},
		});
		try {
			const manager = await provisioner.ensure();
			await expect(provisioner.readFactoryRuns()).resolves.toEqual({ status: "unsupported" });
			const cell = manager.execute("wait for test_barrier");
			try {
				await Promise.race([
					barrier.promise,
					cell.then(() => {
						throw new Error("Cell finished before barrier");
					}),
				]);
				await expect(provisioner.actOnFactoryRun("fixture-run", "stop")).resolves.toEqual({ status: "ok" });
				await expect(provisioner.actOnFactoryRun("unknown-run", "resume")).resolves.toEqual({
					status: "error",
					error: "action refused",
				});
				await expect(provisioner.actOnFactoryRun("fixture-run", "resume")).resolves.toEqual({ status: "ok" });
			} finally {
				release.resolve();
				await expect(cell).resolves.toMatchObject({ status: "ok", result: "cell result" });
			}
		} finally {
			await provisioner.dispose({ snapshot: false });
		}
	});

	it("PAPI-14 distinguishes an untouched kernel from startup in flight without spawning Python", async () => {
		const { python, countRuns } = writeFakePython();
		const gate = createDeferred<void>();
		const provisioner = new IpythonKernelProvisioner(tempDir, { python, readyGate: gate.promise });
		let starting: Promise<unknown> | undefined;
		try {
			await expect(provisioner.readFactoryRuns()).resolves.toEqual({ status: "absent" });
			await expect(provisioner.actOnFactoryRun("fixture-run", "stop")).resolves.toEqual({ status: "absent" });
			starting = provisioner.ensure().catch(() => undefined);
			await expect(provisioner.readFactoryRuns()).resolves.toEqual({ status: "unavailable" });
			await expect(provisioner.actOnFactoryRun("fixture-run", "resume")).resolves.toEqual({ status: "unavailable" });
		} finally {
			const disposed = provisioner.dispose();
			gate.resolve();
			await Promise.all([disposed, starting]);
		}
		expect(countRuns()).toBe(0);
	});

	it("does not surface a failed startup before the kernel's final snapshot flush finished", async () => {
		const marker = join(tempDir, "snapshot-flushed");
		const snapshotDir = join(tempDir, "snapshots");
		mkdirSync(snapshotDir, { recursive: true });
		const python = writeFakeReplRuntime(marker);
		const provisioner = new IpythonKernelProvisioner(tempDir, { python, snapshotDir });
		try {
			await expect(provisioner.ensure()).rejects.toThrow(/Failed to initialize rlm runtime/);
			// The failed kernel's teardown (final snapshot flush included) completed
			// before the failure surfaced, so a replacement provisioner gated on this
			// one cannot race the still-flushing kernel over the same snapshot files.
			expect(existsSync(marker)).toBe(true);
		} finally {
			await provisioner.dispose();
		}
	});

	it("memoizes concurrent ensure() calls into one startup", async () => {
		const { python, countRuns } = writeFakePython();
		const provisioner = new IpythonKernelProvisioner(tempDir, { python });

		const [a, b] = await Promise.allSettled([provisioner.ensure(), provisioner.ensure()]);
		expect(a.status).toBe("rejected");
		expect(b.status).toBe("rejected");
		expect(countRuns()).toBe(1);
	});

	it("retries after a failed startup instead of caching the rejection", async () => {
		const { python, countRuns } = writeFakePython();
		const provisioner = new IpythonKernelProvisioner(tempDir, { python });

		await expect(provisioner.ensure()).rejects.toThrow(/Kernel exited before ready/);
		await expect(provisioner.ensure()).rejects.toThrow(/Kernel exited before ready/);
		expect(countRuns()).toBe(2);
	});

	it("prewarm() swallows the failure and the next ensure() starts fresh", async () => {
		const { python, countRuns } = writeFakePython();
		const provisioner = new IpythonKernelProvisioner(tempDir, { python });

		provisioner.prewarm();
		expect(provisioner.manager).toBeUndefined();

		// Once the prewarm startup settles, ensure() must launch a second attempt.
		await vi.waitFor(async () => {
			await expect(provisioner.ensure()).rejects.toThrow();
			expect(countRuns()).toBeGreaterThanOrEqual(2);
		});
	});

	it("replays the current startup stage to listeners attaching mid-flight", async () => {
		const { python } = writeFakePython({ sleepSeconds: 1 });
		const provisioner = new IpythonKernelProvisioner(tempDir, { python });

		provisioner.prewarm();
		const messages: string[] = [];
		const joined = provisioner.ensure((message) => messages.push(message));
		expect(messages).toContain("Starting Python kernel...");
		await expect(joined).rejects.toThrow();
	});

	it("dispose() settles a startup that is still in flight", async () => {
		const { python } = writeFakePython();
		const provisioner = new IpythonKernelProvisioner(tempDir, { python });

		provisioner.prewarm();
		await provisioner.dispose();
		expect(provisioner.manager).toBeUndefined();
	});

	it("skips the snapshot when dispose({ snapshot: false }) aborts a startup in flight", async () => {
		const marker = join(tempDir, "snapshot-flushed");
		const snapshotDir = join(tempDir, "snapshots");
		mkdirSync(snapshotDir, { recursive: true });
		const python = writeFakeReplRuntime(marker, { gatedExecute: true });
		const entered = createDeferred<void>();
		const release = createDeferred<void>();
		const provisioner = new IpythonKernelProvisioner(tempDir, {
			python,
			snapshotDir,
			hostHandlers: {
				test_barrier: async () => {
					entered.resolve();
					await release.promise;
					return {};
				},
			},
		});
		const started = provisioner.ensure().catch(() => undefined);
		try {
			await Promise.race([
				entered.promise,
				started.then(() => {
					throw new Error("Startup settled before its bootstrap barrier");
				}),
			]);
			const disposed = provisioner.dispose({ snapshot: false });
			release.resolve();
			await Promise.all([disposed, started]);
			expect(existsSync(marker)).toBe(false);
		} finally {
			release.resolve();
			await provisioner.dispose({ snapshot: false });
			await started;
		}
	});

	it("dispose({ snapshot: false }) skips the kernel's final snapshot flush", async () => {
		const { python } = writeFakePython();
		const provisioner = new IpythonKernelProvisioner(tempDir, { python });
		const shutdown = vi.fn(async () => {});
		Reflect.set(provisioner, "managerPromise", Promise.resolve({ shutdown }));

		await provisioner.dispose({ snapshot: false });
		expect(shutdown).toHaveBeenCalledWith({ snapshot: false, drainHostRequests: true });
	});

	it("dispose() before the boot slot prevents the kernel from spawning", async () => {
		const { python, countRuns } = writeFakePython();
		let release: () => void = () => {};
		const gate = new Promise<void>((r) => {
			release = r;
		});
		const provisioner = new IpythonKernelProvisioner(tempDir, { python, readyGate: gate });

		const started = provisioner.ensure().catch(() => {});
		const disposed = provisioner.dispose(); // aborts while the boot waits on readyGate
		release();
		await Promise.all([started, disposed]);
		expect(countRuns()).toBe(0); // disposed boot must never spawn a kernel
	});

	it("aborting the startup owner before the boot slot prevents the kernel from spawning", async () => {
		const { python, countRuns } = writeFakePython();
		let release: () => void = () => {};
		const gate = new Promise<void>((r) => {
			release = r;
		});
		const provisioner = new IpythonKernelProvisioner(tempDir, { python, readyGate: gate });
		const controller = new AbortController();

		const started = provisioner.ensure(undefined, controller.signal);
		controller.abort();
		await expect(started).rejects.toThrow("Python execution aborted");
		release();
		await new Promise((r) => setTimeout(r, 50));

		expect(countRuns()).toBe(0);
		expect(provisioner.manager).toBeUndefined();
	});

	it("waits for readyGate before starting the kernel", async () => {
		const { python, countRuns } = writeFakePython();
		let release: () => void = () => {};
		const gate = new Promise<void>((r) => {
			release = r;
		});
		const provisioner = new IpythonKernelProvisioner(tempDir, { python, readyGate: gate });

		const started = provisioner.ensure().catch(() => {});
		await new Promise((r) => setTimeout(r, 50));
		expect(countRuns()).toBe(0); // gated: must not spawn the kernel yet

		release();
		await started;
		expect(countRuns()).toBe(1);
	});

	it("namespace maintenance returns null when no kernel is running", async () => {
		const provisioner = new IpythonKernelProvisioner(tempDir, {});
		expect(await provisioner.listNamespaceNames()).toBeNull();
		expect(await provisioner.pruneOversizedVariables()).toBeNull();
	});

	it("does not dispose a running kernel when an ensure caller is aborted", async () => {
		const provisioner = new IpythonKernelProvisioner(tempDir, {});
		const dispose = vi.fn(async () => {});
		const manager = { dispose, isRunning: true } as unknown as KernelClient;
		Object.assign(
			provisioner as unknown as {
				managerPromise: Promise<KernelClient>;
				startedManager: KernelClient;
			},
			{
				managerPromise: Promise.resolve(manager),
				startedManager: manager,
			},
		);
		const controller = new AbortController();
		controller.abort();

		await expect(provisioner.ensure(undefined, controller.signal)).rejects.toThrow("Python execution aborted");
		expect(dispose).not.toHaveBeenCalled();
		expect(provisioner.manager).toBe(manager);
	});

	function primeKernelMemo(provisioner: IpythonKernelProvisioner, manager: KernelClient) {
		Object.assign(provisioner as unknown as { managerPromise: Promise<KernelClient>; startedManager: KernelClient }, {
			managerPromise: Promise.resolve(manager),
			startedManager: manager,
		});
	}

	it("drops a dead kernel memo so ensure() restarts instead of reusing it", async () => {
		const { python, countRuns } = writeFakePython();
		const provisioner = new IpythonKernelProvisioner(tempDir, { python });
		primeKernelMemo(provisioner, { isRunning: false, isDefunct: true } as unknown as KernelClient);

		await expect(provisioner.ensure()).rejects.toThrow(/Kernel exited before ready/);
		expect(countRuns()).toBe(1);
	});

	it("keeps the memo for a kernel that is repairing itself, not defunct", async () => {
		const { countRuns } = writeFakePython();
		const provisioner = new IpythonKernelProvisioner(tempDir, {});
		const repairing = { isRunning: false, isDefunct: false } as unknown as KernelClient;
		primeKernelMemo(provisioner, repairing);

		// A second provisioner kernel during protocol repair would split the snapshot dir.
		await expect(provisioner.ensure()).resolves.toBe(repairing);
		expect(countRuns()).toBe(0);
	});

	it("removes startup progress listeners when an ensure caller is aborted", async () => {
		const provisioner = new IpythonKernelProvisioner(tempDir, {});
		Object.assign(
			provisioner as unknown as {
				managerPromise: Promise<KernelClient>;
			},
			{
				managerPromise: new Promise<KernelClient>(() => {}),
			},
		);
		const controller = new AbortController();
		const onProgress = vi.fn();

		const ensurePromise = provisioner.ensure(onProgress, controller.signal).catch(() => undefined);
		controller.abort();
		await ensurePromise;

		const internals = provisioner as unknown as {
			startupListeners: Set<KernelBootstrapProgressHandler>;
		};
		expect(internals.startupListeners.has(onProgress)).toBe(false);
	});

	it("surfaces backgroundOutput in details without changing model content", async () => {
		const execute = vi
			.fn<KernelClient["execute"]>()
			.mockResolvedValueOnce({ ...okExecuteResult(), backgroundOutput: "bg-line" });
		const manager = { execute } as unknown as KernelClient;
		const ensure = vi.fn(async () => manager);
		const kill = vi.fn(async () => {});
		const provisioner = { ensure, kill } as unknown as IpythonKernelProvisioner;
		const tool = createIpythonToolDefinition(tempDir, { provisioner });

		const result = await tool.execute("tool-call", { code: "x = 1" }, undefined, undefined, {} as ExtensionContext);

		expect(result.details.backgroundOutput).toBe("bg-line");
		expect(result.content).toEqual([{ type: "text", text: "ok\n[background output (unattributed)]\nbg-line" }]);
	});

	it("lets the user wait when an interrupted kernel is still busy", async () => {
		const execute = vi
			.fn<KernelClient["execute"]>()
			.mockRejectedValueOnce(new KernelBusyAfterInterruptError())
			.mockResolvedValueOnce(okExecuteResult());
		const manager = { execute } as unknown as KernelClient;
		const ensure = vi.fn(async () => manager);
		const kill = vi.fn(async () => {});
		const provisioner = { ensure, kill } as unknown as IpythonKernelProvisioner;
		const select = vi.fn(async () => "Wait and preserve state");
		const { ctx, setWorkingMessage } = createBusyKernelContext(select, { throwWorkingMessage: true });
		const tool = createIpythonToolDefinition(tempDir, { provisioner });

		const result = await tool.execute("tool-call", { code: "x = 1" }, undefined, undefined, ctx);

		expect(result.details.status).toBe("ok");
		expect(result.details.kernelRestarted).toBe(false);
		expect(ensure).toHaveBeenCalledTimes(2);
		expect(kill).not.toHaveBeenCalled();
		expect(select).toHaveBeenCalledWith(
			expect.stringContaining("previous cell has not stopped"),
			["Wait and preserve state", "Kill kernel and restart"],
			{
				signal: undefined,
			},
		);
		expect(setWorkingMessage).toHaveBeenCalledWith("Waiting for Python kernel...");
		expect(setWorkingMessage).toHaveBeenLastCalledWith(undefined);
	});

	it("lets the user kill and restart a busy interrupted kernel", async () => {
		const busyManager = {
			execute: vi.fn<KernelClient["execute"]>().mockRejectedValueOnce(new KernelBusyAfterInterruptError()),
		} as unknown as KernelClient;
		const freshManager = {
			execute: vi.fn<KernelClient["execute"]>().mockResolvedValueOnce(okExecuteResult()),
		} as unknown as KernelClient;
		const ensure = vi.fn(async () => {
			return ensure.mock.calls.length === 1 ? busyManager : freshManager;
		});
		const kill = vi.fn(async () => {});
		const provisioner = { ensure, kill } as unknown as IpythonKernelProvisioner;
		const select = vi.fn(async () => "Kill kernel and restart");
		const { ctx, setWorkingMessage } = createBusyKernelContext(select, { throwWorkingMessage: true });
		const tool = createIpythonToolDefinition(tempDir, { provisioner });

		const result = await tool.execute("tool-call", { code: "x = 1" }, undefined, undefined, ctx);
		const text = result.content[0]?.type === "text" ? result.content[0].text : "";

		expect(result.details.status).toBe("ok");
		expect(result.details.kernelRestarted).toBe(true);
		expect(text).toContain("<ipython_kernel_reset>");
		expect(text).toContain("Variables, imports, async tasks, and open resources");
		expect(text).toContain("ok");
		expect(ensure).toHaveBeenCalledTimes(2);
		expect(kill).toHaveBeenCalledTimes(1);
		expect(freshManager.execute).toHaveBeenCalledWith("x = 1", expect.objectContaining({ signal: undefined }));
		expect(setWorkingMessage).toHaveBeenCalledWith("Restarting Python kernel...");
		expect(setWorkingMessage).toHaveBeenLastCalledWith(undefined);
	});

	it("does not delete the on-disk snapshot (the kernel survives compaction)", async () => {
		const snapshotDir = join(tempDir, "artifacts");
		const provisioner = new IpythonKernelProvisioner(tempDir, { snapshotDir });
		const dill = join(snapshotDir, "kernel-state.dill");
		const manifest = join(snapshotDir, "kernel-state.json");
		mkdirSync(snapshotDir, { recursive: true });
		writeFileSync(dill, "payload");
		writeFileSync(manifest, "{}");

		// listing the namespace must never touch the on-disk snapshot
		await provisioner.listNamespaceNames();

		expect(existsSync(dill)).toBe(true);
		expect(existsSync(manifest)).toBe(true);
	});
});

describe("ReplKernelManager session cleanup during startup", () => {
	beforeEach(() => {
		tempDir = mkdtempSync(join(tmpdir(), "prime-agent-kernel-cleanup-"));
	});

	afterEach(() => {
		if (tempDir) {
			rmSync(tempDir, { recursive: true, force: true });
			tempDir = "";
		}
	});

	it("disposes a kernel that is still booting when its session is cleaned up", async () => {
		const python = join(tempDir, "python");
		// Never emits the ready line - stays in the booting phase until killed.
		writeFileSync(python, ["#!/bin/sh", "sleep 30", ""].join("\n"));
		chmodSync(python, 0o755);
		const sessionId = `provisioner-test-${Date.now()}`;
		const manager = new ReplKernelManager({ python, cwd: tempDir, sessionId });

		try {
			const startup = manager.start();
			cleanupSessionResources(sessionId);
			await expect(startup).rejects.toThrow(/Kernel exited before ready|disposed during startup/);
			expect(manager.isRunning).toBe(false);
		} finally {
			await manager.shutdown({ snapshot: true, drainHostRequests: true });
		}
	});
});
