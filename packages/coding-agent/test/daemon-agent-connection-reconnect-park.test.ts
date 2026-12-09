import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DaemonAgentConnection } from "../src/modes/agent-connection/daemon-agent-connection.js";
import { DaemonClient } from "../src/modes/daemon/daemon-client.js";
import { DAEMON_SCHEMA_REVISION } from "../src/modes/daemon/daemon-protocol.js";

const tempDirs: string[] = [];
const servers: Server[] = [];

afterEach(async () => {
	for (const server of servers.splice(0)) await new Promise((resolveClose) => server.close(resolveClose));
	for (const directory of tempDirs.splice(0)) rmSync(directory, { recursive: true, force: true });
});

const sessionSummary = {
	id: "active-1",
	sessionId: "session-1",
	activeSessionId: "active-1",
	sessionFile: "/tmp/session-1.jsonl",
	lifecycle: "live",
	activity: "idle",
	isSessionActive: true,
	cwd: "/tmp/project",
	isStreaming: false,
	isCompacting: false,
	attachedClients: 1,
	messageCount: 0,
	sessionActions: { queuedCount: 0, steering: [], followUps: [] },
};

type ScriptedCommand = { type: string };
type ConnectionScript = (command: ScriptedCommand, socket: Socket, reply: (data?: unknown) => void) => void;

/** Serves every command normally, except the listed types kill the socket mid-flight instead of replying. */
function respondAll(cutTypes?: readonly string[]): ConnectionScript {
	return (command, socket, reply) => {
		if (cutTypes?.includes(command.type)) {
			socket.destroy();
			return;
		}
		switch (command.type) {
			case "attach":
				reply(sessionSummary);
				return;
			case "list":
				reply({ sessions: [sessionSummary] });
				return;
			case "get_connection_state":
				reply({ sessionId: "session-1", sessionFile: "/tmp/session-1.jsonl" });
				return;
			case "get_messages":
				reply({ messages: [] });
				return;
			case "get_session_context":
				reply({ context: {} });
				return;
			default:
				reply();
		}
	};
}

/** Minimal scripted daemon: one script per accepted connection, replaying the last script for extras. */
async function startScriptedDaemon(
	socketPath: string,
	scripts: readonly ConnectionScript[],
	capabilities: string[] = [],
	schemaRevision?: number,
): Promise<{ sockets: Socket[] }> {
	const sockets: Socket[] = [];
	const server = createServer((socket) => {
		const script = scripts[Math.min(sockets.length, scripts.length - 1)];
		sockets.push(socket);
		socket.on("error", () => undefined);
		socket.write(
			`${JSON.stringify({ type: "daemon_hello", protocol: { version: 7 }, schemaRevision, serverCapabilities: capabilities })}\n`,
		);
		let buffered = "";
		socket.on("data", (chunk: Buffer) => {
			buffered += chunk.toString("utf8");
			let newlineIndex = buffered.indexOf("\n");
			while (newlineIndex !== -1 && !socket.destroyed) {
				const line = buffered.slice(0, newlineIndex);
				buffered = buffered.slice(newlineIndex + 1);
				newlineIndex = buffered.indexOf("\n");
				if (!line.trim()) continue;
				const wire = JSON.parse(line) as { id?: string; type?: string; command?: ScriptedCommand };
				const command = wire.type === "command" && wire.command ? wire.command : (wire as ScriptedCommand);
				if (command.type === "ack_result") continue;
				script(command, socket, (data?: unknown) => {
					socket.write(
						`${JSON.stringify({ type: "response", id: wire.id, command: command.type, success: true, data })}\n`,
					);
				});
			}
		});
	});
	servers.push(server);
	await new Promise<void>((resolveListen) => server.listen(socketPath, resolveListen));
	return { sockets };
}

function waitForResync(connection: DaemonAgentConnection): Promise<void> {
	return new Promise<void>((resolveResync) => {
		connection.subscribe((event) => {
			if (event.type === "session_resynced") resolveResync();
		});
	});
}

