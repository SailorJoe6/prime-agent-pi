import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DaemonHello } from "../src/modes/daemon/daemon-client.js";
import {
	DaemonClient,
	getDaemonPersistentShellCatalog,
	getDaemonSocketCloseReason,
	listDaemonPersistentShells,
	readDaemonPersistentShellInventory,
	readDaemonPersistentShellOutput,
	stopDaemonPersistentShell,
} from "../src/modes/daemon/daemon-client.js";
import {
	DAEMON_COMMAND_COMPATIBILITY,
	DAEMON_DEFAULT_SERVER_CAPABILITIES,
	DAEMON_PROTOCOL_VERSION,
	DAEMON_SCHEMA_REVISION,
	type DaemonCommand,
	type DaemonOutbound,
} from "../src/modes/daemon/daemon-protocol.js";
import { DaemonRoutedClient } from "../src/modes/daemon/daemon-routed-client.js";
import { DaemonWorkerClient } from "../src/modes/daemon/daemon-worker-client.js";
import { listDaemonHeartbeats } from "../src/modes/daemon/heartbeat-catalog.js";
import { encodePrivateFrame } from "../src/modes/session-worker/private-framing.js";

const netMock = vi.hoisted(() => {
	type Listener = (...args: unknown[]) => void;
	type TrackedListener = Listener & { originalListener?: Listener };

	class MockSocket {
		private readonly listeners = new Map<string, Set<TrackedListener>>();
		readonly writes: string[] = [];
		destroyed = false;

		constructor(readonly path: string) {}

		on(event: string, listener: Listener): this {
			const listeners = this.listeners.get(event) ?? new Set<TrackedListener>();
			listeners.add(listener as TrackedListener);
			this.listeners.set(event, listeners);
			return this;
		}

		once(event: string, listener: Listener): this {
			const onceListener: TrackedListener = (...args) => {
				this.off(event, onceListener);
				listener(...args);
			};
			onceListener.originalListener = listener;
			return this.on(event, onceListener);
		}

		off(event: string, listener: Listener): this {
			const listeners = this.listeners.get(event);
			if (!listeners) {
				return this;
			}
			for (const registered of [...listeners]) {
				if (registered === listener || registered.originalListener === listener) {
					listeners.delete(registered);
				}
			}
			return this;
		}

		emit(event: string, ...args: unknown[]): boolean {
			const listeners = this.listeners.get(event);
			if (!listeners) {
				return false;
			}
			for (const listener of [...listeners]) {
				listener(...args);
			}
			return true;
		}

		destroy(): this {
			this.destroyed = true;
			return this;
		}

		end(): this {
			return this;
		}

		write(chunk: string | Buffer): boolean {
			this.writes.push(typeof chunk === "string" ? chunk : chunk.toString("utf8"));
			this.emit("write", chunk);
			return true;
		}

		listenerCount(event: string): number {
			return this.listeners.get(event)?.size ?? 0;
		}
	}

	const sockets: MockSocket[] = [];
	const createConnection = vi.fn((path: string) => {
		const socket = new MockSocket(path);
		sockets.push(socket);
		return socket;
	});

	return { createConnection, sockets };
});

vi.mock("node:net", () => ({
	createConnection: netMock.createConnection,
}));

function emitHello(
	socket: (typeof netMock.sockets)[number],
	version = DAEMON_PROTOCOL_VERSION,
	serverCapabilities: string[] = ["session_input_admission"],
	schemaRevision?: number,
): void {
	socket.emit(
		"data",
		`${JSON.stringify({
			type: "daemon_hello",
			socketPath: "/tmp/prime-agent.sock",
			protocol: { name: "prime-agent.daemon", version },
			schemaRevision,
			appVersion: "9.9.9",
			clientId: "client-1",
			serverCapabilities,
		})}\n`,
	);
}

