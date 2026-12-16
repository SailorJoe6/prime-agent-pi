import type { SpawnSyncOptionsWithStringEncoding, SpawnSyncReturns } from "node:child_process";
import { once } from "node:events";
import * as fs from "node:fs";
import { createServer, type Socket } from "node:net";
import * as os from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { setImmediate as nextImmediate } from "node:timers/promises";
import { describe, expect, it, vi } from "vitest";
import {
	type DaemonInfo,
	discoverDaemons,
	evaluateShutdownQuietPeriod,
	isWorkerSocketPath,
	planReap,
	planShutdownAll,
	planShutdownConfirmation,
	verifyHelloSupervisorPid,
} from "../src/cli/daemon-ps.js";
import { handlePublicCommand } from "../src/cli/public-command.js";
import { APP_NAME, ENV_AGENT_DIR, VERSION } from "../src/config.js";
import { getProcessStartId } from "../src/core/session-lease.js";
import type * as DaemonClientModule from "../src/modes/daemon/daemon-client.js";
import { DAEMON_PROTOCOL_INFO, DAEMON_SCHEMA_ID } from "../src/modes/daemon/daemon-protocol.js";
import { defaultDaemonSocketDir } from "../src/modes/daemon/daemon-socket.js";
import { acquireDaemonSupervisorOwnership } from "../src/modes/daemon/daemon-supervisor-ownership.js";
import * as childProcess from "../src/utils/child-process.js";

vi.mock("node:os", { spy: true });
vi.mock("node:fs", { spy: true });
vi.mock("../src/utils/child-process.js", { spy: true });

const protocolBoundary = vi.hoisted(() => ({
	realSocketPath: undefined as string | undefined,
	connected: [] as string[],
	requests: [] as string[],
	daemons: new Map<
		string,
		{ sessions: number[]; stopped: boolean; unreachableConnections?: number; force?: boolean }
	>(),
}));

vi.mock("../src/modes/daemon/daemon-client.js", async (importOriginal) => {
	const actual = await importOriginal<typeof DaemonClientModule>();
	class FixtureDaemonClient {
		constructor(private readonly socketPath: string) {}
		async connect(): Promise<void> {
			protocolBoundary.connected.push(this.socketPath);
			if (protocolBoundary.daemons.size > 0) {
				const daemon = protocolBoundary.daemons.get(this.socketPath);
				if (daemon?.unreachableConnections) {
					daemon.unreachableConnections--;
					throw new Error("Fixture socket is not listening yet");
				}
				if (!daemon || daemon.stopped) throw new Error("Fixture socket is not listening");
			}
		}
		async waitForHello() {
			return { appVersion: VERSION, protocol: DAEMON_PROTOCOL_INFO, schemaId: DAEMON_SCHEMA_ID };
		}
		async request(command: { type: string; force?: boolean }): Promise<unknown> {
			protocolBoundary.requests.push(command.type);
			const daemon = protocolBoundary.daemons.get(this.socketPath);
			if (daemon && command.type === "shutdown") {
				if (command.force !== (daemon.force ?? false)) throw new Error("Unexpected fixture shutdown force");
				daemon.stopped = true;
				return { success: true };
			}
			if (command.type !== "list") throw new Error(`Unexpected mutation: ${command.type}`);
			const count = daemon?.sessions[0] ?? 0;
			if (daemon && daemon.sessions.length > 1) daemon.sessions.shift();
			return { success: true, data: { sessions: Array.from({ length: count }, () => ({ id: "live" })) } };
		}
		close(): void {}
	}
	function DaemonClient(socketPath: string) {
		return socketPath === protocolBoundary.realSocketPath
			? new actual.DaemonClient(socketPath)
			: new FixtureDaemonClient(socketPath);
	}
	return { DaemonClient };
});

