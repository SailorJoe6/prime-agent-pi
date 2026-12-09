import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { DaemonAgentConnection } from "../src/modes/agent-connection/daemon-agent-connection.js";
import {
	DAEMON_PROTOCOL_INFO,
	DAEMON_SCHEMA_REVISION,
	type DaemonOutbound,
	type DaemonPeerTransportTicket,
	type DaemonResponse,
} from "../src/modes/daemon/daemon-protocol.js";
import { createDaemonSessionTransport, DaemonRoutedClient } from "../src/modes/daemon/daemon-routed-client.js";
import { getDaemonSocketIdentity } from "../src/modes/daemon/daemon-socket.js";
import { DaemonWorkerClient } from "../src/modes/daemon/daemon-worker-client.js";

const HELLO = {
	type: "daemon_hello",
	socketPath: "/tmp/fake.sock",
	protocol: DAEMON_PROTOCOL_INFO,
	schemaRevision: DAEMON_SCHEMA_REVISION,
	clientId: "client-1",
	serverCapabilities: ["session_input_admission", "direct_peer_transport"],
} as const;

function makeFakeEndpoint(hello: unknown = HELLO) {
	const requests: { type: string }[] = [];
	return {
		requests,
		client: {
			hello,
			isConnected: true,
			supportsServerCapability: (capability: string) =>
				Array.isArray((hello as { serverCapabilities?: string[] })?.serverCapabilities) &&
				(hello as { serverCapabilities: string[] }).serverCapabilities.includes(capability),
			onMessage: () => () => {},
			onClose: () => () => {},
			request: async (command: { type: string }): Promise<DaemonResponse> => {
				requests.push(command);
				return { type: "response", command: command.type, success: true };
			},
			close: () => {},
		},
	};
}

describe("DaemonRoutedClient routing", () => {
	it.each([
		["new supervisor/new worker", 37, true, 37, true, 0, true],
		["new supervisor/old worker", 37, true, 36, false, 0, false],
		["old supervisor/new worker", 36, false, 37, true, 0, true],
		["worker missing capability", 37, true, 37, false, 0, false],
		["worker advertises capability below schema floor", 37, true, 36, true, 0, false],
		["worker omits count", 37, true, 37, true, undefined, false],
		["worker has pending context", 37, true, 37, true, 1, false],
	] as const)(
		"PAPI-80 uses the attached worker's own next-turn contract: %s",
		async (_name, controlSchema, controlCap, workerSchema, workerCap, count, expected) => {
			const endpoint = (schemaRevision: number, hasCount: boolean) => {
				const value = makeFakeEndpoint({
					...HELLO,
					schemaRevision,
					serverCapabilities: ["authoritative_child_roster", ...(hasCount ? ["pending_next_turn_state"] : [])],
				});
				const summary = {
					id: "active-1",
					activeSessionId: "active-1",
					sessionId: "session-1",
					sessionFile: "/tmp/session-1.jsonl",
					cwd: "/tmp/project",
					lifecycle: "draft",
					messageCount: 0,
					rlmDepth: 0,
					isSessionActive: false,
					isStreaming: false,
					isCompacting: false,
					hasRunningRlmChildren: false,
					hasRegisteredCronJob: false,
					hasRegisteredHeartbeat: false,
					unfinishedActionCount: 0,
				};
				const data: Record<string, unknown> = {
					attach: summary,
					get_state: summary,
					get_connection_state: {
						...summary,
						pendingNextTurnMessageCount: count,
						heartbeat: null,
						leafId: "leaf",
						isBashRunning: false,
						retryAttempt: 0,
						sessionActions: { queuedCount: 0, steering: [], followUps: [] },
					},
					get_session_tree: {
						leafId: "leaf",
						flatNodes: ["model_change", "thinking_level_change", "service_tier_change", "session_state"].map(
							(type, index) => ({ entry: { type, id: index === 3 ? "leaf" : String(index) } }),
						),
					},
					get_messages: { messages: [] },
					get_queue: { steering: [], followUp: [] },
					cron_list: { jobs: [] },
					get_rlm_children: { children: [], eventSequence: 0 },
				};
				value.client.request = async (command) => {
					value.requests.push(command);
					return { type: "response", command: command.type, success: true, data: data[command.type] };
				};
				return value;
			};
			const supervisor = endpoint(controlSchema, controlCap);
			const direct = endpoint(workerSchema, workerCap);
			const routed = new DaemonRoutedClient(
				supervisor.client as never,
				direct.client as unknown as DaemonWorkerClient,
			);
			const connection = await DaemonAgentConnection.attach(routed, "active-1");
			try {
				await expect(
					connection.isUntouchedEmptyDraft({
						activeSessionId: "active-1",
						sessionId: "session-1",
						sessionFile: "/tmp/session-1.jsonl",
					}),
				).resolves.toBe(expected);
			} finally {
				await connection.dispose();
				routed.close();
			}
		},
	);

	it("routes only session-plane commands the worker's own hello serves to the direct socket", async () => {
		const supervisor = makeFakeEndpoint();
		const direct = makeFakeEndpoint({ ...HELLO, serverCapabilities: [] });
		const routed = new DaemonRoutedClient(supervisor.client as never, direct.client as unknown as DaemonWorkerClient);

		await routed.request({ type: "abort", activeSessionId: "active-1" });
		expect(direct.requests.map((request) => request.type)).toEqual(["abort"]);

		// A worker "list" would mean something different; control-plane commands never go direct.
		await routed.request({ type: "list" });
		// The worker hello lacks session_input_admission, so prompt falls back to the supervisor.
		await routed.request({ type: "prompt", activeSessionId: "active-1", message: "hi" });
		expect(direct.requests.map((request) => request.type)).toEqual(["abort"]);
		expect(supervisor.requests.map((request) => request.type)).toEqual(["list", "prompt"]);
		routed.close();
	});
});

