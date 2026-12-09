import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { Agent, type StreamFn } from "@earendil-works/pi-agent-core";
import {
	type AssistantMessage,
	type Context,
	createAssistantMessageEventStream,
	fauxAssistantMessage,
	getApiProvider,
	type Usage,
} from "@earendil-works/pi-ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentSessionMessageController } from "../src/core/agent-messages.js";
import { AgentSession } from "../src/core/agent-session.js";
import { AuthStorage } from "../src/core/auth-storage.js";
import { readContextOwnUsage } from "../src/core/context-tree.js";
import { convertToLlm, RLM_CHILD_TERMINAL_NOTICE_CUSTOM_TYPE } from "../src/core/messages.js";
import { ModelRegistry } from "../src/core/model-registry.js";
import type { SubagentRuntimeHost } from "../src/core/rlm-runtime.js";
import {
	deriveSemanticEdges,
	IDEMPOTENCY_KEY_HEADER,
	MODEL_REQUEST_ID_HEADER,
	readSemanticEdgeLedger,
	SEMANTIC_EDGES_LEDGER_FILENAME,
	type SemanticEdgeLedgerEvent,
} from "../src/core/semantic-edges.js";
import { SessionManager } from "../src/core/session-manager.js";
import { type Settings, SettingsManager } from "../src/core/settings-manager.js";
import { startSideQuestion } from "../src/core/side-question.js";
import { addAssistantUsage, emptyUsage } from "../src/core/usage.js";
import { getCodingAgentFixtureModel } from "./fixture-models.js";
import { createHarness, type Harness } from "./suite/harness.js";
import { createTestExtensionsResult, createTestResourceLoader } from "./utilities.js";

const model = getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5");

function usage(): Usage {
	return {
		input: 7,
		output: 3,
		cacheRead: 0,
		cacheWrite: 0,
		totalTokens: 10,
		cost: { input: 7, output: 3, cacheRead: 0, cacheWrite: 0, total: 10 },
	};
}

function assistantMessage(text: string, options: { errorMessage?: string } = {}): AssistantMessage {
	return {
		role: "assistant",
		content: [{ type: "text", text }],
		api: model.api,
		provider: model.provider,
		model: model.id,
		usage: usage(),
		stopReason: options.errorMessage ? "error" : "stop",
		errorMessage: options.errorMessage,
		timestamp: Date.now(),
	};
}

function lastUserText(context: Context): string {
	for (let i = context.messages.length - 1; i >= 0; i--) {
		const message = context.messages[i];
		if (message?.role !== "user") continue;
		if (typeof message.content === "string") return message.content;
		return message.content.map((block) => (block.type === "text" ? block.text : "")).join("\n");
	}
	return "";
}

type ScriptedResponse = { text: string; errorMessage?: string };

async function waitForAsync(condition: () => Promise<boolean>): Promise<void> {
	const deadline = Date.now() + 5000;
	while (!(await condition())) {
		if (Date.now() > deadline) throw new Error("Timed out waiting for condition");
		await sleep(10);
	}
}