it("PAPI-319 discovers identity from a delayed daemon greeting", async () => {
	const dir = fs.mkdtempSync(join(os.tmpdir(), "p319-ps-"));
	vi.stubEnv("TMPDIR", dir);
	vi.stubEnv("TMP", dir);
	vi.stubEnv("TEMP", dir);
	vi.stubEnv(ENV_AGENT_DIR, join(dir, "agent"));
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
	const socketDir = defaultDaemonSocketDir();
	fs.mkdirSync(socketDir);
	const path = join(socketDir, "d.sock");
	let accept!: (socket: Socket) => void;
	const accepted = new Promise<Socket>((resolve) => {
		accept = resolve;
	});
	const peers = new Set<Socket>();
	const errors: Error[] = [];
	const wire: string[] = [];
	const server = createServer((socket) => {
		peers.add(socket);
		socket.on("error", (error) => errors.push(error));
		socket.setEncoding("utf8");
		let pending = "";
		socket.on("data", (chunk) => {
			const text = chunk.toString();
			wire.push(text);
			pending += text;
			if (!pending.includes("\n")) return;
			const { id } = JSON.parse(pending.slice(0, pending.indexOf("\n")));
			socket.write(
				`${JSON.stringify({ id, type: "response", command: "list", success: true, data: { sessions: [] } })}\n`,
			);
		});
		accept(socket);
	});
	try {
		protocolBoundary.realSocketPath = path;
		const census: (
			command: string,
			args: readonly string[],
			options: SpawnSyncOptionsWithStringEncoding,
		) => SpawnSyncReturns<string> = childProcess.spawnSyncHidden;
		vi.mocked(census).mockReturnValue({
			pid: 0,
			status: 0,
			signal: null,
			stdout: "",
			stderr: "",
			output: [null, "", ""],
		});
		server.listen(path);
		await once(server, "listening");
		const discovery = discoverDaemons();
		const socket = await accepted;
		await nextImmediate();
		await vi.advanceTimersByTimeAsync(3_500);
		expect(wire).toEqual([]);
		socket.write(
			`${JSON.stringify({ type: "daemon_hello", socketPath: path, protocol: DAEMON_PROTOCOL_INFO, schemaId: DAEMON_SCHEMA_ID, appVersion: VERSION, clientId: "p319", runtime: { buildId: "discovery-p319", executablePath: "/offline/prime-agent" } })}\n`,
		);
		await expect(discovery).resolves.toMatchObject([
			{
				status: "current",
				version: VERSION,
				schemaId: DAEMON_SCHEMA_ID,
				buildId: "discovery-p319",
				sessionCount: 0,
			},
		]);
		expect(
			wire
				.join("")
				.trim()
				.split("\n")
				.map((line) => JSON.parse(line).command.type),
		).toEqual(["list"]);
		expect(errors).toEqual([]);
	} finally {
		for (const peer of peers) peer.destroy();
		await new Promise<void>((resolve) => server.close(() => resolve()));
		protocolBoundary.realSocketPath = undefined;
		vi.mocked(childProcess.spawnSyncHidden).mockReset();
		vi.useRealTimers();
		vi.unstubAllEnvs();
		fs.rmSync(dir, { recursive: true, force: true });
	}
});

it("recognizes Windows worker named pipes on every platform", () => {
	expect(isWorkerSocketPath("\\\\.\\pipe\\prime-agent-worker-98ed5cb228d2-5b1d3aeb91ee")).toBe(true);
	expect(isWorkerSocketPath("\\\\.\\pipe\\prime-agent-daemon")).toBe(false);
});

describe("evaluateShutdownQuietPeriod", () => {
	it("requires a full quiet period independently of the convergence window", () => {
		expect(evaluateShutdownQuietPeriod(10_500, 10_000)).toBe("waiting");
		expect(evaluateShutdownQuietPeriod(11_000, 10_000)).toBe("complete");
	});
});

describe("verifyHelloSupervisorPid", () => {
	it("accepts the hello pid only while its process identity still matches", () => {
		const processStartId = getProcessStartId(process.pid);
		expect(verifyHelloSupervisorPid(process.pid, processStartId)).toBe(process.pid);
		if (processStartId) {
			expect(verifyHelloSupervisorPid(process.pid, `${processStartId}-stale`)).toBeUndefined();
		}
	});
});

describe("planReap", () => {
	it("never touches the default daemon or daemons with live sessions", () => {
		const plan = planReap(
			[
				makeDaemon({ socketPath: "/tmp/default.sock", status: "stale", isDefault: true, sessionCount: 0, pid: 1 }),
				makeDaemon({ socketPath: "/tmp/busy.sock", status: "current", sessionCount: 3, pid: 2 }),
			],
			true,
		);
		expect(plan.map((action) => action.kind)).toEqual(["skip", "skip"]);
	});

	it("removes orphan files and stops reachable idle non-default daemons", () => {
		const plan = planReap(
			[
				makeDaemon({ socketPath: "/tmp/idle.sock", status: "current", sessionCount: 0, pid: 5 }),
				makeDaemon({ socketPath: "/tmp/orphan.sock", status: "orphan-file" }),
			],
			false,
		);
		expect(plan.map((action) => action.kind)).toEqual(["shutdown", "remove-file"]);
	});

	it("removes a stale default socket file", () => {
		const plan = planReap(
			[makeDaemon({ socketPath: "/tmp/default.sock", status: "orphan-file", isDefault: true })],
			true,
		);
		expect(plan[0]!.kind).toBe("remove-file");
	});

	it("only kills unreachable daemons with --force", () => {
		const daemon = makeDaemon({ socketPath: "/tmp/hung.sock", status: "unreachable", pid: 7 });
		const skipped = planReap([daemon], false)[0]!;
		expect(skipped.kind).toBe("skip");
		expect(skipped.kind === "skip" ? skipped.reason : "").toContain("prime-agent shutdown --force");
		expect(planReap([daemon], true)[0]!.kind).toBe("kill");
	});

	it("refuses to kill a pid that backs more than one discovered daemon", () => {
		const plan = planReap(
			[
				makeDaemon({ socketPath: "/tmp/listening.sock", status: "current", sessionCount: 4, pid: 99 }),
				makeDaemon({ socketPath: "/tmp/phantom.sock", status: "unreachable", pid: 99 }),
			],
			true,
		);
		const phantom = plan.find((action) => action.daemon.socketPath === "/tmp/phantom.sock");
		expect(phantom?.kind).toBe("skip");
		expect(phantom && phantom.kind === "skip" ? phantom.reason : "").toContain("also backs another daemon");
	});
});