describe("createDaemonSessionTransport", () => {
	it("never asks an old supervisor for a ticket", async () => {
		const supervisor = makeFakeEndpoint({ ...HELLO, serverCapabilities: [] });

		const transport = await createDaemonSessionTransport(supervisor.client as never, "active-1", false);

		expect(transport).toBe(supervisor.client);
		expect(supervisor.requests).toEqual([]);
	});

	it("falls back to the supervisor when the worker socket identity does not match the ticket", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-agent-routed-ticket-"));
		const socketPath = join(directory, "worker.sock");
		const server = createServer();
		await new Promise<void>((resolveListen) => server.listen(socketPath, resolveListen));
		try {
			const identity = getDaemonSocketIdentity(socketPath)!;
			const ticket: DaemonPeerTransportTicket = {
				purpose: "session_client",
				socketPath,
				socketIdentity: { dev: identity.dev, ino: identity.ino + 1 },
				workerInstanceId: "instance-1",
				activeSessionId: "active-1",
				grantId: "grant-1",
				token: "token-1",
				expiresAt: new Date(Date.now() + 10_000).toISOString(),
			};
			const supervisor = makeFakeEndpoint();
			supervisor.client.request = async (command: { type: string }): Promise<DaemonResponse> => ({
				type: "response",
				command: command.type,
				success: true,
				data: ticket,
			});

			const transport = await createDaemonSessionTransport(supervisor.client as never, "active-1", false);

			expect(transport).toBe(supervisor.client);
		} finally {
			await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
			rmSync(directory, { recursive: true, force: true });
		}
	});
});

describe("DaemonWorkerClient direct decoding", () => {
	function makeDirectClient() {
		const destroyed = vi.fn();
		const client = new DaemonWorkerClient("/tmp/prime-agent-direct.sock");
		const internals = client as unknown as {
			socket: Socket;
			channel: { send: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> };
			directPeer: boolean;
			handleFrame(frame: { header: Record<string, unknown>; payload: Buffer }): void;
		};
		internals.socket = { destroyed: false, destroy: destroyed } as unknown as Socket;
		internals.channel = { send: vi.fn().mockResolvedValue(undefined), close: vi.fn() };
		internals.directPeer = true;
		return { client, internals, destroyed };
	}

	it.each([false, true])("handles the response before following frames (callback throws=%s)", async (throws) => {
		const { client, internals } = makeDirectClient();
		const order: string[] = [];
		client.onMessage((message) => order.push(message.type));
		const request = client.request({ type: "attach", activeSessionId: "active-1" }, 30000, {
			onResponse: () => {
				order.push("response");
				if (throws) throw new Error("response callback failed");
			},
		});
		internals.handleFrame({
			header: { kind: "outbound", outboundType: "response", requestId: "worker_1" },
			payload: Buffer.from(JSON.stringify({ type: "response", command: "attach", success: true })),
		});
		internals.handleFrame({
			header: { kind: "outbound", outboundType: "session_detached", payloadEncoding: "jsonl" },
			payload: Buffer.from(JSON.stringify({ type: "session_detached", activeSessionId: "active-1" })),
		});
		expect(order).toEqual(["response", "session_detached"]);
		if (throws) await expect(request).rejects.toThrow("response callback failed");
		else await expect(request).resolves.toMatchObject({ success: true });
		client.close();
	});

	it("emits decoded outbound frames to message listeners", () => {
		const { client, internals } = makeDirectClient();
		const messages: DaemonOutbound[] = [];
		client.onMessage((message) => messages.push(message));

		internals.handleFrame({
			header: { kind: "outbound", outboundType: "session_detached", payloadEncoding: "jsonl" },
			payload: Buffer.from(JSON.stringify({ type: "session_detached", activeSessionId: "active-1" })),
		});

		expect(messages).toEqual([{ type: "session_detached", activeSessionId: "active-1" }]);
	});

	it("closes the direct link on a malformed frame instead of throwing into consumers", () => {
		const { client, internals, destroyed } = makeDirectClient();
		const messages: DaemonOutbound[] = [];
		const closes: Error[] = [];
		client.onMessage((message) => messages.push(message));
		client.onClose((error) => closes.push(error));

		internals.handleFrame({
			header: { kind: "outbound", outboundType: "session_event", payloadEncoding: "jsonl" },
			payload: Buffer.from("{not json"),
		});

		expect(messages).toEqual([]);
		expect(destroyed).toHaveBeenCalledOnce();
		expect(closes).toHaveLength(1);
		expect(closes[0]?.name).toBe("DaemonSocketClosedError");
	});
});
