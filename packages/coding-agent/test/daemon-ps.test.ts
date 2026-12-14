import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
import { ENV_AGENT_DIR, VERSION } from "../src/config.js";
import { getProcessStartId } from "../src/core/session-lease.js";
import { DAEMON_PROTOCOL_INFO, DAEMON_SCHEMA_ID } from "../src/modes/daemon/daemon-protocol.js";
import { defaultDaemonSocketDir } from "../src/modes/daemon/daemon-socket.js";
import type * as ChildProcess from "../src/utils/child-process.js";

vi.mock("../src/utils/child-process.js", async (importOriginal) => ({
	...(await importOriginal<typeof ChildProcess>()),
	spawnSyncHidden: vi.fn(() => ({ status: 0, stdout: "" })),
}));

it("PAPI-319 discovers identity from a delayed daemon greeting", async () => {
	const dir = mkdtempSync(join(tmpdir(), "p319-ps-"));
	vi.stubEnv("TMPDIR", dir);
	vi.stubEnv("TMP", dir);
	vi.stubEnv("TEMP", dir);
	vi.stubEnv(ENV_AGENT_DIR, join(dir, "agent"));
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
	const socketDir = defaultDaemonSocketDir();
	mkdirSync(socketDir);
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
		vi.useRealTimers();
		vi.unstubAllEnvs();
		rmSync(dir, { recursive: true, force: true });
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