describe("planShutdownAll", () => {
	it("targets every service when forced", () => {
		const plan = planShutdownAll(
			[
				makeDaemon({
					socketPath: "/tmp/default.sock",
					status: "current",
					isDefault: true,
					sessionCount: 0,
					pid: 1,
				}),
				makeDaemon({ socketPath: "/tmp/busy.sock", status: "current", sessionCount: 3, pid: 2 }),
				makeDaemon({ socketPath: "/tmp/hung.sock", status: "unreachable", pid: 7 }),
				makeDaemon({ socketPath: "/tmp/orphan.sock", status: "orphan-file" }),
			],
			true,
		);
		expect(plan.map((action) => action.kind)).toEqual(["shutdown", "shutdown", "kill", "remove-file"]);
	});

	it("never skips a service when forced", () => {
		const plan = planShutdownAll(
			[
				makeDaemon({ socketPath: "/tmp/a.sock", status: "stale", pid: 9 }),
				makeDaemon({ socketPath: "/tmp/b.sock", status: "unreachable", pid: 10 }),
			],
			true,
		);
		expect(plan.some((action) => action.kind === "skip")).toBe(false);
	});

	it("removes the socket file for an unreachable daemon with no pid", () => {
		const plan = planShutdownAll([makeDaemon({ socketPath: "/tmp/c.sock", status: "unreachable" })], false);
		expect(plan[0]!.kind).toBe("remove-file");
	});

	it("requires force for unreachable tracked workers", () => {
		const daemon = makeDaemon({
			socketPath: "/tmp/worker-only.sock",
			status: "unreachable",
			hasTrackedWorkers: true,
		});
		expect(planShutdownAll([daemon], false)[0]!.kind).toBe("skip");
		expect(planShutdownAll([daemon], true)[0]!.kind).toBe("remove-file");
	});
});

describe("planShutdownConfirmation", () => {
	it("never prompts when JSON output was requested", () => {
		expect(planShutdownConfirmation(1, true, false, true)).toBe("json-error");
	});

	it("prompts only for non-JSON shutdown at a TTY", () => {
		expect(planShutdownConfirmation(1, false, false, true)).toBe("prompt");
		expect(planShutdownConfirmation(1, false, false, false)).toBe("tty-error");
		expect(planShutdownConfirmation(1, true, true, true)).toBe("none");
		expect(planShutdownConfirmation(0, false, false, true)).toBe("none");
	});
});

function makeDaemon(options: Partial<DaemonInfo> & { socketPath: string; status: DaemonInfo["status"] }): DaemonInfo {
	return {
		isDefault: false,
		...options,
	};
}

