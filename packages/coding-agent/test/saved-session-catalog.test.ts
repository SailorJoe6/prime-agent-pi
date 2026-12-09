import { describe, expect, it } from "vitest";
import type { AgentConnectionSavedSessionInfo } from "../src/modes/agent-connection/types.js";
import type { DaemonClient, DaemonClientRequestOptions } from "../src/modes/daemon/daemon-client.js";
import {
	DAEMON_PROTOCOL_INFO,
	type DaemonCommand,
	type DaemonResponse,
	type DaemonServerCapability,
} from "../src/modes/daemon/daemon-protocol.js";
import {
	deleteDaemonSavedSession,
	listDaemonSavedSessions,
	listDaemonSavedSessionsPage,
	renameDaemonSavedSession,
} from "../src/modes/daemon/saved-session-catalog.js";

class FakeDaemonClient {
	constructor(
		readonly deletedCostSupported = false,
		readonly retainedDeletedChildCost?: number,
	) {}

	supportsServerCapability(capability: DaemonServerCapability): boolean {
		return capability === "saved_deleted_child_cost" && this.deletedCostSupported;
	}

	readonly commands: DaemonCommand[] = [];

	async request(
		command: DaemonCommand,
		_timeoutMs = 30000,
		options: DaemonClientRequestOptions = {},
	): Promise<DaemonResponse> {
		this.commands.push(command);
		if (command.type === "list_saved_sessions") {
			options.onProgress?.({
				type: "session_list_progress",
				command: "list_saved_sessions",
				loaded: 1,
				total: 1,
			});
			options.onProgress?.({
				type: "session_list_item",
				command: "list_saved_sessions",
				session: {
					path: "/tmp/sessions/one.jsonl",
					id: "one",
					cwd: "/tmp/project",
					parentSessionPath: "/tmp/sessions/parent.jsonl",
					rlmDepth: 1,
					retainedDeletedChildCost: this.retainedDeletedChildCost,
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
			});
			return {
				type: "response",
				command: "list_saved_sessions",
				success: true,
				data: {
					sessions: [
						{
							path: "/tmp/sessions/one.jsonl",
							id: "one",
							cwd: "/tmp/project",
							parentSessionPath: "/tmp/sessions/parent.jsonl",
							rlmDepth: 1,
							retainedDeletedChildCost: this.retainedDeletedChildCost,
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
					],
				},
			};
		}
		if (command.type === "delete_saved_session") {
			return {
				type: "response",
				command: "delete_saved_session",
				success: true,
				data: { ok: true, method: "trash" },
			};
		}
		return { type: "response", command: command.type, success: true };
	}
}

function asDaemonClient(client: FakeDaemonClient): DaemonClient {
	return client as unknown as DaemonClient;
}

describe("saved session catalog", () => {
	it.each([
		[42, true, true, false],
		[43, false, true, false],
		[43, true, false, false],
		[43, true, true, true],
	] as const)(
		"PAPI-66 negotiates saved factory specs only when requested and supported (schema %s, capability %s, opted in %s)",
		async (schemaRevision, capability, optIn, expectMetadata) => {
			const client = new FakeDaemonClient();
			client.supportsServerCapability = (name) => name === "saved_session_pages";
			Object.defineProperty(client, "hello", {
				value: {
					protocol: DAEMON_PROTOCOL_INFO,
					schemaRevision,
					serverCapabilities: capability ? ["saved_factory_specs"] : [],
				},
			});
			client.request = async (command) => {
				client.commands.push(command);
				return {
					type: "response",
					command: command.type,
					success: true,
					data: {
						total: 2,
						sessions: [
							{ id: "stored", created: "2026-01-01", modified: "2026-01-01", storedFactorySpecs: 2 },
							{ id: "missing", created: "2026-01-01", modified: "2026-01-01" },
						],
					},
				};
			};
			const page = await listDaemonSavedSessionsPage(
				asDaemonClient(client),
				{ cwd: "/tmp/project" },
				"all",
				optIn ? { includeFactorySpecs: true } : {},
			);
			expect(client.commands[0]).toEqual({
				type: "list_saved_sessions_page",
				cwd: "/tmp/project",
				scope: "all",
				...(expectMetadata ? { includeFactorySpecs: true } : {}),
			});
			expect(page.sessions.map((row) => row.storedFactorySpecs)).toEqual([
				expectMetadata ? 2 : undefined,
				undefined,
			]);
		},
	);
	it.each([
		[true, 4.5, 4.5],
		[true, 0, 0],
		[true, undefined, undefined],
		[false, undefined, undefined],
		[false, 4.5, undefined],
		[undefined, 4.5, undefined],
	] as const)(
		"PAPI-76 gates saved deleted-child spend (capability=%s, wire=%s)",
		async (supported, wireCost, expectedCost) => {
			const client = new FakeDaemonClient(supported, wireCost);
			if (supported === undefined) {
				Object.defineProperty(client, "supportsServerCapability", { value: undefined });
			}
			const streamed: AgentConnectionSavedSessionInfo[] = [];
			const sessions = await listDaemonSavedSessions(asDaemonClient(client), { cwd: "/tmp/project" }, "all", {
				onSession: (session) => streamed.push(session),
			});
			expect(sessions).toHaveLength(1);
			expect(streamed).toHaveLength(1);
			expect(sessions[0].retainedDeletedChildCost).toBe(expectedCost);
			expect(streamed[0].retainedDeletedChildCost).toBe(expectedCost);
			expect(client.commands).toEqual([{ type: "list_saved_sessions", cwd: "/tmp/project", scope: "all" }]);
		},
	);

	it.each([
		[true, 4.5, 4.5],
		[true, 0, 0],
		[true, undefined, undefined],
		[false, undefined, undefined],
		[false, 4.5, undefined],
	] as const)(
		"PAPI-76 gates deleted-child spend on saved pages (capability=%s, wire=%s)",
		async (supported, wireCost, expectedCost) => {
			const commands: DaemonCommand[] = [];
			const client = {
				supportsServerCapability: (capability: DaemonServerCapability) =>
					capability === "saved_session_pages" || (capability === "saved_deleted_child_cost" && supported),
				request: async (command: DaemonCommand): Promise<DaemonResponse> => {
					commands.push(command);
					return {
						type: "response",
						command: command.type,
						success: true,
						data: {
							sessions: [
								{
									path: "/tmp/sessions/one.jsonl",
									id: "one",
									cwd: "/tmp/project",
									rlmDepth: 0,
									created: "2026-01-01T00:00:00.000Z",
									modified: "2026-01-02T00:00:00.000Z",
									messageCount: 1,
									firstMessage: "hello",
									allMessagesText: "hello",
									usage: { inputTokens: 12, outputTokens: 3, cost: 1.25 },
									retainedDeletedChildCost: wireCost,
								},
							],
							total: 3,
							nextOffset: 1,
							rollups: { "file:/tmp/sessions/one.jsonl": { cost: 7, descendantCount: 2, hasChildren: true } },
						},
					};
				},
			};
			const page = await listDaemonSavedSessionsPage(
				client as unknown as DaemonClient,
				{ cwd: "/tmp/project", sessionDir: "/tmp/sessions" },
				"current",
				{ offset: 0, limit: 1, query: "hello", anchors: ["one"] },
			);
			expect(commands).toEqual([
				{
					type: "list_saved_sessions_page",
					cwd: "/tmp/project",
					sessionDir: "/tmp/sessions",
					scope: "current",
					offset: 0,
					limit: 1,
					query: "hello",
					anchors: ["one"],
				},
			]);
			expect(page.sessions).toHaveLength(1);
			expect(page.sessions[0].retainedDeletedChildCost).toBe(expectedCost);
			expect(page.sessions[0].usage).toEqual({ inputTokens: 12, outputTokens: 3, cost: 1.25 });
			expect(page.sessions[0].created).toEqual(new Date("2026-01-01T00:00:00.000Z"));
			expect(page.sessions[0].modified).toEqual(new Date("2026-01-02T00:00:00.000Z"));
			expect(page.total).toBe(3);
			expect(page.nextOffset).toBe(1);
			expect(page.rollups).toEqual({
				"file:/tmp/sessions/one.jsonl": { cost: 7, descendantCount: 2, hasChildren: true },
			});
		},
	);

	it("streams detached saved sessions through the daemon catalog", async () => {
		const fakeClient = new FakeDaemonClient();
		const progress: Array<[number, number]> = [];
		const discovered: string[] = [];

		const sessions = await listDaemonSavedSessions(
			asDaemonClient(fakeClient),
			{ cwd: "/tmp/project", sessionDir: "/tmp/sessions" },
			"current",
			{
				onProgress: (loaded, total) => progress.push([loaded, total]),
				onSession: (session) => discovered.push(session.id),
			},
		);

		expect(fakeClient.commands[0]).toEqual({
			type: "list_saved_sessions",
			cwd: "/tmp/project",
			sessionDir: "/tmp/sessions",
			scope: "current",
		});
		expect(progress).toEqual([[1, 1]]);
		expect(discovered).toEqual(["one"]);
		expect(sessions).toEqual([
			{
				path: "/tmp/sessions/one.jsonl",
				id: "one",
				cwd: "/tmp/project",
				parentSessionPath: "/tmp/sessions/parent.jsonl",
				rlmDepth: 1,
				created: new Date("2026-01-01T00:00:00.000Z"),
				modified: new Date("2026-01-02T00:00:00.000Z"),
				messageCount: 1,
				firstMessage: "hello",
				allMessagesText: "hello",
				agentStatus: {
					summary: "Finished the task",
					taskState: "completed",
					basedOnMessageCount: 1,
				},
			},
		]);
	});

	it("mutates detached saved sessions without an active session id", async () => {
		const fakeClient = new FakeDaemonClient();
		const context = { cwd: "/tmp/project", sessionDir: "/tmp/sessions" };

		await renameDaemonSavedSession(asDaemonClient(fakeClient), context, "/tmp/sessions/one.jsonl", "One");
		await expect(
			deleteDaemonSavedSession(asDaemonClient(fakeClient), context, "/tmp/sessions/one.jsonl"),
		).resolves.toEqual({
			ok: true,
			method: "trash",
		});

		expect(fakeClient.commands).toEqual([
			{ type: "rename_saved_session", sessionPath: "/tmp/sessions/one.jsonl", name: "One" },
			{ type: "delete_saved_session", sessionPath: "/tmp/sessions/one.jsonl" },
		]);
	});
});
