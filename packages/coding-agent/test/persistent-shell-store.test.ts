import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
	PersistentShellStore,
	persistentShellKey,
	projectPersistentShells,
} from "../src/modes/agents-view/persistent-shell-store.js";
import { DaemonClient } from "../src/modes/daemon/daemon-client.js";
import { DAEMON_PROTOCOL_VERSION, type DaemonPersistentShell } from "../src/modes/daemon/daemon-protocol.js";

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

type WireRequest = { id: string; command: { type: string; sessionId?: string; shellId?: string } };
type Socket = (typeof netMock.sockets)[number];

function row(sessionId: string, overrides: Partial<DaemonPersistentShell> = {}): DaemonPersistentShell {
	return {
		sessionId,
		shellId: "same-label",
		state: "running",
		ownership: "owned",
		ownerSessionId: sessionId,
		...overrides,
	};
}

async function withStore(
	run: (store: PersistentShellStore, client: DaemonClient, socket: Socket) => Promise<void>,
	capabilities = ["persistent_shells", "persistent_shell_stop", "persistent_shell_catalog"],
	schema = 39,
): Promise<void> {
	const store = new PersistentShellStore();
	const client = new DaemonClient(`/offline-${randomUUID()}.sock`);
	try {
		const connected = client.connect();
		const socket = netMock.sockets.at(-1)!;
		socket.emit("connect");
		await connected;
		emitHello(socket, DAEMON_PROTOCOL_VERSION, capabilities, schema);
		await client.waitForHello();
		await run(store, client, socket);
	} finally {
		store.dispose();
		client.close();
		netMock.sockets.length = 0;
	}
}

function reply(socket: Socket, request: WireRequest, data: unknown, success = true): void {
	socket.emit(
		"data",
		`${JSON.stringify({ type: "response", id: request.id, command: request.command.type, success, ...(success ? { data } : { error: "offline failure" }) })}\n`,
	);
}

async function capture(
	socket: Socket,
	start: () => Promise<void>,
): Promise<{ request: WireRequest; done: Promise<void> }> {
	const written = new Promise<WireRequest>((resolve) =>
		socket.once("write", (chunk) => resolve(JSON.parse(String(chunk)))),
	);
	const done = start();
	return { request: await written, done };
}

async function inventory(
	store: PersistentShellStore,
	client: DaemonClient,
	socket: Socket,
	shells: DaemonPersistentShell[],
): Promise<void> {
	const { request, done } = await capture(socket, () => store.refresh(client, "fixture-catalog"));
	expect(request.command.type).toBe("list_persistent_shells");
	reply(socket, request, { shells });
	await done;
}