// Literal Linux socket paths are data only: sweeps, unlinks, process census and
// daemon transport are controlled. Root matching still uses realpathSync.native
// on the fixture agent path; this is not filesystem confinement.
describe("PAPI-198 Linux default daemon public commands", () => {
	it.each([
		{ uid: 1000, tmp: "/tmp" },
		{ uid: 0, tmp: "/tmp" },
		{ uid: 1000, tmp: "/tmp/mission-tmp" },
		{ uid: 0, tmp: "/tmp/mission-tmp" },
	])("keeps uid $uid under $tmp visible and protected", async ({ uid, tmp }) => {
		const agentDir = "/fixture/agent";
		const socketDir = join(tmp, `prime-agent-${uid}`);
		const socketPath = join(socketDir, "daemon.sock");
		const foreignSocket = join(`${socketDir}-other`, "daemon.sock");
		const workerSocket = join(socketDir, "worker-fixture.sock");
		const hostTmp = os.tmpdir();
		const previousExitCode = process.exitCode;
		const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
		const getuid = Object.getOwnPropertyDescriptor(process, "getuid");
		try {
			Object.defineProperty(process, "platform", { configurable: true, value: "linux" });
			Object.defineProperty(process, "getuid", { configurable: true, value: () => uid });
			vi.spyOn(os, "tmpdir").mockReturnValue(tmp);
			vi.stubEnv("PRIME_AGENT_CODING_AGENT_DIR", agentDir);
			vi.spyOn(fs, "existsSync").mockReturnValue(false);
			vi.spyOn(fs, "readdirSync").mockImplementation(() => {
				throw new Error("No real filesystem sweep is permitted");
			});
			vi.spyOn(fs, "unlinkSync").mockImplementation(() => {
				throw new Error("No socket unlink is permitted");
			});
			const signal = vi.spyOn(process, "kill").mockImplementation(() => {
				throw new Error("No process signal is permitted");
			});
			const census: (
				command: string,
				args: readonly string[],
				options: SpawnSyncOptionsWithStringEncoding,
			) => SpawnSyncReturns<string> = childProcess.spawnSyncHidden;
			vi.mocked(census).mockImplementation((command) => {
				const stdout =
					command === "ss"
						? [socketPath, foreignSocket, workerSocket]
								.map(
									(path, index) =>
										`u_str LISTEN 0 128 ${path} 1 * 0 users:(("${APP_NAME}",pid=${900001 + index},fd=1))`,
								)
								.join("\n")
						: command === "ps"
							? "900001 42\n"
							: undefined;
				if (stdout === undefined) throw new Error(`Unexpected process census: ${command}`);
				return { pid: 0, status: 0, signal: null, stdout, stderr: "", output: [null, stdout, ""] };
			});
			const output = vi.spyOn(console, "log").mockImplementation(() => {});
			protocolBoundary.connected.length = 0;
			protocolBoundary.requests.length = 0;

			expect((await handlePublicCommand(["status", "--json"])).handled).toBe(true);
			const listed = JSON.parse(String(output.mock.calls.at(-1)?.[0]));
			expect(listed).toEqual([
				expect.objectContaining({ socketPath, isDefault: true, pid: 900001, sessionCount: 0 }),
			]);
			expect(protocolBoundary.connected).toEqual([socketPath]);

			output.mockClear();
			expect((await handlePublicCommand(["doctor", "--json"])).handled).toBe(true);
			expect(JSON.parse(String(output.mock.calls.at(-1)?.[0]))).toEqual(listed);
			expect(protocolBoundary.connected).toEqual([socketPath, socketPath]);

			output.mockClear();
			expect((await handlePublicCommand(["doctor", "--fix", "--json"])).handled).toBe(true);
			const fixed = JSON.parse(String(output.mock.calls.at(-1)?.[0]));
			expect(fixed).toEqual({ reaped: [], skipped: [{ socketPath, reason: expect.any(String) }] });

			output.mockClear();
			expect((await handlePublicCommand(["shutdown", "--json"])).handled).toBe(true);
			const refused = JSON.parse(String(output.mock.calls.at(-1)?.[0]));
			expect(refused).toEqual({ stopped: [], failed: [{ socketPath, reason: expect.any(String) }] });
			expect(process.exitCode).toBe(1);
			expect(protocolBoundary.connected).toEqual([socketPath, socketPath, socketPath, socketPath]);
			expect(protocolBoundary.requests).toEqual(["list", "list", "list", "list"]);
			expect(signal).not.toHaveBeenCalled();
		} finally {
			process.exitCode = previousExitCode;
			vi.mocked(os.tmpdir).mockReset();
			vi.mocked(fs.existsSync).mockReset();
			vi.mocked(fs.readdirSync).mockReset();
			vi.mocked(fs.unlinkSync).mockReset();
			vi.mocked(childProcess.spawnSyncHidden).mockReset();
			vi.restoreAllMocks();
			vi.unstubAllEnvs();
			Object.defineProperty(process, "platform", platform);
			if (getuid) Object.defineProperty(process, "getuid", getuid);
			else Reflect.deleteProperty(process, "getuid");
		}

		expect(os.tmpdir()).toBe(hostTmp);
		const cleanupDir = fs.mkdtempSync(join(hostTmp, "papi-198-cleanup-"));
		try {
			const probe = join(cleanupDir, "probe");
			fs.writeFileSync(probe, "restored");
			expect(fs.existsSync(probe)).toBe(true);
			expect(fs.readdirSync(cleanupDir)).toEqual(["probe"]);
			fs.unlinkSync(probe);
			expect(fs.readdirSync(cleanupDir)).toEqual([]);
			const child = childProcess.spawnSyncHidden(process.execPath, ["-e", "process.stdout.write('restored')"], {
				encoding: "utf8",
				timeout: 5000,
			});
			expect(child.status).toBe(0);
			expect(child.stdout).toBe("restored");
		} finally {
			fs.rmSync(cleanupDir, { recursive: true, force: true });
		}
	});
});