describe("AgentSession semantic edges", () => {
	let tempDir: string;
	let sessions: AgentSession[];
	let harnesses: Harness[];

	beforeEach(() => {
		tempDir = join(tmpdir(), `pi-semantic-session-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		mkdirSync(tempDir, { recursive: true });
		sessions = [];
		harnesses = [];
	});

	afterEach(() => {
		for (const session of sessions) {
			session.dispose();
		}
		while (harnesses.length > 0) {
			harnesses.pop()?.cleanup();
		}
		rmSync(tempDir, { recursive: true, force: true });
	});

	function createSession(
		options: {
			responses?: ScriptedResponse[];
			settings?: Partial<Settings>;
			sessionManager?: SessionManager;
			rlmSessionDir?: string;
			extensionsResult?: Awaited<ReturnType<typeof createTestExtensionsResult>>;
			subagentRuntimeHost?: SubagentRuntimeHost;
			agentMessageController?: AgentSessionMessageController;
			hangMarker?: string;
			finishOnAbort?: boolean;
			onChildCallStarted?: () => void;
			onCallStarted?: () => void;
			responseGate?: Promise<void>;
			semanticParentSessionId?: string;
			semanticSpawnedByRequestId?: string;
		} = {},
	) {
		const capturedHeaders: Array<Record<string, string> | undefined> = [];
		const responses = options.responses;
		const streamFn: StreamFn = (_model, context, streamOptions) => {
			capturedHeaders.push(streamOptions?.headers);
			const stream = createAssistantMessageEventStream();
			if (
				options.hangMarker &&
				lastUserText(context).includes(options.hangMarker) &&
				(!options.finishOnAbort || lastUserText(context).startsWith("[task from parent]\n\n"))
			) {
				if (options.finishOnAbort) {
					streamOptions?.signal?.addEventListener(
						"abort",
						() => {
							stream.push({
								type: "error",
								reason: "aborted",
								error: { ...assistantMessage(""), stopReason: "aborted" },
							});
						},
						{ once: true },
					);
				}
				options.onChildCallStarted?.();
				return stream;
			}
			const next = responses?.shift() ?? { text: "ok" };
			options.onCallStarted?.();
			void (options.responseGate ?? Promise.resolve()).then(() => {
				const message = assistantMessage(next.text, { errorMessage: next.errorMessage });
				if (next.errorMessage) {
					stream.push({ type: "error", reason: "error", error: message });
				} else {
					stream.push({ type: "done", reason: "stop", message });
				}
			});
			return stream;
		};

		const authStorage = AuthStorage.create(join(tempDir, "auth.json"));
		authStorage.setRuntimeApiKey("anthropic", "test-key");
		const sessionManager = options.sessionManager ?? SessionManager.create(tempDir, join(tempDir, "sessions"));
		const settingsManager = options.settings
			? SettingsManager.inMemory(options.settings)
			: SettingsManager.create(tempDir, tempDir);

		const agent = new Agent({
			convertToLlm,
			getApiKey: () => "test-key",
			initialState: { model, systemPrompt: "", tools: [], thinkingLevel: "off" },
			streamFn,
		});

		const session = new AgentSession({
			agent,
			sessionManager,
			settingsManager,
			cwd: tempDir,
			modelRegistry: ModelRegistry.create(authStorage, join(tempDir, "models.json")),
			resourceLoader: createTestResourceLoader(
				options.extensionsResult ? { extensionsResult: options.extensionsResult } : undefined,
			),
			rlmSessionDir: options.rlmSessionDir,
			subagentRuntimeHost: options.subagentRuntimeHost,
			agentMessageController: options.agentMessageController,
			semanticParentSessionId: options.semanticParentSessionId,
			semanticSpawnedByRequestId: options.semanticSpawnedByRequestId,
		});
		sessions.push(session);
		return { session, sessionManager, capturedHeaders };
	}

	function ledgerFor(session: AgentSession): SemanticEdgeLedgerEvent[] {
		const artifactDir = session.sessionManager.getSessionArtifactDir();
		if (!artifactDir) throw new Error("Missing session artifact dir");
		return readSemanticEdgeLedger(join(artifactDir, SEMANTIC_EDGES_LEDGER_FILENAME));
	}

	function startedRequestIds(events: SemanticEdgeLedgerEvent[]): string[] {
		return events
			.filter((event) => event.type === "request_started")
			.map((event) => (event.type === "request_started" ? event.request_id : ""));
	}

	function childLedgerPath(sessionDir: string): string {
		return join(sessionDir, SEMANTIC_EDGES_LEDGER_FILENAME);
	}

	it.each([
		["empty", fauxAssistantMessage([])],
		["whitespace-only", fauxAssistantMessage(" \n\t")],
		["thinking-only", fauxAssistantMessage({ type: "thinking", thinking: "internal reasoning" })],
		["length-limited with partial text", fauxAssistantMessage("unfinished answer", { stopReason: "length" })],
	])("PAPI-193 recovers from an incomplete terminal response (%s)", async (_kind, incomplete) => {
		const harness = await createHarness();
		harnesses.push(harness);
		const answer = "The requested result is forty-two.";
		harness.setResponses([incomplete, fauxAssistantMessage(answer)]);

		await harness.session.prompt("What is the result?");

		expect(harness.getPendingResponseCount()).toBe(0);
		expect(harness.session.messages.filter((message) => message.role === "assistant").at(-1)).toMatchObject({
			stopReason: "stop",
			content: [{ type: "text", text: answer }],
		});
	});

	it("PAPI-193 exposes a failure after exactly two incomplete attempts", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		let requests = 0;
		const incomplete = () => {
			requests++;
			return fauxAssistantMessage([]);
		};
		harness.setResponses([incomplete, incomplete, incomplete]);

		await harness.session.prompt("Give a final answer.");

		expect.soft(requests).toBe(2);
		expect(harness.session.messages.filter((message) => message.role === "assistant").at(-1)).toMatchObject({
			stopReason: "error",
			errorMessage: expect.stringMatching(/\S/),
		});
	});

	it("PAPI-193 permits a clean empty response to a child terminal notice", async () => {
		const harness = await createHarness({ persistSession: true });
		harnesses.push(harness);
		const { session } = harness;
		const requests: string[] = [];
		const childAnswer = (context: Context) => {
			requests.push(lastUserText(context));
			return fauxAssistantMessage("Child work is done.");
		};
		const noAnswer = (context: Context) => {
			requests.push(lastUserText(context));
			return fauxAssistantMessage([]);
		};
		harness.setResponses([childAnswer, noAnswer, noAnswer]);

		await session.runRlmChild("Do the child work.");
		await session.waitForRlmQuiescence();
		await session.waitForIdle();

		expect(requests).toEqual([
			expect.stringContaining("Do the child work."),
			expect.stringContaining("[child-exited: no-reply child:"),
		]);
		expect(session.messages.filter((message) => message.role === "assistant")).toEqual([
			expect.objectContaining({ stopReason: "stop", content: [] }),
		]);
	});

	it("sends one ledger-backed request ID per turn on both wire headers", async () => {
		const { session, capturedHeaders } = createSession();

		await session.prompt("first");
		await session.prompt("second");

		expect(capturedHeaders).toHaveLength(2);
		const requestIds = capturedHeaders.map((headers) => headers?.[MODEL_REQUEST_ID_HEADER]);
		expect(requestIds[0]).toMatch(/^[0-9a-f]{32}$/);
		expect(requestIds[1]).toMatch(/^[0-9a-f]{32}$/);
		expect(requestIds[0]).not.toBe(requestIds[1]);
		for (const headers of capturedHeaders) {
			expect(headers?.[IDEMPOTENCY_KEY_HEADER]).toBe(headers?.[MODEL_REQUEST_ID_HEADER]);
		}

		// Every wire request ID was written to the durable ledger before the call,
		// committed on stream completion, and the committed chain derives edges.
		const events = ledgerFor(session);
		expect(startedRequestIds(events)).toEqual(requestIds);
		expect(events.filter((event) => event.type === "request_finished")).toHaveLength(2);
		expect(deriveSemanticEdges([events]).edges).toEqual([
			{ source_request_id: requestIds[0], target_request_id: requestIds[1], type: "continuation" },
		]);
	});

	it("writes the request event before the provider call is made", async () => {
		const observed: Array<{ wireId: string | undefined; ledgerIds: string[] }> = [];
		const authStorage = AuthStorage.create(join(tempDir, "auth.json"));
		authStorage.setRuntimeApiKey("anthropic", "test-key");
		const sessionManager = SessionManager.create(tempDir, join(tempDir, "sessions"));
		const streamFn: StreamFn = (_model, _context, streamOptions) => {
			const ledgerPath = join(sessionManager.getSessionArtifactDir() ?? "", SEMANTIC_EDGES_LEDGER_FILENAME);
			observed.push({
				wireId: streamOptions?.headers?.[MODEL_REQUEST_ID_HEADER],
				ledgerIds: startedRequestIds(readSemanticEdgeLedger(ledgerPath)),
			});
			const stream = createAssistantMessageEventStream();
			queueMicrotask(() => {
				stream.push({ type: "done", reason: "stop", message: assistantMessage("ok") });
			});
			return stream;
		};
		const agent = new Agent({
			convertToLlm,
			getApiKey: () => "test-key",
			initialState: { model, systemPrompt: "", tools: [], thinkingLevel: "off" },
			streamFn,
		});
		const session = new AgentSession({
			agent,
			sessionManager,
			settingsManager: SettingsManager.create(tempDir, tempDir),
			cwd: tempDir,
			modelRegistry: ModelRegistry.create(authStorage, join(tempDir, "models.json")),
			resourceLoader: createTestResourceLoader(),
		});
		sessions.push(session);

		await session.prompt("prove ordering");

		expect(observed).toHaveLength(1);
		expect(observed[0]?.wireId).toBeDefined();
		expect(observed[0]?.ledgerIds).toContain(observed[0]?.wireId);
	});

	it("reuses the same request ID across auto-retry attempts of one call", async () => {
		const { session, capturedHeaders } = createSession({
			responses: [{ text: "", errorMessage: "overloaded_error" }, { text: "recovered" }],
			settings: { retry: { enabled: true, maxRetries: 3, baseDelayMs: 1 } },
		});

		await session.prompt("retry me");

		expect(capturedHeaders).toHaveLength(2);
		expect(capturedHeaders[0]?.[MODEL_REQUEST_ID_HEADER]).toBeDefined();
		expect(capturedHeaders[1]?.[MODEL_REQUEST_ID_HEADER]).toBe(capturedHeaders[0]?.[MODEL_REQUEST_ID_HEADER]);

		// started, failed, re-logged start, finished — and no self-referential edges.
		const events = ledgerFor(session);
		const requestEvents = events.filter(
			(event) =>
				event.type === "request_started" || event.type === "request_failed" || event.type === "request_finished",
		);
		expect(requestEvents.map((event) => event.type)).toEqual([
			"request_started",
			"request_failed",
			"request_started",
			"request_finished",
		]);
		expect(deriveSemanticEdges([events]).edges).toEqual([]);
	});

	it("forfeits retry-ID reuse when a payload-mutating hook is registered", async () => {
		// before_provider_request rewrites the wire body AFTER the hash point, so a
		// reused Idempotency-Key could sit on two different bodies.
		const extensionsResult = await createTestExtensionsResult(
			[
				(pi: any) => {
					pi.on("before_provider_request", async (payload: any) => payload);
				},
			],
			tempDir,
		);
		const { session, capturedHeaders } = createSession({
			responses: [{ text: "", errorMessage: "overloaded_error" }, { text: "recovered" }],
			settings: { retry: { enabled: true, maxRetries: 3, baseDelayMs: 1 } },
			extensionsResult,
		});

		await session.prompt("retry me");

		expect(capturedHeaders).toHaveLength(2);
		expect(capturedHeaders[1]?.[MODEL_REQUEST_ID_HEADER]).toBeDefined();
		expect(capturedHeaders[1]?.[MODEL_REQUEST_ID_HEADER]).not.toBe(capturedHeaders[0]?.[MODEL_REQUEST_ID_HEADER]);
	});

	it("excludes side questions from the ledger and the continuation chain", async () => {
		const { session, capturedHeaders } = createSession();

		await session.prompt("first");
		const events: string[] = [];
		const run = startSideQuestion(session.agent, "sq-1", "what changed?", (event) => {
			events.push(event.status);
		});
		await run.done;
		expect(events.at(-1)).toBe("complete");
		await session.prompt("second");

		// The side call reached the wire without provenance headers or ledger entries.
		expect(capturedHeaders).toHaveLength(3);
		expect(capturedHeaders[1]?.[MODEL_REQUEST_ID_HEADER]).toBeUndefined();
		const ledger = ledgerFor(session);
		const requestIds = startedRequestIds(ledger);
		expect(requestIds).toHaveLength(2);
		expect(deriveSemanticEdges([ledger]).edges).toEqual([
			{ source_request_id: requestIds[0], target_request_id: requestIds[1], type: "continuation" },
		]);
	});

	/** Attribution requires an active run: production spawns execute inside a turn's tool call. */
	function spawnDuringRun<T>(session: AgentSession, spawn: () => Promise<T>): Promise<T> {
		const activeRun = vi.spyOn(session, "isStreaming", "get").mockReturnValue(true);
		return spawn().finally(() => activeRun.mockRestore());
	}

	it("records spawned-child ancestry from the latest turn and returns it on success", async () => {
		const { session: root, capturedHeaders } = createSession();

		await root.prompt("parent turn one");
		await root.prompt("parent turn two");
		const spawned = await spawnDuringRun(root, () => root.runRlmChild("child task"));
		const childId = basename(spawned.session_dir);
		await waitForAsync(async () => (await root.listRlmSubagents()).subagents[0]?.status === "completed");

		const rootEvents = ledgerFor(root);
		expect(existsSync(childLedgerPath(spawned.session_dir))).toBe(true);
		const childEvents = readSemanticEdgeLedger(childLedgerPath(spawned.session_dir));

		// Ancestry points at the latest parent request at spawn time, not the first.
		const rootRequestIds = startedRequestIds(rootEvents);
		expect(rootRequestIds.length).toBeGreaterThanOrEqual(2);
		expect(childEvents.find((event) => event.type === "session_registered")).toMatchObject({
			parent_session_id: root.sessionId,
			spawned_by_request_id: rootRequestIds[1],
		});

		// Exactly one committed child request, minted in the child ledger only, and on the wire.
		const childRequestIds = startedRequestIds(childEvents);
		expect(childRequestIds).toHaveLength(1);
		expect(rootRequestIds).not.toContain(childRequestIds[0]);
		expect(capturedHeaders.map((headers) => headers?.[MODEL_REQUEST_ID_HEADER])).toContain(childRequestIds[0]);

		// The parent claimed the successful return with the child's last commit.
		expect(rootEvents.filter((event) => event.type === "child_returned")).toEqual([
			{
				type: "child_returned",
				session_id: root.sessionId,
				child_session_id: root.getRlmChildSession(childId)?.sessionId,
				request_id: childRequestIds[0],
			},
		]);

		// The next committed parent request carries both the call and return edges.
		await root.prompt("after the child");
		const edges = deriveSemanticEdges([ledgerFor(root), childEvents]).edges;
		expect(edges).toContainEqual({
			source_request_id: rootRequestIds[1],
			target_request_id: childRequestIds[0],
			type: "subagent_call",
		});
		const returnEdges = edges.filter((edge) => edge.type === "subagent_return");
		expect(returnEdges).toHaveLength(1);
		expect(returnEdges[0]?.source_request_id).toBe(childRequestIds[0]);
	});

	it("records no spawn attribution for a child spawned outside an active run", async () => {
		const { session: root } = createSession();
		await root.prompt("completed turn");
		expect(root.semanticEdges.lastTurnRequestId).toBeDefined();

		const spawned = await root.runRlmChild("out-of-band child");
		await waitForAsync(async () => (await root.listRlmSubagents()).subagents[0]?.status === "completed");

		const registration = readSemanticEdgeLedger(childLedgerPath(spawned.session_dir)).find(
			(event) => event.type === "session_registered",
		);
		expect(registration).toMatchObject({ parent_session_id: root.sessionId });
		expect(registration?.type === "session_registered" ? registration.spawned_by_request_id : "set").toBeUndefined();
		const childEvents = readSemanticEdgeLedger(childLedgerPath(spawned.session_dir));
		const edges = deriveSemanticEdges([ledgerFor(root), childEvents]).edges;
		expect(edges.filter((edge) => edge.type === "subagent_call")).toEqual([]);
	});

	it("restores spawn attribution from the ledger after a resume", async () => {
		const { session: first } = createSession();
		await first.prompt("turn before resume");
		const requestBeforeResume = startedRequestIds(ledgerFor(first))[0];
		const sessionFile = first.sessionFile;
		if (!sessionFile) throw new Error("Missing session file");
		first.dispose();

		const resumedManager = SessionManager.open(sessionFile, join(tempDir, "sessions"));
		const { session: resumed } = createSession({ sessionManager: resumedManager });
		const spawned = await spawnDuringRun(resumed, () => resumed.runRlmChild("child after resume"));
		await waitForAsync(async () => (await resumed.listRlmSubagents()).subagents[0]?.status === "completed");

		const childEvents = readSemanticEdgeLedger(childLedgerPath(spawned.session_dir));
		expect(childEvents.find((event) => event.type === "session_registered")).toMatchObject({
			parent_session_id: resumed.sessionId,
			spawned_by_request_id: requestBeforeResume,
		});
		const edges = deriveSemanticEdges([ledgerFor(resumed), childEvents]).edges;
		expect(edges.filter((edge) => edge.type === "subagent_call")).toHaveLength(1);
	});

	it("snapshots spawn ancestry at the spawn entry point, before preflight awaits", async () => {
		const { session: root } = createSession();
		await root.prompt("turn one");
		const firstId = startedRequestIds(ledgerFor(root))[0];

		// Advance the parent's lineage while runRlmChild is still awaiting preflight.
		const spawnPromise = spawnDuringRun(root, () => root.runRlmChild("child task"));
		const laterId = root.semanticEdges.startTurnRequest("later-body-hash");
		const spawned = await spawnPromise;
		await waitForAsync(async () => (await root.listRlmSubagents()).subagents[0]?.status === "completed");

		const childEvents = readSemanticEdgeLedger(childLedgerPath(spawned.session_dir));
		const registration = childEvents.find((event) => event.type === "session_registered");
		expect(registration).toMatchObject({ spawned_by_request_id: firstId });
		expect(registration?.type === "session_registered" ? registration.spawned_by_request_id : undefined).not.toBe(
			laterId,
		);
	});

	function failingChildHost(options: { commitBeforeFailure: boolean }) {
		const state: { child?: AgentSession } = {};
		const host: SubagentRuntimeHost = {
			createRlmSubagentRuntime: async (hostOptions) => {
				const childManager = SessionManager.create(tempDir, hostOptions.sessionDir);
				const created = createSession({
					sessionManager: childManager,
					rlmSessionDir: hostOptions.sessionDir,
				}).session;
				if (options.commitBeforeFailure) {
					await created.prompt("child work before the failure");
				}
				vi.spyOn(created, "promptAndWait").mockRejectedValue(new Error("child run failed"));
				state.child = created;
				hostOptions.onSessionPublished?.(created);
				return { session: created };
			},
			deleteRlmSubagentRuntime: async (_childId, session) => {
				await session?.disposeAsync();
			},
		};
		return { host, state };
	}

	it("claims a failed child's return with its last committed request", async () => {
		const { host, state } = failingChildHost({ commitBeforeFailure: true });
		const { session: root } = createSession({ subagentRuntimeHost: host });

		await root.prompt("parent turn");
		await root.runRlmChild("doomed child");
		await waitForAsync(async () => (await root.listRlmSubagents()).subagents[0]?.status !== "running");

		const child = state.child;
		if (!child) throw new Error("Missing child session");
		const childCommitted = child.semanticEdges.lastCommittedRequestId;
		expect(childCommitted).toBeDefined();
		expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([
			{
				type: "child_returned",
				session_id: root.sessionId,
				child_session_id: child.sessionId,
				request_id: childCommitted,
			},
		]);

		// The error outcome the parent consumes links the child's last commit forward.
		await root.prompt("after the failure");
		const edges = deriveSemanticEdges([ledgerFor(root)]).edges;
		const returns = edges.filter((edge) => edge.type === "subagent_return");
		expect(returns).toHaveLength(1);
		expect(returns[0]?.source_request_id).toBe(childCommitted);
	});

	it("never claims a return for a failed child with no committed request", async () => {
		const { host, state } = failingChildHost({ commitBeforeFailure: false });
		const { session: root } = createSession({ subagentRuntimeHost: host });

		await root.prompt("parent turn");
		await root.runRlmChild("doomed child");
		await waitForAsync(async () => (await root.listRlmSubagents()).subagents[0]?.status !== "running");

		expect(state.child).toBeDefined();
		expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
		const edges = deriveSemanticEdges([ledgerFor(root)]).edges;
		expect(edges.filter((edge) => edge.type === "subagent_return")).toEqual([]);
	});

	it("never claims a return for a cancelled child run", async () => {
		let childStarted = false;
		const { session: root } = createSession({
			hangMarker: "hang-task",
			onChildCallStarted: () => {
				childStarted = true;
			},
		});

		await root.prompt("parent turn");
		const spawned = await root.runRlmChild("hang-task");
		await waitForAsync(async () => childStarted);
		expect(root.cancelRlmChildRun(basename(spawned.session_dir))).toBe(true);
		await waitForAsync(async () => {
			const entry = (await root.listRlmSubagents()).subagents[0];
			return entry === undefined || entry.status !== "running";
		});

		expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
	});

	it("never claims a return for a cancelled child even with committed work", async () => {
		let releaseRun: ((error: Error) => void) | undefined;
		const state: { child?: AgentSession } = {};
		const host: SubagentRuntimeHost = {
			createRlmSubagentRuntime: async (hostOptions) => {
				const childManager = SessionManager.create(tempDir, hostOptions.sessionDir);
				const created = createSession({
					sessionManager: childManager,
					rlmSessionDir: hostOptions.sessionDir,
				}).session;
				await created.prompt("child work before the cancellation");
				vi.spyOn(created, "promptAndWait").mockImplementation(
					() =>
						new Promise((_resolve, reject) => {
							releaseRun = reject;
						}),
				);
				state.child = created;
				hostOptions.onSessionPublished?.(created);
				return { session: created };
			},
			deleteRlmSubagentRuntime: async (_childId, session) => {
				await session?.disposeAsync();
			},
		};
		const { session: root } = createSession({ subagentRuntimeHost: host });

		await root.prompt("parent turn");
		const spawned = await root.runRlmChild("cancel me later");
		await waitForAsync(async () => releaseRun !== undefined);
		expect(state.child?.semanticEdges.lastCommittedRequestId).toBeDefined();
		expect(root.cancelRlmChildRun(basename(spawned.session_dir))).toBe(true);
		releaseRun?.(new Error("run torn down"));
		await waitForAsync(async () => {
			const entry = (await root.listRlmSubagents()).subagents[0];
			return entry === undefined || entry.status !== "running";
		});

		// Cancelled runs return nothing, even when the child had committed work.
		expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
	});

	it.each([true, false])("PAPI-23 records confirmed deletion only for live work (live=%s)", async (live) => {
		function signal() {
			let resolve!: () => void;
			const promise = new Promise<void>((done) => {
				resolve = done;
			});
			return { promise, resolve };
		}
		const runStarted = signal();
		const finishRun = signal();
		const cleanupStarted = signal();
		const finishCleanup = signal();
		let child: AgentSession | undefined;
		const host: SubagentRuntimeHost = {
			createRlmSubagentRuntime: async (options) => {
				child = createSession({
					sessionManager: SessionManager.create(tempDir, options.sessionDir),
					rlmSessionDir: options.sessionDir,
					semanticParentSessionId: options.parentSession.sessionId,
					semanticSpawnedByRequestId: options.spawnedByRequestId,
				}).session;
				await child.prompt("committed child work");
				vi.spyOn(child, "promptAndWait").mockImplementation(async () => {
					runStarted.resolve();
					await finishRun.promise;
				});
				options.onSessionPublished?.(child);
				return { session: child };
			},
			deleteRlmSubagentRuntime: async (_id, session) => {
				cleanupStarted.resolve();
				await finishCleanup.promise;
				await session?.disposeAsync();
			},
		};
		const { session: root } = createSession({ subagentRuntimeHost: host });
		try {
			await root.prompt("spawning request");
			const spawnRequest = root.semanticEdges.lastTurnRequestId;
			const spawned = await spawnDuringRun(root, () => root.runRlmChild("child work"));
			await runStarted.promise;
			if (!child) throw new Error("Missing child");
			const childSessionId = child.sessionId;
			if (!live) {
				finishRun.resolve();
				await root.waitForRlmQuiescence();
			}
			await root.prompt("unrelated newer request");
			expect(root.semanticEdges.lastTurnRequestId).not.toBe(spawnRequest);
			const deletion = root.deleteRlmSubagent(spawned.rlm_child_id);
			await cleanupStarted.promise;
			if (live) await deletion;
			// An accepted receipt and an invoked abort are not confirmed cleanup.
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
			finishCleanup.resolve();
			finishRun.resolve();
			await deletion;
			await root.waitForRlmQuiescence();
			const events = ledgerFor(root);
			expect(events.filter((event) => event.type === "child_cancelled")).toEqual(
				live
					? [
							{
								type: "child_cancelled",
								session_id: root.sessionId,
								child_session_id: childSessionId,
								request_id: spawnRequest,
								reason: "parent_delete",
							},
						]
					: [],
			);
			expect(events.filter((event) => event.type === "child_returned")).toHaveLength(live ? 0 : 1);
		} finally {
			finishRun.resolve();
			finishCleanup.resolve();
			await root.waitForRlmQuiescence();
		}
	});

	it("PAPI-23 persists cancellation after the actual child abort completes", async () => {
		let started!: () => void;
		const start = new Promise<void>((resolve) => {
			started = resolve;
		});
		const { session: root } = createSession({
			hangMarker: "abortable-child",
			finishOnAbort: true,
			onChildCallStarted: started,
		});
		await root.prompt("spawn request");
		const requestId = root.semanticEdges.lastTurnRequestId;
		const spawned = await spawnDuringRun(root, () => root.runRlmChild("abortable-child"));
		await start;
		const child = root.getRlmChildSession(spawned.rlm_child_id);
		if (!child) throw new Error("Missing child");
		const childId = child.sessionId;
		expect(root.cancelRlmChildRun(spawned.rlm_child_id)).toBe(true);
		await root.waitForRlmQuiescence();
		expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([
			{
				type: "child_cancelled",
				session_id: root.sessionId,
				child_session_id: childId,
				request_id: requestId,
				reason: "user_cancel",
			},
		]);
		expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
	});

	it.each(["retry", "return", "parent-abort", "update-restart"])(
		"PAPI-23 restores refused aborts unless superseded (%s)",
		async (outcome) => {
			function signal() {
				let resolve!: () => void;
				const promise = new Promise<void>((done) => {
					resolve = done;
				});
				return { promise, resolve };
			}
			const started = signal();
			const finishRun = signal();
			const attemptStarted = [signal(), signal()];
			const finishAttempt = [signal(), signal()];
			const restored = signal();
			const cleanupFinished = signal();
			let child: AgentSession | undefined;
			let attempt = 0;
			const host: SubagentRuntimeHost = {
				createRlmSubagentRuntime: async (options) => {
					child = createSession({
						sessionManager: SessionManager.create(tempDir, options.sessionDir),
						rlmSessionDir: options.sessionDir,
						semanticParentSessionId: options.parentSession.sessionId,
						semanticSpawnedByRequestId: options.spawnedByRequestId,
					}).session;
					await child.prompt("committed child work");
					vi.spyOn(child, "promptAndWait").mockImplementation(async () => {
						started.resolve();
						await finishRun.promise;
					});
					vi.spyOn(child, "abort").mockImplementation(async () => {
						const index = attempt++;
						attemptStarted[index].resolve();
						await finishAttempt[index].promise;
						if (index === 0) throw new Error("abort refused");
						finishRun.resolve();
					});
					options.onSessionPublished?.(child);
					return { session: child };
				},
				deleteRlmSubagentRuntime: async (_id, session) => {
					await session?.disposeAsync();
					cleanupFinished.resolve();
				},
			};
			const { session: root } = createSession({ subagentRuntimeHost: host });
			let cancellationAdmitted = false;
			const unsubscribe = root.subscribe((event) => {
				if (event.type !== "rlm_child_update" || !cancellationAdmitted) return;
				if (event.child.status === "running") restored.resolve();
			});
			try {
				await root.prompt("spawning request");
				const spawnRequest = root.semanticEdges.lastTurnRequestId;
				const spawned = await spawnDuringRun(root, () => root.runRlmChild("child work"));
				await started.promise;
				if (!child) throw new Error("Missing child");
				const childSessionId = child.sessionId;
				await root.prompt("unrelated newer request");
				expect(root.semanticEdges.lastTurnRequestId).not.toBe(spawnRequest);
				cancellationAdmitted = true;
				expect(root.cancelRlmChildRun(spawned.rlm_child_id)).toBe(true);
				await attemptStarted[0].promise;
				expect(root.cancelRlmChildRun(spawned.rlm_child_id)).toBe(true);
				expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
				if (outcome === "parent-abort" || outcome === "update-restart") {
					if (outcome === "parent-abort") await root.abort();
					else root.abortForUpdateRestart();
					finishAttempt[0].resolve();
					finishRun.resolve();
					await cleanupFinished.promise;
					expect(root.getRlmChildRunStatus(spawned.rlm_child_id)).not.toBe("running");
					expect(
						ledgerFor(root).filter(
							(event) => event.type === "child_cancelled" || event.type === "child_returned",
						),
					).toEqual([]);
					return;
				}
				finishAttempt[0].resolve();
				await restored.promise;
				expect(root.getRlmChildRunStatus(spawned.rlm_child_id)).toBe("running");
				expect(
					ledgerFor(root).filter((event) => event.type === "child_cancelled" || event.type === "child_returned"),
				).toEqual([]);
				if (outcome === "return") {
					finishRun.resolve();
					await root.waitForRlmQuiescence();
					const events = ledgerFor(root);
					expect(events.filter((event) => event.type === "child_cancelled")).toEqual([]);
					expect(events.filter((event) => event.type === "child_returned")).toEqual([
						{
							type: "child_returned",
							session_id: root.sessionId,
							child_session_id: childSessionId,
							request_id: child.semanticEdges.lastCommittedRequestId,
						},
					]);
					expect(
						root.messages
							.filter(
								(message) =>
									message.role === "custom" && message.customType === RLM_CHILD_TERMINAL_NOTICE_CUSTOM_TYPE,
							)
							.map((message) => (message.role === "custom" ? message.details : undefined)),
					).toEqual([expect.objectContaining({ kind: "completed_without_reply", childId: spawned.rlm_child_id })]);
					return;
				}
				expect(root.cancelRlmChildRun(spawned.rlm_child_id)).toBe(true);
				await attemptStarted[1].promise;
				// Repeated admission must not invoke a second abort or write an early claim.
				expect(root.cancelRlmChildRun(spawned.rlm_child_id)).toBe(true);
				expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
				finishAttempt[1].resolve();
				await root.waitForRlmQuiescence();
				const events = ledgerFor(root);
				expect(events.filter((event) => event.type === "child_cancelled")).toEqual([
					{
						type: "child_cancelled",
						session_id: root.sessionId,
						child_session_id: childSessionId,
						request_id: spawnRequest,
						reason: "user_cancel",
					},
				]);
				expect(events.filter((event) => event.type === "child_returned")).toEqual([]);
				expect(attempt).toBe(2);
			} finally {
				unsubscribe();
				for (const gate of finishAttempt) gate.resolve();
				finishRun.resolve();
				await root.waitForRlmQuiescence();
			}
		},
	);

	function cancellationSignal() {
		let resolve!: () => void;
		const promise = new Promise<void>((done) => {
			resolve = done;
		});
		return { promise, resolve };
	}

	it("PAPI-23 confirms queued cancellation at the first late-published abort fulfillment", async () => {
		const parentStarted = cancellationSignal();
		const finishParent = cancellationSignal();
		const startupReady = cancellationSignal();
		const publishChild = cancellationSignal();
		const finishStartup = cancellationSignal();
		const actualAbortFinished = cancellationSignal();
		const confirmAbort = cancellationSignal();
		let child: AgentSession | undefined;
		let abortPromise: Promise<void> | undefined;
		let abortCalls = 0;
		const host: SubagentRuntimeHost = {
			createRlmSubagentRuntime: async (options) => {
				const created = createSession({
					sessionManager: SessionManager.create(tempDir, options.sessionDir),
					rlmSessionDir: options.sessionDir,
					semanticParentSessionId: options.parentSession.sessionId,
					semanticSpawnedByRequestId: options.spawnedByRequestId,
				}).session;
				child = created;
				await created.prompt("committed child work before publication");
				const originalAbort = created.abort.bind(created);
				vi.spyOn(created, "abort").mockImplementation(() => {
					abortCalls++;
					abortPromise = (async () => {
						await originalAbort();
						actualAbortFinished.resolve();
						await confirmAbort.promise;
					})();
					return abortPromise;
				});
				startupReady.resolve();
				await publishChild.promise;
				options.onSessionPublished?.(created);
				await finishStartup.promise;
				return { session: created };
			},
			deleteRlmSubagentRuntime: async (_id, session) => session?.disposeAsync(),
		};
		const { session: root } = createSession({
			subagentRuntimeHost: host,
			onCallStarted: parentStarted.resolve,
			responseGate: finishParent.promise,
		});
		try {
			const parentTurn = root.prompt("original spawning request");
			await parentStarted.promise;
			const spawnRequest = root.semanticEdges.lastTurnRequestId;
			expect(spawnRequest).toBeDefined();
			const handle = await root.runRlmChild("late-published child work");
			finishParent.resolve();
			await parentTurn;
			await startupReady.promise;
			if (!child) throw new Error("Missing hosted child");
			const childSessionId = child.sessionId;
			expect(root.getRlmChildRunStatus(handle.rlm_child_id)).toBe("queued");
			await root.prompt("unrelated newer request");
			expect(root.semanticEdges.lastTurnRequestId).not.toBe(spawnRequest);
			expect(root.cancelRlmChildRun(handle.rlm_child_id)).toBe(true);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
			publishChild.resolve();
			await actualAbortFinished.promise;
			await root.prompt("while public abort fulfillment is pending");
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
			expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
			expect(
				deriveSemanticEdges([
					ledgerFor(root),
					readSemanticEdgeLedger(childLedgerPath(handle.session_dir)),
				]).edges.filter((edge) => edge.type === "subagent_return"),
			).toEqual([]);
			if (!abortPromise) throw new Error("Missing actual public abort promise");
			confirmAbort.resolve();
			await abortPromise;
			// A real parent turn also lets the cancellation observer consume fulfillment.
			await root.prompt("after the first public abort fulfillment");
			expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
			expect(
				deriveSemanticEdges([
					ledgerFor(root),
					readSemanticEdgeLedger(childLedgerPath(handle.session_dir)),
				]).edges.filter((edge) => edge.type === "subagent_return"),
			).toEqual([]);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([
				{
					type: "child_cancelled",
					session_id: root.sessionId,
					child_session_id: childSessionId,
					request_id: spawnRequest,
					reason: "user_cancel",
				},
			]);
			finishStartup.resolve();
			await root.waitForRlmQuiescence();
			expect(abortCalls).toBe(1);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([
				{
					type: "child_cancelled",
					session_id: root.sessionId,
					child_session_id: childSessionId,
					request_id: spawnRequest,
					reason: "user_cancel",
				},
			]);
			expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
		} finally {
			finishParent.resolve();
			publishChild.resolve();
			confirmAbort.resolve();
			finishStartup.resolve();
			await root.waitForRlmQuiescence();
		}
	});

	it("PAPI-23 keeps a late-published child live after refusal and confirms only its retry", async () => {
		const parentStarted = cancellationSignal();
		const finishParent = cancellationSignal();
		const startupReady = cancellationSignal();
		const publishChild = cancellationSignal();
		const finishStartup = cancellationSignal();
		const refusalStarted = cancellationSignal();
		const refuseAbort = cancellationSignal();
		const restored = cancellationSignal();
		const childStarted = cancellationSignal();
		const actualAbortFinished = cancellationSignal();
		const confirmAbort = cancellationSignal();
		let child: AgentSession | undefined;
		let abortCalls = 0;
		let retryAbort: Promise<void> | undefined;
		const host: SubagentRuntimeHost = {
			createRlmSubagentRuntime: async (options) => {
				const created = createSession({
					sessionManager: SessionManager.create(tempDir, options.sessionDir),
					rlmSessionDir: options.sessionDir,
					semanticParentSessionId: options.parentSession.sessionId,
					semanticSpawnedByRequestId: options.spawnedByRequestId,
					hangMarker: "late-refused-child",
					finishOnAbort: true,
					onChildCallStarted: childStarted.resolve,
				}).session;
				child = created;
				await created.prompt("committed child work before publication");
				const originalAbort = created.abort.bind(created);
				vi.spyOn(created, "abort").mockImplementation(() => {
					abortCalls++;
					if (abortCalls === 1) {
						return (async () => {
							refusalStarted.resolve();
							await refuseAbort.promise;
							throw new Error("late-published abort refused");
						})();
					}
					retryAbort = (async () => {
						await originalAbort();
						actualAbortFinished.resolve();
						await confirmAbort.promise;
					})();
					return retryAbort;
				});
				startupReady.resolve();
				await publishChild.promise;
				options.onSessionPublished?.(created);
				await finishStartup.promise;
				return { session: created };
			},
			deleteRlmSubagentRuntime: async (_id, session) => session?.disposeAsync(),
		};
		const { session: root } = createSession({
			subagentRuntimeHost: host,
			onCallStarted: parentStarted.resolve,
			responseGate: finishParent.promise,
		});
		let childId: string | undefined;
		let admitted = false;
		const unsubscribe = root.subscribe((event) => {
			if (
				admitted &&
				event.type === "rlm_child_update" &&
				event.child.id === childId &&
				event.child.status === "queued"
			)
				restored.resolve();
		});
		try {
			const parentTurn = root.prompt("original spawning request");
			await parentStarted.promise;
			const spawnRequest = root.semanticEdges.lastTurnRequestId;
			expect(spawnRequest).toBeDefined();
			const handle = await root.runRlmChild("late-refused-child");
			childId = handle.rlm_child_id;
			finishParent.resolve();
			await parentTurn;
			await startupReady.promise;
			if (!child) throw new Error("Missing hosted child");
			const childSessionId = child.sessionId;
			await root.prompt("unrelated newer request");
			expect(root.semanticEdges.lastTurnRequestId).not.toBe(spawnRequest);
			admitted = true;
			expect(root.cancelRlmChildRun(childId)).toBe(true);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
			publishChild.resolve();
			await refusalStarted.promise;
			expect(root.cancelRlmChildRun(childId)).toBe(true);
			expect(abortCalls).toBe(1);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
			refuseAbort.resolve();
			await restored.promise;
			expect(root.getRlmChildRunStatus(childId)).toBe("queued");
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
			expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
			finishStartup.resolve();
			await childStarted.promise;
			expect(root.getRlmChildSession(childId)).toBe(child);
			expect(root.getRlmChildRunStatus(childId)).toBe("running");
			expect(child.semanticEdges.spawnedByRequestId).toBe(spawnRequest);
			expect(root.cancelRlmChildRun(childId)).toBe(true);
			await actualAbortFinished.promise;
			expect(root.cancelRlmChildRun(childId)).toBe(true);
			expect(abortCalls).toBe(2);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
			expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
			if (!retryAbort) throw new Error("Missing actual retry abort promise");
			confirmAbort.resolve();
			await retryAbort;
			await root.waitForRlmQuiescence();
			expect(abortCalls).toBe(2);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([
				{
					type: "child_cancelled",
					session_id: root.sessionId,
					child_session_id: childSessionId,
					request_id: spawnRequest,
					reason: "user_cancel",
				},
			]);
			expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
		} finally {
			unsubscribe();
			finishParent.resolve();
			publishChild.resolve();
			refuseAbort.resolve();
			confirmAbort.resolve();
			finishStartup.resolve();
			if (child?.isStreaming) await child.abort();
			await root.waitForRlmQuiescence();
		}
	});

	it("PAPI-23 starts the original task after pre-dispatch cancellation is refused", async () => {
		const parentStarted = cancellationSignal();
		const finishParent = cancellationSignal();
		const rosterEntered = cancellationSignal();
		const releaseRoster = cancellationSignal();
		const rosterReturned = cancellationSignal();
		const abortEntered = cancellationSignal();
		const refuseAbort = cancellationSignal();
		const restored = cancellationSignal();
		const childStarted = cancellationSignal();
		const releases: string[] = [];
		const actualAbortFinished = cancellationSignal();
		const confirmAbort = cancellationSignal();
		let runningNotified = false;
		let cancellationAdmitted = false;
		let child: AgentSession | undefined;
		let abortCalls = 0;
		let retryAbort: Promise<void> | undefined;
		let restoreAbort = () => {};
		const host: SubagentRuntimeHost = {
			createRlmSubagentRuntime: async (options) => {
				const created = createSession({
					sessionManager: SessionManager.create(tempDir, options.sessionDir),
					rlmSessionDir: options.sessionDir,
					semanticParentSessionId: options.parentSession.sessionId,
					semanticSpawnedByRequestId: options.spawnedByRequestId,
					hangMarker: "pre-dispatch-refusal-task",
					finishOnAbort: true,
					onChildCallStarted: childStarted.resolve,
				}).session;
				child = created;
				const originalAbort = created.abort.bind(created);
				const abort = vi.spyOn(created, "abort").mockImplementation(() => {
					abortCalls++;
					if (abortCalls === 1) {
						return (async () => {
							abortEntered.resolve();
							await refuseAbort.promise;
							throw new Error("pre-dispatch abort refused");
						})();
					}
					retryAbort = (async () => {
						await originalAbort();
						actualAbortFinished.resolve();
						await confirmAbort.promise;
					})();
					return retryAbort;
				});
				restoreAbort = () => abort.mockRestore();
				options.onSessionPublished?.(created);
				return { session: created };
			},
			releaseRlmSubagentRuntime: async (_runtime, _options, status) => {
				releases.push(status);
			},
			deleteRlmSubagentRuntime: async (_id, session) => session?.disposeAsync(),
		};
		const { session: root } = createSession({
			subagentRuntimeHost: host,
			onCallStarted: parentStarted.resolve,
			responseGate: finishParent.promise,
			agentMessageController: {
				assertSessionNameAvailable: () => {},
				listAgents: async () => {
					if (runningNotified) {
						rosterEntered.resolve();
						await releaseRoster.promise;
						rosterReturned.resolve();
					}
					return { agents: [] };
				},
				sendAgentMessage: async () => {
					throw new Error("Unexpected explicit child reply");
				},
			},
		});
		const unsubscribe = root.subscribe((event) => {
			if (event.type !== "rlm_child_update" || event.child.status !== "running") return;
			runningNotified = true;
			if (cancellationAdmitted) restored.resolve();
		});
		try {
			const parentTurn = root.prompt("original spawning request");
			await parentStarted.promise;
			const spawnRequest = root.semanticEdges.lastTurnRequestId;
			expect(spawnRequest).toBeDefined();
			const handle = await root.runRlmChild("pre-dispatch-refusal-task");
			finishParent.resolve();
			await parentTurn;
			await rosterEntered.promise;
			if (!child) throw new Error("Missing child");
			const childSessionId = child.sessionId;
			expect(startedRequestIds(readSemanticEdgeLedger(childLedgerPath(handle.session_dir)))).toEqual([]);
			expect(root.getRlmChildRunStatus(handle.rlm_child_id)).toBe("running");
			cancellationAdmitted = true;
			expect(root.cancelRlmChildRun(handle.rlm_child_id)).toBe(true);
			await abortEntered.promise;
			releaseRoster.resolve();
			await rosterReturned.promise;
			await root.prompt("checkpoint while pre-dispatch abort is pending");
			expect(root.getRlmChildRunStatus(handle.rlm_child_id)).toBe("cancelled");
			expect(startedRequestIds(readSemanticEdgeLedger(childLedgerPath(handle.session_dir)))).toEqual([]);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
			refuseAbort.resolve();
			await restored.promise;
			const settlement = root.collectRlmChildren([handle.rlm_child_id], 10000);
			const outcome = await Promise.race([
				childStarted.promise.then(() => ({ kind: "original task started" })),
				settlement.then((result) => ({ kind: "settled without dispatch", result })),
			]);
			expect(outcome).toEqual({ kind: "original task started" });
			expect(releases).toEqual([]);
			expect(root.getRlmChildSession(handle.rlm_child_id)).toBe(child);
			expect(root.getRlmChildRunStatus(handle.rlm_child_id)).toBe("running");
			expect(startedRequestIds(readSemanticEdgeLedger(childLedgerPath(handle.session_dir)))).toHaveLength(1);
			expect(child.messages).toContainEqual(
				expect.objectContaining({
					role: "custom",
					customType: "agent_message",
					content: "[task from parent]\n\npre-dispatch-refusal-task",
				}),
			);
			expect(
				ledgerFor(root).filter((event) => event.type === "child_cancelled" || event.type === "child_returned"),
			).toEqual([]);
			expect(root.cancelRlmChildRun(handle.rlm_child_id)).toBe(true);
			await actualAbortFinished.promise;
			expect(abortCalls).toBe(2);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
			if (!retryAbort) throw new Error("Missing public retry abort promise");
			confirmAbort.resolve();
			await retryAbort;
			await settlement;
			await root.waitForRlmQuiescence();
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([
				{
					type: "child_cancelled",
					session_id: root.sessionId,
					child_session_id: childSessionId,
					request_id: spawnRequest,
					reason: "user_cancel",
				},
			]);
			expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual([]);
		} finally {
			unsubscribe();
			finishParent.resolve();
			releaseRoster.resolve();
			refuseAbort.resolve();
			confirmAbort.resolve();
			restoreAbort();
			root.abortForUpdateRestart();
			await root.abort();
			await child?.abort();
			await root.waitForRlmQuiescence();
		}
	});

	it("PAPI-23 settles queued cancellation when host startup rejects without publication", async () => {
		const parentStarted = cancellationSignal();
		const finishParent = cancellationSignal();
		const hostEntered = cancellationSignal();
		const rejectStartup = cancellationSignal();
		const host: SubagentRuntimeHost = {
			createRlmSubagentRuntime: async () => {
				hostEntered.resolve();
				await rejectStartup.promise;
				throw new Error("host startup refused before publication");
			},
			deleteRlmSubagentRuntime: async (_id, session) => session?.disposeAsync(),
		};
		const { session: root } = createSession({
			subagentRuntimeHost: host,
			onCallStarted: parentStarted.resolve,
			responseGate: finishParent.promise,
		});
		try {
			const parentTurn = root.prompt("startup failure spawning request");
			await parentStarted.promise;
			const handle = await root.runRlmChild("unpublished child task");
			finishParent.resolve();
			await parentTurn;
			await hostEntered.promise;
			expect(root.getRlmChildRunStatus(handle.rlm_child_id)).toBe("queued");
			expect(root.cancelRlmChildRun(handle.rlm_child_id)).toBe(true);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
			rejectStartup.resolve();
			await root.waitForRlmQuiescence();
			expect(root.getRlmChildSession(handle.rlm_child_id)).toBeUndefined();
			expect(root.getRlmChildRunStatus(handle.rlm_child_id)).not.toBe("queued");
			expect(
				ledgerFor(root).filter((event) => event.type === "child_cancelled" || event.type === "child_returned"),
			).toEqual([]);
		} finally {
			finishParent.resolve();
			rejectStartup.resolve();
			await root.waitForRlmQuiescence();
		}
	});

	it.each(["active", "settled"])(
		"PAPI-23 confirms explicit cancellation in the actual parent ledger through a %s ancestor",
		async (state) => {
			const ancestorStarted = cancellationSignal();
			const descendantStarted = cancellationSignal();
			const descendantAbortFinished = cancellationSignal();
			const confirmDescendantAbort = cancellationSignal();
			const starts = state === "active" ? [ancestorStarted, descendantStarted] : [descendantStarted];
			const { session: root } = createSession({
				hangMarker: "cascade-work",
				finishOnAbort: true,
				onChildCallStarted: () => {
					const next = starts.shift();
					if (!next) throw new Error("Unexpected child stream");
					next.resolve();
				},
			});
			let cleanupChild: AgentSession | undefined;
			let restoreAbort = () => {};
			try {
				await root.prompt("original ancestor request");
				const ancestorRequest = root.semanticEdges.lastTurnRequestId;
				const ancestorHandle = await spawnDuringRun(root, () =>
					root.runRlmChild(state === "active" ? "cascade-work ancestor" : "retained ancestor"),
				);
				if (state === "active") await ancestorStarted.promise;
				else await root.waitForRlmQuiescence();
				const ancestor = root.getRlmChildSession(ancestorHandle.rlm_child_id);
				if (!ancestor) throw new Error("Missing ancestor");
				const ancestorReturn = ledgerFor(root).filter((event) => event.type === "child_returned");
				if (state === "settled")
					expect(ancestorReturn).toEqual([
						{
							type: "child_returned",
							session_id: root.sessionId,
							child_session_id: ancestor.sessionId,
							request_id: ancestor.semanticEdges.lastCommittedRequestId,
						},
					]);
				const descendantRequest = ancestor.semanticEdges.lastTurnRequestId;
				const descendantHandle = await spawnDuringRun(ancestor, () =>
					ancestor.runRlmChild("cascade-work descendant"),
				);
				await descendantStarted.promise;
				const descendant = ancestor.getRlmChildSession(descendantHandle.rlm_child_id);
				if (!descendant) throw new Error("Missing descendant");
				const ancestorId = ancestor.sessionId;
				const descendantId = descendant.sessionId;
				const originalAbort = descendant.abort.bind(descendant);
				cleanupChild = descendant;
				const abort = vi.spyOn(descendant, "abort").mockImplementation(async () => {
					await originalAbort();
					descendantAbortFinished.resolve();
					await confirmDescendantAbort.promise;
				});
				restoreAbort = () => abort.mockRestore();
				await root.prompt("unrelated newer root request");
				expect(root.semanticEdges.lastTurnRequestId).not.toBe(ancestorRequest);
				if (state === "settled") {
					await ancestor.prompt("unrelated newer ancestor request");
					expect(ancestor.semanticEdges.lastTurnRequestId).not.toBe(descendantRequest);
				}
				expect(root.cancelRlmChildRun(ancestorHandle.rlm_child_id)).toBe(true);
				await descendantAbortFinished.promise;
				if (state === "active") {
					await ancestor.waitForHeadlessIdle();
				}
				expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
				expect(
					readSemanticEdgeLedger(childLedgerPath(ancestorHandle.session_dir)).filter(
						(event) => event.type === "child_cancelled",
					),
				).toEqual([]);
				confirmDescendantAbort.resolve();
				await root.waitForRlmQuiescence();
				const ancestorEvents = readSemanticEdgeLedger(childLedgerPath(ancestorHandle.session_dir));
				expect(ancestorEvents.filter((event) => event.type === "child_cancelled")).toEqual([
					{
						type: "child_cancelled",
						session_id: ancestorId,
						child_session_id: descendantId,
						request_id: descendantRequest,
						reason: "user_cancel",
					},
				]);
				expect(ancestorEvents.filter((event) => event.type === "child_returned")).toEqual([]);
				expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual(
					state === "active"
						? [
								{
									type: "child_cancelled",
									session_id: root.sessionId,
									child_session_id: ancestorId,
									request_id: ancestorRequest,
									reason: "user_cancel",
								},
							]
						: [],
				);
				expect(ledgerFor(root).filter((event) => event.type === "child_returned")).toEqual(ancestorReturn);
			} finally {
				confirmDescendantAbort.resolve();
				restoreAbort();
				await cleanupChild?.abort();
				await root.abort();
				await root.waitForRlmQuiescence();
			}
		},
	);

	it("PAPI-23 restores a refused descendant cancellation and confirms only its successful retry", async () => {
		const started = cancellationSignal();
		const attemptStarted = cancellationSignal();
		const refuseAttempt = cancellationSignal();
		const restored = cancellationSignal();
		const abortStarted = cancellationSignal();
		const finishAbort = cancellationSignal();
		const { session: root } = createSession({
			hangMarker: "retry-descendant",
			finishOnAbort: true,
			onChildCallStarted: started.resolve,
		});
		let unsubscribe = () => {};
		let restoreAbort = () => {};
		let descendant: AgentSession | undefined;
		try {
			await root.prompt("ancestor request");
			const ancestorHandle = await spawnDuringRun(root, () => root.runRlmChild("retained ancestor"));
			await root.waitForRlmQuiescence();
			const ancestor = root.getRlmChildSession(ancestorHandle.rlm_child_id);
			if (!ancestor) throw new Error("Missing ancestor");
			const spawnRequest = ancestor.semanticEdges.lastTurnRequestId;
			const handle = await spawnDuringRun(ancestor, () => ancestor.runRlmChild("retry-descendant"));
			await started.promise;
			descendant = ancestor.getRlmChildSession(handle.rlm_child_id);
			if (!descendant) throw new Error("Missing descendant");
			const descendantId = descendant.sessionId;
			const originalAbort = descendant.abort.bind(descendant);
			const abort = vi
				.spyOn(descendant, "abort")
				.mockImplementationOnce(async () => {
					attemptStarted.resolve();
					await refuseAttempt.promise;
					throw new Error("descendant abort refused");
				})
				.mockImplementation(async () => {
					await originalAbort();
					abortStarted.resolve();
					await finishAbort.promise;
				});
			restoreAbort = () => abort.mockRestore();
			let admitted = false;
			unsubscribe = ancestor.subscribe((event) => {
				if (
					admitted &&
					event.type === "rlm_child_update" &&
					event.child.id === handle.rlm_child_id &&
					event.child.status === "running"
				)
					restored.resolve();
			});
			await ancestor.prompt("unrelated newer ancestor request");
			expect(ancestor.semanticEdges.lastTurnRequestId).not.toBe(spawnRequest);
			admitted = true;
			expect(root.cancelRlmChildRun(ancestorHandle.rlm_child_id)).toBe(true);
			await attemptStarted.promise;
			expect(
				readSemanticEdgeLedger(childLedgerPath(ancestorHandle.session_dir)).filter(
					(event) => event.type === "child_cancelled",
				),
			).toEqual([]);
			refuseAttempt.resolve();
			await restored.promise;
			expect(ancestor.getRlmChildRunStatus(handle.rlm_child_id)).toBe("running");
			expect(
				readSemanticEdgeLedger(childLedgerPath(ancestorHandle.session_dir)).filter(
					(event) => event.type === "child_cancelled" || event.type === "child_returned",
				),
			).toEqual([]);
			expect(root.cancelRlmChildRun(ancestorHandle.rlm_child_id)).toBe(true);
			await abortStarted.promise;
			expect(
				readSemanticEdgeLedger(childLedgerPath(ancestorHandle.session_dir)).filter(
					(event) => event.type === "child_cancelled",
				),
			).toEqual([]);
			finishAbort.resolve();
			await root.waitForRlmQuiescence();
			const events = readSemanticEdgeLedger(childLedgerPath(ancestorHandle.session_dir));
			expect(events.filter((event) => event.type === "child_cancelled")).toEqual([
				{
					type: "child_cancelled",
					session_id: ancestor.sessionId,
					child_session_id: descendantId,
					request_id: spawnRequest,
					reason: "user_cancel",
				},
			]);
			expect(events.filter((event) => event.type === "child_returned")).toEqual([]);
			expect(ledgerFor(root).filter((event) => event.type === "child_cancelled")).toEqual([]);
		} finally {
			unsubscribe();
			refuseAttempt.resolve();
			finishAbort.resolve();
			restoreAbort();
			await descendant?.abort();
			await root.waitForRlmQuiescence();
		}
	});

	async function createCompactionSession(summaryUsage?: Usage) {
		const extensionsResult = await createTestExtensionsResult(
			[
				(pi) => {
					pi.on("session_before_compact", async (event) => {
						if (event.customInstructions === "cancel-me") {
							return { cancel: true };
						}
						return {
							compaction: {
								summary: "summarized",
								firstKeptEntryId: event.preparation.firstKeptEntryId,
								tokensBefore: event.preparation.tokensBefore,
								details: {},
								usage: summaryUsage,
							},
						};
					});
				},
			],
			tempDir,
		);

		const authStorage = AuthStorage.create(join(tempDir, "auth.json"));
		authStorage.setRuntimeApiKey("anthropic", "test-key");
		const sessionManager = SessionManager.create(tempDir, join(tempDir, "sessions"));
		const agent = new Agent({
			convertToLlm,
			getApiKey: () => "test-key",
			initialState: { model, systemPrompt: "", tools: [], thinkingLevel: "off" },
			streamFn: () => {
				const stream = createAssistantMessageEventStream();
				queueMicrotask(() => {
					stream.push({ type: "done", reason: "stop", message: assistantMessage("answer") });
				});
				return stream;
			},
		});
		const session = new AgentSession({
			agent,
			sessionManager,
			settingsManager: SettingsManager.inMemory({ compaction: { keepRecentTokens: 1 } }),
			cwd: tempDir,
			modelRegistry: ModelRegistry.create(authStorage, join(tempDir, "models.json")),
			resourceLoader: createTestResourceLoader({ extensionsResult }),
		});
		sessions.push(session);
		return { session, sessionManager };
	}

	it("records extension compactions without a summary request or compaction edge", async () => {
		const { session } = await createCompactionSession();

		await session.prompt("one");
		await session.prompt("two");

		await expect(session.compact("cancel-me")).rejects.toThrow("Compaction cancelled");
		let events = ledgerFor(session);
		expect(events.filter((event) => event.type === "compaction_begun")).toHaveLength(1);
		expect(events.at(-1)).toMatchObject({ type: "compaction_finished", status: "cancelled" });

		await session.compact();
		events = ledgerFor(session);
		expect(events.filter((event) => event.type === "compaction_finished").at(-1)).toMatchObject({
			status: "completed",
		});
		// Extension-supplied summaries make no wire request.
		expect(startedRequestIds(events)).toHaveLength(2);

		// The chain continues across the compaction; there is no compaction edge without a summary request.
		await session.prompt("three");
		const requestIds = startedRequestIds(ledgerFor(session));
		const edges = deriveSemanticEdges([ledgerFor(session)]).edges;
		expect(edges).toEqual([
			{ source_request_id: requestIds[0], target_request_id: requestIds[1], type: "continuation" },
			{ source_request_id: requestIds[1], target_request_id: requestIds[2], type: "continuation" },
		]);
	});

	it("PAPI-84 reports extension-supplied compaction usage once without double billing", async () => {
		const summaryUsage = usage();
		const { session, sessionManager } = await createCompactionSession(summaryUsage);
		await session.prompt("one");
		await session.prompt("two");

		const sessionFile = sessionManager.getSessionFile();
		if (!sessionFile) throw new Error("Missing persisted session");
		const expectedUsage = readContextOwnUsage(sessionFile);
		if (!expectedUsage) throw new Error("Missing baseline session spend");
		addAssistantUsage(expectedUsage, summaryUsage);

		const received: Usage[] = [];
		const unsubscribe = session.subscribeModelUsage((usage) => received.push(usage));
		try {
			await session.compact();
		} finally {
			unsubscribe();
		}

		expect(readContextOwnUsage(sessionFile)).toEqual(expectedUsage);
		expect(received).toEqual([summaryUsage]);
	});

	it("commits the completed-compaction ledger event before the transcript entry", async () => {
		const { session, sessionManager } = await createCompactionSession();
		await session.prompt("one");
		await session.prompt("two");

		const original = sessionManager.appendCompaction.bind(sessionManager);
		let finishedAtCommit: SemanticEdgeLedgerEvent[] = [];
		vi.spyOn(sessionManager, "appendCompaction").mockImplementation(((
			...args: Parameters<SessionManager["appendCompaction"]>
		) => {
			finishedAtCommit = ledgerFor(session).filter((event) => event.type === "compaction_finished");
			return original(...args);
		}) as SessionManager["appendCompaction"]);

		await session.compact();

		expect(finishedAtCommit).toEqual([expect.objectContaining({ status: "completed" })]);
	});

	it("does not double-finish the compaction when the transcript commit fails", async () => {
		const { session, sessionManager } = await createCompactionSession();
		await session.prompt("one");
		await session.prompt("two");

		vi.spyOn(sessionManager, "appendCompaction").mockImplementationOnce(() => {
			throw new Error("append failed");
		});

		await expect(session.compact()).rejects.toThrow("append failed");

		const finished = ledgerFor(session).filter((event) => event.type === "compaction_finished");
		expect(finished).toEqual([expect.objectContaining({ status: "completed" })]);
	});

	it("keeps prompting and settling children when the session ledger becomes unwritable", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		try {
			const { session: root, capturedHeaders } = createSession();
			await root.prompt("first");
			expect(capturedHeaders[0]?.[MODEL_REQUEST_ID_HEADER]).toBeDefined();

			const artifactDir = root.sessionManager.getSessionArtifactDir();
			if (!artifactDir) throw new Error("Missing session artifact dir");
			const ledgerPath = join(artifactDir, SEMANTIC_EDGES_LEDGER_FILENAME);
			rmSync(ledgerPath);
			mkdirSync(ledgerPath);

			// Prompts keep working, without request IDs on the wire.
			await root.prompt("second");
			expect(capturedHeaders[1]?.[MODEL_REQUEST_ID_HEADER]).toBeUndefined();
			expect(warn).toHaveBeenCalledOnce();

			// Child runs still settle normally; the parent's return claim is a no-op.
			await root.runRlmChild("child task");
			await waitForAsync(async () => (await root.listRlmSubagents()).subagents[0]?.status === "completed");
			expect(warn).toHaveBeenCalledOnce();
		} finally {
			warn.mockRestore();
		}
	});

	it("still compacts when the session ledger becomes unwritable", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		try {
			const { session, sessionManager } = await createCompactionSession();
			await session.prompt("one");
			await session.prompt("two");

			const artifactDir = sessionManager.getSessionArtifactDir();
			if (!artifactDir) throw new Error("Missing session artifact dir");
			const ledgerPath = join(artifactDir, SEMANTIC_EDGES_LEDGER_FILENAME);
			rmSync(ledgerPath);
			mkdirSync(ledgerPath);

			const result = await session.compact();
			expect(result.summary).toBe("summarized");
			expect(sessionManager.getEntries().some((entry) => entry.type === "compaction")).toBe(true);
			expect(warn).toHaveBeenCalledOnce();
		} finally {
			warn.mockRestore();
		}
	});

	it("propagates the original error when the completed-compaction ledger write fails", async () => {
		const { session } = await createCompactionSession();
		await session.prompt("one");
		await session.prompt("two");

		const finishCompaction = vi.spyOn(session.semanticEdges, "finishCompaction").mockImplementation(() => {
			throw new Error("ledger write failed");
		});

		await expect(session.compact()).rejects.toThrow("ledger write failed");

		// The consumed ID is never finished a second time, so nothing masks the I/O error.
		expect(finishCompaction).toHaveBeenCalledOnce();
		expect(finishCompaction).toHaveBeenCalledWith(expect.any(String), "completed");
		expect(ledgerFor(session).filter((event) => event.type === "compaction_finished")).toEqual([]);
	});

	it("fails the summary requests when compaction is aborted mid-summary", async () => {
		const harness = await createHarness({
			persistSession: true,
			settings: { compaction: { keepRecentTokens: 1 } },
		});
		harnesses.push(harness);
		const ledgerPath = join(harness.sessionManager.getSessionArtifactDir() ?? "", SEMANTIC_EDGES_LEDGER_FILENAME);

		harness.setResponses([fauxAssistantMessage("one"), fauxAssistantMessage("two")]);
		await harness.session.prompt("one");
		await harness.session.prompt("two");
		const preCompactionIds = startedRequestIds(readSemanticEdgeLedger(ledgerPath));

		const abortingStep = () => {
			harness.session.abortCompaction();
			return fauxAssistantMessage("partial summary");
		};
		harness.setResponses([abortingStep, abortingStep]);
		await expect(harness.session.compact()).rejects.toThrow("Compaction cancelled");

		// Aborted summaries may be partial: they must never commit into the chain.
		const events = readSemanticEdgeLedger(ledgerPath);
		const summaryIds = startedRequestIds(events).filter((requestId) => !preCompactionIds.includes(requestId));
		expect(summaryIds.length).toBeGreaterThanOrEqual(1);
		const finished = events
			.filter((event) => event.type === "request_finished")
			.map((event) => (event.type === "request_finished" ? event.request_id : ""));
		for (const summaryId of summaryIds) {
			expect(finished).not.toContain(summaryId);
		}
		expect(events.filter((event) => event.type === "compaction_finished").at(-1)).toMatchObject({
			status: "cancelled",
		});

		// The next turn continues from the PRE-compaction request.
		harness.setResponses([fauxAssistantMessage("after")]);
		await harness.session.prompt("after");
		const finalEvents = readSemanticEdgeLedger(ledgerPath);
		const afterId = startedRequestIds(finalEvents).at(-1);
		const inboundEdges = deriveSemanticEdges([finalEvents]).edges.filter(
			(edge) => edge.target_request_id === afterId,
		);
		expect(inboundEdges).toEqual([
			{ source_request_id: preCompactionIds.at(-1), target_request_id: afterId, type: "continuation" },
		]);
	});

	it("commits no summary slice when a racing split-turn sibling fails", async () => {
		const harness = await createHarness({
			persistSession: true,
			settings: { compaction: { keepRecentTokens: 1 } },
		});
		harnesses.push(harness);
		const ledgerPath = join(harness.sessionManager.getSessionArtifactDir() ?? "", SEMANTIC_EDGES_LEDGER_FILENAME);

		harness.setResponses([fauxAssistantMessage("one"), fauxAssistantMessage("two")]);
		await harness.session.prompt("one");
		await harness.session.prompt("two");
		const preCompactionIds = startedRequestIds(readSemanticEdgeLedger(ledgerPath));

		// One slice succeeds on the wire well before its sibling rejects the whole compaction.
		const successStep = () => fauxAssistantMessage("the summary");
		const failingStep = async () => {
			await sleep(25);
			return fauxAssistantMessage("nope", { stopReason: "error", errorMessage: "summary slice failed" });
		};
		harness.setResponses([successStep, failingStep]);
		await expect(harness.session.compact()).rejects.toThrow(/failed/);

		// A failed compaction leaves NO committed summary request for edges to attach to.
		const events = readSemanticEdgeLedger(ledgerPath);
		const summaryIds = startedRequestIds(events).filter((requestId) => !preCompactionIds.includes(requestId));
		expect(summaryIds).toHaveLength(2);
		const finished = events
			.filter((event) => event.type === "request_finished")
			.map((event) => (event.type === "request_finished" ? event.request_id : ""));
		for (const summaryId of summaryIds) {
			expect(finished).not.toContain(summaryId);
		}
		expect(events.filter((event) => event.type === "compaction_finished").at(-1)).toMatchObject({
			status: "failed",
		});

		// The next turn continues from the pre-compaction request, not the phantom slice.
		harness.setResponses([fauxAssistantMessage("after")]);
		await harness.session.prompt("after");
		const finalEvents = readSemanticEdgeLedger(ledgerPath);
		const afterId = startedRequestIds(finalEvents).at(-1);
		expect(deriveSemanticEdges([finalEvents]).edges.filter((edge) => edge.target_request_id === afterId)).toEqual([
			{ source_request_id: preCompactionIds.at(-1), target_request_id: afterId, type: "continuation" },
		]);
	});

	it("PAPI-84 retains one bill when a split compaction fails after a billed slice", async () => {
		const harness = await createHarness({
			persistSession: true,
			settings: { compaction: { keepRecentTokens: 1 } },
		});
		harnesses.push(harness);
		harness.setResponses([fauxAssistantMessage("one"), fauxAssistantMessage("two")]);
		await harness.session.prompt("one");
		await harness.session.prompt("two");

		const sessionFile = harness.sessionManager.getSessionFile();
		if (!sessionFile) throw new Error("Missing persisted owner session");
		const expectedUsage = readContextOwnUsage(sessionFile);
		if (!expectedUsage) throw new Error("Missing baseline owner spend");
		const sliceUsage = usage();
		addAssistantUsage(expectedUsage, sliceUsage);

		const provider = getApiProvider(harness.faux.api);
		if (!provider) throw new Error("Missing faux provider");
		// Supply terminal events directly so the faux provider cannot replace fixed usage with estimates.
		const success = createAssistantMessageEventStream();
		const failure = createAssistantMessageEventStream();
		const summary = { ...fauxAssistantMessage("billed summary slice"), usage: sliceUsage };
		const rejection: AssistantMessage = {
			...fauxAssistantMessage([], { stopReason: "error", errorMessage: "summary slice permanently rejected" }),
			usage: emptyUsage(),
			diagnostics: [
				{ type: "provider_stream_failure", timestamp: 0, details: { kind: "invalid_request", status: 400 } },
			],
		};
		const summaryCalls = vi
			.spyOn(provider, "streamSimple")
			.mockImplementation(() => {
				throw new Error("Unexpected summary call");
			})
			.mockImplementationOnce(() => {
				success.push({ type: "done", reason: "stop", message: summary });
				return success;
			})
			.mockImplementationOnce(() => {
				void success.result().then(() => failure.push({ type: "error", reason: "error", error: rejection }));
				return failure;
			});
		try {
			await expect(harness.session.compact()).rejects.toThrow("summary slice permanently rejected");
			expect(summaryCalls).toHaveBeenCalledTimes(2);
		} finally {
			summaryCalls.mockRestore();
		}

		const reopened = SessionManager.open(sessionFile);
		expect(reopened.getEntries().some((entry) => entry.type === "compaction")).toBe(false);
		expect(readContextOwnUsage(sessionFile)).toEqual(expectedUsage);
	});

	it("settles a slice that resolves after a sibling already failed the compaction", async () => {
		const harness = await createHarness({
			persistSession: true,
			settings: { compaction: { keepRecentTokens: 1 } },
		});
		harnesses.push(harness);
		const ledgerPath = join(harness.sessionManager.getSessionArtifactDir() ?? "", SEMANTIC_EDGES_LEDGER_FILENAME);

		harness.setResponses([fauxAssistantMessage("one"), fauxAssistantMessage("two")]);
		await harness.session.prompt("one");
		await harness.session.prompt("two");
		const preCompactionIds = startedRequestIds(readSemanticEdgeLedger(ledgerPath));

		// The first slice rejects immediately; its sibling resolves only after the
		// compaction has already settled as failed and drained the slice list.
		const failingStep = () => fauxAssistantMessage("nope", { stopReason: "error", errorMessage: "slice failed" });
		const lateSuccessStep = async () => {
			await sleep(25);
			return fauxAssistantMessage("late summary");
		};
		harness.setResponses([failingStep, lateSuccessStep]);
		await expect(harness.session.compact()).rejects.toThrow(/failed/);

		// Every summary slice settles; a late success must not stay in-flight forever.
		await waitForAsync(async () => {
			const events = readSemanticEdgeLedger(ledgerPath);
			const summaryIds = startedRequestIds(events).filter((requestId) => !preCompactionIds.includes(requestId));
			const terminal = new Set(
				events
					.filter((event) => event.type === "request_failed" || event.type === "request_finished")
					.map((event) =>
						event.type === "request_failed" || event.type === "request_finished" ? event.request_id : "",
					),
			);
			return summaryIds.length === 2 && summaryIds.every((requestId) => terminal.has(requestId));
		});
		const events = readSemanticEdgeLedger(ledgerPath);
		const summaryIds = startedRequestIds(events).filter((requestId) => !preCompactionIds.includes(requestId));
		const finished = events
			.filter((event) => event.type === "request_finished")
			.map((event) => (event.type === "request_finished" ? event.request_id : ""));
		for (const requestId of summaryIds) {
			expect(finished).not.toContain(requestId);
		}
	});

	it("mints a distinct request identity for each split-turn summary call", async () => {
		const harness = await createHarness({
			persistSession: true,
			settings: { compaction: { keepRecentTokens: 1 } },
		});
		harnesses.push(harness);
		const fauxModel = harness.getModel();
		harness.session.modelRegistry.registerProvider(fauxModel.provider, {
			baseUrl: fauxModel.baseUrl,
			apiKey: "faux-key",
			api: harness.faux.api,
			headers: { "x-semantic-sentinel": "keep-me" },
			models: harness.faux.models.map((registeredModel) => ({
				id: registeredModel.id,
				name: registeredModel.name,
				api: registeredModel.api,
				reasoning: registeredModel.reasoning,
				input: registeredModel.input,
				cost: registeredModel.cost,
				contextWindow: registeredModel.contextWindow,
				maxTokens: registeredModel.maxTokens,
				baseUrl: registeredModel.baseUrl,
			})),
		});
		const ledgerPath = join(harness.sessionManager.getSessionArtifactDir() ?? "", SEMANTIC_EDGES_LEDGER_FILENAME);

		harness.setResponses([fauxAssistantMessage("one"), fauxAssistantMessage("two")]);
		await harness.session.prompt("one");
		await harness.session.prompt("two");

		const captured: Array<Record<string, string> | undefined> = [];
		const ledgerAtCall: SemanticEdgeLedgerEvent[][] = [];
		const summaryStep = (_context: unknown, streamOptions: { headers?: Record<string, string> } | undefined) => {
			captured.push(streamOptions?.headers);
			ledgerAtCall.push(readSemanticEdgeLedger(ledgerPath));
			return fauxAssistantMessage("the summary");
		};
		// A split-turn compaction makes two summary calls with DIFFERENT bodies:
		// one shared Idempotency-Key would be rejected (or replayed) downstream.
		harness.setResponses([summaryStep, summaryStep]);
		await harness.session.compact();

		expect(captured).toHaveLength(2);
		const wireIds = captured.map((headers) => headers?.[MODEL_REQUEST_ID_HEADER]);
		expect(wireIds[0]).toMatch(/^[0-9a-f]{32}$/);
		expect(wireIds[1]).toMatch(/^[0-9a-f]{32}$/);
		expect(wireIds[0]).not.toBe(wireIds[1]);
		for (const [index, headers] of captured.entries()) {
			expect(headers?.["x-semantic-sentinel"]).toBe("keep-me");
			expect(headers?.[IDEMPOTENCY_KEY_HEADER]).toBe(wireIds[index]);
			// Each request event was durable before its own provider call went out.
			expect(ledgerAtCall[index]).toContainEqual(
				expect.objectContaining({ type: "request_started", request_id: wireIds[index] }),
			);
		}

		// Exactly one compaction edge, sourced at the last-committed summary slice.
		harness.setResponses([fauxAssistantMessage("after")]);
		await harness.session.prompt("after");
		const events = readSemanticEdgeLedger(ledgerPath);
		const committedSlices = events
			.filter((event) => event.type === "request_finished")
			.map((event) => (event.type === "request_finished" ? event.request_id : ""))
			.filter((requestId) => wireIds.includes(requestId));
		expect(committedSlices).toHaveLength(2);
		const edges = deriveSemanticEdges([events]).edges;
		const afterId = startedRequestIds(events).at(-1);
		const compactionEdges = edges.filter((edge) => edge.type === "compaction");
		expect(compactionEdges).toEqual([
			{ source_request_id: committedSlices[1], target_request_id: afterId, type: "compaction" },
		]);
		// The continuation from that slice is suppressed in favor of the compaction edge.
		expect(edges.filter((edge) => edge.target_request_id === afterId)).toHaveLength(1);
	});
});
