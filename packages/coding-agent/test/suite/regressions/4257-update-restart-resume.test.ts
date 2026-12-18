import { readFileSync } from "node:fs";
import { fauxAssistantMessage, fauxToolCall, type TextContent } from "@earendil-works/pi-ai";
import { Type } from "typebox";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionActionRecoverySnapshot } from "../../../src/core/agent-session.js";
import { AgentSessionRuntime } from "../../../src/core/agent-session-runtime.js";
import { AgentCronJobStore, type AgentCronScheduler } from "../../../src/core/cron-jobs.js";
import { McpManager } from "../../../src/core/mcp/mcp-manager.js";
import { type CustomMessage, convertToLlm } from "../../../src/core/messages.js";
import { SessionManager } from "../../../src/core/session-manager.js";
import type { ActiveSessionState, DaemonSocketClient } from "../../../src/modes/daemon/active-session-state.js";
import { AgentDaemon } from "../../../src/modes/daemon/daemon-mode.js";
import type { DaemonUpdateRestartManifest } from "../../../src/modes/daemon/daemon-protocol.js";
import type { DaemonWorkerCommand } from "../../../src/modes/daemon/daemon-worker-protocol.js";
import { createTestResourceLoader } from "../../utilities.js";
import { createHarness, getUserTexts, type Harness } from "../harness.js";

type AgentDaemonRestoreInternals = {
	closeSession(state: ActiveSessionState, reason: "update"): Promise<void>;
	sessions: Map<string, ActiveSessionState>;
	cronStore: AgentCronJobStore;
	cronScheduler: AgentCronScheduler;
	registerCronStoreForState(state: ActiveSessionState): void;
	rebindCronJobsToState(state: ActiveSessionState): void;
	handleLine(client: DaemonSocketClient, line: string): Promise<void>;
	handleWorkerCommand(client: DaemonSocketClient, command: DaemonWorkerCommand): Promise<void>;
};

const TOP_LEVEL = { kind: "top-level", createdAt: 0 } as const;

function createState(harness: Harness, activeSessionId: string): ActiveSessionState {
	const runtime = {
		session: harness.session,
		metadata: { ...TOP_LEVEL, createdAt: Date.now() },
		cwd: harness.tempDir,
		runtimeConfig: { cwd: harness.tempDir, agentDir: harness.tempDir },
		diagnostics: [],
		dispose: async () => {},
	} as unknown as AgentSessionRuntime;
	return {
		activeSessionId,
		runtime,
		clients: new Set(),
		pendingAttaches: 0,
		extensionUiRequests: new Map(),
		eventGeneration: `generation-${activeSessionId}`,
		lastEventSequence: 0,
	};
}

function createDaemonInternals(
	harness: Harness,
	options: { worker?: { restoreActiveSessionId: string } } = {},
): AgentDaemonRestoreInternals {
	const daemon = new AgentDaemon(`${harness.tempDir}/daemon.sock`, {
		defaultSessionConfig: { cwd: harness.tempDir, agentDir: harness.tempDir },
		...(options.worker
			? {
					worker: {
						authenticationToken: "test-token",
						restoreActiveSessionId: options.worker.restoreActiveSessionId,
					},
				}
			: {}),
		createRuntime: async () => {
			throw new Error("unexpected runtime creation");
		},
	});
	return daemon as unknown as AgentDaemonRestoreInternals;
}

function createWriteClient(writes: string[], attached: string[]): DaemonSocketClient {
	return {
		id: "client-1",
		socket: {
			destroyed: false,
			write: vi.fn((chunk: string) => {
				writes.push(chunk);
				return true;
			}),
		} as unknown as DaemonSocketClient["socket"],
		attachedActiveSessionIds: new Set(attached),
		detachInput: vi.fn(),
		supportsExtensionUi: false,
		capabilities: new Set(),
	} as DaemonSocketClient;
}

function createCustomMessage(content: string): CustomMessage {
	return {
		role: "custom",
		customType: "prime-agent.test",
		content,
		display: false,
		timestamp: Date.now(),
	};
}