describe("PAPI-198 custom daemon discovery and confirmed shutdown", () => {
	it.each([1000, 0])("scopes uid %i listeners, safely fixes and confirms public shutdown", async (uid) => {
		const hostTmp = os.tmpdir();
		const realKill = process.kill.bind(process);
		const hostInput = process.stdin;
		const hostOutput = process.stdout;
		const stdin = Object.getOwnPropertyDescriptor(process, "stdin")!;
		const stdout = Object.getOwnPropertyDescriptor(process, "stdout")!;
		const input = new PassThrough();
		const terminalOutput = new PassThrough();
		const previousExitCode = process.exitCode;
		const fixture = fs.mkdtempSync(join(hostTmp, "papi-198-custom-"));
		const agentDir = join(fixture, "agent");
		const otherAgentDir = join(fixture, "agent-other");
		const registryDir = join(fixture, "registry");
		const socketDir = join(fixture, `prime-agent-${uid}`);
		const defaultSocket = join(socketDir, "daemon.sock");
		const agentSocket = join(agentDir, "nested", "daemon.sock");
		const registeredSocket = join(fixture, "external-custom.sock");
		const busySocket = join(agentDir, "busy.sock");
		const gainingSocket = join(agentDir, "gaining.sock");
		const otherSocket = join(otherAgentDir, "daemon.sock");
		const strangerSocket = join(fixture, "unregistered.sock");
		const workerSocket = join(socketDir, "worker-fixture.sock");
		const sockets = [
			defaultSocket,
			agentSocket,
			registeredSocket,
			busySocket,
			gainingSocket,
			otherSocket,
			strangerSocket,
			workerSocket,
		];
		const ownerships: Array<Awaited<ReturnType<typeof acquireDaemonSupervisorOwnership>>> = [];
		const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
		const getuid = Object.getOwnPropertyDescriptor(process, "getuid");
		try {
			fs.mkdirSync(agentDir);
			fs.mkdirSync(otherAgentDir);
			for (const [generation, ownerDir, socketPath] of [
				["ours", agentDir, registeredSocket],
				["theirs", otherAgentDir, otherSocket],
			]) {
				ownerships.push(
					await acquireDaemonSupervisorOwnership({
						agentDir: ownerDir!,
						appVersion: "fixture",
						descriptorDir: join(ownerDir!, "workers"),
						generation: generation!,
						registryDir,
						socketPath: socketPath!,
					}),
				);
			}
			Object.defineProperty(process, "platform", { configurable: true, value: "linux" });
			Object.defineProperty(process, "getuid", { configurable: true, value: () => uid });
			vi.spyOn(os, "tmpdir").mockReturnValue(fixture);
			vi.stubEnv("PRIME_AGENT_CODING_AGENT_DIR", agentDir);
			vi.stubEnv("PRIME_AGENT_INTERNAL_DAEMON_SUPERVISOR_REGISTRY_DIR", registryDir);
			const signal = vi.spyOn(process, "kill").mockImplementation(() => {
				throw new Error("No process signal is permitted");
			});
			const census: (
				command: string,
				args: readonly string[],
				options: SpawnSyncOptionsWithStringEncoding,
			) => SpawnSyncReturns<string> = childProcess.spawnSyncHidden;
			vi.mocked(census).mockImplementation((command) => {
				const stdout =
					command === "ss"
						? sockets
								.filter((path) => !protocolBoundary.daemons.get(path)?.stopped)
								.map(
									(path) =>
										`u_str LISTEN 0 128 ${path} 1 * 0 users:(("${APP_NAME}",pid=${900001 + sockets.indexOf(path)},fd=1))`,
								)
								.join("\n")
						: command === "ps"
							? sockets.map((_, index) => `${900001 + index} 42`).join("\n")
							: undefined;
				if (stdout === undefined) throw new Error(`Unexpected process census: ${command}`);
				return { pid: 0, status: 0, signal: null, stdout, stderr: "", output: [null, stdout, ""] };
			});
			protocolBoundary.connected.length = 0;
			protocolBoundary.requests.length = 0;
			for (const path of sockets) protocolBoundary.daemons.set(path, { sessions: [0], stopped: false });
			protocolBoundary.daemons.set(busySocket, { sessions: [1], stopped: false });
			// Status sees idle; doctor discovery sees idle; the final probe sees a new live session.
			protocolBoundary.daemons.set(gainingSocket, { sessions: [0, 0, 1], stopped: false });
			const output = vi.spyOn(console, "log").mockImplementation(() => {});
			expect((await handlePublicCommand(["status", "--json"])).handled).toBe(true);
			const listed = JSON.parse(String(output.mock.calls.at(-1)?.[0]));
			expect(listed.map((daemon: DaemonInfo) => daemon.socketPath).sort()).toEqual(
				[defaultSocket, agentSocket, registeredSocket, busySocket, gainingSocket].sort(),
			);
			expect(listed).toContainEqual(expect.objectContaining({ socketPath: defaultSocket, isDefault: true }));
			expect(listed).toContainEqual(expect.objectContaining({ socketPath: busySocket, sessionCount: 1 }));

			output.mockClear();
			expect((await handlePublicCommand(["doctor", "--fix", "--json"])).handled).toBe(true);
			const fixed = JSON.parse(String(output.mock.calls.at(-1)?.[0]));
			expect(fixed.reaped.map((entry: { socketPath: string }) => entry.socketPath).sort()).toEqual(
				[agentSocket, registeredSocket].sort(),
			);
			expect(fixed.skipped.map((entry: { socketPath: string }) => entry.socketPath).sort()).toEqual(
				[defaultSocket, busySocket, gainingSocket].sort(),
			);
			expect(sockets.filter((path) => protocolBoundary.daemons.get(path)!.stopped).sort()).toEqual(
				[agentSocket, registeredSocket].sort(),
			);
			for (const path of [otherSocket, strangerSocket, workerSocket]) {
				expect(protocolBoundary.connected).not.toContain(path);
			}
			expect(signal).not.toHaveBeenCalled();

			// Real readline consumes a controlled answer from owned streams, not the user's terminal.
			Object.defineProperty(input, "isTTY", { value: true });
			Object.defineProperty(process, "stdin", { configurable: true, value: input });
			Object.defineProperty(process, "stdout", { configurable: true, value: terminalOutput });
			let answer = "no\n";
			terminalOutput.on("data", () => input.write(answer));
			signal.mockImplementation((pid, requestedSignal) => {
				if (pid === process.pid && requestedSignal === 0) return realKill(pid, requestedSignal);
				throw new Error("Only the fixture process's own identity check is permitted");
			});
			output.mockClear();
			expect((await handlePublicCommand(["shutdown"])).handled).toBe(true);
			expect(sockets.filter((path) => protocolBoundary.daemons.get(path)!.stopped).sort()).toEqual(
				[agentSocket, registeredSocket].sort(),
			);
			answer = " yes\n";
			expect((await handlePublicCommand(["shutdown"])).handled).toBe(true);
			expect(sockets.filter((path) => protocolBoundary.daemons.get(path)!.stopped).sort()).toEqual(
				[defaultSocket, agentSocket, registeredSocket, busySocket, gainingSocket].sort(),
			);
			expect(process.exitCode).toBe(previousExitCode);
			expect(fs.existsSync(join(registryDir, "shutdown-admission.json"))).toBe(false);
			output.mockClear();
			expect((await handlePublicCommand(["status", "--json"])).handled).toBe(true);
			expect(JSON.parse(String(output.mock.calls.at(-1)?.[0]))).toEqual([]);
			for (const path of [otherSocket, strangerSocket, workerSocket]) {
				expect(protocolBoundary.connected).not.toContain(path);
				expect(protocolBoundary.daemons.get(path)!.stopped).toBe(false);
			}
			expect(signal.mock.calls.every(([pid, requestedSignal]) => pid === process.pid && requestedSignal === 0)).toBe(
				true,
			);
		} finally {
			process.exitCode = previousExitCode;
			Object.defineProperty(process, "stdin", stdin);
			Object.defineProperty(process, "stdout", stdout);
			input.destroy();
			terminalOutput.destroy();
			protocolBoundary.daemons.clear();
			vi.mocked(os.tmpdir).mockReset();
			vi.mocked(childProcess.spawnSyncHidden).mockReset();
			vi.restoreAllMocks();
			vi.unstubAllEnvs();
			Object.defineProperty(process, "platform", platform);
			if (getuid) Object.defineProperty(process, "getuid", getuid);
			else Reflect.deleteProperty(process, "getuid");
			try {
				for (const ownership of ownerships) await ownership.release();
			} finally {
				fs.rmSync(fixture, { recursive: true, force: true });
			}
		}
		expect(process.stdin).toBe(hostInput);
		expect(process.stdout).toBe(hostOutput);
		expect(os.tmpdir()).toBe(hostTmp);
	});
});