describe("daemon agent connection reconnect parking", () => {
	it("reconnect loop survives cuts mid-attach and mid-snapshot instead of parking its own requests", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-reconnect-park-"));
		tempDirs.push(directory);
		const socketPath = join(directory, "daemon.sock");
		const { sockets } = await startScriptedDaemon(socketPath, [
			respondAll(),
			// Cut mid-attach: unfixed, the request parks behind a hello only this stuck loop could produce.
			respondAll(["attach"]),
			// Cut mid-initial-snapshot on the next retry.
			respondAll(["get_connection_state", "get_messages", "get_session_context"]),
			respondAll(),
		]);
		const client = new DaemonClient(socketPath);
		try {
			await client.connect();
			await client.waitForHello();
			const connection = await DaemonAgentConnection.attach(client, "active-1", {
				recoverDaemon: async () => undefined,
				reconnectTimeoutMs: 10_000,
			});
			const resynced = waitForResync(connection);
			sockets[0]?.destroy();
			await expect(resynced).resolves.toBeUndefined();
			await connection.dispose();
		} finally {
			client.close();
		}
	}, 15_000);

	it("update-restart restore survives cuts mid-list, mid-attach, and mid-snapshot instead of parking", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-update-park-"));
		tempDirs.push(directory);
		const socketPath = join(directory, "daemon.sock");
		const { sockets } = await startScriptedDaemon(socketPath, [
			respondAll(),
			respondAll(["list"]),
			respondAll(["attach"]),
			respondAll(["get_connection_state", "get_messages", "get_session_context"]),
			respondAll(),
		]);
		const client = new DaemonClient(socketPath);
		try {
			await client.connect();
			await client.waitForHello();
			const connection = await DaemonAgentConnection.attach(client, "active-1", {
				recoverDaemon: async () => undefined,
			});
			const resynced = waitForResync(connection);
			sockets[0]?.write(`${JSON.stringify({ type: "daemon_closing", reason: "update" })}\n`, () => {
				sockets[0]?.destroy();
			});
			await expect(resynced).resolves.toBeUndefined();
			await connection.dispose();
		} finally {
			client.close();
		}
	}, 15_000);
});