/** A daemon with one attached session, wired to a recording socket client. */
function attachDaemon(harness: Harness): {
	send(command: Record<string, unknown>): Promise<void>;
	responses(): unknown[];
} {
	const internals = createDaemonInternals(harness);
	internals.sessions.set("active-1", createState(harness, "active-1"));
	const writes: string[] = [];
	const client = createWriteClient(writes, ["active-1"]);
	return {
		send: (command) =>
			internals.handleLine(
				client,
				JSON.stringify({ activeSessionId: "active-1", expandPromptTemplates: false, ...command }),
			),
		responses: () =>
			writes
				.join("")
				.trim()
				.split("\n")
				.filter((line) => line.length > 0)
				.map((line) => JSON.parse(line)),
	};
}

describe("update restart queue recovery over the daemon RPC boundary (issue #4257)", () => {
	const harnesses: Harness[] = [];

	afterEach(() => {
		while (harnesses.length > 0) {
			harnesses.pop()?.cleanup();
		}
	});

	async function newHarness(persistSession = true): Promise<Harness> {
		const harness = await createHarness({ persistSession });
		harnesses.push(harness);
		return harness;
	}

	it("PAPI-192 persists the interrupted result before update disposal without waiting on the tool body", async () => {
		let markStarted!: () => void;
		const started = new Promise<void>((resolve) => {
			markStarted = resolve;
		});
		let releaseBody!: (result: { content: TextContent[]; details: undefined }) => void;
		const body = new Promise<{ content: TextContent[]; details: undefined }>((resolve) => {
			releaseBody = resolve;
		});
		let executions = 0;
		const source = await createHarness({
			persistSession: true,
			tools: [
				{
					name: "papi192_gate",
					label: "Gate",
					description: "Event-controlled noncooperative tool",
					parameters: Type.Object({}),
					execute: async () => {
						executions++;
						markStarted();
						return body;
					},
				},
			],
		});
		harnesses.push(source);
		const held = await newHarness();
		await held.session.restoreFollowUpMessage("B parked input");
		held.session.requestAbort();
		const heldSnapshot = structuredClone(held.session.getSessionActionRecoverySnapshot());
		const mcpManager = new McpManager({ authStorage: source.authStorage });
		const runtime = new AgentSessionRuntime(
			source.session,
			{
				cwd: source.tempDir,
				agentDir: source.tempDir,
				authStorage: source.authStorage,
				settingsManager: source.settingsManager,
				modelRegistry: source.session.modelRegistry,
				resourceLoader: createTestResourceLoader(),
				mcpManager,
				diagnostics: [],
				ownsMcpManager: false,
			},
			async () => {
				throw new Error("Unexpected replacement");
			},
		);
		const daemon = createDaemonInternals(source);
		const state = { ...createState(source, "A"), runtime };
		daemon.sessions.set("A", state);
		daemon.sessions.set("B", createState(held, "B"));
		const sessionFile = source.session.sessionFile;
		if (!sessionFile) throw new Error("Missing durable session");
		let atDisposal: unknown[] = [];
		runtime.setBeforeSessionInvalidate(() => {
			atDisposal = SessionManager.open(sessionFile)
				.buildSessionContext()
				.messages.filter((m) => m.role === "toolResult");
		});
		source.setResponses([
			fauxAssistantMessage(fauxToolCall("papi192_gate", {}, { id: "original-call-A" }), { stopReason: "toolUse" }),
		]);
		const turn = source.session.prompt("original task A").catch((error) => error);
		try {
			await started;
			await daemon.closeSession(state, "update");
			await turn;
			const durable = SessionManager.open(sessionFile).buildSessionContext().messages;
			const results = durable.filter((message) => message.role === "toolResult");
			expect(atDisposal).toHaveLength(1);
			expect(results).toHaveLength(1);
			expect(results[0]).toMatchObject({
				role: "toolResult",
				toolCallId: "original-call-A",
				toolName: "papi192_gate",
				isError: true,
				interrupted: { elapsedMs: expect.any(Number) },
			});
			expect(atDisposal).toEqual(results);
			expect(convertToLlm(durable).filter((message) => message.role === "toolResult")).toEqual(results);
			const raw = readFileSync(sessionFile, "utf8")
				.trim()
				.split("\n")
				.map((line) => JSON.parse(line));
			expect(
				raw
					.filter((entry) => entry.type === "message" && entry.message.role === "toolResult")
					.map((entry) => entry.message),
			).toEqual(results);
			expect(getUserTexts(source)).toEqual(["original task A"]);
			expect(executions).toBe(1);
			expect(held.session.getSessionActionRecoverySnapshot()).toEqual(heldSnapshot);
			expect(heldSnapshot).toMatchObject({ formatVersion: 2, userQueueSuspended: true });
			expect(getUserTexts(held)).toEqual([]);
			expect(held.faux.state.callCount).toBe(0);
		} finally {
			releaseBody({ content: [{ type: "text", text: "late body completion" }], details: undefined });
			await turn;
			await runtime.dispose();
			daemon.cronScheduler.stop();
			await mcpManager.dispose();
		}
	});

	it("restores queued actions through the public recovery API with stable ids and FIFO", async () => {
		const source = await newHarness();
		const target = await newHarness();
		await source.session.restoreSteeringMessage("steering one");
		await source.session.restoreSteeringMessage("steering two");
		await source.session.restoreFollowUpMessage("follow-up one", undefined, { queueKey: "job-1" });

		const snapshot = source.session.getSessionActionRecoverySnapshot();
		await target.session.restoreSessionActions(snapshot);

		expect(target.session.getSessionActionRecoverySnapshot()).toEqual(snapshot);
		expect(target.session.getSteeringMessages()).toEqual(["steering one", "steering two"]);
		expect(target.session.getFollowUpMessages()).toEqual(["follow-up one"]);
		await expect(
			target.session.restoreSessionActions({
				formatVersion: 3,
				actions: [],
			} as unknown as SessionActionRecoverySnapshot),
		).rejects.toThrow("Unsupported session action recovery format version: 3");
	});

	it("PAPI-192 restores a user-parked queue without dispatching it when a transient pause releases", async () => {
		const source = await newHarness();
		const target = await newHarness();
		await source.session.restoreFollowUpMessage("parked input");
		source.session.requestAbort();
		const snapshot: SessionActionRecoverySnapshot = JSON.parse(
			JSON.stringify(source.session.getSessionActionRecoverySnapshot()),
		);
		expect(snapshot).toMatchObject({ formatVersion: 2, userQueueSuspended: true });

		target.setResponses([fauxAssistantMessage("handled parked input")]);
		const pause = target.session.acquireQueuedWorkPause();
		try {
			await target.session.restoreSessionActions(snapshot);
		} finally {
			pause.release();
		}
		await target.session.waitForSessionInputIdle();
		expect(target.session.getFollowUpMessages()).toEqual(["parked input"]);
		expect(getUserTexts(target)).toEqual([]);
		expect(target.getPendingResponseCount()).toBe(1);
		expect(target.session.getSessionActionRecoverySnapshot()).toEqual(snapshot);
		await target.session.restoreSessionActions({ formatVersion: 1, actions: [] });
		expect(target.session.getSessionActionRecoverySnapshot()).toEqual(snapshot);

		const daemon = attachDaemon(target);
		await daemon.send({ id: "resume-parked", type: "resume_queue" });
		await target.session.waitForSessionInputIdle();
		expect(getUserTexts(target)).toEqual(["parked input"]);
		expect(target.session.getFollowUpMessages()).toEqual([]);
		expect(target.getPendingResponseCount()).toBe(0);
	});

	it.each([
		{ empty: false, opted: true },
		{ empty: true, opted: true },
		{ empty: false, opted: false },
	])("PAPI-192 worker checkpoints preserve user holds or refuse before closing (%j)", async ({ empty, opted }) => {
		const source = await newHarness(!empty);
		if (!empty) await source.session.restoreFollowUpMessage("parked input");
		source.session.requestAbort();
		const snapshot = source.session.getSessionActionRecoverySnapshot();
		const daemon = createDaemonInternals(source, { worker: { restoreActiveSessionId: "held" } });
		daemon.sessions.set("held", createState(source, "held"));
		const writes: string[] = [];
		const client = createWriteClient(writes, ["held"]);
		try {
			// Exercise the post-auth worker command boundary, without a kernel or a spawned worker.
			await daemon.handleWorkerCommand(client, {
				id: "prepare-held",
				type: "worker_prepare_update",
				...(opted ? { preserveQueuedSuspension: true } : {}),
			});
			const response = JSON.parse(writes.join("").trim()) as {
				id: string;
				success: boolean;
				data: DaemonUpdateRestartManifest;
			};
			expect(response.id).toBe("prepare-held");
			expect(response.success).toBe(opted);
			if (opted) {
				expect(response.data.sessions).toHaveLength(1);
				expect(response.data.sessions[0]!.queue.actions).toEqual(snapshot);
				expect(response.data.sessions[0]!.shouldResume).toBe(false);
			}
			expect(daemon.sessions.has("held")).toBe(true);
			expect(source.session.getSessionActionRecoverySnapshot()).toEqual(snapshot);
		} finally {
			await daemon.handleWorkerCommand(client, { id: "cancel-held", type: "worker_cancel_update" });
			daemon.cronScheduler.stop();
		}
		await source.session.waitForSessionInputIdle();
		expect(source.session.getFollowUpMessages()).toEqual(empty ? [] : ["parked input"]);
		expect(getUserTexts(source)).toEqual([]);
	});

	it("rejects duplicate recovered action ids without partial admission", async () => {
		const source = await newHarness();
		const target = await newHarness();
		await source.session.restoreFollowUpMessage("follow-up");
		const action = source.session.getSessionActionRecoverySnapshot().actions[0]!;

		await expect(
			target.session.restoreSessionActions({ formatVersion: 1, actions: [action, action] }),
		).rejects.toThrow(`Duplicate session action id: ${action.id}`);
		expect(target.session.getSessionActionRecoverySnapshot().actions).toEqual([]);
	});

	it("accepts restore_next_turn through daemon command parsing", async () => {
		const harness = await newHarness();
		const daemon = attachDaemon(harness);
		const restoredMessage = createCustomMessage("restored next turn");

		await daemon.send({ id: "restore-1", type: "restore_next_turn", messages: [restoredMessage] });

		expect(daemon.responses()).toEqual([
			expect.objectContaining({ id: "restore-1", command: "restore_next_turn", success: true }),
		]);
		expect(harness.session.getPendingNextTurnMessageSnapshots()).toEqual([restoredMessage]);
	});

	it("accepts restored prompt content through daemon command parsing", async () => {
		const harness = await newHarness();
		harness.setResponses([fauxAssistantMessage("accepted restored prompt")]);
		const daemon = attachDaemon(harness);
		const promptContent: TextContent[] = [
			{ type: "text", text: "accepted prefix" },
			{ type: "text", text: "accepted work" },
		];

		await daemon.send({
			id: "prompt-1",
			type: "prompt",
			message: "accepted work",
			content: promptContent,
			agentMessageId: "agentmsg_accepted",
		});
		await new Promise((resolve) => setTimeout(resolve, 0));
		await harness.session.agent.waitForIdle();

		expect(daemon.responses()).toEqual([
			expect.objectContaining({ id: "prompt-1", command: "prompt", success: true }),
		]);
		expect(harness.session.messages.find((message) => message.role === "user")?.content).toEqual(promptContent);
	});

	it("restores agent-message ids and reports deduped follow-ups", async () => {
		const harness = await newHarness();
		const daemon = attachDaemon(harness);
		const restoredSteerContent: TextContent[] = [
			{ type: "text", text: "restored steer context" },
			{ type: "text", text: "restored steer" },
		];
		const restoredFollowUpContent: TextContent[] = [
			{ type: "text", text: "restored follow-up context" },
			{ type: "text", text: "restored follow-up" },
		];
		await harness.session.restoreFollowUpMessage("existing", undefined, {
			queueKey: "heartbeat:job-1",
			agentMessageId: "agentmsg_existing",
		});

		await daemon.send({
			id: "steer-1",
			type: "steer",
			message: "restored steer",
			content: restoredSteerContent,
			queueKey: "heartbeat:steer",
			agentMessageId: "agentmsg_restored_steer",
			prefixMessages: [createCustomMessage("restored custom prefix")],
		});
		// Same queueKey as the pre-existing follow-up: must be reported deduped.
		await daemon.send({
			id: "follow-up-1",
			type: "follow_up",
			message: "duplicate",
			queueKey: "heartbeat:job-1",
			agentMessageId: "agentmsg_duplicate",
		});
		await daemon.send({
			id: "follow-up-2",
			type: "follow_up",
			message: "restored follow-up",
			content: restoredFollowUpContent,
			queueKey: "heartbeat:job-2",
			agentMessageId: "agentmsg_restored_followup",
		});

		expect(daemon.responses()).toEqual([
			expect.objectContaining({ id: "steer-1", command: "steer", success: true }),
			expect.objectContaining({ id: "follow-up-1", command: "follow_up", success: true, data: { queued: false } }),
			expect.objectContaining({ id: "follow-up-2", command: "follow_up", success: true, data: { queued: true } }),
		]);
		const recovery = harness.session.getSessionActionRecoverySnapshot().actions;
		expect(recovery.filter((action) => action.delivery === "next_turn_boundary")).toEqual([
			expect.objectContaining({
				queueKey: "heartbeat:steer",
				agentMessageId: "agentmsg_restored_steer",
				payload: expect.objectContaining({ kind: "turn", text: "restored steer", content: restoredSteerContent }),
			}),
		]);
		expect(recovery.filter((action) => action.delivery === "when_run_idle")).toEqual([
			expect.objectContaining({
				agentMessageId: "agentmsg_existing",
				payload: expect.objectContaining({ text: "existing" }),
			}),
			expect.objectContaining({
				agentMessageId: "agentmsg_restored_followup",
				payload: expect.objectContaining({ text: "restored follow-up", content: restoredFollowUpContent }),
			}),
		]);
	});

	it("resumes restored queues without promoting steering messages to prompts", async () => {
		const harness = await newHarness();
		harness.setResponses([
			fauxAssistantMessage("seed response"),
			fauxAssistantMessage("handled steer 1"),
			fauxAssistantMessage("handled steer 2"),
			fauxAssistantMessage("handled follow-up"),
		]);
		await harness.session.prompt("start");
		const daemon = attachDaemon(harness);

		await daemon.send({ id: "steer-1", type: "steer", message: "restored steer 1" });
		await daemon.send({ id: "steer-2", type: "steer", message: "restored steer 2" });
		await daemon.send({ id: "follow-up-1", type: "follow_up", message: "restored follow-up" });
		await daemon.send({ id: "resume-1", type: "resume_queue" });
		await new Promise((resolve) => setTimeout(resolve, 0));
		await harness.session.agent.waitForIdle();

		expect(daemon.responses()).toEqual([
			expect.objectContaining({ id: "steer-1", command: "steer", success: true }),
			expect.objectContaining({ id: "steer-2", command: "steer", success: true }),
			expect.objectContaining({ id: "follow-up-1", command: "follow_up", success: true }),
			expect.objectContaining({ id: "resume-1", command: "resume_queue", success: true }),
		]);
		expect(getUserTexts(harness)).toEqual(["start", "restored steer 1", "restored steer 2", "restored follow-up"]);
		expect(harness.session.getSessionActionRecoverySnapshot().actions).toEqual([]);
	});

	it("drains restored queues when a continuation prompt resumes interrupted work", async () => {
		const harness = await newHarness();
		harness.setResponses([fauxAssistantMessage("handled continuation"), fauxAssistantMessage("handled follow-up")]);
		harness.session.agent.state.messages.push(createCustomMessage("update interrupted"));
		const daemon = attachDaemon(harness);

		await daemon.send({ id: "steer-1", type: "steer", message: "restored steer" });
		await daemon.send({ id: "follow-up-1", type: "follow_up", message: "restored follow-up" });
		await daemon.send({ id: "prompt-1", type: "prompt", message: "continue interrupted work" });

		await vi.waitFor(() =>
			expect(getUserTexts(harness)).toEqual(["restored steer", "restored follow-up", "continue interrupted work"]),
		);
		await harness.session.waitForSessionInputIdle();

		expect(daemon.responses()).toEqual([
			expect.objectContaining({ id: "steer-1", command: "steer", success: true }),
			expect.objectContaining({ id: "follow-up-1", command: "follow_up", success: true }),
			expect.objectContaining({ id: "prompt-1", command: "prompt", success: true }),
		]);
		expect(harness.session.getSessionActionRecoverySnapshot().actions).toEqual([]);
	});

	it("resumes restored queues after an update marker without prior transcript messages", async () => {
		const harness = await newHarness();
		harness.setResponses([fauxAssistantMessage("handled restored follow-up")]);
		harness.session.agent.state.messages.push(createCustomMessage("update interrupted"));
		const daemon = attachDaemon(harness);

		await daemon.send({ id: "follow-up-1", type: "follow_up", message: "restored follow-up" });
		await daemon.send({ id: "resume-1", type: "resume_queue" });
		await new Promise((resolve) => setTimeout(resolve, 0));
		await harness.session.agent.waitForIdle();

		expect(daemon.responses()).toEqual([
			expect.objectContaining({ id: "follow-up-1", command: "follow_up", success: true }),
			expect.objectContaining({ id: "resume-1", command: "resume_queue", success: true }),
		]);
		expect(getUserTexts(harness)).toEqual(["restored follow-up"]);
		expect(harness.session.getSessionActionRecoverySnapshot().actions).toEqual([]);
	});

	it("reports resume_queue failure when no work can resume", async () => {
		const harness = await newHarness();
		const daemon = attachDaemon(harness);

		await daemon.send({ id: "resume-1", type: "resume_queue" });
		await Promise.resolve();

		const [response] = daemon.responses();
		expect(response).toMatchObject({ id: "resume-1", command: "resume_queue", success: false });
		expect(JSON.stringify(response)).toContain("No queued work to resume");
	});

	// Folded in from the deleted 4657 one-off regression file.
	it("runs an overdue heartbeat after an unchanged worker session is restored (issue #4657)", async () => {
		const harness = await newHarness();
		harness.setResponses([fauxAssistantMessage("heartbeat recovered")]);
		const sessionFile = harness.session.sessionFile;
		const artifactDir = harness.sessionManager.getSessionArtifactDir();
		if (!sessionFile || !artifactDir) {
			throw new Error("Test session was not persisted");
		}

		const activeSessionId = "restored-active";
		const persistedStore = AgentCronJobStore.forSessionArtifacts();
		persistedStore.registerSessionArtifact(harness.session.sessionId, artifactDir);
		const heartbeat = await persistedStore.createHeartbeat({
			activeSessionId,
			sessionId: harness.session.sessionId,
			sessionFile,
			cwd: harness.tempDir,
			scheduleText: "every 10s",
			prompt: "continue after the update",
			now: new Date(Date.now() - 20_000),
		});

		const internals = createDaemonInternals(harness, { worker: { restoreActiveSessionId: activeSessionId } });
		const state = createState(harness, activeSessionId);
		internals.sessions.set(activeSessionId, state);
		vi.useFakeTimers();
		internals.cronScheduler.start();
		try {
			await internals.registerCronStoreForState(state);
			await internals.rebindCronJobsToState(state);
			await internals.cronScheduler.runDue();
			expect(internals.cronStore.list().find((job) => job.id === heartbeat.id)?.runCount).toBe(1);

			const recovered = internals.cronStore.list().find((job) => job.id === heartbeat.id);
			expect(recovered).toMatchObject({ status: "active", runCount: 1, prompt: "continue after the update" });
			expect(Date.parse(recovered?.nextRunAt ?? "")).toBeGreaterThan(Date.now());
		} finally {
			internals.cronScheduler.stop();
			vi.useRealTimers();
		}
	});
});