describe("DaemonClient", () => {
	it.each([false, true])(
		"PAPI-192 gates queue preservation without gating legacy prepare (capability=%s)",
		async (capable) => {
			const client = new DaemonClient("/offline/p192.sock");
			try {
				const connected = client.connect();
				const socket = netMock.sockets.at(-1)!;
				socket.emit("connect");
				emitHello(
					socket,
					DAEMON_PROTOCOL_VERSION,
					capable ? ["queued_action_suspension"] : [],
					DAEMON_SCHEMA_REVISION,
				);
				await connected;
				const commands: DaemonCommand[] = [
					{ type: "prepare_update_restart", preserveQueuedSuspension: true },
					{
						type: "restore_actions",
						activeSessionId: "held",
						snapshot: { formatVersion: 2, userQueueSuspended: true, actions: [] },
					},
				];
				for (const command of commands) {
					if (!capable) {
						const acknowledgeUnexpectedWrite = (chunk: unknown) => {
							const sent = JSON.parse(String(chunk));
							socket.emit(
								"data",
								`${JSON.stringify({ id: sent.id, type: "response", command: command.type, success: true })}\n`,
							);
						};
						socket.on("write", acknowledgeUnexpectedWrite);
						try {
							await expect(client.request(command)).rejects.toThrow("queued_action_suspension");
							expect(socket.writes).toEqual([]);
						} finally {
							socket.off("write", acknowledgeUnexpectedWrite);
						}
					} else {
						const response = client.request(command);
						void response.catch(() => {});
						const sent = JSON.parse(socket.writes.at(-1)!);
						expect(sent.id).toEqual(expect.any(String));
						expect(sent.command).toEqual({ ...command, id: sent.id });
						socket.emit(
							"data",
							`${JSON.stringify({ id: sent.id, type: "response", command: command.type, success: true })}\n`,
						);
						await expect(response).resolves.toMatchObject({ id: sent.id, command: command.type, success: true });
					}
				}
				const writesBeforeLegacy = socket.writes.length;
				const response = client.request({ type: "prepare_update_restart" });
				void response.catch(() => {});
				expect(socket.writes).toHaveLength(writesBeforeLegacy + 1);
				const sent = JSON.parse(socket.writes.at(-1)!);
				expect(sent.id).toEqual(expect.any(String));
				expect(sent.command).toEqual({ type: "prepare_update_restart", id: sent.id });
				socket.emit(
					"data",
					`${JSON.stringify({ id: sent.id, type: "response", command: "prepare_update_restart", success: true })}\n`,
				);
				await expect(response).resolves.toMatchObject({
					id: sent.id,
					command: "prepare_update_restart",
					success: true,
				});
			} finally {
				client.close();
			}
		},
	);

	it("PAPI-319 waits for a delayed split greeting before writing a request", async () => {
		vi.useFakeTimers();
		const client = new DaemonClient("/offline/p319.sock");
		try {
			const connected = client.connect();
			const socket = netMock.sockets.at(-1)!;
			socket.emit("connect");
			await connected;
			const request = client.request({ type: "list" });
			void request.catch(() => {});
			const written = vi.fn();
			socket.on("write", written);
			await vi.advanceTimersByTimeAsync(3_500);
			const wire = JSON.stringify({
				type: "daemon_hello",
				socketPath: "/offline/p319.sock",
				protocol: { name: "prime-agent.daemon", version: DAEMON_PROTOCOL_VERSION },
				appVersion: "9.9.9",
				clientId: "p319",
			});
			socket.emit("data", wire.slice(0, 12));
			await vi.advanceTimersByTimeAsync(1);
			expect(socket.writes).toEqual([]);
			socket.emit("data", `${wire.slice(12)}\n`);
			await vi.advanceTimersByTimeAsync(0);
			expect(written).toHaveBeenCalledTimes(1);
			const { id } = JSON.parse(socket.writes[0]!);
			socket.emit(
				"data",
				`${JSON.stringify({ id, type: "response", command: "list", success: true, data: { sessions: [] } })}\n`,
			);
			await expect(request).resolves.toMatchObject({ success: true, data: { sessions: [] } });
		} finally {
			client.close();
			vi.useRealTimers();
		}
	});

	it.each(["missing", "invalid", "closed"] as const)(
		"PAPI-319 bounds a %s greeting without writing",
		async (ending) => {
			vi.useFakeTimers();
			const client = new DaemonClient("/offline/p319.sock");
			try {
				const connected = client.connect();
				const socket = netMock.sockets.at(-1)!;
				socket.emit("connect");
				await connected;
				const settled = vi.fn();
				const pending = client.request({ type: "list" }).then(settled, settled);
				if (ending === "invalid") socket.emit("data", '{"type":"daemon_hello","protocol":null}\n');
				await vi.advanceTimersByTimeAsync(14_999);
				expect(settled).not.toHaveBeenCalled();
				if (ending === "closed") socket.emit("close");
				else await vi.advanceTimersByTimeAsync(1);
				await pending;
				expect(settled).toHaveBeenCalledOnce();
				expect(settled.mock.calls[0]?.[0]).toBeInstanceOf(Error);
				if (ending !== "closed") expect(settled.mock.calls[0]?.[0].message).toContain("15000ms");
				expect(socket.writes).toEqual([]);
			} finally {
				client.close();
				vi.useRealTimers();
			}
		},
	);

	it("PAPI-319 waits for delayed greetings through the routed and direct worker clients", async () => {
		vi.useFakeTimers();
		const supervisor = new DaemonClient("/offline/p319-supervisor.sock");
		const worker = new DaemonWorkerClient("/offline/p319-worker.sock");
		const routed = new DaemonRoutedClient(supervisor, worker);
		try {
			const connected = routed.connect();
			const supervisorSocket = netMock.sockets.at(-1)!;
			supervisorSocket.emit("connect");
			await connected;
			const workerConnect = worker.connect();
			const workerSocket = netMock.sockets.at(-1)!;
			workerSocket.emit("connect");
			await workerConnect;
			const hello = Promise.all([routed.waitForHello(), worker.waitForHello()]);
			void hello.catch(() => {});
			await vi.advanceTimersByTimeAsync(3_501);
			emitHello(supervisorSocket);
			const payload = Buffer.from(
				JSON.stringify({
					type: "daemon_hello",
					protocol: { version: DAEMON_PROTOCOL_VERSION },
					clientId: "worker",
				}),
			);
			const frame = encodePrivateFrame({ kind: "outbound", outboundType: "daemon_hello" }, payload);
			workerSocket.emit("data", frame.subarray(0, 7));
			expect(worker.hello).toBeUndefined();
			workerSocket.emit("data", frame.subarray(7));
			await expect(hello).resolves.toMatchObject([{ clientId: "client-1" }, { clientId: "worker" }]);
		} finally {
			routed.close();
			vi.useRealTimers();
		}
	});

	it.each([{ cwd: "/offline", sessionDir: "/offline/sessions" }, { activeSessionId: "attached" }])(
		"PAPI-26 refreshes catalog binding with one-row pages, not full catalogs (%j)",
		async (context) => {
			const client = new DaemonClient("/tmp/prime-agent.sock");
			try {
				const connected = client.connect();
				const socket = netMock.sockets[0]!;
				socket.emit("connect");
				await connected;
				emitHello(socket, 7, ["persistent_shell_catalog", "saved_session_pages"], 39);
				for (const catalog of ["first", "first", "changed"]) {
					const written = new Promise<void>((resolve) => socket.once("write", () => resolve()));
					const binding = getDaemonPersistentShellCatalog(client, context);
					await written;
					const request = JSON.parse(socket.writes.at(-1)!);
					socket.emit(
						"data",
						`${JSON.stringify({ id: request.id, type: "response", command: request.command.type, success: true, data: { sessions: [], total: 500, shellCatalogId: catalog } })}\n`,
					);
					await expect(binding).resolves.toBe(catalog);
					expect(request.command).toEqual({
						id: request.id,
						type: "list_saved_sessions_page",
						...context,
						scope: "all",
						limit: 1,
					});
				}
			} finally {
				client.close();
			}
		},
	);

	it("PAPI-26 sends no full-catalog fallback when pages are unavailable", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const connected = client.connect();
			const socket = netMock.sockets[0]!;
			socket.emit("connect");
			await connected;
			emitHello(socket, 7, ["persistent_shell_catalog"], 39);
			await expect(getDaemonPersistentShellCatalog(client, { cwd: "/offline" })).resolves.toBeUndefined();
			expect(socket.writes).toEqual([]);
		} finally {
			client.close();
		}
	});

	it.each([
		[38, ["persistent_shells", "persistent_shell_stop", "persistent_shell_catalog"]],
		[39, ["persistent_shells", "persistent_shell_stop"]],
	] as const)("PAPI-26 refuses unbound old-daemon catalog actions at schema %i", async (schema, capabilities) => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const connected = client.connect();
			const socket = netMock.sockets[0]!;
			socket.emit("connect");
			await connected;
			emitHello(socket, 7, [...capabilities], schema);
			await expect(getDaemonPersistentShellCatalog(client, { cwd: "/offline" })).resolves.toBeUndefined();
			await expect(listDaemonPersistentShells(client, "catalog")).resolves.toBeUndefined();
			await expect(readDaemonPersistentShellOutput(client, "owner", "shell", "catalog")).resolves.toBeUndefined();
			await expect(stopDaemonPersistentShell(client, "owner", "shell", "catalog")).resolves.toBeUndefined();
			expect(socket.writes).toEqual([]);
		} finally {
			client.close();
		}
	});

	it("PAPI-26 sends no shell action without an approved catalog even on a new daemon", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const connected = client.connect();
			const socket = netMock.sockets[0]!;
			socket.emit("connect");
			await connected;
			emitHello(socket, 7, ["persistent_shells", "persistent_shell_stop", "persistent_shell_catalog"], 39);
			await expect(listDaemonPersistentShells(client)).resolves.toBeUndefined();
			await expect(readDaemonPersistentShellOutput(client, "owner", "shell")).resolves.toBeUndefined();
			await expect(stopDaemonPersistentShell(client, "owner", "shell")).resolves.toBeUndefined();
			expect(socket.writes).toEqual([]);
		} finally {
			client.close();
		}
	});

	beforeEach(() => {
		netMock.sockets.length = 0;
		netMock.createConnection.mockClear();
		vi.useRealTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it.each([
		[36, []],
		[36, ["persistent_shells"]],
		[37, []],
	] as const)("PAPI-26 degrades locally with schema %i and capabilities %j", async (schema, capabilities) => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const connected = client.connect();
			const socket = netMock.sockets[0]!;
			socket.emit("connect");
			await connected;
			emitHello(socket, 7, [...capabilities], schema);
			await expect(listDaemonPersistentShells(client)).resolves.toBeUndefined();
			await expect(readDaemonPersistentShellOutput(client, "saved-owner", "selected")).resolves.toBeUndefined();
			await expect(client.request({ type: "list_persistent_shells" })).rejects.toThrow("persistent_shells");
			await expect(
				client.request({ type: "get_persistent_shell_output", sessionId: "saved-owner", shellId: "selected" }),
			).rejects.toThrow("persistent_shells");
			expect(socket.writes).toEqual([]);
		} finally {
			client.close();
		}
	});

	it.each([
		[37, []],
		[37, ["persistent_shell_stop"]],
		[38, ["persistent_shells"]],
	] as const)("PAPI-26 sends no stop to schema %i with capabilities %j", async (schema, capabilities) => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const connected = client.connect();
			const socket = netMock.sockets[0]!;
			socket.emit("connect");
			await connected;
			emitHello(socket, 7, [...capabilities], schema);
			await expect(stopDaemonPersistentShell(client, "saved-owner", "selected")).resolves.toBeUndefined();
			await expect(
				client.request({ type: "stop_persistent_shell", sessionId: "saved-owner", shellId: "selected" }),
			).rejects.toThrow("persistent_shell_stop");
			expect(socket.writes).toEqual([]);
		} finally {
			client.close();
		}
	});

	it("PAPI-26 waits for negotiation and acknowledges an explicit stop result", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const connected = client.connect();
			const socket = netMock.sockets[0]!;
			socket.emit("connect");
			await connected;
			const written = new Promise<void>((resolve) => socket.once("write", () => resolve()));
			const stopped = stopDaemonPersistentShell(client, "saved-owner", "selected", "catalog");
			expect(socket.writes).toEqual([]);
			emitHello(socket, 7, ["persistent_shell_stop", "persistent_shell_catalog"], 39);
			await written;
			const request = JSON.parse(socket.writes[0]!);
			expect(request.command).toEqual({
				id: request.id,
				type: "stop_persistent_shell",
				sessionId: "saved-owner",
				shellId: "selected",
				catalogId: "catalog",
			});
			const result = { sessionId: "saved-owner", shellId: "selected", stopped: true };
			socket.emit(
				"data",
				`${JSON.stringify({ id: request.id, type: "response", command: "stop_persistent_shell", success: true, data: result })}\n`,
			);
			await expect(stopped).resolves.toEqual(result);
			expect(socket.writes).toHaveLength(2);
			expect(JSON.parse(socket.writes[1]!).command).toMatchObject({ type: "ack_result", commandId: request.id });
		} finally {
			client.close();
		}
	});

	it.each([
		{ schema: 39, coverage: true, enabled: false },
		{ schema: 40, coverage: false, enabled: false },
		{ schema: 40, coverage: true, enabled: true },
	])(
		"PAPI-26 negotiates incomplete inventory without requiring it on old daemons ($schema/$coverage)",
		async ({ schema, coverage, enabled }) => {
			const client = new DaemonClient("/tmp/prime-agent.sock");
			try {
				const connected = client.connect();
				const socket = netMock.sockets[0]!;
				socket.emit("connect");
				await connected;
				emitHello(
					socket,
					7,
					["persistent_shells", "persistent_shell_catalog", ...(coverage ? ["persistent_shell_coverage"] : [])],
					schema,
				);
				const inventory = readDaemonPersistentShellInventory(client, "catalog");
				const request = JSON.parse(socket.writes[0]!);
				expect(request.command.includeIncomplete).toBe(enabled ? true : undefined);
				const data = { shells: [], ...(enabled ? { incomplete: true } : {}) };
				socket.emit(
					"data",
					`${JSON.stringify({ id: request.id, type: "response", command: request.command.type, success: true, data })}\n`,
				);
				await expect(inventory).resolves.toEqual({ shells: [], incomplete: enabled });
			} finally {
				client.close();
			}
		},
	);

	it("PAPI-26 only reads inventory and selected output on explicit request", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const connected = client.connect();
			const socket = netMock.sockets[0]!;
			socket.emit("connect");
			await connected;
			const written = new Promise<void>((resolve) => socket.once("write", () => resolve()));
			const inventory = listDaemonPersistentShells(client, "catalog");
			expect(socket.writes).toEqual([]);
			emitHello(socket, 7, ["persistent_shells", "persistent_shell_catalog"], 39);
			await written;
			const list = JSON.parse(socket.writes[0]!);
			expect(list.command.type).toBe("list_persistent_shells");
			const shell = {
				sessionId: "saved-owner",
				shellId: "selected",
				state: "completed",
				ownership: "owned",
				ownerSessionId: "saved-owner",
				exitCode: 0,
			};
			socket.emit(
				"data",
				`${JSON.stringify({ id: list.id, type: "response", command: list.command.type, success: true, data: { shells: [shell] } })}\n`,
			);
			await expect(inventory).resolves.toEqual([shell]);
			expect(socket.writes).toHaveLength(1);
			const output = readDaemonPersistentShellOutput(client, "saved-owner", "selected", "catalog");
			const read = JSON.parse(socket.writes[1]!);
			expect(read.command).toMatchObject({
				type: "get_persistent_shell_output",
				sessionId: "saved-owner",
				shellId: "selected",
				catalogId: "catalog",
			});
			socket.emit(
				"data",
				`${JSON.stringify({ id: read.id, type: "response", command: read.command.type, success: true, data: { sessionId: "saved-owner", shellId: "selected", output: "selected output" } })}\n`,
			);
			await expect(output).resolves.toEqual({
				sessionId: "saved-owner",
				shellId: "selected",
				output: "selected output",
			});
			expect(socket.writes).toHaveLength(2);
		} finally {
			client.close();
		}
	});

	it("allows connect retry after the socket emits an error before connecting", async () => {
		const client = new DaemonClient("/tmp/prime-agent-missing.sock");

		const firstAttempt = captureRejection(client.connect());
		expect(netMock.sockets).toHaveLength(1);
		const firstSocket = netMock.sockets[0]!;
		expect(firstSocket.listenerCount("data")).toBe(1);

		firstSocket.emit("error", new Error("initial connect failed"));

		const firstError = await firstAttempt;
		expect(firstError.message).toContain("Failed to connect to the Prime Agent daemon: initial connect failed.");
		expect(firstError.message).toContain("Socket: /tmp/prime-agent-missing.sock.");
		expect(firstError.message).toContain("Daemon log:");
		expect(firstSocket.listenerCount("data")).toBe(0);
		expect(firstSocket.listenerCount("end")).toBe(0);

		const secondAttempt = captureRejection(client.connect());
		expect(netMock.sockets).toHaveLength(2);
		netMock.sockets[1]!.emit("error", new Error("retry reached socket"));

		await expect(secondAttempt).resolves.toMatchObject({
			message: expect.stringContaining("Failed to connect to the Prime Agent daemon: retry reached socket."),
		});
	});

	it("allows connect retry after the initial connection times out", async () => {
		vi.useFakeTimers();
		const client = new DaemonClient("/tmp/prime-agent-slow.sock");

		const firstAttempt = captureRejection(client.connect(5));
		expect(netMock.sockets).toHaveLength(1);
		const firstSocket = netMock.sockets[0]!;

		const timeoutRejection = expect(firstAttempt).resolves.toMatchObject({
			message: expect.stringContaining("Timed out after 5ms connecting to the Prime Agent daemon."),
		});
		await vi.advanceTimersByTimeAsync(5);
		await timeoutRejection;

		expect(firstSocket.destroyed).toBe(true);
		expect(firstSocket.listenerCount("data")).toBe(0);
		expect(firstSocket.listenerCount("end")).toBe(0);

		const secondAttempt = captureRejection(client.connect(5));
		expect(netMock.sockets).toHaveLength(2);
		netMock.sockets[1]!.emit("error", new Error("retry reached socket"));

		await expect(secondAttempt).resolves.toMatchObject({
			message: expect.stringContaining("Failed to connect to the Prime Agent daemon: retry reached socket."),
		});
	});

	it("captures the daemon hello greeting for version checks", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");

		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;

		expect(client.hello).toBeUndefined();
		const waited = client.waitForHello();
		const hello = {
			type: "daemon_hello",
			socketPath: "/tmp/prime-agent.sock",
			protocol: { name: "prime-agent.daemon", version: 1 },
			appVersion: "9.9.9",
			clientId: "client-1",
			serverCapabilities: [],
		};
		socket.emit("data", `${JSON.stringify(hello)}\n`);

		await expect(waited).resolves.toMatchObject({ appVersion: "9.9.9" });
		expect(client.hello).toMatchObject({ protocol: { version: 1 }, appVersion: "9.9.9" });
		await expect(client.waitForHello()).resolves.toMatchObject({ appVersion: "9.9.9" });

		client.close();
	});

	it("PAPI-32 lets a protocol-7 client read its existing result fields from a newer daemon", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const connect = client.connect();
			const socket = netMock.sockets[0]!;
			socket.emit("connect");
			await connect;
			emitHello(socket, DAEMON_PROTOCOL_VERSION, [...DAEMON_DEFAULT_SERVER_CAPABILITIES], 34);
			expect(client.hello?.protocol.version).toBe(7);
			expect(client.hello?.schemaRevision).toBe(34);
			expect(client.hello?.serverCapabilities).toContain("tool_result_interruption");

			const result = {
				role: "toolResult" as const,
				toolCallId: "quiet-call",
				toolName: "quiet",
				content: [{ type: "text" as const, text: "Tool execution aborted" }],
				isError: true,
				timestamp: 1,
				interrupted: { elapsedMs: 1_025 },
			};
			const attach = client.request({
				type: "attach",
				activeSessionId: "active-1",
				capabilities: ["attach_snapshot"],
			});
			const { id, protocol, command } = JSON.parse(socket.writes[0]!);
			expect(protocol.version).toBe(7);
			expect(command.capabilities).toEqual(["attach_snapshot"]);
			socket.emit(
				"data",
				`${JSON.stringify({ id, type: "response", command: "attach", success: true, data: { messages: [result] } })}\n`,
			);
			await expect(attach).resolves.toMatchObject({
				success: true,
				data: { messages: [{ toolCallId: "quiet-call", isError: true }] },
			});

			const live = vi.fn();
			client.onMessage(live);
			const event: DaemonOutbound = {
				type: "session_event",
				activeSessionId: "active-1",
				event: { type: "message_end", message: result },
			};
			socket.emit("data", `${JSON.stringify(event)}\n`);
			expect(live).toHaveBeenCalledWith({
				type: "session_event",
				activeSessionId: "active-1",
				event: {
					type: "message_end",
					message: expect.objectContaining({ toolCallId: "quiet-call", isError: true }),
				},
			});
		} finally {
			client.close();
		}
	});

	it("rejects unsupported optional commands without writing them to an older daemon", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket, 3);

		expect(client.supportsServerCapability("heartbeat_catalog")).toBe(false);
		await expect(client.request({ type: "heartbeats_list" })).rejects.toThrow("does not support heartbeat_catalog");
		expect(socket.writes).toEqual([]);
		client.close();
	});

	it.each([
		[30, []],
		[30, ["factory_runs"]],
		[31, []],
	] as const)("PAPI-14: sends no factory traffic to schema %i with capabilities %j", async (schema, capabilities) => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const connect = client.connect();
			const socket = netMock.sockets[0]!;
			socket.emit("connect");
			await connect;
			emitHello(socket, 7, [...capabilities], schema);
			await expect(client.request({ type: "read_factory_runs", activeSessionId: "own" })).rejects.toThrow(
				"factory_runs",
			);
			await expect(
				client.request({ type: "act_on_factory_run", activeSessionId: "own", runId: "selected", action: "stop" }),
			).rejects.toThrow("factory_runs");
			expect(socket.writes).toEqual([]);
		} finally {
			client.close();
		}
	});

	it.each([
		[31, []],
		[32, []],
		[31, ["scoped_session_create"]],
	] as const)(
		"PAPI-29 refuses scoped create before writing to schema %i with capabilities %j",
		async (schema, caps) => {
			const client = new DaemonClient("/tmp/prime-agent.sock");
			try {
				const connected = client.connect();
				const socket = netMock.sockets[0]!;
				socket.emit("connect");
				await connected;
				emitHello(socket, 7, [...caps], schema);
				await expect(client.request({ type: "create", rosterParentSession: "/tmp/parent.jsonl" })).rejects.toThrow(
					"scoped_session_create",
				);
				expect(socket.writes).toEqual([]);
			} finally {
				client.close();
			}
		},
	);

	it.each([
		[32, []],
		[32, ["saved_session_pages"]],
		[33, []],
	] as const)(
		"PAPI-31 refuses paging before writing to schema %i with capabilities %j",
		async (schema, capabilities) => {
			const client = new DaemonClient("/tmp/prime-agent.sock");
			try {
				const connected = client.connect();
				const socket = netMock.sockets[0]!;
				socket.emit("connect");
				await connected;
				emitHello(socket, 7, [...capabilities], schema);
				await expect(
					client.request({ type: "list_saved_sessions_page", cwd: "/tmp", scope: "all" }),
				).rejects.toThrow("saved_session_pages");
				expect(socket.writes).toEqual([]);
			} finally {
				client.close();
			}
		},
	);

	it("does not send subagent deletion to an old daemon without the capability", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket, DAEMON_PROTOCOL_VERSION, []);

		await expect(
			client.request({ type: "delete_rlm_subagent", activeSessionId: "active-1", childId: "child-1" }),
		).rejects.toThrow("does not support delete_rlm_subagent");
		expect(socket.writes).toEqual([]);
		client.close();
	});

	it("sends subagent deletion to a capable daemon without requiring a schema bump", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket, DAEMON_PROTOCOL_VERSION, ["delete_rlm_subagent"], DAEMON_SCHEMA_REVISION - 1);

		const request = client.request({
			type: "delete_rlm_subagent",
			activeSessionId: "active-1",
			childId: "child-1",
		});
		await vi.waitFor(() => expect(socket.writes).toHaveLength(1));
		client.close();
		await expect(request).rejects.toThrow("closed before the operation completed");
	});

	it("PAPI-190 refuses to send a follow-up to an older daemon without writing the request", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const connect = client.connect();
			const socket = netMock.sockets[0]!;
			socket.emit("connect");
			await connect;
			emitHello(socket, DAEMON_PROTOCOL_VERSION, [], DAEMON_SCHEMA_REVISION - 1);

			await expect(
				client.request({
					type: "send_message",
					targetActiveSessionId: "busy",
					message: "later",
					deliveryMode: "follow_up",
				}),
			).rejects.toThrow("does not support send_follow_up");
			expect(socket.writes).toEqual([]);
		} finally {
			client.close();
		}
	});

	it("does not send direct transport discovery to a daemon without the capability", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket, DAEMON_PROTOCOL_VERSION, [], DAEMON_SCHEMA_REVISION);

		await expect(
			client.request({ type: "get_direct_worker_transport", activeSessionId: "active-1" }),
		).rejects.toThrow("does not support direct_peer_transport");
		expect(socket.writes).toEqual([]);
		client.close();
	});

	it("rejects an old daemon before requesting session state", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket, DAEMON_PROTOCOL_VERSION - 1);

		await expect(client.request({ type: "get_state", activeSessionId: "active-1" })).rejects.toThrow(
			"does not support get_state",
		);
		expect(socket.writes).toEqual([]);
		client.close();
	});

	it("rejects session input admission clearly when an old daemon lacks the capability", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket, DAEMON_PROTOCOL_VERSION, []);

		await expect(
			client.request({ type: "prompt", activeSessionId: "active-1", message: "hello", queueIfBusy: true }),
		).rejects.toThrow("does not support session_input_admission");
		expect(socket.writes).toEqual([]);
		client.close();
	});

	it("field-gates prompt admissionId before writing raw commands", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket, DAEMON_PROTOCOL_VERSION, ["session_input_admission", "prompt_admission_cancellation"], 3);

		await expect(
			client.request({ type: "prompt", activeSessionId: "active-1", message: "hello", admissionId: "a-1" }),
		).rejects.toThrow("does not support prompt_admission_cancellation");
		expect(socket.writes).toEqual([]);
		client.close();
	});

	it("accepts a newer compatible daemon schema for admission-gated prompts", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		const compatibility = DAEMON_COMMAND_COMPATIBILITY.cancel_prompt_admission;
		emitHello(
			socket,
			compatibility.minProtocol,
			["session_input_admission", "prompt_admission_cancellation"],
			compatibility.minSchemaRevision + 1,
		);

		const request = client.request({
			type: "prompt",
			activeSessionId: "active-1",
			message: "hello",
			admissionId: "a-1",
		});
		await vi.waitFor(() => expect(socket.writes).toHaveLength(1));
		client.close();
		await expect(request).rejects.toThrow("closed before the operation completed");
	});

	it("isolates a message consumer failure from the rest of the client", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket);
		let delivered = 0;
		client.onMessage(() => {
			throw new Error("broken optional consumer");
		});
		client.onMessage(() => delivered++);

		expect(() => socket.emit("data", `${JSON.stringify({ type: "heartbeats_changed" })}\n`)).not.toThrow();
		expect(delivered).toBe(1);
		client.close();
	});

	it("serializes activeSessionId for session commands", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");

		const connect = client.connect();
		expect(netMock.sockets).toHaveLength(1);
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket);

		const response = client.request({ type: "attach", activeSessionId: "active-1" });
		expect(socket.writes).toHaveLength(1);
		const envelope = JSON.parse(socket.writes[0]!.trim()) as {
			id?: string;
			type?: string;
			clientId?: string;
			protocol?: { name?: string; version?: number };
			command?: { type?: string; activeSessionId?: string; daemonSessionId?: unknown };
		};

		expect(envelope).toMatchObject({
			type: "command",
			clientId: expect.any(String),
			protocol: { name: "prime-agent.daemon", version: DAEMON_PROTOCOL_VERSION },
			command: { type: "attach", activeSessionId: "active-1" },
		});
		expect(envelope.command).not.toHaveProperty("daemonSessionId");

		socket.emit(
			"data",
			`${JSON.stringify({ id: envelope.id, type: "response", command: "attach", success: true })}\n`,
		);
		await expect(response).resolves.toMatchObject({ id: envelope.id, success: true });

		client.close();
	});

	it.each([false, true])("handles the response before coalesced records (callback throws=%s)", async (throws) => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket);
		const order: string[] = [];
		client.onMessage((message) => order.push(message.type));
		const request = client.request({ type: "attach", activeSessionId: "active-1" }, 30000, {
			onResponse: () => {
				order.push("response");
				if (throws) throw new Error("response callback failed");
			},
		});
		const { id } = JSON.parse(socket.writes[0]!) as { id: string };
		socket.emit(
			"data",
			`${JSON.stringify({ id, type: "response", command: "attach", success: true })}\n` +
				`${JSON.stringify({ type: "session_detached", activeSessionId: "active-1" })}\n`,
		);
		expect(order).toEqual(["response", "session_detached"]);
		if (throws) await expect(request).rejects.toThrow("response callback failed");
		else await expect(request).resolves.toMatchObject({ id, success: true });
		client.close();
	});

	it("serializes list commands with all sessions requested", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");

		const connect = client.connect();
		expect(netMock.sockets).toHaveLength(1);
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket);

		const response = client.request({ type: "list", all: true });
		expect(socket.writes).toHaveLength(1);
		const envelope = JSON.parse(socket.writes[0]!.trim()) as {
			id?: string;
			type?: string;
			command?: { type?: string; all?: boolean };
		};

		expect(envelope).toMatchObject({ type: "command", command: { type: "list", all: true } });

		socket.emit("data", `${JSON.stringify({ id: envelope.id, type: "response", command: "list", success: true })}\n`);
		await expect(response).resolves.toMatchObject({ id: envelope.id, success: true });

		client.close();
	});

	it("includes command, socket, and log context when a request is made while disconnected", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");

		const request = client.request({ type: "list", all: true });

		await expect(request).rejects.toMatchObject({
			message: expect.stringContaining(
				'Cannot send daemon command "list" because the Prime Agent daemon is not connected.',
			),
		});
		await expect(request).rejects.toMatchObject({
			message: expect.stringContaining("Socket: /tmp/prime-agent.sock."),
		});
		await expect(request).rejects.toMatchObject({
			message: expect.stringContaining("Daemon log:"),
		});
	});

	it("keeps durable command envelopes on the session-action protocol", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket, DAEMON_PROTOCOL_VERSION);

		const response = client.request({ type: "create" });
		const request = JSON.parse(socket.writes[0]!.trim()) as {
			id: string;
			protocol: { version: number };
		};
		expect(request.protocol.version).toBe(DAEMON_PROTOCOL_VERSION);

		socket.emit(
			"data",
			`${JSON.stringify({ id: request.id, type: "response", command: "create", success: true })}\n`,
		);
		await response;

		const acknowledgement = JSON.parse(socket.writes[1]!.trim()) as {
			protocol: { version: number };
			command: { type: string; commandId: string };
		};
		expect(acknowledgement).toMatchObject({
			protocol: { version: DAEMON_PROTOCOL_VERSION },
			command: { type: "ack_result", commandId: request.id },
		});
		client.close();
	});

	it("routes request progress by response id without notifying general listeners", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");

		const connect = client.connect();
		expect(netMock.sockets).toHaveLength(1);
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket);

		const progress: Array<[number, number]> = [];
		const discovered: string[] = [];
		let discoveredStatus: unknown;
		const listenerMessages: unknown[] = [];
		const unsubscribe = client.onMessage((message) => {
			listenerMessages.push(message);
		});
		const response = client.request(
			{ type: "list_saved_sessions", activeSessionId: "active-1", scope: "current" },
			30000,
			{
				onProgress: (message) => {
					if (message.type === "session_list_progress") {
						progress.push([message.loaded, message.total]);
					} else {
						discovered.push(message.session.id);
						discoveredStatus = message.session.agentStatus;
					}
				},
			},
		);
		expect(socket.writes).toHaveLength(1);
		const envelope = JSON.parse(socket.writes[0]!.trim()) as {
			id?: string;
			type?: string;
			command?: { activeSessionId?: string; scope?: string };
		};

		socket.emit(
			"data",
			`${JSON.stringify({
				id: envelope.id,
				type: "session_list_progress",
				command: "list_saved_sessions",
				activeSessionId: "active-1",
				loaded: 1,
				total: 2,
			})}\n`,
		);
		socket.emit(
			"data",
			`${JSON.stringify({
				id: envelope.id,
				type: "session_list_item",
				command: "list_saved_sessions",
				activeSessionId: "active-1",
				session: {
					path: "/tmp/session-a.jsonl",
					id: "session-a",
					cwd: "/tmp",
					created: "2026-01-01T00:00:00.000Z",
					modified: "2026-01-02T00:00:00.000Z",
					messageCount: 1,
					firstMessage: "hello",
					allMessagesText: "hello",
					agentStatus: {
						summary: "Finished the task",
						taskState: "completed",
						basedOnMessageCount: 1,
					},
				},
			})}\n`,
		);
		socket.emit(
			"data",
			`${JSON.stringify({
				id: envelope.id,
				type: "response",
				command: "list_saved_sessions",
				success: true,
				data: { sessions: [] },
			})}\n`,
		);

		await expect(response).resolves.toMatchObject({ id: envelope.id, success: true });
		expect(progress).toEqual([[1, 2]]);
		expect(discovered).toEqual(["session-a"]);
		expect(discoveredStatus).toEqual({
			summary: "Finished the task",
			taskState: "completed",
			basedOnMessageCount: 1,
		});
		expect(listenerMessages).toEqual([]);

		unsubscribe();
		client.close();
	});

	it("accepts an errored task state on the saved-session list wire", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");

		const connect = client.connect();
		expect(netMock.sockets).toHaveLength(1);
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket);

		let discoveredStatus: unknown;
		const response = client.request(
			{ type: "list_saved_sessions", activeSessionId: "active-1", scope: "current" },
			30000,
			{
				onProgress: (message) => {
					if (message.type === "session_list_item") {
						discoveredStatus = message.session.agentStatus;
					}
				},
			},
		);
		expect(socket.writes).toHaveLength(1);
		const envelope = JSON.parse(socket.writes[0]!.trim()) as { id?: string };

		socket.emit(
			"data",
			`${JSON.stringify({
				id: envelope.id,
				type: "session_list_item",
				command: "list_saved_sessions",
				activeSessionId: "active-1",
				session: {
					path: "/tmp/session-errored.jsonl",
					id: "session-errored",
					cwd: "/tmp",
					created: "2026-01-01T00:00:00.000Z",
					modified: "2026-01-02T00:00:00.000Z",
					messageCount: 2,
					firstMessage: "hello",
					allMessagesText: "hello",
					agentStatus: {
						summary: "Model request failed: 400 enable_thinking not supported",
						taskState: "error",
						basedOnMessageCount: 2,
					},
				},
			})}\n`,
		);
		socket.emit(
			"data",
			`${JSON.stringify({
				id: envelope.id,
				type: "response",
				command: "list_saved_sessions",
				success: true,
				data: { sessions: [] },
			})}\n`,
		);

		await expect(response).resolves.toMatchObject({ success: true });
		expect(discoveredStatus).toEqual({
			summary: "Model request failed: 400 enable_thinking not supported",
			taskState: "error",
			basedOnMessageCount: 2,
		});
		client.close();
	});

	it("serializes per-session config for create commands", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");

		const connect = client.connect();
		expect(netMock.sockets).toHaveLength(1);
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket);

		const response = client.request({
			type: "create",
			name: "configured",
			config: {
				cwd: "/tmp/project",
				model: "openai/gpt-4o-mini",
				tools: ["bash"],
			},
		});
		expect(socket.writes).toHaveLength(1);
		const envelope = JSON.parse(socket.writes[0]!.trim()) as {
			id?: string;
			type?: string;
			command?: {
				type?: string;
				name?: string;
				config?: {
					cwd?: string;
					model?: string;
					tools?: string[];
				};
				cwd?: unknown;
				model?: unknown;
			};
		};

		expect(envelope).toMatchObject({
			type: "command",
			command: {
				type: "create",
				name: "configured",
				config: {
					cwd: "/tmp/project",
					model: "openai/gpt-4o-mini",
					tools: ["bash"],
				},
			},
		});
		expect(envelope.command).not.toHaveProperty("cwd");
		expect(envelope.command).not.toHaveProperty("model");

		socket.emit(
			"data",
			`${JSON.stringify({ id: envelope.id, type: "response", command: "create", success: true })}\n`,
		);
		await expect(response).resolves.toMatchObject({ id: envelope.id, success: true });

		client.close();
	});

	it("acknowledges durable mutating-command results on the current protocol", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		emitHello(socket);

		const response = client.request({ type: "create" });
		const request = JSON.parse(socket.writes[0]!.trim()) as { id: string };
		socket.emit(
			"data",
			`${JSON.stringify({ id: request.id, type: "response", command: "create", success: true })}\n`,
		);
		await response;

		expect(socket.writes).toHaveLength(2);
		expect(JSON.parse(socket.writes[1]!.trim())).toMatchObject({
			type: "command",
			command: { type: "ack_result", commandId: request.id },
		});
		client.close();
	});

	it("notifies listeners when a connected daemon socket closes", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		expect(client.isConnected).toBe(false);

		const connect = client.connect();
		expect(netMock.sockets).toHaveLength(1);
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;
		expect(client.isConnected).toBe(true);

		const closed: Error[] = [];
		const unsubscribe = client.onClose((error) => closed.push(error));

		socket.emit("close");

		expect(closed).toHaveLength(1);
		expect(closed[0]?.message).toContain("Connection to the Prime Agent daemon closed.");
		expect(closed[0]?.message).toContain("Socket: /tmp/prime-agent.sock.");
		expect(closed[0]?.message).toContain("Daemon log:");
		expect(client.isConnected).toBe(false);
		unsubscribe();
		client.close();
	});

	it.each(["shutdown", "update"] as const)("preserves the daemon %s reason on socket close", async (reason) => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;

		const closed: Error[] = [];
		client.onClose((error) => closed.push(error));
		socket.emit("data", `${JSON.stringify({ type: "daemon_closing", reason })}\n`);
		socket.emit("close");

		expect(closed).toHaveLength(1);
		expect(getDaemonSocketCloseReason(closed[0]!)).toBe(reason);
		expect(closed[0]?.message).toContain(`Reason: ${reason}.`);
		client.close();
	});

	it("notifies every listener before disconnecting a shared client for update reconnect", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const connect = client.connect();
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;

		const firstClosed: Error[] = [];
		const secondClosed: Error[] = [];
		client.onClose((error) => firstClosed.push(error));
		client.onClose((error) => secondClosed.push(error));

		client.disconnectForReconnect("update");

		expect(client.isConnected).toBe(false);
		expect(firstClosed).toHaveLength(1);
		expect(secondClosed).toHaveLength(1);
		expect(getDaemonSocketCloseReason(firstClosed[0]!)).toBe("update");
		expect(getDaemonSocketCloseReason(secondClosed[0]!)).toBe("update");
	});

	it("notifies listeners once when a socket error is followed by close", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");

		const connect = client.connect();
		expect(netMock.sockets).toHaveLength(1);
		const socket = netMock.sockets[0]!;
		socket.emit("connect");
		await connect;

		const closed: Error[] = [];
		client.onClose((error) => closed.push(error));

		socket.emit("error", new Error("daemon crashed"));
		socket.emit("close");

		expect(closed.map((error) => error.message)).toEqual(["daemon crashed"]);
		client.close();
	});

	it("allows connect retry after a connected daemon socket closes", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");

		const firstConnect = client.connect();
		expect(netMock.sockets).toHaveLength(1);
		const firstSocket = netMock.sockets[0]!;
		firstSocket.emit("connect");
		await firstConnect;

		firstSocket.emit("close");
		expect(firstSocket.listenerCount("data")).toBe(0);
		expect(firstSocket.listenerCount("end")).toBe(0);

		const secondConnect = client.connect();
		expect(netMock.sockets).toHaveLength(2);
		const secondSocket = netMock.sockets[1]!;
		secondSocket.emit("connect");
		await secondConnect;

		client.close();
	});

	it("shares one reconnect attempt across concurrent callers", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		const firstConnect = client.connect();
		const firstSocket = netMock.sockets[0]!;
		firstSocket.emit("connect");
		await firstConnect;
		firstSocket.emit("close");

		const reconnectA = client.reconnect();
		const reconnectB = client.reconnect();
		expect(netMock.sockets).toHaveLength(2);
		const secondSocket = netMock.sockets[1]!;
		secondSocket.emit("connect");

		await expect(Promise.all([reconnectA, reconnectB])).resolves.toEqual([undefined, undefined]);
		client.close();
	});

	it("resends the same command envelope after a recoverable disconnect", async () => {
		const client = new DaemonClient("/tmp/prime-agent.sock");
		client.enableRequestRecovery();
		const firstConnect = client.connect();
		const firstSocket = netMock.sockets[0]!;
		firstSocket.emit("connect");
		await firstConnect;
		emitHello(firstSocket);

		const response = client.request({ type: "prompt", activeSessionId: "active-1", message: "hello" });
		const firstWireData = firstSocket.writes[0]!;
		const firstEnvelope = JSON.parse(firstWireData) as { id: string };
		firstSocket.emit("close");

		const secondConnect = client.connect();
		const secondSocket = netMock.sockets[1]!;
		secondSocket.emit("connect");
		await secondConnect;
		expect(secondSocket.writes).toEqual([]);
		secondSocket.emit(
			"data",
			`${JSON.stringify({
				type: "daemon_hello",
				socketPath: "/tmp/prime-agent.sock",
				protocol: { name: "prime-agent.daemon", version: DAEMON_PROTOCOL_VERSION },
				clientId: "server-client-2",
				serverCapabilities: ["session_input_admission"],
			})}\n`,
		);
		expect(secondSocket.writes).toEqual([firstWireData]);

		secondSocket.emit(
			"data",
			`${JSON.stringify({ id: firstEnvelope.id, type: "response", command: "prompt", success: true })}\n`,
		);
		await expect(response).resolves.toMatchObject({ id: firstEnvelope.id, success: true });
		client.close();
	});

	it("pauses request timeouts while a recoverable connection is disconnected", async () => {
		vi.useFakeTimers();
		const client = new DaemonClient("/tmp/prime-agent.sock");
		client.enableRequestRecovery();
		const firstConnect = client.connect();
		const firstSocket = netMock.sockets[0]!;
		firstSocket.emit("connect");
		await firstConnect;
		emitHello(firstSocket);

		const response = client.request({ type: "list" }, 50);
		let settled = false;
		void response.then(
			() => {
				settled = true;
			},
			() => {
				settled = true;
			},
		);
		const firstEnvelope = JSON.parse(firstSocket.writes[0]!) as { id: string };
		firstSocket.emit("close");
		await vi.advanceTimersByTimeAsync(500);
		expect(settled).toBe(false);

		const secondConnect = client.connect();
		const secondSocket = netMock.sockets[1]!;
		secondSocket.emit("connect");
		await secondConnect;
		emitHello(secondSocket);
		secondSocket.emit(
			"data",
			`${JSON.stringify({ id: firstEnvelope.id, type: "response", command: "list", success: true })}\n`,
		);

		await expect(response).resolves.toMatchObject({ id: firstEnvelope.id, success: true });
		client.close();
	});

	it("rejects a pending admission-gated prompt when the reconnected daemon is downgraded", async () => {
		vi.useFakeTimers();
		const client = new DaemonClient("/tmp/prime-agent.sock");
		client.enableRequestRecovery();
		const firstConnect = client.connect();
		const firstSocket = netMock.sockets[0]!;
		firstSocket.emit("connect");
		await firstConnect;
		emitHello(
			firstSocket,
			DAEMON_PROTOCOL_VERSION,
			["session_input_admission", "prompt_admission_cancellation"],
			DAEMON_SCHEMA_REVISION,
		);

		const response = client.request({
			type: "prompt",
			activeSessionId: "active-1",
			message: "hello",
			admissionId: "a-1",
		});
		expect(firstSocket.writes).toHaveLength(1);
		firstSocket.emit("close");

		const secondConnect = client.connect();
		const secondSocket = netMock.sockets[1]!;
		secondSocket.emit("connect");
		await secondConnect;
		// The replacement daemon no longer supports admission cancellation, so
		// replaying would silently drop admissionId and take ownership.
		emitHello(secondSocket, DAEMON_PROTOCOL_VERSION, ["session_input_admission"], DAEMON_SCHEMA_REVISION);

		await expect(response).rejects.toThrow("does not support prompt_admission_cancellation");
		expect(secondSocket.writes).toEqual([]);
		client.close();
	});

	it("PAPI-319 reconnects after a delayed greeting and resends one pending read", async () => {
		vi.useFakeTimers();
		const client = new DaemonClient("/tmp/prime-agent.sock");
		try {
			const firstConnect = client.connect();
			const firstSocket = netMock.sockets[0]!;
			firstSocket.emit("connect");
			await firstConnect;
			emitHello(firstSocket);

			const statuses: string[] = [];
			const recoverDaemon = vi.fn(async () => {});
			client.enableAutoReconnect({
				recoverDaemon,
				onStatus: (status) => statuses.push(status.status),
			});
			const response = client.request({ type: "list" });
			const firstWireData = firstSocket.writes[0]!;
			const firstEnvelope = JSON.parse(firstWireData) as { id: string };

			firstSocket.emit("close");
			await vi.advanceTimersByTimeAsync(0);
			expect(netMock.sockets).toHaveLength(2);
			const secondSocket = netMock.sockets[1]!;
			secondSocket.emit("connect");
			await vi.advanceTimersByTimeAsync(3_500);
			expect(statuses).toEqual(["reconnecting"]);
			expect(secondSocket.writes).toEqual([]);
			secondSocket.emit(
				"data",
				`${JSON.stringify({
					type: "daemon_hello",
					socketPath: "/tmp/prime-agent.sock",
					protocol: { name: "prime-agent.daemon", version: DAEMON_PROTOCOL_VERSION },
					clientId: "server-client-2",
					serverCapabilities: [],
				})}\n`,
			);

			await vi.advanceTimersByTimeAsync(0);
			expect(statuses).toEqual(["reconnecting", "connected"]);
			expect(recoverDaemon).toHaveBeenCalledOnce();
			expect(secondSocket.writes).toEqual([firstWireData]);

			secondSocket.emit(
				"data",
				`${JSON.stringify({ id: firstEnvelope.id, type: "response", command: "list", success: true })}\n`,
			);
			await expect(response).resolves.toMatchObject({ id: firstEnvelope.id, success: true });
		} finally {
			client.close();
			vi.useRealTimers();
		}
	});
});