describe("PAPI-80 live untouched-draft evidence", () => {
	it.each([
		["untouched", true],
		["later-config", false],
		["reordered-prefix", false],
		["native-work", false],
		["unknown-work", false],
		["unfinished-action", false],
		["job", false],
		["late-job", false],
		["late-heartbeat", false],
		["next-turn", false],
		["late-next-turn", false],
		["missing-count", false],
		["negative-count", false],
		["fractional-count", false],
		["string-count", false],
		["late-cron-registration", false],
		["heartbeat-active", false],
		["heartbeat-paused", false],
		["heartbeat-completed", true],
		["heartbeat-cancelled", true],
		["heartbeat-missing", false],
		["heartbeat-malformed", false],
		["heartbeat-malformed-terminal", false],
		["heartbeat-malformed-schedule", false],
		["heartbeat-unknown-status", false],
		["heartbeat-wrong-active", false],
		["heartbeat-wrong-session", false],
		["heartbeat-wrong-file", false],
		["heartbeat-wrong-source", false],
		["heartbeat-late", false],
		["count-cap-missing", false],
		["count-old-schema", false],
		["queue", false],
		["child", false],
		["changed-leaf", false],
		["replaced", false],
		["unsupported", false],
		["old-schema", false],
		["malformed-tree", false],
	] as const)("preserves unless live evidence proves %s", async (variant, untouched) => {
		const directory = mkdtempSync(join(tmpdir(), "prime-draft-evidence-"));
		tempDirs.push(directory);
		const socketPath = join(directory, "daemon.sock");
		let stateReads = 0;
		let cronReads = 0;
		const script: ConnectionScript = (command, socket, reply) => {
			switch (command.type) {
				case "get_connection_state":
					stateReads++;
					reply({
						pendingNextTurnMessageCount:
							variant === "missing-count"
								? undefined
								: variant === "negative-count"
									? -1
									: variant === "fractional-count"
										? 0.5
										: variant === "string-count"
											? "0"
											: variant === "next-turn" || (variant === "late-next-turn" && stateReads > 1)
												? 1
												: 0,
						heartbeat:
							variant === "heartbeat-missing"
								? undefined
								: variant === "heartbeat-malformed"
									? {}
									: variant.startsWith("heartbeat-") && (variant !== "heartbeat-late" || stateReads > 1)
										? {
												id: variant === "heartbeat-malformed-terminal" ? undefined : "heartbeat-test",
												source: variant === "heartbeat-wrong-source" ? "cron" : "heartbeat",
												status:
													variant === "heartbeat-unknown-status"
														? "unknown"
														: variant === "heartbeat-completed" ||
																variant.startsWith("heartbeat-wrong-") ||
																variant === "heartbeat-malformed-terminal" ||
																variant === "heartbeat-malformed-schedule"
															? "completed"
															: variant === "heartbeat-cancelled"
																? "cancelled"
																: variant === "heartbeat-paused"
																	? "paused"
																	: "active",
												activeSessionId: variant === "heartbeat-wrong-active" ? "different" : "active-1",
												sessionId: variant === "heartbeat-wrong-session" ? "different" : "session-1",
												sessionFile:
													variant === "heartbeat-wrong-file"
														? "/tmp/different.jsonl"
														: "/tmp/session-1.jsonl",
												cwd: "/tmp/project",
												prompt: "keep work",
												schedule:
													variant === "heartbeat-malformed-schedule"
														? null
														: { kind: "interval", expression: "every 1d", intervalMs: 86_400_000 },
												createdAt: "2026-01-01T00:00:00.000Z",
												updatedAt: "2026-01-01T00:00:00.000Z",
												runCount: 0,
											}
										: null,
						sessionId: "session-1",
						activeSessionId: "active-1",
						sessionFile: "/tmp/session-1.jsonl",
						leafId: variant === "changed-leaf" && stateReads > 1 ? "changed" : "leaf",
						messageCount: 0,
						isStreaming: false,
						isCompacting: false,
						isBashRunning: false,
						retryAttempt: 0,
						sessionActions: { queuedCount: 0, steering: [], followUps: [] },
					});
					return;
				case "get_session_tree": {
					if (variant === "malformed-tree") {
						reply({ leafId: "leaf", flatNodes: "invalid" });
						return;
					}
					const types = ["model_change", "thinking_level_change", "service_tier_change", "session_state"];
					if (variant === "later-config") types.push("model_change");
					if (variant === "reordered-prefix") [types[0], types[1]] = [types[1]!, types[0]!];
					reply({
						leafId: "leaf",
						flatNodes: types.map((type, index) => ({
							entry: { type, id: index === types.length - 1 ? "leaf" : String(index) },
						})),
					});
					return;
				}
				case "get_queue":
					reply({ steering: [], followUp: variant === "queue" ? ["pending"] : [] });
					return;
				case "cron_list":
					cronReads++;
					reply({
						jobs:
							variant === "job" || (variant === "late-cron-registration" && cronReads > 1)
								? [{ status: "active" }]
								: [],
					});
					return;
				case "get_rlm_children":
					reply({ children: variant === "child" ? [{ id: "child" }] : [], eventSequence: 0 });
					return;
				case "get_state":
					reply({
						...sessionSummary,
						isSessionActive: variant === "native-work" ? true : variant === "unknown-work" ? undefined : false,
						sessionId: variant === "replaced" ? "different" : "session-1",
						hasRunningRlmChildren: false,
						hasRegisteredCronJob: variant === "late-job",
						hasRegisteredHeartbeat: variant === "late-heartbeat",
						unfinishedActionCount: variant === "unfinished-action" ? 1 : 0,
						rlmDepth: 0,
					});
					return;
				default:
					respondAll()(command, socket, reply);
			}
		};
		const { sockets } = await startScriptedDaemon(
			socketPath,
			[script],
			variant === "unsupported"
				? []
				: variant === "count-cap-missing"
					? ["authoritative_child_roster"]
					: ["authoritative_child_roster", "pending_next_turn_state"],
			variant === "old-schema" ? 16 : variant === "count-old-schema" ? 36 : DAEMON_SCHEMA_REVISION,
		);
		const client = new DaemonClient(socketPath);
		try {
			await client.connect();
			await client.waitForHello();
			const connection = await DaemonAgentConnection.attach(client, "active-1");
			try {
				await expect(
					connection.isUntouchedEmptyDraft({
						sessionId: "session-1",
						activeSessionId: "active-1",
						sessionFile: "/tmp/session-1.jsonl",
					}),
				).resolves.toBe(untouched);
			} finally {
				await connection.dispose();
			}
		} finally {
			client.close();
			for (const socket of sockets) socket.destroy();
		}
	});
});
