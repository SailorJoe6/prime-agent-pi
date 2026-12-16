import { describe, expect, it } from "vitest";
import type { AgentConnectionSavedSessionInfo } from "../src/modes/agent-connection/types.js";

import {
	createDaemonCommandEnvelope,
	createDaemonEventMeta,
	createDaemonReplayInfo,
	DAEMON_COMMAND_COMPATIBILITY,
	DAEMON_COMMAND_PLANE,
	DAEMON_COMMAND_TYPES,
	DAEMON_DEFAULT_SERVER_CAPABILITIES,
	DAEMON_MESSAGE_FIELD_COMPATIBILITY,
	DAEMON_PROTOCOL_INFO,
	DAEMON_SCHEMA_ID,
	DAEMON_SCHEMA_REVISION,
	type DaemonCommand,
	type DaemonSavedSessionInfo,
	getDaemonCommandCompatibilities,
	isDaemonCommandEnvelope,
	isDaemonMutatingCommand,
	isSessionPlaneDaemonCommand,
	isSessionSummary,
	meetsDaemonCommandCompatibility,
	salvageDaemonCommandId,
	WORKER_DAEMON_COMMAND_TYPES,
} from "../src/modes/daemon/daemon-protocol.js";
import {
	type DaemonWorkerDescriptor,
	durableDaemonWorkerDescriptor,
} from "../src/modes/daemon/daemon-worker-protocol.js";

import { deserializeSavedSessionInfo, serializeSavedSessionInfo } from "../src/modes/daemon/saved-session-info.js";

// Frozen schema-32 decoder: tests legacy field projection, not an old daemon/client process.
function deserializeSchema32SavedSessionInfo(
	session: Omit<DaemonSavedSessionInfo, "retainedDeletedChildCost">,
): Omit<AgentConnectionSavedSessionInfo, "retainedDeletedChildCost"> {
	return {
		path: session.path,
		id: session.id,
		cwd: session.cwd,
		name: session.name,
		state: session.state,
		parentSessionPath: session.parentSessionPath,
		rosterParentSessionPath: session.rosterParentSessionPath,
		rlmDepth: session.rlmDepth,
		created: new Date(session.created),
		modified: new Date(session.modified),
		messageCount: session.messageCount,
		firstMessage: session.firstMessage,
		allMessagesText: session.allMessagesText,
		agentStatus: session.agentStatus,
		usage: session.usage,
		model: session.model,
	};
}