async function captureRejection(promise: Promise<void>): Promise<Error> {
	try {
		await promise;
	} catch (error) {
		if (error instanceof Error) {
			return error;
		}
		throw new Error("Expected daemon client to reject with an Error");
	}
	throw new Error("Expected daemon client connect attempt to reject");
}

describe("DaemonWorkerClient", () => {
	it("drops the socket reference when the connect attempt fails, so the client can retry", async () => {
		netMock.sockets.length = 0;
		const client = new DaemonWorkerClient("/tmp/prime-agent-worker-missing.sock");

		const firstAttempt = captureRejection(client.connect());
		netMock.sockets[0]!.emit("error", new Error("worker connect failed"));
		await expect(firstAttempt).resolves.toMatchObject({ message: "worker connect failed" });
		expect(client.isConnected).toBe(false);

		const secondAttempt = captureRejection(client.connect());
		expect(netMock.sockets).toHaveLength(2);
		netMock.sockets[1]!.emit("error", new Error("retry reached socket"));
		await expect(secondAttempt).resolves.toMatchObject({ message: "retry reached socket" });
	});
});

describe("daemon heartbeat catalog", () => {
	it("waits for the daemon hello before checking heartbeat capabilities", async () => {
		let greeted = false;
		const heartbeat = { job: { id: "heartbeat" } };
		const client = {
			hello: undefined,
			waitForHello: vi.fn(async (): Promise<DaemonHello> => {
				greeted = true;
				return {
					type: "daemon_hello",
					socketPath: "/tmp/daemon.sock",
					protocol: { name: "prime-agent.daemon", version: DAEMON_PROTOCOL_VERSION },
					schemaId: "test",
					appVersion: "test",
					runtime: { buildId: "test", executablePath: "node" },
					clientId: "client",
					serverCapabilities: ["heartbeat_catalog"],
				};
			}),
			supportsServerCapability: vi.fn(() => greeted),
			request: vi.fn(async () => ({
				id: "request",
				type: "response",
				command: "heartbeats_list",
				success: true,
				data: { heartbeats: [heartbeat] },
			})),
		} as unknown as DaemonClient;

		await expect(listDaemonHeartbeats(client)).resolves.toEqual([heartbeat]);
		expect(client.waitForHello).toHaveBeenCalledOnce();
		expect(client.request).toHaveBeenCalledWith({ type: "heartbeats_list" });
	});
});