describe("PAPI-198 forced public shutdown", () => {
	it.each([1000, 0])("forces uid %i default and busy custom listeners through the public command", async (uid) => {
		const hostTmp = os.tmpdir();
		const realKill = process.kill.bind(process);
		const hostDate = Date;
		const hostSetTimeout = globalThis.setTimeout;
		const hostClearTimeout = globalThis.clearTimeout;
		const fixture = fs.mkdtempSync(join(hostTmp, "papi-198-force-"));
		const agentDir = join(fixture, "agent");
		const registryDir = join(fixture, "registry");
		const defaultSocket = join(fixture, `prime-agent-${uid}`, "daemon.sock");
		const customSocket = join(agentDir, "custom.sock");
		const foreignSocket = join(`${agentDir}-other`, "daemon.sock");
		const foreignWorker = join(fixture, `prime-agent-${uid}-other`, "worker-fixture.sock");
		const sockets = [defaultSocket, customSocket, foreignSocket, foreignWorker];
		const previousExitCode = process.exitCode;
		const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
		const getuid = Object.getOwnPropertyDescriptor(process, "getuid");
		try {
			fs.mkdirSync(agentDir);
			Object.defineProperty(process, "platform", { configurable: true, value: "linux" });
			Object.defineProperty(process, "getuid", { configurable: true, value: () => uid });
			vi.spyOn(os, "tmpdir").mockReturnValue(fixture);
			vi.stubEnv("PRIME_AGENT_CODING_AGENT_DIR", agentDir);
			vi.stubEnv("PRIME_AGENT_INTERNAL_DAEMON_SUPERVISOR_REGISTRY_DIR", registryDir);
			const signal = vi.spyOn(process, "kill").mockImplementation((pid, requestedSignal) => {
				if (pid === process.pid && requestedSignal === 0) return realKill(pid, requestedSignal);
				throw new Error("Only the fixture process's own identity check is permitted");
			});
			const census: (
				command: string,
				args: readonly string[],
				options: SpawnSyncOptionsWithStringEncoding,
			) => SpawnSyncReturns<string> = childProcess.spawnSyncHidden;
			vi.mocked(census).mockImplementation((command) => {
				const stdout =
					command === "ss"
						? sockets
								.filter((path) => !protocolBoundary.daemons.get(path)!.stopped)
								.map(
									(path) =>
										`u_str LISTEN 0 128 ${path} 1 * 0 users:(("${APP_NAME}",pid=${900001 + sockets.indexOf(path)},fd=1))`,
								)
								.join("\n")
						: command === "ps"
							? sockets.map((_, index) => `${900001 + index} 42`).join("\n")
							: undefined;
				if (stdout === undefined) throw new Error(`Unexpected process census: ${command}`);
				return { pid: 0, status: 0, signal: null, stdout, stderr: "", output: [null, stdout, ""] };
			});
			protocolBoundary.connected.length = 0;
			protocolBoundary.requests.length = 0;
			for (const path of sockets) {
				protocolBoundary.daemons.set(path, { sessions: [1], stopped: false, force: true });
			}
			const output = vi.spyOn(console, "log").mockImplementation(() => {});
			vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
			let notifyQuiet!: () => void;
			const quietScheduled = new Promise<void>((resolve) => {
				notifyQuiet = resolve;
			});
			const fakeSetTimeout = globalThis.setTimeout;
			vi.spyOn(globalThis, "setTimeout").mockImplementation((callback, ms, ...args) => {
				const timer = fakeSetTimeout(callback, ms, ...args);
				if (ms === 100) notifyQuiet();
				return timer;
			});
			const shutdown = handlePublicCommand(["shutdown", "--force", "--json"]);
			// Await the actual convergence timer, then move its clock past the quiet period.
			await Promise.race([
				quietScheduled,
				shutdown.then(() => {
					throw new Error("Forced shutdown returned before its convergence wait");
				}),
			]);
			vi.setSystemTime(Date.now() + 1000);
			await vi.advanceTimersByTimeAsync(100);
			expect((await shutdown).handled).toBe(true);
			const result = JSON.parse(String(output.mock.calls.at(-1)?.[0]));
			expect(result.failed).toEqual([]);
			expect(result.stopped.map((entry: { socketPath: string }) => entry.socketPath).sort()).toEqual(
				[defaultSocket, customSocket].sort(),
			);
			expect(sockets.filter((path) => protocolBoundary.daemons.get(path)!.stopped).sort()).toEqual(
				[defaultSocket, customSocket].sort(),
			);
			output.mockClear();
			expect((await handlePublicCommand(["status", "--json"])).handled).toBe(true);
			expect(JSON.parse(String(output.mock.calls.at(-1)?.[0]))).toEqual([]);
			for (const path of [foreignSocket, foreignWorker]) expect(protocolBoundary.connected).not.toContain(path);
			expect(signal.mock.calls.every(([pid, requestedSignal]) => pid === process.pid && requestedSignal === 0)).toBe(
				true,
			);
			expect(process.exitCode).toBe(previousExitCode);
			expect(fs.existsSync(join(registryDir, "shutdown-admission.json"))).toBe(false);
		} finally {
			process.exitCode = previousExitCode;
			protocolBoundary.daemons.clear();
			vi.mocked(os.tmpdir).mockReset();
			vi.mocked(childProcess.spawnSyncHidden).mockReset();
			vi.restoreAllMocks();
			vi.useRealTimers();
			vi.unstubAllEnvs();
			Object.defineProperty(process, "platform", platform);
			if (getuid) Object.defineProperty(process, "getuid", getuid);
			else Reflect.deleteProperty(process, "getuid");
			fs.rmSync(fixture, { recursive: true, force: true });
		}
		expect(Date).toBe(hostDate);
		expect(globalThis.setTimeout).toBe(hostSetTimeout);
		expect(globalThis.clearTimeout).toBe(hostClearTimeout);
		expect(os.tmpdir()).toBe(hostTmp);
	});
});