describe("daemon protocol helpers", () => {
	it("PAPI-192 independently gates suspended recovery while retaining protocol7 startup and v1 commands", () => {
		const requirement = DAEMON_MESSAGE_FIELD_COMPATIBILITY["sessionActionRecovery.userQueueSuspended"];
		const hello = {
			protocol: DAEMON_PROTOCOL_INFO,
			schemaRevision: DAEMON_SCHEMA_REVISION,
			serverCapabilities: DAEMON_DEFAULT_SERVER_CAPABILITIES,
		};
		expect(meetsDaemonCommandCompatibility(hello, requirement)).toBe(true);
		expect(meetsDaemonCommandCompatibility({ ...hello, schemaRevision: 46 }, requirement)).toBe(false);
		expect(meetsDaemonCommandCompatibility({ ...hello, serverCapabilities: [] }, requirement)).toBe(false);
		expect(getDaemonCommandCompatibilities({ type: "prepare_update_restart" })).toEqual([
			DAEMON_COMMAND_COMPATIBILITY.prepare_update_restart,
		]);
		expect(
			getDaemonCommandCompatibilities({ type: "prepare_update_restart", preserveQueuedSuspension: true }),
		).toContainEqual(requirement);
		expect(
			getDaemonCommandCompatibilities({
				type: "restore_actions",
				activeSessionId: "v1",
				snapshot: { formatVersion: 1, actions: [] },
			}),
		).toEqual([DAEMON_COMMAND_COMPATIBILITY.restore_actions]);
		expect(
			getDaemonCommandCompatibilities({
				type: "restore_actions",
				activeSessionId: "v2",
				snapshot: { formatVersion: 2, userQueueSuspended: true, actions: [] },
			}),
		).toContainEqual(requirement);
		expect(DAEMON_SCHEMA_ID).toBe("protocol-7-schema-34-bf6c13307bb5");
	});

	it("PAPI-316 negotiates pending-state independently of user-row correlation", () => {
		const pending = DAEMON_MESSAGE_FIELD_COMPATIBILITY["connectionState.pendingNextTurnMessageCount"];
		const rows = DAEMON_MESSAGE_FIELD_COMPATIBILITY["sessionContext.userRowStartCursors"];
		expect(pending).toEqual({ minProtocol: 7, minSchemaRevision: 46, capability: "pending_next_turn_state" });
		expect(rows).toEqual({
			minProtocol: 7,
			minSchemaRevision: 45,
			capability: "session_context_user_row_start_cursors",
		});
		const hello = {
			protocol: DAEMON_PROTOCOL_INFO,
			schemaRevision: DAEMON_SCHEMA_REVISION,
			serverCapabilities: DAEMON_DEFAULT_SERVER_CAPABILITIES,
		};
		expect(meetsDaemonCommandCompatibility(hello, pending)).toBe(true);
		expect(meetsDaemonCommandCompatibility({ ...hello, schemaRevision: 45 }, rows)).toBe(true);
		expect(meetsDaemonCommandCompatibility({ ...hello, schemaRevision: 45 }, pending)).toBe(false);
		expect(meetsDaemonCommandCompatibility({ ...hello, serverCapabilities: [rows.capability] }, pending)).toBe(false);
		expect(meetsDaemonCommandCompatibility({ ...hello, serverCapabilities: [pending.capability] }, rows)).toBe(false);
		expect(getDaemonCommandCompatibilities({ type: "get_connection_state", activeSessionId: "legacy" })).toEqual([
			DAEMON_COMMAND_COMPATIBILITY.get_connection_state,
		]);
		expect(DAEMON_SCHEMA_ID).toBe("protocol-7-schema-34-bf6c13307bb5");
	});

	it("PAPI-317 negotiates optional row metadata without changing legacy context reads", () => {
		const base = { type: "get_session_context", activeSessionId: "active" } as const;
		const requirement = DAEMON_MESSAGE_FIELD_COMPATIBILITY["sessionContext.userRowStartCursors"];
		const hello = {
			protocol: DAEMON_PROTOCOL_INFO,
			schemaRevision: DAEMON_SCHEMA_REVISION,
			serverCapabilities: DAEMON_DEFAULT_SERVER_CAPABILITIES,
		};
		expect(getDaemonCommandCompatibilities(base)).toEqual([DAEMON_COMMAND_COMPATIBILITY.get_session_context]);
		expect(getDaemonCommandCompatibilities({ ...base, includeUserRowStartCursors: true })).toEqual([
			requirement,
			DAEMON_COMMAND_COMPATIBILITY.get_session_context,
		]);
		expect(meetsDaemonCommandCompatibility(hello, requirement)).toBe(true);
		expect(
			meetsDaemonCommandCompatibility({ ...hello, schemaRevision: requirement.minSchemaRevision - 1 }, requirement),
		).toBe(false);
		expect(meetsDaemonCommandCompatibility({ ...hello, serverCapabilities: [] }, requirement)).toBe(false);
	});
	it("PAPI-42 gates opt-in model serving metadata without changing the startup fingerprint", () => {
		const base = { type: "get_model_catalog", activeSessionId: "active" } as const;
		const serving = { minProtocol: 7, minSchemaRevision: 41, capability: "model_catalog_serving" };
		expect(DAEMON_SCHEMA_REVISION).toBeGreaterThanOrEqual(41);
		expect(DAEMON_SCHEMA_ID).toBe("protocol-7-schema-34-bf6c13307bb5");
		expect(DAEMON_DEFAULT_SERVER_CAPABILITIES).toContain("model_catalog_serving");
		expect(DAEMON_MESSAGE_FIELD_COMPATIBILITY["modelCatalog.primeServing"]).toEqual(serving);
		expect(getDaemonCommandCompatibilities(base)).toEqual([DAEMON_COMMAND_COMPATIBILITY.get_model_catalog]);
		expect(getDaemonCommandCompatibilities({ ...base, includeServing: true })).toEqual([
			serving,
			DAEMON_COMMAND_COMPATIBILITY.get_model_catalog,
		]);
	});
	it("PAPI-26 gates the optional incomplete-coverage command shape separately from legacy inventory", () => {
		const base = { type: "list_persistent_shells", catalogId: "catalog" } as const;
		const coverage = { minProtocol: 7, minSchemaRevision: 40, capability: "persistent_shell_coverage" };
		expect(getDaemonCommandCompatibilities(base)).not.toContainEqual(coverage);
		expect(getDaemonCommandCompatibilities({ ...base, includeIncomplete: true })).toContainEqual(coverage);
		expect(getDaemonCommandCompatibilities({ ...base, includeIncomplete: false })).not.toContainEqual(coverage);
	});
	it.each([undefined, 0, 4.5])("PAPI-76 retains optional deleted-child spend on the wire (%s)", (cost) => {
		const ownUsage = { inputTokens: 12, outputTokens: 3, cost: 1.25 };
		const session = {
			path: "/sessions/root.jsonl",
			id: "root",
			cwd: "/repo",
			rlmDepth: 0,
			created: new Date("2026-01-01T00:00:00Z"),
			modified: new Date("2026-01-02T00:00:00Z"),
			messageCount: 1,
			firstMessage: "hello",
			allMessagesText: "hello",
			usage: ownUsage,
			retainedDeletedChildCost: cost,
		};
		const wire = JSON.parse(JSON.stringify(serializeSavedSessionInfo(session))) as DaemonSavedSessionInfo;
		expect(wire.retainedDeletedChildCost).toBe(cost);
		expect(wire.usage).toEqual(ownUsage);
		expect(deserializeSavedSessionInfo(wire)).toEqual(session);
		const { retainedDeletedChildCost: _retainedCost, ...legacySession } = session;
		expect(deserializeSchema32SavedSessionInfo(wire)).toEqual(legacySession);
		expect(DAEMON_COMMAND_COMPATIBILITY.list_saved_sessions).toEqual({ minProtocol: 7 });
	});

	it("PAPI-76 advertises optional saved metadata without changing the protocol floor", () => {
		expect(DAEMON_PROTOCOL_INFO.version).toBe(7);

		expect(DAEMON_DEFAULT_SERVER_CAPABILITIES).toContain("saved_deleted_child_cost");
	});

	// One table for the static command-compatibility gates: protocol floor, schema revision,
	// capability name, and whether a default server advertises that capability.
	it.each([
		["stop_persistent_shell", { minProtocol: 7, minSchemaRevision: 38, capability: "persistent_shell_stop" }, false],
		["list_persistent_shells", { minProtocol: 7, minSchemaRevision: 37, capability: "persistent_shells" }, false],
		[
			"get_persistent_shell_output",
			{ minProtocol: 7, minSchemaRevision: 37, capability: "persistent_shells" },
			false,
		],
		["list_saved_sessions_page", { minProtocol: 7, minSchemaRevision: 33, capability: "saved_session_pages" }, true],
		["delete_rlm_subagent", { minProtocol: 7, capability: "delete_rlm_subagent" }, true],
		["replace_acp_mcp_servers", { minProtocol: 7, minSchemaRevision: 22, capability: "acp_mcp_servers" }, true],
		["get_model_catalog", { minProtocol: 7, capability: "model_catalog" }, true],
		["mutate_queued_message", { minProtocol: 7, minSchemaRevision: 15, capability: "queue_message_mutation" }, true],
		["abort_and_send_queued", { minProtocol: 7, minSchemaRevision: 29, capability: "abort_and_send_queued" }, true],
		["read_factory_runs", { minProtocol: 7, minSchemaRevision: 31, capability: "factory_runs" }, true],
		["act_on_factory_run", { minProtocol: 7, minSchemaRevision: 31, capability: "factory_runs" }, true],
		["reload_provider_auth", { minProtocol: 7, minSchemaRevision: 42, capability: "provider_auth_reload" }, true],
		["get_rlm_max_depth_status", { minProtocol: 7, minSchemaRevision: 11 }, undefined],
		["set_rlm_max_depth", { minProtocol: 7, minSchemaRevision: 11 }, undefined],
		[
			"acquire_session_input_pause",
			{ minProtocol: 7, minSchemaRevision: 19, capability: "session_input_pause" },
			true,
		],
		[
			"release_session_input_pause",
			{ minProtocol: 7, minSchemaRevision: 19, capability: "session_input_pause" },
			true,
		],
		[
			"cancel_prompt_admission",
			{ minProtocol: 7, minSchemaRevision: 8, capability: "prompt_admission_cancellation" },
			true,
		],
		["get_rlm_children", { minProtocol: 7, minSchemaRevision: 17, capability: "authoritative_child_roster" }, true],
		["roster_subscribe", { minProtocol: 7, capability: "agent_roster" }, undefined],
		["roster_unsubscribe", { minProtocol: 7, capability: "agent_roster" }, undefined],
		["heartbeats_list", { minProtocol: 7, capability: "heartbeat_catalog" }, true],
		["heartbeat_manage", { minProtocol: 7, capability: "heartbeat_management" }, true],
		["complete_owned_session", { minProtocol: 7, capability: "client_owned_sessions" }, true],
		// Only the supervisor issues transport tickets; workers and standalone daemons must not advertise it.
		[
			"get_direct_worker_transport",
			{ minProtocol: 7, minSchemaRevision: 25, capability: "direct_peer_transport" },
			false,
		],
	] as const)("gates %s", (command, expected, advertised) => {
		expect(DAEMON_COMMAND_COMPATIBILITY[command]).toEqual(expected);
		if (advertised === undefined) return;
		const capability = (expected as { capability: string }).capability;
		if (advertised) expect(DAEMON_DEFAULT_SERVER_CAPABILITIES).toContain(capability);
		else expect(DAEMON_DEFAULT_SERVER_CAPABILITIES).not.toContain(capability);
	});

	// Field-conditional gates: the same command carries a higher floor only when an opt-in field is present.
	it.each([
		["create without a telemetry policy", { type: "create", config: { cwd: "/tmp" } }, [{ minProtocol: 7 }]],
		[
			"create carrying a telemetry policy",
			{ type: "create", config: { cwd: "/tmp", telemetryDisabled: true } },
			[{ minProtocol: 7, minSchemaRevision: 14 }, { minProtocol: 7 }],
		],
		[
			"attach carrying a telemetry policy",
			{ type: "attach", activeSessionId: "active-1", telemetryDisabled: true },
			[{ minProtocol: 7, minSchemaRevision: 14 }, { minProtocol: 7 }],
		],
		[
			"reattach carrying a telemetry policy",
			{ type: "reattach", activeSessionId: "active-1", targetActiveSessionId: "active-2", telemetryDisabled: true },
			[{ minProtocol: 7, minSchemaRevision: 14 }, { minProtocol: 7 }],
		],
		[
			"attach carrying owned-session recovery context",
			{ type: "attach", activeSessionId: "active-1", recoveryConfig: { cwd: "/tmp/fresh-owner" } },
			[{ minProtocol: 7, minSchemaRevision: 17, capability: "owned_session_recovery_context" }, { minProtocol: 7 }],
		],
		[
			"the headless completion barrier opting into RLM quiescence",
			{ type: "wait_for_headless_completion", activeSessionId: "active-1", waitForRlmQuiescence: true },
			[{ minProtocol: 7, minSchemaRevision: 18, capability: "rlm_quiescence_barrier" }, { minProtocol: 7 }],
		],
		[
			"the headless completion barrier without quiescence",
			{ type: "wait_for_headless_completion", activeSessionId: "active-1" },
			[{ minProtocol: 7 }],
		],
		[
			"cancellation without prompt ownership",
			{ type: "cancel_prompt_admission", activeSessionId: "active-1", admissionId: "a-1" },
			[{ minProtocol: 7, minSchemaRevision: 8, capability: "prompt_admission_cancellation" }],
		],
		[
			"cancellation after prompt ownership",
			{ type: "cancel_prompt_admission", activeSessionId: "active-1", admissionId: "a-1", cancelOwned: true },
			[
				{ minProtocol: 7, minSchemaRevision: 20, capability: "owned_prompt_cancellation" },
				{ minProtocol: 7, minSchemaRevision: 8, capability: "prompt_admission_cancellation" },
			],
		],
	])("gates %s", (_name, command, expected) => {
		expect(getDaemonCommandCompatibilities(command as DaemonCommand)).toEqual(expected);
	});

	it("PAPI-66 negotiates new factory commands without changing legacy factory and context reads", () => {
		const legacy = {
			protocol: DAEMON_PROTOCOL_INFO,
			schemaRevision: 42,
			serverCapabilities: ["factory_runs"] as const,
		};
		const current = {
			protocol: DAEMON_PROTOCOL_INFO,
			schemaRevision: DAEMON_SCHEMA_REVISION,
			serverCapabilities: DAEMON_DEFAULT_SERVER_CAPABILITIES,
		};
		const supported = (hello: typeof legacy | typeof current, command: DaemonCommand) =>
			getDaemonCommandCompatibilities(command).every((requirement) =>
				meetsDaemonCommandCompatibility(hello, requirement),
			);
		const activeSessionId = "active";
		const cancel = { type: "cancel_rlm_child", activeSessionId, childId: "state" } as const;
		for (const command of [
			cancel,
			{ type: "read_factory_runs", activeSessionId },
			{ type: "get_context_tree", activeSessionId },
		] as const) {
			expect(supported(legacy, command)).toBe(true);
			expect(supported(current, command)).toBe(true);
		}
		for (const command of [
			{ ...cancel, directOnly: true },
			{ type: "read_factory_runs", activeSessionId, includeRecent: true },
			{ type: "read_factory_counts", activeSessionId },
		] as const) {
			expect(supported(legacy, command)).toBe(false);
			expect(supported(current, command)).toBe(true);
			expect(supported({ ...current, schemaRevision: 42 }, command)).toBe(false);
			expect(supported({ ...current, serverCapabilities: legacy.serverCapabilities }, command)).toBe(false);
		}
		expect(isDaemonMutatingCommand({ type: "read_factory_counts" })).toBe(false);
		expect(DAEMON_SCHEMA_ID).toBe("protocol-7-schema-34-bf6c13307bb5");
	});

	it("serializes worker descriptors as identity-only version 2 state", () => {
		const descriptor = {
			version: 1,
			workerId: "worker",
			pid: 123,
			processStartId: "process-start",
			socketPath: "/tmp/worker.sock",
			recoveryJournalPath: "/state/recovery.jsonl",
			orphanProcessJournalPath: "/state/orphans.jsonl",
			supervisorSocketPath: "/tmp/supervisor.sock",
			authenticationToken: "local-worker-token",
			workerInstanceId: "instance-1",
			rootActiveSessionId: "active",
			sessionFile: "/sessions/root.jsonl",
			createdAt: "2026-01-01T00:00:00.000Z",
			updatedAt: "2026-01-01T00:00:00.000Z",
			lifecycle: "ready",
			createCommand: {
				type: "create",
				sessionPath: "/sessions/root.jsonl",
				config: {
					sessionDir: "/legacy/sessions",
					telemetryDisabled: true,
					apiKey: "secret-api-key",
					extensionFlagValues: { providerSecretKey: "secret-extension" },
				},
				env: { PROVIDER_TOKEN: "secret-client-env" },
				launchEnv: { PROVIDER_TOKEN: "secret-launch-env" },
				runtimeMetadata: { parentActiveSessionId: "secret-runtime" },
			},
			launchEnv: { PROVIDER_TOKEN: "secret-top-level-env" },
			consecutiveFailures: 0,
			lastError: "secret-error",
		} as unknown as DaemonWorkerDescriptor;

		const durable = durableDaemonWorkerDescriptor(descriptor);

		expect(durable.version).toBe(2);
		expect(durable.createCommand).toEqual({ type: "create", sessionPath: "/sessions/root.jsonl" });
		expect(durable).toMatchObject({
			workerId: "worker",
			workerInstanceId: "instance-1",
			sessionFile: "/sessions/root.jsonl",
			sessionDir: "/legacy/sessions",
			telemetryDisabled: true,
		});
		expect(JSON.stringify(durable)).not.toContain("secret-");
	});

	it("creates versioned command envelopes and event meta", () => {
		const command = { id: "cmd-1", type: "attach", activeSessionId: "active-1" } as const;

		expect(createDaemonCommandEnvelope(command, "cmd-1", "client-1")).toEqual({
			type: "command",
			id: "cmd-1",
			protocol: DAEMON_PROTOCOL_INFO,
			clientId: "client-1",
			command,
		});
		expect(createDaemonEventMeta("active-1", 3, "2026-01-01T00:00:00.000Z")).toEqual({
			id: "active-1:3",
			protocol: DAEMON_PROTOCOL_INFO,
			activeSessionId: "active-1",
			sequence: 3,
			cursor: { generation: "active-1", sequence: 3 },
			emittedAt: "2026-01-01T00:00:00.000Z",
		});
	});

	it("rejects command envelopes from pre-session-action protocols", () => {
		const command = { id: "cmd-1", type: "attach", activeSessionId: "active-1" } as const;

		expect(isDaemonCommandEnvelope(createDaemonCommandEnvelope(command, "cmd-1", "client-1", 7))).toBe(true);
		expect(isDaemonCommandEnvelope(createDaemonCommandEnvelope(command, "cmd-1", "client-1", 6))).toBe(false);
	});

	it("classifies every command plane and never defaults unknown commands to the session plane", () => {
		// A worker "list" means only that worker's sessions; the supervisor list is authoritative.
		expect(DAEMON_COMMAND_PLANE.stop_persistent_shell).toBe("control");
		expect(isDaemonMutatingCommand({ type: "stop_persistent_shell" })).toBe(true);
		expect(DAEMON_COMMAND_PLANE.list).toBe("control");
		expect(DAEMON_COMMAND_PLANE.prompt).toBe("session");
		expect(isSessionPlaneDaemonCommand("no_such_command")).toBe(false);
	});

	it("admits every compatibility-table command, and workers reject only supervisor-only commands", () => {
		const supervisorOnly = [
			"stop_persistent_shell",
			"list_persistent_shells",
			"get_persistent_shell_output",
			"complete_owned_session",
			"get_direct_worker_transport",
			"list_agent_peers",
			"promote_owned_session",
			"reattach",
			"roster_subscribe",
			"roster_unsubscribe",
		];
		const commands = Object.keys(DAEMON_COMMAND_COMPATIBILITY);
		expect([...DAEMON_COMMAND_TYPES]).toEqual(commands);
		expect([...WORKER_DAEMON_COMMAND_TYPES]).toEqual(commands.filter((command) => !supervisorOnly.includes(command)));
	});

	it("reports replay availability from resume cursors", () => {
		expect(createDaemonReplayInfo(undefined, 5, "generation-1")).toEqual({
			status: "complete",
			toSequence: 5,
			toCursor: { generation: "generation-1", sequence: 5 },
		});
		expect(
			createDaemonReplayInfo(
				{ activeSessionId: "active-1", generation: "generation-1", sequence: 5 },
				5,
				"generation-1",
			),
		).toEqual({
			status: "complete",
			fromSequence: 5,
			toSequence: 5,
			fromCursor: { generation: "generation-1", sequence: 5 },
			toCursor: { generation: "generation-1", sequence: 5 },
		});
		expect(createDaemonReplayInfo({ generation: "generation-1", sequence: 10 }, 5, "generation-1")).toEqual({
			status: "unavailable",
			fromSequence: 10,
			toSequence: 5,
			fromCursor: { generation: "generation-1", sequence: 10 },
			toCursor: { generation: "generation-1", sequence: 5 },
			reason: "resume_cursor_ahead_of_session",
		});
		expect(createDaemonReplayInfo({ generation: "generation-1", sequence: 2 }, 5, "generation-1")).toEqual({
			status: "unavailable",
			fromSequence: 2,
			toSequence: 5,
			fromCursor: { generation: "generation-1", sequence: 2 },
			toCursor: { generation: "generation-1", sequence: 5 },
			reason: "event_replay_not_available",
		});
		expect(createDaemonReplayInfo({ generation: "old", sequence: 5 }, 0, "new")).toMatchObject({
			status: "unavailable",
			reason: "event_generation_changed",
			fromCursor: { generation: "old", sequence: 5 },
			toCursor: { generation: "new", sequence: 0 },
		});
	});

	it("salvages command ids from rejected lines regardless of shape validity", () => {
		const oldEnvelope = JSON.stringify(
			createDaemonCommandEnvelope({ type: "list" } as DaemonCommand, "list-1", "old-client", 6),
		);
		expect(salvageDaemonCommandId(oldEnvelope)).toBe("list-1");
		expect(salvageDaemonCommandId(JSON.stringify({ type: "list", id: "bare-1" }))).toBe("bare-1");
		expect(salvageDaemonCommandId(JSON.stringify({ type: null, id: "typeless-1" }))).toBe("typeless-1");
		expect(salvageDaemonCommandId(JSON.stringify({ id: "no-type" }))).toBe("no-type");
		expect(salvageDaemonCommandId(JSON.stringify({ type: "command", id: 7 }))).toBeUndefined();
		expect(salvageDaemonCommandId(JSON.stringify("command"))).toBeUndefined();
		expect(salvageDaemonCommandId("{ not json")).toBeUndefined();
	});

	it("requires cwd before a wire payload counts as a session summary", () => {
		expect(isSessionSummary({ id: "worker-1", sessionId: "session-1", cwd: "/repo" })).toBe(true);
		expect(isSessionSummary({ id: "worker-1", sessionId: "session-1" })).toBe(false);
	});
});