describe("PAPI-26 persistent shell store", () => {
	it.each([true, false])(
		"PAPI-26 keeps verified actions usable with incomplete coverage (rows=%s)",
		async (hasRows) => {
			await withStore(
				async (store, client, socket) => {
					const shell = row("owner");
					const refresh = await capture(socket, () => store.refresh(client, "fixture-catalog"));
					expect(refresh.request.command).toMatchObject({ includeIncomplete: true });
					reply(socket, refresh.request, { shells: hasRows ? [shell] : [], incomplete: true });
					await refresh.done;
					expect(store.snapshot().status).toBe("incomplete");
					expect(store.snapshot().projection.runningByOwner.get("owner") ?? 0).toBe(hasRows ? 1 : 0);
					store.select(shell);
					if (hasRows) {
						const read = await capture(socket, () => store.readSelected(client));
						reply(socket, read.request, { ...shell, output: "verified output" });
						await read.done;
						expect(store.snapshot().output).toBe("verified output");
						const stop = await capture(socket, () => store.stopSelected(client));
						expect(stop.request.command).toMatchObject({
							sessionId: "owner",
							shellId: shell.shellId,
							catalogId: "fixture-catalog",
						});
						reply(socket, stop.request, { ...shell, stopped: true });
						await stop.done;
						expect(store.snapshot().stopStatus).toBe("stopped");
					} else {
						await store.readSelected(client);
						await store.stopSelected(client);
						expect(store.snapshot().outputStatus).toBe("unavailable");
						expect(store.snapshot().stopStatus).toBe("unavailable");
						expect(socket.writes).toHaveLength(1);
					}
					const complete = await capture(socket, () => store.refresh(client, "fixture-catalog"));
					reply(socket, complete.request, { shells: [], incomplete: false });
					await complete.done;
					expect(store.snapshot().status).toBe("ready");
					expect(store.snapshot().projection.shells).toEqual([]);
				},
				["persistent_shells", "persistent_shell_catalog", "persistent_shell_stop", "persistent_shell_coverage"],
				40,
			);
		},
	);

	it("PAPI-26 clears a same-ID selection when its approved catalog changes", async () => {
		await withStore(async (store, client, socket) => {
			const shell = row("same-owner");
			await inventory(store, client, socket, [shell]);
			store.select(shell);
			const read = await capture(socket, () => store.readSelected(client));
			reply(socket, read.request, { sessionId: shell.sessionId, shellId: shell.shellId, output: "catalog A" });
			await read.done;
			expect(store.snapshot().output).toBe("catalog A");
			const next = await capture(socket, () => store.refresh(client, "catalog-B"));
			expect(next.request.command).toMatchObject({ type: "list_persistent_shells", catalogId: "catalog-B" });
			reply(socket, next.request, { shells: [shell] });
			await next.done;
			expect(store.snapshot().selected).toBeUndefined();
			expect(store.snapshot().output).toBeUndefined();
			store.select(shell);
			const selected = await capture(socket, () => store.readSelected(client));
			expect(selected.request.command).toMatchObject({
				type: "get_persistent_shell_output",
				catalogId: "catalog-B",
			});
			reply(socket, selected.request, { sessionId: shell.sessionId, shellId: shell.shellId, output: "catalog B" });
			await selected.done;
			expect(store.snapshot().output).toBe("catalog B");
		});
	});
	it("projects durable identities, idle owners, deduplication and unknown ownership separately", () => {
		const a = row("a");
		const projection = projectPersistentShells([
			a,
			a,
			row("b"),
			row("idle", { state: "completed" }),
			row("orphan", { ownership: "orphan", ownerSessionId: undefined }),
			row("unknown", { ownership: "unverified", ownerSessionId: undefined }),
			row("missing", { ownerSessionId: undefined }),
			row("offline", { state: "unavailable", ownership: "unverified" }),
		]);
		expect(projection.shells).toHaveLength(7);
		expect(projection.totalRunning).toBe(5);
		expect([...projection.runningByOwner]).toEqual([
			["a", 1],
			["b", 1],
		]);
		expect(projection.runningByOwner.get("idle") ?? 0).toBe(0);
		expect(projection.orphanRunning).toBe(1);
		expect(projection.unverifiedRunning).toBe(2);
		expect(persistentShellKey({ sessionId: "a:b", shellId: "c" })).not.toBe(
			persistentShellKey({ sessionId: "a", shellId: "b:c" }),
		);
	});

	it("negotiates inventory, preserves failed data, empties on success and rejects older refreshes", async () => {
		await withStore(async (store, client, socket) => {
			expect(store.snapshot().status).toBe("idle");
			let updates = 0;
			const unsubscribe = store.onUpdate(() => updates++);
			await inventory(store, client, socket, [row("a"), row("b")]);
			expect(store.snapshot().projection.totalRunning).toBe(2);
			const first = await capture(socket, () => store.refresh(client, "fixture-catalog"));
			const second = await capture(socket, () => store.refresh(client, "fixture-catalog"));
			reply(socket, second.request, { shells: [row("new")] });
			await second.done;
			reply(socket, first.request, { shells: [row("stale")] });
			await first.done;
			expect(store.snapshot().projection.shells.map((shell) => shell.sessionId)).toEqual(["new"]);
			const failed = await capture(socket, () => store.refresh(client, "fixture-catalog"));
			reply(socket, failed.request, undefined, false);
			await failed.done;
			expect(store.snapshot().status).toBe("error");
			expect(store.snapshot().projection.totalRunning).toBe(1);
			await inventory(store, client, socket, []);
			expect(store.snapshot().status).toBe("ready");
			expect(store.snapshot().projection.shells).toEqual([]);
			expect(updates).toBeGreaterThan(5);
			unsubscribe();
			const count = updates;
			store.select(row("none"));
			expect(updates).toBe(count);
		});
	});

	it.each([
		[36, ["persistent_shells"]],
		[38, []],
	] as const)("does not send unsupported inventory at schema %i", async (schema, capabilities) => {
		await withStore(
			async (store, client, socket) => {
				await store.refresh(client, "fixture-catalog");
				expect(store.snapshot().status).toBe("unavailable");
				store.select(row("absent"));
				await store.readSelected(client);
				await store.stopSelected(client);
				expect(store.snapshot().outputStatus).toBe("unavailable");
				expect(store.snapshot().stopStatus).toBe("unavailable");
				expect(socket.writes).toEqual([]);
			},
			[...capabilities],
			schema,
		);
	});

	it("isolates same-label selections, read generations, refreshed output and missing rows", async () => {
		await withStore(async (store, client, socket) => {
			const a = row("a");
			const b = row("b");
			await inventory(store, client, socket, [a, b]);
			store.select(a);
			const old = await capture(socket, () => store.readSelected(client));
			expect(old.request.command).toMatchObject({ sessionId: "a", shellId: "same-label" });
			store.select(b);
			const current = await capture(socket, () => store.readSelected(client));
			reply(socket, current.request, { ...b, output: "b output" });
			await current.done;
			reply(socket, old.request, { ...a, output: "wrong output" });
			await old.done;
			expect(store.snapshot().selected?.sessionId).toBe("b");
			expect(store.snapshot().output).toBe("b output");
			const early = await capture(socket, () => store.readSelected(client));
			const late = await capture(socket, () => store.readSelected(client));
			reply(socket, late.request, { ...b, output: "latest" });
			await late.done;
			reply(socket, early.request, { ...b, output: "older" });
			await early.done;
			expect(store.snapshot().output).toBe("latest");
			const pending = await capture(socket, () => store.readSelected(client));
			await inventory(store, client, socket, [b, a]);
			reply(socket, pending.request, { ...b, output: "pre-refresh" });
			await pending.done;
			expect(store.snapshot().selected?.sessionId).toBe("b");
			expect(store.snapshot().output).toBeUndefined();
			expect(store.snapshot().outputStatus).toBe("idle");
			const mismatch = await capture(socket, () => store.readSelected(client));
			reply(socket, mismatch.request, { ...a, output: "wrong identity" });
			await mismatch.done;
			expect(store.snapshot().outputStatus).toBe("error");
			const failed = await capture(socket, () => store.readSelected(client));
			reply(socket, failed.request, undefined, false);
			await failed.done;
			expect(store.snapshot().outputStatus).toBe("error");
			expect(store.snapshot().output).toBeUndefined();
			await inventory(store, client, socket, [a]);
			expect(store.snapshot().selected).toBeUndefined();
			const count = socket.writes.length;
			await store.readSelected(client);
			expect(socket.writes).toHaveLength(count);
		});
	});

	it("preserves ready selected output through unchanged refreshes and clears it when selection changes", async () => {
		await withStore(async (store, client, socket) => {
			const a = row("a");
			const b = row("b");
			await inventory(store, client, socket, [a, b]);
			store.select(b);
			const read = await capture(socket, () => store.readSelected(client));
			reply(socket, read.request, { ...b, output: "saved output" });
			await read.done;
			const refresh = await capture(socket, () => store.refresh(client, "fixture-catalog"));
			expect(store.snapshot().output).toBe("saved output");
			expect(store.snapshot().outputStatus).toBe("ready");
			reply(socket, refresh.request, { shells: [b, a] });
			await refresh.done;
			expect(store.snapshot().selected?.sessionId).toBe("b");
			expect(store.snapshot().output).toBe("saved output");
			expect(store.snapshot().outputStatus).toBe("ready");
			await inventory(store, client, socket, [a, b]);
			expect(store.snapshot().output).toBe("saved output");
			store.select(a);
			expect(store.snapshot().output).toBeUndefined();
			expect(store.snapshot().outputStatus).toBe("idle");
			const selectedRead = await capture(socket, () => store.readSelected(client));
			reply(socket, selectedRead.request, { ...a, output: "selected output" });
			await selectedRead.done;
			await inventory(store, client, socket, [b]);
			expect(store.snapshot().selected).toBeUndefined();
			expect(store.snapshot().output).toBeUndefined();
			expect(store.snapshot().outputStatus).toBe("idle");
		});
	});

	it("stops only the selected verified running record and waits for authoritative inventory", async () => {
		await withStore(async (store, client, socket) => {
			const a = row("a");
			const b = row("b", { ownership: "orphan", ownerSessionId: undefined });
			await inventory(store, client, socket, [a, b]);
			store.select(b);
			const stopped = await capture(socket, () => store.stopSelected(client));
			expect(stopped.request.command).toMatchObject({
				type: "stop_persistent_shell",
				sessionId: "b",
				shellId: "same-label",
			});
			expect(store.snapshot().stopStatus).toBe("stopping");
			const count = socket.writes.length;
			await store.stopSelected(client);
			expect(socket.writes).toHaveLength(count);
			reply(socket, stopped.request, { ...b, stopped: true });
			await stopped.done;
			expect(store.snapshot().stopStatus).toBe("stopped");
			expect(store.snapshot().projection.totalRunning).toBe(2);
			await inventory(store, client, socket, [a, { ...b, state: "completed" }]);
			expect(store.snapshot().projection.totalRunning).toBe(1);
			expect(store.snapshot().selected?.sessionId).toBe("b");
			const before = socket.writes.length;
			await store.stopSelected(client);
			expect(store.snapshot().stopStatus).toBe("unavailable");
			expect(socket.writes).toHaveLength(before);
		});
	});

	it("invalidates stale stops on selection and refresh, and never retries failures", async () => {
		await withStore(async (store, client, socket) => {
			const a = row("a");
			const b = row("b");
			await inventory(store, client, socket, [a, b]);
			store.select(a);
			const first = await capture(socket, () => store.stopSelected(client));
			store.select(b);
			reply(socket, first.request, { ...a, stopped: true });
			await first.done;
			expect(store.snapshot().stopStatus).toBe("idle");
			const second = await capture(socket, () => store.stopSelected(client));
			await inventory(store, client, socket, [a, b]);
			reply(socket, second.request, { ...b, stopped: true });
			await second.done;
			expect(store.snapshot().stopStatus).toBe("idle");
			const failed = await capture(socket, () => store.stopSelected(client));
			reply(socket, failed.request, undefined, false);
			await failed.done;
			expect(store.snapshot().stopStatus).toBe("error");
			expect(
				socket.writes
					.map((wire) => JSON.parse(wire) as WireRequest)
					.filter((wire) => wire.command.type === "stop_persistent_shell"),
			).toHaveLength(3);
			const refresh = await capture(socket, () => store.refresh(client, "fixture-catalog"));
			const loadingCount = socket.writes.length;
			await store.stopSelected(client);
			expect(store.snapshot().stopStatus).toBe("unavailable");
			expect(socket.writes).toHaveLength(loadingCount);
			reply(socket, refresh.request, undefined, false);
			await refresh.done;
			await store.stopSelected(client);
			expect(store.snapshot().stopStatus).toBe("unavailable");
		});
	});

	it.each([
		{ state: "completed" as const },
		{ state: "unavailable" as const },
		{ ownership: "unverified" as const },
		{ ownerSessionId: undefined },
	])("does not stop an unsafe selected record %j", async (overrides) => {
		await withStore(async (store, client, socket) => {
			const shell = row("unsafe", overrides);
			await inventory(store, client, socket, [shell]);
			store.select(shell);
			const count = socket.writes.length;
			await store.stopSelected(client);
			expect(store.snapshot().stopStatus).toBe("unavailable");
			expect(socket.writes).toHaveLength(count);
		});
	});

	it("degrades unsupported stop locally without changing inventory", async () => {
		await withStore(
			async (store, client, socket) => {
				const shell = row("a");
				await inventory(store, client, socket, [shell]);
				store.select(shell);
				const count = socket.writes.length;
				await store.stopSelected(client);
				expect(store.snapshot().stopStatus).toBe("unavailable");
				expect(store.snapshot().projection.totalRunning).toBe(1);
				expect(socket.writes).toHaveLength(count);
				emitHello(socket, DAEMON_PROTOCOL_VERSION, [], 38);
				await store.readSelected(client);
				expect(store.snapshot().outputStatus).toBe("unavailable");
				expect(socket.writes).toHaveLength(count);
			},
			["persistent_shells", "persistent_shell_catalog"],
			39,
		);
	});

	it("disposes listeners and rejects in-flight inventory results", async () => {
		await withStore(async (store, client, socket) => {
			const listener = vi.fn();
			store.onUpdate(listener);
			const pending = await capture(socket, () => store.refresh(client, "fixture-catalog"));
			store.dispose();
			const count = listener.mock.calls.length;
			reply(socket, pending.request, { shells: [row("late")] });
			await pending.done;
			store.select(row("late"));
			await store.refresh(client, "fixture-catalog");
			expect(listener).toHaveBeenCalledTimes(count);
			expect(store.snapshot().projection.shells).toEqual([]);
		});
	});
});