describe("PAPI-198 stale default socket files", () => {
	it.each([1000, 0])("sweeps uid %i stale files and rechecks before unlinking", async (uid) => {
		const hostTmp = os.tmpdir();
		const fixture = fs.mkdtempSync(join(hostTmp, "papi-198-stale-"));
		const agentDir = join(fixture, "agent");
		const socketDir = join(fixture, `prime-agent-${uid}`);
		const defaultSocket = join(socketDir, "daemon.sock");
		const customSocket = join(socketDir, "custom.sock");
		const recoveringSocket = join(socketDir, "recovering.sock");
		const workerSocket = join(socketDir, "worker-fixture.sock");
		const foreignSocket = join(`${socketDir}-other`, "daemon.sock");
		const ordinaryFile = join(socketDir, "keep.txt");
		const socketFiles = [defaultSocket, customSocket, recoveringSocket, workerSocket];
		const previousExitCode = process.exitCode;
		const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
		const getuid = Object.getOwnPropertyDescriptor(process, "getuid");
		try {
			fs.mkdirSync(agentDir);
			fs.mkdirSync(socketDir);
			for (const path of [...socketFiles, ordinaryFile]) fs.writeFileSync(path, "fixture");
			Object.defineProperty(process, "platform", { configurable: true, value: "linux" });
			Object.defineProperty(process, "getuid", { configurable: true, value: () => uid });
			vi.spyOn(os, "tmpdir").mockReturnValue(fixture);
			vi.stubEnv("PRIME_AGENT_CODING_AGENT_DIR", agentDir);
			vi.stubEnv("PRIME_AGENT_INTERNAL_DAEMON_SUPERVISOR_REGISTRY_DIR", join(fixture, "registry"));
			// Real disposable files stand in for socket entries; only their type is controlled.
			vi.mocked(fs.lstatSync).mockImplementation((path, options) => {
				const stat = fs.statSync(path, options);
				if (stat && socketFiles.includes(String(path))) stat.isSocket = () => true;
				return stat;
			});
			const signal = vi.spyOn(process, "kill").mockImplementation(() => {
				throw new Error("No process signal is permitted");
			});
			const census: (
				command: string,
				args: readonly string[],
				options: SpawnSyncOptionsWithStringEncoding,
			) => SpawnSyncReturns<string> = childProcess.spawnSyncHidden;
			vi.mocked(census).mockImplementation((command) => {
				const stdout =
					command === "ss"
						? `u_str LISTEN 0 128 ${foreignSocket} 1 * 0 users:(("${APP_NAME}",pid=900001,fd=1))`
						: command === "ps"
							? "900001 42\n"
							: undefined;
				if (stdout === undefined) throw new Error(`Unexpected process census: ${command}`);
				return { pid: 0, status: 0, signal: null, stdout, stderr: "", output: [null, stdout, ""] };
			});
			protocolBoundary.connected.length = 0;
			protocolBoundary.requests.length = 0;
			for (const path of socketFiles) protocolBoundary.daemons.set(path, { sessions: [0], stopped: true });
			// Status and doctor discovery fail; doctor's final unlink probe reaches a live session.
			protocolBoundary.daemons.set(recoveringSocket, {
				sessions: [1],
				stopped: false,
				unreachableConnections: 2,
			});
			const output = vi.spyOn(console, "log").mockImplementation(() => {});
			expect((await handlePublicCommand(["status", "--json"])).handled).toBe(true);
			const listed = JSON.parse(String(output.mock.calls.at(-1)?.[0]));
			expect(listed).toHaveLength(3);
			expect(listed).toEqual(
				expect.arrayContaining(
					[defaultSocket, customSocket, recoveringSocket].map((socketPath) =>
						expect.objectContaining({
							socketPath,
							status: "orphan-file",
							isDefault: socketPath === defaultSocket,
						}),
					),
				),
			);
			output.mockClear();
			expect((await handlePublicCommand(["doctor", "--fix", "--json"])).handled).toBe(true);
			const fixed = JSON.parse(String(output.mock.calls.at(-1)?.[0]));
			expect(fixed.reaped.map((entry: { socketPath: string }) => entry.socketPath).sort()).toEqual(
				[defaultSocket, customSocket].sort(),
			);
			expect(fixed.skipped).toEqual([{ socketPath: recoveringSocket, reason: expect.any(String) }]);
			expect(fs.existsSync(defaultSocket)).toBe(false);
			expect(fs.existsSync(customSocket)).toBe(false);
			for (const path of [recoveringSocket, workerSocket, ordinaryFile]) {
				expect(fs.readFileSync(path, "utf8")).toBe("fixture");
			}
			for (const path of [foreignSocket, workerSocket, ordinaryFile]) {
				expect(protocolBoundary.connected).not.toContain(path);
			}
			expect(protocolBoundary.requests).toEqual(["list"]);
			expect(signal).not.toHaveBeenCalled();
			expect(process.exitCode).toBe(previousExitCode);
		} finally {
			process.exitCode = previousExitCode;
			protocolBoundary.daemons.clear();
			vi.mocked(os.tmpdir).mockReset();
			vi.mocked(fs.lstatSync).mockReset();
			vi.mocked(childProcess.spawnSyncHidden).mockReset();
			vi.restoreAllMocks();
			vi.unstubAllEnvs();
			Object.defineProperty(process, "platform", platform);
			if (getuid) Object.defineProperty(process, "getuid", getuid);
			else Reflect.deleteProperty(process, "getuid");
			try {
				expect(os.tmpdir()).toBe(hostTmp);
				fs.writeFileSync(defaultSocket, "restored");
				expect(fs.lstatSync(defaultSocket).isSocket()).toBe(false);
				expect(fs.readFileSync(defaultSocket, "utf8")).toBe("restored");
				const child = childProcess.spawnSyncHidden(process.execPath, ["-e", "process.stdout.write('restored')"], {
					encoding: "utf8",
					timeout: 5000,
				});
				expect(child.status).toBe(0);
				expect(child.stdout).toBe("restored");
			} finally {
				fs.rmSync(fixture, { recursive: true, force: true });
			}
		}
	});
});
