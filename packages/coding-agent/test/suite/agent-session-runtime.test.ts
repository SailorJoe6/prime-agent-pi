import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
	type FauxResponseFactory,
	fauxAssistantMessage,
	fauxToolCall,
	registerFauxProvider,
} from "@earendil-works/pi-ai";
import { registerOAuthProvider, unregisterOAuthProvider } from "@earendil-works/pi-ai/oauth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR } from "../../src/config.js";
import type { AgentSession } from "../../src/core/agent-session.js";
import type { AgentSessionRuntimeConfig } from "../../src/core/agent-session-config.js";
import {
	AgentSessionRuntime,
	type AgentSessionServices,
	type CreateAgentSessionRuntimeFactory,
	createAgentSessionFromServices,
	createAgentSessionRuntime,
	createAgentSessionServices,
} from "../../src/core/agent-session-runtime.js";
import { AuthStorage, type OAuthCredential } from "../../src/core/auth-storage.js";
import type { ReplacedSessionContext } from "../../src/core/extensions/index.js";
import { createDeferred, ReplKernelManager } from "../../src/core/kernel/index.js";
import { ModelRegistry } from "../../src/core/model-registry.js";
import type { SubagentRuntimeHost } from "../../src/core/rlm-runtime.js";
import { createAgentSession } from "../../src/core/sdk.js";
import {
	deriveSemanticEdges,
	readSemanticEdgeLedger,
	SEMANTIC_EDGES_LEDGER_FILENAME,
} from "../../src/core/semantic-edges.js";
import { SESSION_LEASE_OWNER_ID_ENV, SESSION_LEASES_ENABLED_ENV } from "../../src/core/session-lease.js";
import { SessionManager } from "../../src/core/session-manager.js";
import { SettingsManager } from "../../src/core/settings-manager.js";
import { IpythonKernelProvisioner } from "../../src/core/tools/ipython.js";
import type {
	ExtensionAPI,
	ExtensionFactory,
	SessionBeforeForkEvent,
	SessionBeforeSwitchEvent,
	SessionShutdownEvent,
	SessionStartEvent,
} from "../../src/index.js";
import { createDefaultRuntimeFactory } from "../../src/main.js";
import { persistentShellTestPython } from "../fixtures/persistent-shell-runtime.js";
import { assistantMsg, createTestResourceLoader, userMsg } from "../utilities.js";
import { conversationMessages, createHarness, getMessageText, type Harness } from "./harness.js";

type RecordedSessionEvent =
	| SessionBeforeSwitchEvent
	| SessionBeforeForkEvent
	| SessionShutdownEvent
	| SessionStartEvent;

type RuntimeSubagentMapAccess = {
	subagentRuntimes: Map<string, AgentSessionRuntime>;
};

function forkInputDeferred(): { promise: Promise<void>; resolve(): void } {
	let resolve = () => {};
	const promise = new Promise<void>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

let testHome: string;

beforeEach(() => {
	testHome = mkdtempSync(join(tmpdir(), "pi-runtime-home-"));
	vi.stubEnv("HOME", testHome);
	vi.stubEnv(ENV_AGENT_DIR, join(testHome, "agent"));
	vi.stubEnv("RLM_DEPTH", "0");
});

afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(testHome, { recursive: true, force: true });
});

describe("AgentSessionRuntime characterization", () => {
	const cleanups: Array<() => Promise<void> | void> = [];

	afterEach(async () => {
		while (cleanups.length > 0) {
			await cleanups.pop()?.();
		}
		vi.unstubAllEnvs();
	});

	async function createRuntimeForTest(
		extensionFactory: ExtensionFactory,
		options?: {
			cwd?: string;
			bootstrapModel?: boolean;
			bootstrapThinkingLevel?: boolean;
			inMemory?: boolean;
			sessionConfig?: AgentSessionRuntimeConfig;
			sessionManager?: SessionManager;
			sessionOptions?: Parameters<CreateAgentSessionRuntimeFactory>[0]["sessionOptions"];
			onCreateRuntime?: (options: Parameters<CreateAgentSessionRuntimeFactory>[0]) => void;
		},
	) {
		const tempDir =
			options?.cwd ?? join(tmpdir(), `pi-runtime-suite-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		mkdirSync(tempDir, { recursive: true });

		const faux = registerFauxProvider({
			models: [
				{ id: "faux-1", reasoning: true },
				{ id: "faux-2", reasoning: false },
			],
		});
		faux.setResponses([fauxAssistantMessage("one"), fauxAssistantMessage("two"), fauxAssistantMessage("three")]);

		const authStorage = AuthStorage.inMemory();
		authStorage.setRuntimeApiKey(faux.getModel().provider, "faux-key");

		const serviceOptions = {
			agentDir: tempDir,
			authStorage,
			model: options?.bootstrapModel === false ? undefined : faux.getModel(),
			thinkingLevel: options?.bootstrapThinkingLevel === false ? undefined : undefined,
			resourceLoaderOptions: {
				extensionFactories: [
					(pi: ExtensionAPI) => {
						pi.registerProvider(faux.getModel().provider, {
							baseUrl: faux.getModel().baseUrl,
							apiKey: "faux-key",
							api: faux.api,
							models: faux.models.map((registeredModel) => ({
								id: registeredModel.id,
								name: registeredModel.name,
								api: registeredModel.api,
								reasoning: registeredModel.reasoning,
								input: registeredModel.input,
								cost: registeredModel.cost,
								contextWindow: registeredModel.contextWindow,
								maxTokens: registeredModel.maxTokens,
							})),
						});
						extensionFactory(pi);
					},
				],
				noSkills: true,
				noPromptTemplates: true,
				noThemes: true,
			},
		};
		const createRuntime: CreateAgentSessionRuntimeFactory = async (runtimeOptions) => {
			options?.onCreateRuntime?.(runtimeOptions);
			const { cwd, sessionManager, sessionStartEvent } = runtimeOptions;
			const services = await createAgentSessionServices({
				...serviceOptions,
				cwd,
			});
			return {
				...(await createAgentSessionFromServices({
					services,
					sessionManager,
					sessionStartEvent,
					model: serviceOptions.model,
					thinkingLevel: serviceOptions.thinkingLevel,
					...runtimeOptions.sessionOptions,
				})),
				services,
				diagnostics: services.diagnostics,
			};
		};
		const runtime = await createAgentSessionRuntime(createRuntime, {
			cwd: tempDir,
			agentDir: tempDir,
			sessionManager:
				options?.sessionManager ??
				(options?.inMemory
					? SessionManager.inMemory(tempDir)
					: SessionManager.create(tempDir, join(tempDir, "sessions"))),
			sessionConfig: options?.sessionConfig,
			sessionOptions: options?.sessionOptions,
		});
		await runtime.session.bindExtensions({});

		cleanups.push(async () => {
			await runtime.dispose();
			faux.unregister();
			if (existsSync(tempDir)) {
				rmSync(tempDir, { recursive: true, force: true });
			}
		});

		return { runtime, faux, tempDir };
	}

	function createRuntimeWithFakeSession(options?: { onShutdown?: () => void }) {
		const disposeSession = vi.fn();
		const session = {
			extensionRunner: {
				hasHandlers: (event: string) => event === "session_shutdown" && options?.onShutdown !== undefined,
				emit: async () => {
					options?.onShutdown?.();
				},
			},
			setSubagentRuntimeHost: vi.fn(),
			dispose: disposeSession,
			disposeAsync: disposeSession,
		} as unknown as AgentSession;
		const services = { cwd: "/tmp", agentDir: "/tmp" } as unknown as AgentSessionServices;
		const createRuntime: CreateAgentSessionRuntimeFactory = async () => {
			throw new Error("unexpected runtime creation");
		};
		const runtime = new AgentSessionRuntime(session, services, createRuntime);
		return { runtime, disposeSession };
	}

	it("passes session config to replacement runtimes", async () => {
		const calls: Array<Parameters<CreateAgentSessionRuntimeFactory>[0]> = [];
		const sessionConfig: AgentSessionRuntimeConfig = {
			cwd: "/tmp/session-config-cwd",
			model: "faux-2",
			tools: ["bash"],
		};
		const { runtime } = await createRuntimeForTest(() => {}, {
			sessionConfig,
			onCreateRuntime: (call) => calls.push(call),
		});

		expect(calls).toHaveLength(1);
		expect(calls[0]?.sessionConfig).toBe(sessionConfig);

		await runtime.newSession();

		expect(calls).toHaveLength(2);
		expect(calls[1]?.sessionConfig).toBe(sessionConfig);
	});

	it("copies depth across new-session parent reference edges", async () => {
		const { runtime } = await createRuntimeForTest(() => {});
		const parentSession = runtime.session.sessionFile;
		if (!parentSession) throw new Error("Missing parent session file");

		await runtime.newSession({ parentSession });

		expect(runtime.session.sessionManager.getHeader()).toMatchObject({ parentSession, rlmDepth: 0 });
	});

	it("uses effective runtime depth for a parented new session from a legacy header", async () => {
		const tempDir = join(tmpdir(), `pi-runtime-legacy-new-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		const sessionManager = SessionManager.create(tempDir, join(tempDir, "sessions"));
		sessionManager.newSession({ rlmDepth: undefined });
		const parentSession = sessionManager.getSessionFile();
		if (!parentSession) throw new Error("Missing parent session file");
		const { runtime } = await createRuntimeForTest(() => {}, {
			cwd: tempDir,
			sessionManager,
			sessionOptions: { rlmDepth: 2 },
		});

		await runtime.newSession({ parentSession });

		expect(runtime.session.sessionManager.getHeader()).toMatchObject({ parentSession, rlmDepth: 2 });
	});

	it.each([false, true])(
		"uses the effective runtime depth when forking a legacy session before its first entry (inMemory=%s)",
		async (inMemory) => {
			const tempDir = join(tmpdir(), `pi-runtime-legacy-fork-${Date.now()}-${Math.random().toString(36).slice(2)}`);
			const sessionManager = inMemory
				? SessionManager.inMemory(tempDir)
				: SessionManager.create(tempDir, join(tempDir, "sessions"));
			sessionManager.newSession({ rlmDepth: undefined });
			const firstEntry = sessionManager.appendMessage({ role: "user", content: "fork here", timestamp: 1 });
			const { runtime } = await createRuntimeForTest(() => {}, {
				cwd: tempDir,
				sessionManager,
				sessionOptions: { rlmDepth: 2 },
			});

			await runtime.fork(firstEntry);

			expect(runtime.session.sessionManager.getHeader()?.rlmDepth).toBe(2);
			expect(runtime.session.rlmDepth).toBe(2);
		},
	);

	it("disposes a runtime only once across repeated teardown calls", async () => {
		const shutdownEvents: SessionShutdownEvent[] = [];
		const beforeInvalidate = vi.fn();
		const { runtime } = await createRuntimeForTest((pi: ExtensionAPI) => {
			pi.on("session_shutdown", (event) => {
				shutdownEvents.push(event);
			});
		});
		runtime.setBeforeSessionInvalidate(beforeInvalidate);

		await Promise.all([runtime.dispose(), runtime.dispose()]);
		await runtime.dispose();

		expect(shutdownEvents).toEqual([{ type: "session_shutdown", reason: "quit" }]);
		expect(beforeInvalidate).toHaveBeenCalledTimes(1);
	});

	it("does not replay shutdown events when runtime disposal throws", async () => {
		let shutdownCount = 0;
		const { runtime, disposeSession } = createRuntimeWithFakeSession({
			onShutdown: () => {
				shutdownCount += 1;
			},
		});
		runtime.setBeforeSessionInvalidate(() => {
			throw new Error("invalidate failed");
		});

		await expect(runtime.dispose()).rejects.toThrow("invalidate failed");
		await expect(runtime.dispose()).rejects.toThrow("invalidate failed");

		expect(shutdownCount).toBe(1);
		expect(disposeSession).toHaveBeenCalledTimes(1);
	});

	it("continues disposing tracked subagents after one child dispose fails", async () => {
		const { runtime } = createRuntimeWithFakeSession();
		const firstDispose = vi.fn(async () => {
			throw new Error("first child failed");
		});
		const secondDispose = vi.fn(async () => {});
		const firstChild = { dispose: firstDispose } as unknown as AgentSessionRuntime;
		const secondChild = { dispose: secondDispose } as unknown as AgentSessionRuntime;
		const runtimeWithSubagents = runtime as unknown as RuntimeSubagentMapAccess;
		runtimeWithSubagents.subagentRuntimes.set("first", firstChild);
		runtimeWithSubagents.subagentRuntimes.set("second", secondChild);

		await expect(runtime.dispose()).rejects.toThrow("first child failed");

		expect(firstDispose).toHaveBeenCalledTimes(1);
		expect(secondDispose).toHaveBeenCalledTimes(1);
	});

	it("deletes exact and replaced in-process RLM child runtimes and retained sessions", async () => {
		const { runtime } = await createRuntimeForTest(() => {});
		const childSession = {} as AgentSession;
		const disposeRuntime = vi.fn(async () => {});
		const childRuntime = { session: childSession, dispose: disposeRuntime } as unknown as AgentSessionRuntime;
		const runtimeWithSubagents = runtime as unknown as RuntimeSubagentMapAccess;
		runtimeWithSubagents.subagentRuntimes.set("child-1", childRuntime);

		await runtime.deleteRlmSubagentRuntime("child-1", childSession);

		expect(disposeRuntime).toHaveBeenCalledOnce();
		expect(runtimeWithSubagents.subagentRuntimes.has("child-1")).toBe(false);

		const currentSession = {} as AgentSession;
		const disposeReplacedRuntime = vi.fn(async () => {});
		const replacedRuntime = {
			session: currentSession,
			dispose: disposeReplacedRuntime,
		} as unknown as AgentSessionRuntime;
		const disposeStaleSession = vi.fn(async () => {});
		const staleSession = { disposeAsync: disposeStaleSession } as unknown as AgentSession;
		runtimeWithSubagents.subagentRuntimes.set("replaced-child", replacedRuntime);

		await runtime.deleteRlmSubagentRuntime("replaced-child", staleSession);

		expect(disposeReplacedRuntime).toHaveBeenCalledOnce();
		expect(disposeStaleSession).toHaveBeenCalledOnce();
		expect(runtimeWithSubagents.subagentRuntimes.has("replaced-child")).toBe(false);

		const disposeRetained = vi.fn(async () => {});
		const retainedSession = { disposeAsync: disposeRetained } as unknown as AgentSession;
		await runtime.deleteRlmSubagentRuntime("retained-child", retainedSession);
		expect(disposeRetained).toHaveBeenCalledOnce();
	});

	it("publishes in-process RLM sessions before create resolves and rejects cancelled startup", async () => {
		const { runtime, faux, tempDir } = await createRuntimeForTest(() => {});
		const parentSession = runtime.session;
		const getRunStatus = vi.spyOn(parentSession, "getRlmChildRunStatus").mockReturnValue("running");
		let createResolved = false;
		const onSessionPublished = vi.fn((session: AgentSession) => {
			expect(createResolved).toBe(false);
			expect(session.sessionName).toBe("in-process-worker");
		});
		const baseOptions = {
			parentSession,
			prompt: "run in process",
			model: faux.getModel(),
			thinkingLevel: "off" as const,
			serviceTier: null,
			scopedModels: [],
			activeToolNames: [],
			customTools: [],
			includeGoals: false,
			includeCompactSkill: false,
			rlmDepth: 1,
			rlmMaxDepth: 2,
		};

		const childRuntime = await runtime.createRlmSubagentRuntime({
			...baseOptions,
			id: "in-process-child",
			sessionName: "in-process-worker",
			sessionDir: join(tempDir, "in-process-child"),
			rlmParentNodeId: "in-process-child",
			onSessionPublished,
		});
		createResolved = true;
		expect(onSessionPublished).toHaveBeenCalledOnce();
		await runtime.deleteRlmSubagentRuntime("in-process-child", childRuntime.session);

		getRunStatus.mockReturnValue("cancelled");
		await expect(
			runtime.createRlmSubagentRuntime({
				...baseOptions,
				id: "cancelled-child",
				sessionName: "cancelled-worker",
				sessionDir: join(tempDir, "cancelled-child"),
				rlmParentNodeId: "cancelled-child",
			}),
		).rejects.toThrow("startup was cancelled");
		expect((runtime as unknown as RuntimeSubagentMapAccess).subagentRuntimes.has("cancelled-child")).toBe(false);
	});

	it("PAPI-21 uses the requested cwd through the inline runtime host without changing the parent", async () => {
		const { runtime } = await createRuntimeForTest(() => {});
		const parentCwd = runtime.cwd;
		const parentPrompt = runtime.session.systemPrompt;
		const childCwd = join(parentCwd, "child-project");
		mkdirSync(childCwd);
		writeFileSync(join(childCwd, "AGENTS.md"), "PAPI_21_RUNTIME_CHILD_MARKER");

		const handle = await runtime.session.runRlmChild("inspect the child project", {
			name: "cwd-worker",
			cwd: childCwd,
		});
		await runtime.session.waitForRlmQuiescence();
		expect((await runtime.session.collectRlmChildren([handle.rlm_child_id], 0)).results).toMatchObject([
			{ status: "done", settled: true },
		]);
		const child = runtime.session.getRlmChildSession(handle.rlm_child_id);
		expect(child).toBeDefined();
		expect(child!.sessionManager.getCwd()).toBe(realpathSync(childCwd));
		expect(child!.systemPrompt).toContain("PAPI_21_RUNTIME_CHILD_MARKER");
		expect(runtime.cwd).toBe(parentCwd);
		expect(runtime.session.sessionManager.getCwd()).toBe(parentCwd);
		expect(runtime.session.systemPrompt).toBe(parentPrompt);
		expect(runtime.session.systemPrompt).not.toContain("PAPI_21_RUNTIME_CHILD_MARKER");
	});

	it("releases a failed child run from the inline runtime host", async () => {
		const { runtime } = await createRuntimeForTest(() => {});
		const deleteRlmSubagentRuntime = vi.spyOn(runtime, "deleteRlmSubagentRuntime");
		vi.spyOn(runtime, "createRlmSubagentRuntime").mockImplementationOnce(async (options) => {
			const childRuntime = await AgentSessionRuntime.prototype.createRlmSubagentRuntime.call(runtime, options);
			vi.spyOn(childRuntime.session, "promptAndWait").mockRejectedValue(new Error("child run failed"));
			return childRuntime;
		});

		await runtime.session.runRlmChild("fail after startup");

		await runtime.session.waitForRlmQuiescence();
		expect(deleteRlmSubagentRuntime).toHaveBeenCalledOnce();
		expect(runtime.listSubagentRuntimes().length).toBe(0);
	});

	it("plumbs the parent agent identity into runtime-created child prompts", async () => {
		const { runtime } = await createRuntimeForTest(() => {});
		runtime.session.setSessionName("parent-worker");
		const childRuntime = await runtime.createRlmSubagentRuntime({
			parentSession: runtime.session,
			id: "parent-agent-child",
			prompt: "inspect parent identity",
			sessionName: "child-worker",
			sessionDir: join(runtime.cwd, "parent-agent-child"),
			model: runtime.session.model!,
			thinkingLevel: "off",
			serviceTier: null,
			scopedModels: [],
			activeToolNames: [],
			customTools: [],
			includeGoals: false,
			includeCompactSkill: false,
			rlmDepth: 1,
			rlmMaxDepth: 2,
			rlmParentNodeId: "parent-agent-child",
		});

		expect(childRuntime.session.systemPrompt).toContain("spawned by parent-worker");
		await runtime.deleteRlmSubagentRuntime("parent-agent-child", childRuntime.session);
	});

	it("plumbs semantic-edge ancestry into runtime-created child ledgers", async () => {
		const { runtime, tempDir } = await createRuntimeForTest(() => {});
		const spawnedByRequestId = "a".repeat(32);
		const sessionDir = join(tempDir, "lineage-child");
		const childRuntime = await runtime.createRlmSubagentRuntime({
			parentSession: runtime.session,
			id: "lineage-child",
			prompt: "carry ancestry",
			sessionName: "lineage-worker",
			sessionDir,
			model: runtime.session.model!,
			thinkingLevel: "off",
			serviceTier: null,
			scopedModels: [],
			activeToolNames: [],
			customTools: [],
			includeGoals: false,
			includeCompactSkill: false,
			rlmDepth: 1,
			rlmMaxDepth: 2,
			rlmParentNodeId: "lineage-child",
			spawnedByRequestId,
		});

		expect(readSemanticEdgeLedger(join(sessionDir, SEMANTIC_EDGES_LEDGER_FILENAME))[0]).toMatchObject({
			type: "session_registered",
			parent_session_id: runtime.session.sessionId,
			spawned_by_request_id: spawnedByRequestId,
		});
		await runtime.deleteRlmSubagentRuntime("lineage-child", childRuntime.session);
	});

	it("keeps semantic spawn lineage through the production runtime factory", async () => {
		const tempDir = join(tmpdir(), `pi-runtime-factory-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		vi.stubEnv("HOME", tempDir);
		cleanups.push(() => {
			vi.unstubAllEnvs();
		});
		mkdirSync(tempDir, { recursive: true });
		cleanups.push(() => rmSync(tempDir, { recursive: true, force: true }));
		const faux = registerFauxProvider({ models: [{ id: "faux-1", reasoning: false }] });
		cleanups.push(() => faux.unregister());

		// The PRODUCTION factory (daemon workers and runtime hosts create every
		// session through it), not a test factory that forwards all options: the
		// original defect lived in its sessionOptions whitelist and stayed
		// invisible to factory-boundary assertions.
		const factory = createDefaultRuntimeFactory(
			{
				agentDir: tempDir,
				cwd: tempDir,
				sessionDir: join(tempDir, "sessions"),
				noSkills: true,
				noPromptTemplates: true,
				noThemes: true,
				telemetryDisabled: true,
			},
			[
				(pi: ExtensionAPI) => {
					pi.registerProvider(faux.getModel().provider, {
						baseUrl: faux.getModel().baseUrl,
						apiKey: "faux-key",
						api: faux.api,
						models: faux.models.map((registeredModel) => ({
							id: registeredModel.id,
							name: registeredModel.name,
							api: registeredModel.api,
							reasoning: registeredModel.reasoning,
							input: registeredModel.input,
							cost: registeredModel.cost,
							contextWindow: registeredModel.contextWindow,
							maxTokens: registeredModel.maxTokens,
						})),
					});
				},
			],
		);

		const childSessionDir = join(tempDir, "lineage-child");
		const spawnedByRequestId = "a".repeat(32);
		const created = await factory({
			cwd: tempDir,
			agentDir: tempDir,
			sessionManager: SessionManager.create(tempDir, childSessionDir),
			sessionStartEvent: { type: "session_start", reason: "startup" },
			sessionOptions: {
				model: faux.getModel(),
				thinkingLevel: "off",
				rlmDepth: 1,
				rlmMaxDepth: 2,
				rlmSessionDir: childSessionDir,
				rlmParentNodeId: "lineage-child",
				rlmParentAgent: "parent-worker",
				semanticParentSessionId: "parent-session-id",
				semanticSpawnedByRequestId: spawnedByRequestId,
			},
		});
		cleanups.push(() => created.session.dispose());
		expect(created.services.modelRegistry.authStorage).toBe(created.services.authStorage);
		expect(created.services.authStorage.getPrimeCliConfigPath()).toBe(join(tempDir, ".prime", "config.json"));
		await created.session.bindExtensions({});

		const ledgerPath = join(childSessionDir, SEMANTIC_EDGES_LEDGER_FILENAME);
		expect(readSemanticEdgeLedger(ledgerPath)[0]).toMatchObject({
			type: "session_registered",
			parent_session_id: "parent-session-id",
			spawned_by_request_id: spawnedByRequestId,
		});

		faux.setResponses([fauxAssistantMessage("child work")]);
		await created.session.prompt("do the work");
		const edges = deriveSemanticEdges([readSemanticEdgeLedger(ledgerPath)]).edges;
		expect(edges.filter((edge) => edge.type === "subagent_call")).toMatchObject([
			{ source_request_id: spawnedByRequestId },
		]);
	});

	it("disposes hosted RLM children during session replacement", async () => {
		const disposeRlmSubagentRuntimes = vi.fn(async () => {});
		const host: SubagentRuntimeHost = {
			createRlmSubagentRuntime: async () => {
				throw new Error("unexpected child creation");
			},
			deleteRlmSubagentRuntime: async () => {},
			disposeRlmSubagentRuntimes,
		};
		const { runtime } = await createRuntimeForTest(() => {});
		runtime.setSubagentRuntimeHost(host);

		await runtime.newSession();

		expect(disposeRlmSubagentRuntimes).toHaveBeenCalledTimes(1);
	});

	it("persists message_end assistant replacements to the session manager", async () => {
		const { runtime } = await createRuntimeForTest((pi: ExtensionAPI) => {
			pi.on("message_end", (event) => {
				if (event.message.role !== "assistant") return;

				return {
					message: {
						...event.message,
						usage: {
							...event.message.usage,
							cost: {
								...event.message.usage.cost,
								total: 0.123,
							},
						},
					},
				};
			});
		});

		await runtime.session.prompt("hello");

		const sessionAssistant = runtime.session.messages.find((message) => message.role === "assistant");
		expect(sessionAssistant?.role).toBe("assistant");
		if (sessionAssistant?.role !== "assistant") {
			throw new Error("missing assistant message");
		}
		expect(sessionAssistant.usage.cost.total).toBe(0.123);

		const persistedAssistant = runtime.session.sessionManager
			.getEntries()
			.filter((entry) => entry.type === "message")
			.map((entry) => entry.message)
			.find((message) => message.role === "assistant");
		expect(persistedAssistant?.role).toBe("assistant");
		if (persistedAssistant?.role !== "assistant") {
			throw new Error("missing persisted assistant message");
		}
		expect(persistedAssistant.usage.cost.total).toBe(0.123);
	});

	it("emits session_before_switch and session_start for new and resume flows", async () => {
		const events: RecordedSessionEvent[] = [];
		const { runtime } = await createRuntimeForTest((pi: ExtensionAPI) => {
			pi.on("session_before_switch", (event) => {
				events.push(event);
			});
			pi.on("session_shutdown", (event) => {
				events.push(event);
			});
			pi.on("session_start", (event) => {
				events.push(event);
			});
		});

		expect(events).toEqual([{ type: "session_start", reason: "startup" }]);
		events.length = 0;

		await runtime.session.prompt("hello");
		const originalSessionFile = runtime.session.sessionFile;
		const originalSession = runtime.session;

		const newSessionResult = await runtime.newSession();
		expect(newSessionResult.cancelled).toBe(false);
		await runtime.session.bindExtensions({});
		expect(runtime.session).not.toBe(originalSession);
		expect(conversationMessages(runtime.session)).toEqual([]);
		const secondSessionFile = runtime.session.sessionFile;
		expect(events).toEqual([
			{ type: "session_before_switch", reason: "new", targetSessionFile: undefined },
			{ type: "session_shutdown", reason: "new", targetSessionFile: secondSessionFile },
			{ type: "session_start", reason: "new", previousSessionFile: originalSessionFile },
		]);

		events.length = 0;

		const switchResult = await runtime.switchSession(originalSessionFile!);
		expect(switchResult.cancelled).toBe(false);
		await runtime.session.bindExtensions({});
		expect(events).toEqual([
			{ type: "session_before_switch", reason: "resume", targetSessionFile: originalSessionFile },
			{ type: "session_shutdown", reason: "resume", targetSessionFile: originalSessionFile },
			{ type: "session_start", reason: "resume", previousSessionFile: secondSessionFile },
		]);
	});

	it("honors session_before_switch cancellation for new and resume", async () => {
		const events: RecordedSessionEvent[] = [];
		let cancelReason: "new" | "resume" | undefined;
		const { runtime } = await createRuntimeForTest((pi: ExtensionAPI) => {
			pi.on("session_before_switch", (event) => {
				events.push(event);
				if (event.reason === cancelReason) {
					return { cancel: true };
				}
			});
			pi.on("session_start", (event) => {
				events.push(event);
			});
		});

		await runtime.session.prompt("hello");
		const originalSessionFile = runtime.session.sessionFile;

		cancelReason = "new";
		const newResult = await runtime.newSession();
		expect(newResult.cancelled).toBe(true);
		expect(runtime.session.sessionFile).toBe(originalSessionFile);

		events.length = 0;
		const otherDir = join(tmpdir(), `pi-runtime-other-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		mkdirSync(otherDir, { recursive: true });
		const otherSession = SessionManager.create(otherDir, join(otherDir, "sessions"));
		otherSession.appendMessage({ role: "user", content: [{ type: "text", text: "other" }], timestamp: Date.now() });
		const otherSessionFile = otherSession.getSessionFile();
		cancelReason = "resume";
		const resumeResult = await runtime.switchSession(otherSessionFile!);
		expect(resumeResult.cancelled).toBe(true);
		expect(runtime.session.sessionFile).toBe(originalSessionFile);
	});

	it.each([
		{ inMemory: false, position: "before" as const },
		{ inMemory: false, position: "at" as const },
		{ inMemory: true, position: "before" as const },
		{ inMemory: true, position: "at" as const },
	])("PAPI-318: moves held fork input exactly once ($inMemory/$position)", async ({ inMemory, position }) => {
		const entered = forkInputDeferred();
		const release = forkInputDeferred();
		const { runtime, faux } = await createRuntimeForTest(
			(pi) => {
				pi.on("session_before_fork", async () => {
					entered.resolve();
					await release.promise;
				});
			},
			{ inMemory },
		);
		await runtime.session.prompt("seed");
		faux.setResponses(Array.from({ length: 4 }, () => fauxAssistantMessage("reply")));
		const source = runtime.session;
		const sourceId = source.sessionId;
		const entryId = source.getUserMessagesForForking()[0]!.entryId;
		runtime.setRebindSession(async (session) => {
			await session.bindExtensions({});
			await session.followUp("bind arrival", undefined, { resumeIfIdle: true });
		});
		const fork = runtime.fork(entryId, {
			position,
			withSession: async () => {
				const actions = runtime.session.getSessionActionRecoverySnapshot().actions;
				expect(actions.slice(0, 2)).toEqual(snapshot.actions);
				expect(actions.map((action) => action.payload.text)).toEqual([
					"held steer",
					"held followup",
					"bind arrival",
				]);
			},
		});
		await entered.promise;
		const delivered = source.waitForAgentMessagePromptDelivery("held-steer-id");
		await source.steer("held steer", undefined, {
			agentMessageId: "held-steer-id",
			queueKey: "s",
			resumeIfIdle: true,
		});
		await source.followUp("held followup", undefined, { queueKey: "f", resumeIfIdle: true });
		const snapshot = source.getSessionActionRecoverySnapshot();
		expect(snapshot.actions).toHaveLength(2);
		expect(
			conversationMessages(source)
				.filter((message) => message.role === "user")
				.map(getMessageText),
		).toEqual(["seed"]);
		release.resolve();
		expect((await fork).cancelled).toBe(false);
		expect(runtime.session.sessionId).not.toBe(sourceId);
		await delivered;
		await runtime.session.waitForSessionInputIdle();
		expect(
			conversationMessages(runtime.session)
				.filter((message) => message.role === "user")
				.map(getMessageText),
		).toEqual([...(position === "at" ? ["seed"] : []), "held steer", "held followup", "bind arrival"]);
		expect(source.getSessionActionRecoverySnapshot().actions).toEqual([]);
		expect(runtime.session.getSessionActionRecoverySnapshot().actions).toEqual([]);
	});

	it.each(["veto", "shutdown", "build", "rebind", "callback"] as const)(
		"PAPI-318: retains one input owner across %s outcomes",
		async (failure) => {
			const entered = forkInputDeferred();
			const release = forkInputDeferred();
			let failBuild = false;
			const { runtime, faux } = await createRuntimeForTest(
				(pi) => {
					pi.on("session_before_fork", async () => {
						entered.resolve();
						await release.promise;
						if (failure === "veto") return { cancel: true };
					});
				},
				{
					onCreateRuntime: () => {
						if (failBuild) throw new Error("build failure");
					},
				},
			);
			await runtime.session.prompt("seed");
			faux.setResponses(Array.from({ length: 3 }, () => fauxAssistantMessage("reply")));
			const source = runtime.session;
			const oldId = source.sessionId;
			try {
				if (failure === "shutdown")
					runtime.setBeforeSessionInvalidate(() => {
						throw new Error("shutdown failure");
					});
				runtime.setRebindSession(async (session) => {
					if (failure === "rebind") throw new Error("rebind failure");
					await session.bindExtensions({});
				});
				const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId, {
					withSession: async () => {
						if (failure === "callback") throw new Error("callback failure");
					},
				});
				const result = fork.then(
					() => "resolved",
					(error: Error) => error.message,
				);
				await entered.promise;
				const delivered = source.waitForAgentMessagePromptDelivery("one-owner");
				await source.steer("survivor", undefined, { agentMessageId: "one-owner", resumeIfIdle: true });
				failBuild = failure === "build";
				release.resolve();
				expect(await result).toBe(failure === "veto" ? "resolved" : `${failure} failure`);
				if (failure === "veto" || failure === "shutdown") {
					expect(runtime.session.sessionId).toBe(oldId);
				} else if (failure !== "callback") {
					failBuild = false;
					runtime.setRebindSession((session) => session.bindExtensions({}));
					await runtime.newSession();
				}
				await delivered;
				await runtime.session.waitForSessionInputIdle();
				expect(
					conversationMessages(runtime.session)
						.filter((message) => message.role === "user")
						.map(getMessageText),
				).toEqual([...(failure === "veto" || failure === "shutdown" ? ["seed"] : []), "survivor"]);
				expect(runtime.session.getSessionActionRecoverySnapshot().actions).toEqual([]);
			} finally {
				// createRuntimeForTest installs no before-invalidation callback.
				if (failure === "shutdown") runtime.setBeforeSessionInvalidate(undefined);
			}
		},
	);

	it.each(["retained", "adopted", "dispose"] as const)(
		"PAPI-318: preserves original queued completion ownership when %s",
		async (state) => {
			const entered = forkInputDeferred();
			const release = forkInputDeferred();
			const busyEntered = forkInputDeferred();
			const busyRelease = forkInputDeferred();
			const admitted = forkInputDeferred();
			let failBuild = false;
			const { runtime, faux } = await createRuntimeForTest(
				(pi) => {
					pi.on("session_before_fork", async () => {
						entered.resolve();
						await release.promise;
					});
				},
				{
					onCreateRuntime: () => {
						if (failBuild) throw new Error("retained build failure");
					},
				},
			);
			await runtime.session.prompt("seed");
			const source = runtime.session;
			faux.setResponses([
				async () => {
					busyEntered.resolve();
					await busyRelease.promise;
					return fauxAssistantMessage("busy reply");
				},
			]);
			const busy = source.prompt("busy");
			await busyEntered.promise;
			let adoptedHold: { release(): void } | undefined;
			runtime.setRebindSession(async (session) => {
				adoptedHold = session.acquireQueuedWorkPause();
				await session.bindExtensions({});
			});
			const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
			const forkResult = fork.then(
				() => "resolved",
				(error: Error) => error.message,
			);
			const abort = new AbortController();
			try {
				await entered.promise;
				const completion = source
					.promptAndWait("never deliver", {
						agentMessageId: "original-completion",
						streamingBehavior: "followUp",
						signal: abort.signal,
						preflightResult: (success) => {
							if (success) admitted.resolve();
						},
					})
					.then(
						() => "resolved",
						(error: Error) => error.message,
					);
				await admitted.promise;
				busyRelease.resolve();
				await busy;
				failBuild = state !== "adopted";
				release.resolve();
				expect(await forkResult).toBe(state === "adopted" ? "resolved" : "retained build failure");
				if (state === "dispose") {
					await runtime.dispose();
					expect(await completion).toBe("Session disposed before prompt delivery.");
				} else {
					abort.abort();
					expect(await completion).toBe("Prompt was cancelled before it started.");
					if (state === "retained") {
						failBuild = false;
						await runtime.newSession();
					}
					adoptedHold?.release();
					await runtime.session.waitForSessionInputIdle();
					expect(conversationMessages(runtime.session).filter((message) => message.role === "user")).toEqual([]);
					expect(runtime.session.getSessionActionRecoverySnapshot().actions).toEqual([]);
				}
			} finally {
				busyRelease.resolve();
				release.resolve();
				adoptedHold?.release();
				await busy;
				await forkResult;
			}
		},
	);

	it.each([
		{ outcome: "adoption", restart: true },
		{ outcome: "rollback", restart: true },
		{ outcome: "recovery", restart: true },
		{ outcome: "adoption", restart: false },
		{ outcome: "rollback", restart: false },
		{ outcome: "recovery", restart: false },
	])("PAPI-318: preserves update-restart suspension ($outcome/$restart)", async ({ outcome, restart }) => {
		const entered = forkInputDeferred();
		const release = forkInputDeferred();
		let failBuild = false;
		const { runtime, faux } = await createRuntimeForTest(
			(pi) => {
				pi.on("session_before_fork", async () => {
					entered.resolve();
					await release.promise;
				});
			},
			{
				onCreateRuntime: () => {
					if (failBuild) throw new Error("suspended build failure");
				},
			},
		);
		await runtime.session.prompt("seed");
		faux.setResponses([fauxAssistantMessage("parked reply")]);
		const source = runtime.session;
		if (restart) source.abortForUpdateRestart();
		else source.requestAbort();
		runtime.setRebindSession((session) => session.bindExtensions({}));
		try {
			if (outcome === "rollback")
				runtime.setBeforeSessionInvalidate(() => {
					throw new Error("suspended shutdown failure");
				});
			const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
			const result = fork.then(
				() => "resolved",
				(error: Error) => error.message,
			);
			await entered.promise;
			await source.steer("parked", undefined, { queueKey: "parked" });
			const snapshot = source.getSessionActionRecoverySnapshot();
			failBuild = outcome === "recovery";
			release.resolve();
			expect(await result).toBe(
				outcome === "rollback"
					? "suspended shutdown failure"
					: outcome === "recovery"
						? "suspended build failure"
						: "resolved",
			);
			if (outcome === "recovery") {
				failBuild = false;
				await runtime.newSession();
			}
			await runtime.session.waitForSessionInputIdle();
			expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual(snapshot);
			expect(
				conversationMessages(runtime.session)
					.filter((message) => message.role === "user")
					.map(getMessageText),
			).toEqual(outcome === "rollback" ? ["seed"] : []);
			expect(runtime.session.abortAndSendQueued()).toBe(!restart);
			if (restart) {
				expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual(snapshot);
				expect(runtime.session.resumeQueuedWork()).toBe(true);
			}
			await runtime.session.waitForSessionInputIdle();
			expect(
				conversationMessages(runtime.session)
					.filter((message) => message.role === "user")
					.map(getMessageText),
			).toEqual([...(outcome === "rollback" ? ["seed"] : []), "parked"]);
			expect(runtime.session.getSessionActionRecoverySnapshot().actions).toEqual([]);
		} finally {
			release.resolve();
			if (outcome === "rollback") runtime.setBeforeSessionInvalidate(undefined);
		}
	});

	it.each(["rebind", "listener"] as const)(
		"PAPI-318: recovers accepted bind arrivals after %s failure",
		async (failure) => {
			const entered = forkInputDeferred();
			const release = forkInputDeferred();
			let fail = true;
			const { runtime, faux } = await createRuntimeForTest((pi) => {
				pi.on("session_before_fork", async () => {
					entered.resolve();
					await release.promise;
				});
			});
			await runtime.session.prompt("seed");
			faux.setResponses([fauxAssistantMessage("old reply"), fauxAssistantMessage("bind reply")]);
			const source = runtime.session;
			let acceptedSnapshot = source.getSessionActionRecoverySnapshot();
			let bindDelivered: Promise<void> | undefined;
			const admitAndFail = async (session: AgentSession) => {
				if (!fail) return;
				bindDelivered = session.waitForAgentMessagePromptDelivery("bind-owner");
				await session.followUp("accepted bind arrival", undefined, {
					agentMessageId: "bind-owner",
					resumeIfIdle: true,
				});
				acceptedSnapshot = session.getSessionActionRecoverySnapshot();
				throw new Error("bind failure");
			};
			runtime.setRebindSession(async (session) => {
				await session.bindExtensions({});
				if (failure === "rebind") await admitAndFail(session);
			});
			const unsubscribe = runtime.onSessionReplaced(async (session) => {
				if (failure === "listener") await admitAndFail(session);
			});
			const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
			const result = fork.then(
				() => "resolved",
				(error: Error) => error.message,
			);
			try {
				await entered.promise;
				const originalDelivered = source.waitForAgentMessagePromptDelivery("source-owner");
				await source.steer("accepted original", undefined, { agentMessageId: "source-owner", resumeIfIdle: true });
				release.resolve();
				expect(await result).toBe("bind failure");
				expect(acceptedSnapshot.actions.map((action) => action.payload.text)).toEqual([
					"accepted original",
					"accepted bind arrival",
				]);
				fail = false;
				await runtime.newSession({
					withSession: async () => {
						expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual(acceptedSnapshot);
					},
				});
				expect(bindDelivered).toBeDefined();
				await Promise.all([originalDelivered, bindDelivered!]);
				await runtime.session.waitForSessionInputIdle();
				expect(
					conversationMessages(runtime.session)
						.filter((message) => message.role === "user")
						.map(getMessageText),
				).toEqual(["accepted original", "accepted bind arrival"]);
			} finally {
				release.resolve();
				await result;
				unsubscribe();
			}
		},
	);

	it("PAPI-318: bind admission sees inherited keys and preserves priority plus edited order", async () => {
		const entered = forkInputDeferred();
		const release = forkInputDeferred();
		const { runtime, faux } = await createRuntimeForTest((pi) => {
			pi.on("session_before_fork", async () => {
				entered.resolve();
				await release.promise;
			});
		});
		await runtime.session.prompt("seed");
		faux.setResponses(Array.from({ length: 4 }, () => fauxAssistantMessage("reply")));
		const source = runtime.session;
		let duplicateAccepted: boolean | undefined;
		runtime.setRebindSession(async (session) => {
			await session.bindExtensions({});
			duplicateAccepted = await session.followUp("duplicate", undefined, {
				queueKey: "same-key",
				resumeIfIdle: true,
			});
			await session.followUp("new pinned", undefined, { priority: "pinned", resumeIfIdle: true });
		});
		const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId, {
			withSession: async () => {
				expect(duplicateAccepted).toBe(false);
				expect(
					runtime.session.getSessionActionRecoverySnapshot().actions.map((action) => action.payload.text),
				).toEqual(["new pinned", "old second", "old first"]);
			},
		});
		try {
			await entered.promise;
			await source.followUp("old first", undefined, {
				queueKey: "same-key",
				priority: "background",
				resumeIfIdle: true,
			});
			await source.followUp("old second", undefined, { priority: "background", resumeIfIdle: true });
			expect(source.mutateQueuedMessage("followUp", 1, "old second", { type: "move", direction: -1 })).toBe(
				"applied",
			);
			release.resolve();
			await fork;
			await runtime.session.waitForSessionInputIdle();
			expect(
				conversationMessages(runtime.session)
					.filter((message) => message.role === "user")
					.map(getMessageText),
			).toEqual(["new pinned", "old second", "old first"]);
		} finally {
			release.resolve();
			await fork;
		}
	});

	it("PAPI-318: reserves one replacement before deferred fork and shutdown hooks", async () => {
		const entered = forkInputDeferred();
		const release = forkInputDeferred();
		const shutdownEntered = forkInputDeferred();
		const shutdownRelease = forkInputDeferred();
		let hookCalls = 0;
		const { runtime, faux } = await createRuntimeForTest((pi) => {
			pi.on("session_before_fork", async () => {
				hookCalls++;
				entered.resolve();
				await release.promise;
			});
			pi.on("session_shutdown", async (event) => {
				if (event.reason === "fork") {
					shutdownEntered.resolve();
					await shutdownRelease.promise;
				}
			});
		});
		await runtime.session.prompt("seed");
		faux.setResponses([fauxAssistantMessage("queued reply")]);
		const source = runtime.session;
		const entryId = source.getUserMessagesForForking()[0]!.entryId;
		runtime.setRebindSession((session) => session.bindExtensions({}));
		const first = runtime.fork(entryId);
		const second = runtime.fork(entryId).then(
			() => "resolved",
			(error: Error) => error.message,
		);
		try {
			await entered.promise;
			expect(hookCalls).toBe(1);
			expect(await second).toBe("Session replacement is already in progress");
			await source.steer("surviving input", undefined, { resumeIfIdle: true });
			release.resolve();
			await shutdownEntered.promise;
			await expect(runtime.newSession()).rejects.toThrow("Session replacement is already in progress");
			shutdownRelease.resolve();
			await first;
			await runtime.session.waitForSessionInputIdle();
			expect(
				conversationMessages(runtime.session)
					.filter((message) => message.role === "user")
					.map(getMessageText),
			).toEqual(["surviving input"]);
		} finally {
			release.resolve();
			shutdownRelease.resolve();
			await Promise.allSettled([first, second]);
		}
	});

	it("PAPI-318: preserves a new destination restart hold over generic source suspension", async () => {
		const entered = forkInputDeferred();
		const release = forkInputDeferred();
		const { runtime, faux } = await createRuntimeForTest((pi) => {
			pi.on("session_before_fork", async () => {
				entered.resolve();
				await release.promise;
			});
		});
		await runtime.session.prompt("seed");
		faux.setResponses([fauxAssistantMessage("held reply")]);
		const source = runtime.session;
		source.requestAbort();
		runtime.setRebindSession(async (session) => {
			await session.bindExtensions({});
			session.abortForUpdateRestart();
		});
		const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
		try {
			await entered.promise;
			await source.steer("held by destination");
			const snapshot = source.getSessionActionRecoverySnapshot();
			release.resolve();
			await fork;
			expect(runtime.session.abortAndSendQueued()).toBe(false);
			expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual(snapshot);
			expect(runtime.session.resumeQueuedWork()).toBe(true);
			await runtime.session.waitForSessionInputIdle();
			expect(
				conversationMessages(runtime.session)
					.filter((message) => message.role === "user")
					.map(getMessageText),
			).toEqual(["held by destination"]);
		} finally {
			release.resolve();
			await fork;
		}
	});

	it.each([
		{ userHold: true, empty: false },
		{ userHold: true, empty: true },
		{ userHold: false, empty: false },
		{ userHold: false, empty: true },
	])(
		"PAPI-192: keeps user hold independent of destination restart (user=$userHold, empty=$empty)",
		async ({ userHold, empty }) => {
			const { runtime, faux } = await createRuntimeForTest(() => {});
			await runtime.session.prompt("seed");
			const source = runtime.session;
			if (!empty) await source.restoreFollowUpMessage("independent held input");
			if (userHold) source.requestAbort();
			const snapshot = source.getSessionActionRecoverySnapshot();
			expect(snapshot).toEqual({
				...(userHold ? { formatVersion: 2, userQueueSuspended: true } : { formatVersion: 1 }),
				actions: empty
					? []
					: [expect.objectContaining({ payload: expect.objectContaining({ text: "independent held input" }) })],
			});
			faux.setResponses([fauxAssistantMessage("held reply")]);
			runtime.setRebindSession(async (session) => {
				await session.bindExtensions({});
				session.abortForUpdateRestart();
			});
			await runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
			expect(runtime.session.abortAndSendQueued()).toBe(false);
			expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual(snapshot);
			await runtime.session.waitForSessionInputIdle();
			expect(conversationMessages(runtime.session).filter((message) => message.role === "user")).toHaveLength(0);
			expect(runtime.session.resumeQueuedWork()).toBe(!empty);
			await runtime.session.waitForSessionInputIdle();
			expect(
				conversationMessages(runtime.session)
					.filter((message) => message.role === "user")
					.map(getMessageText),
			).toEqual(empty ? [] : ["independent held input"]);
			expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual({ formatVersion: 1, actions: [] });
		},
	);

	it("PAPI-318: retained prompt cancellation restores next-turn extension context for later delivery", async () => {
		const entered = forkInputDeferred();
		const release = forkInputDeferred();
		const busyEntered = forkInputDeferred();
		const busyRelease = forkInputDeferred();
		const admitted = forkInputDeferred();
		let failBuild = false;
		const { runtime, faux } = await createRuntimeForTest(
			(pi) => {
				pi.on("session_before_fork", async () => {
					entered.resolve();
					await release.promise;
				});
			},
			{
				onCreateRuntime: () => {
					if (failBuild) throw new Error("context build failure");
				},
			},
		);
		await runtime.session.prompt("seed");
		const source = runtime.session;
		faux.setResponses([
			async () => {
				busyEntered.resolve();
				await busyRelease.promise;
				return fauxAssistantMessage("busy reply");
			},
		]);
		const busy = source.prompt("busy");
		await busyEntered.promise;
		runtime.setRebindSession((session) => session.bindExtensions({}));
		const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
		const result = fork.then(
			() => "resolved",
			(error: Error) => error.message,
		);
		try {
			await entered.promise;
			await source.sendCustomMessage(
				{ customType: "independent-context", content: "prefix sentinel", display: false },
				{ deliverAs: "nextTurn" },
			);
			const abort = new AbortController();
			const completion = source
				.promptAndWait("cancel this prompt", {
					agentMessageId: "context-owner",
					signal: abort.signal,
					streamingBehavior: "followUp",
					preflightResult: (success) => {
						if (success) admitted.resolve();
					},
				})
				.then(
					() => "resolved",
					(error: Error) => error.message,
				);
			await admitted.promise;
			busyRelease.resolve();
			await busy;
			failBuild = true;
			release.resolve();
			expect(await result).toBe("context build failure");
			abort.abort();
			expect(await completion).toBe("Prompt was cancelled before it started.");
			failBuild = false;
			await runtime.newSession();
			const requests: string[][] = [];
			faux.setResponses([
				(context) => {
					requests.push(context.messages.map(getMessageText));
					return fauxAssistantMessage("later reply");
				},
			]);
			await runtime.session.prompt("later input");
			expect(requests).toHaveLength(1);
			expect(requests[0]!.filter((text) => text.includes("prefix sentinel"))).toHaveLength(1);
			expect(requests[0]!.some((text) => text.includes("cancel this prompt"))).toBe(false);
		} finally {
			busyRelease.resolve();
			release.resolve();
			await busy;
			await result;
		}
	});

	it("PAPI-318: preserves accepted owners and context across repeated recovery setup failures", async () => {
		const entered = forkInputDeferred();
		const release = forkInputDeferred();
		const { runtime, faux } = await createRuntimeForTest((pi) => {
			pi.on("session_before_fork", async () => {
				entered.resolve();
				await release.promise;
			});
		});
		await runtime.session.prompt("seed");
		const source = runtime.session;
		let failBind = true;
		runtime.setRebindSession(async (session) => {
			await session.bindExtensions({});
			if (failBind) throw new Error("initial bind failure");
		});
		const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
		const result = fork.then(
			() => "resolved",
			(error: Error) => error.message,
		);
		try {
			await entered.promise;
			const originalDelivery = source.waitForAgentMessagePromptDelivery("setup-original").then(
				() => "delivered",
				(error: Error) => error.message,
			);
			await source.steer("original setup input", undefined, {
				agentMessageId: "setup-original",
				resumeIfIdle: true,
			});
			const originalSnapshot = source.getSessionActionRecoverySnapshot();
			release.resolve();
			expect(await result).toBe("initial bind failure");
			failBind = false;
			let setupDelivery: Promise<string> | undefined;
			let allAccepted = originalSnapshot;
			await expect(
				runtime.newSession({
					setup: async () => {
						setupDelivery = runtime.session.waitForAgentMessagePromptDelivery("setup-arrival").then(
							() => "delivered",
							(error: Error) => error.message,
						);
						await runtime.session.followUp("accepted setup input", undefined, {
							agentMessageId: "setup-arrival",
							resumeIfIdle: true,
						});
						await runtime.session.sendCustomMessage(
							{ customType: "recovery-context", content: "setup context sentinel", display: false },
							{ deliverAs: "nextTurn" },
						);
						allAccepted = runtime.session.getSessionActionRecoverySnapshot();
						throw new Error("first setup failure");
					},
				}),
			).rejects.toThrow("first setup failure");
			await expect(
				runtime.newSession({
					setup: async () => {
						expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual(allAccepted);
						throw new Error("second setup failure");
					},
				}),
			).rejects.toThrow("second setup failure");
			const requests: string[][] = [];
			const capture: FauxResponseFactory = (context) => {
				requests.push(context.messages.map(getMessageText));
				return fauxAssistantMessage("recovered reply");
			};
			faux.setResponses([capture, capture]);
			await runtime.newSession({
				withSession: async () => {
					expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual(allAccepted);
					expect(allAccepted.actions[0]).toEqual(originalSnapshot.actions[0]);
				},
			});
			expect(setupDelivery).toBeDefined();
			expect(await originalDelivery).toBe("delivered");
			expect(await setupDelivery).toBe("delivered");
			await runtime.session.waitForSessionInputIdle();
			expect(
				conversationMessages(runtime.session)
					.filter((message) => message.role === "user")
					.map(getMessageText),
			).toEqual(["original setup input", "accepted setup input"]);
			expect(requests[0]!.filter((text) => text.includes("setup context sentinel"))).toHaveLength(1);
		} finally {
			release.resolve();
			await result;
		}
	});

	it.each(["steer", "followUp", "nextTurn"] as const)(
		"PAPI-318: rejects %s admission on an unbound failed replacement",
		async (method) => {
			const entered = forkInputDeferred();
			const release = forkInputDeferred();
			const { runtime, faux } = await createRuntimeForTest((pi) => {
				pi.on("session_before_fork", async () => {
					entered.resolve();
					await release.promise;
				});
			});
			await runtime.session.prompt("seed");
			const source = runtime.session;
			let fail = true;
			runtime.setRebindSession(async (session) => {
				await session.bindExtensions({});
				if (fail) throw new Error("unbound failure");
			});
			const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
			const result = fork.then(
				() => "resolved",
				(error: Error) => error.message,
			);
			try {
				await entered.promise;
				const delivery = source.waitForAgentMessagePromptDelivery("unbound-original").then(
					() => "delivered",
					(error: Error) => error.message,
				);
				await source.steer("kept input", undefined, { agentMessageId: "unbound-original", resumeIfIdle: true });
				const snapshot = source.getSessionActionRecoverySnapshot();
				release.resolve();
				expect(await result).toBe("unbound failure");
				const submission =
					method === "nextTurn"
						? runtime.session.sendCustomMessage(
								{ customType: "unbound-context", content: "unbound context sentinel", display: false },
								{ deliverAs: "nextTurn" },
							)
						: runtime.session[method]("unbound arrival", undefined, { resumeIfIdle: true });
				await expect(submission).rejects.toThrow("session input admission is paused");
				fail = false;
				faux.setResponses([fauxAssistantMessage("kept reply")]);
				await runtime.newSession({
					withSession: async () => {
						expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual(snapshot);
					},
				});
				expect(await delivery).toBe("delivered");
				await runtime.session.waitForSessionInputIdle();
				expect(
					conversationMessages(runtime.session)
						.filter((message) => message.role === "user")
						.map(getMessageText),
				).toEqual(["kept input"]);
			} finally {
				release.resolve();
				await result;
			}
		},
	);

	it.each([
		{ restart: false, recover: false },
		{ restart: true, recover: false },
		{ restart: false, recover: true },
		{ restart: true, recover: true },
	])(
		"PAPI-318: retains live shutdown suspension (restart=$restart, recovery=$recover)",
		async ({ restart, recover }) => {
			const entered = forkInputDeferred();
			const release = forkInputDeferred();
			const shutdownEntered = forkInputDeferred();
			const shutdownRelease = forkInputDeferred();
			let failBuild = false;
			const { runtime, faux } = await createRuntimeForTest(
				(pi) => {
					pi.on("session_before_fork", async () => {
						entered.resolve();
						await release.promise;
					});
					pi.on("session_shutdown", async (event) => {
						if (event.reason === "fork") {
							shutdownEntered.resolve();
							await shutdownRelease.promise;
						}
					});
				},
				{
					onCreateRuntime: () => {
						if (failBuild) throw new Error("shutdown recovery failure");
					},
				},
			);
			await runtime.session.prompt("seed");
			faux.setResponses([fauxAssistantMessage("held reply")]);
			const source = runtime.session;
			runtime.setRebindSession((session) => session.bindExtensions({}));
			const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
			const result = fork.then(
				() => "resolved",
				(error: Error) => error.message,
			);
			try {
				await entered.promise;
				await source.steer("shutdown-held input", undefined, { resumeIfIdle: true });
				const snapshot = source.getSessionActionRecoverySnapshot();
				expect(snapshot.formatVersion).toBe(1);
				release.resolve();
				await shutdownEntered.promise;
				if (restart) source.abortForUpdateRestart();
				else source.requestAbort();
				failBuild = recover;
				shutdownRelease.resolve();
				expect(await result).toBe(recover ? "shutdown recovery failure" : "resolved");
				if (recover) {
					failBuild = false;
					await runtime.newSession();
				}
				expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual({
					...(restart ? { formatVersion: 1 } : { formatVersion: 2, userQueueSuspended: true }),
					actions: snapshot.actions,
				});
				expect(conversationMessages(runtime.session).filter((message) => message.role === "user")).toHaveLength(0);
				if (restart) expect(runtime.session.abortAndSendQueued()).toBe(false);
				expect(runtime.session.resumeQueuedWork()).toBe(true);
				await runtime.session.waitForSessionInputIdle();
				expect(
					conversationMessages(runtime.session)
						.filter((message) => message.role === "user")
						.map(getMessageText),
				).toEqual(["shutdown-held input"]);
			} finally {
				release.resolve();
				shutdownRelease.resolve();
				await result;
			}
		},
	);

	it("PAPI-318: valid suspended owners still accept independent next-turn context", async () => {
		const { runtime, faux } = await createRuntimeForTest(() => {});
		const source = runtime.session;
		const requests: string[][] = [];
		faux.setResponses([
			(context) => {
				requests.push(context.messages.map(getMessageText));
				return fauxAssistantMessage("valid context reply");
			},
		]);
		source.requestAbort();
		await source.sendCustomMessage(
			{ customType: "valid-context", content: "valid suspended context sentinel", display: false },
			{ deliverAs: "nextTurn" },
		);
		await source.prompt("valid input");
		expect(requests).toHaveLength(1);
		expect(requests[0]!.filter((text) => text.includes("valid suspended context sentinel"))).toHaveLength(1);
	});

	it.each([
		{ restart: true, recover: false },
		{ restart: true, recover: true },
		{ restart: false, recover: false },
	])(
		"PAPI-318: retains holds set during real refinement disposal drain (restart=$restart, recovery=$recover)",
		async ({ restart, recover }) => {
			const entered = forkInputDeferred();
			const release = forkInputDeferred();
			const planEntered = forkInputDeferred();
			const planRelease = forkInputDeferred();
			const disposalEntered = forkInputDeferred();
			let planningSignal: AbortSignal | undefined;
			let failBuild = false;
			const { runtime, faux } = await createRuntimeForTest(
				(pi) => {
					pi.on("session_before_fork", async () => {
						entered.resolve();
						await release.promise;
					});
					pi.on("session_before_refine", async (event) => {
						planningSignal = event.signal;
						planEntered.resolve();
						await planRelease.promise;
						return { skip: true };
					});
				},
				{
					onCreateRuntime: () => {
						if (failBuild) throw new Error("drain recovery failure");
					},
				},
			);
			await runtime.session.prompt("seed");
			faux.setResponses([fauxAssistantMessage("held reply")]);
			const source = runtime.session;
			const sourceId = source.sessionId;
			source.settingsManager.setHarnessRefinementsEnabled(true);
			const refinement = source.refine({ instructions: "exercise the real disposal drain" }).then(
				() => false,
				() => true,
			);
			await planEntered.promise;
			runtime.setBeforeSessionInvalidate(() => disposalEntered.resolve());
			runtime.setRebindSession((session) => session.bindExtensions({}));
			const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
			const result = fork.then(
				() => "resolved",
				(error: Error) => error.message,
			);
			try {
				await entered.promise;
				await source.steer("refinement-drain held input", undefined, { resumeIfIdle: true });
				const snapshot = source.getSessionActionRecoverySnapshot();
				expect(snapshot.formatVersion).toBe(1);
				release.resolve();
				await disposalEntered.promise;
				expect(runtime.session).toBe(source);
				expect(source.isQueuedInputLineageValid(sourceId)).toBe(true);
				if (restart) source.abortForUpdateRestart();
				else source.requestAbort();
				expect(planningSignal).toBeDefined();
				expect(planningSignal!.aborted).toBe(!restart);
				failBuild = recover;
				planRelease.resolve();
				expect(await refinement).toBe(true);
				expect(await result).toBe(recover ? "drain recovery failure" : "resolved");
				if (recover) {
					failBuild = false;
					await runtime.newSession();
				}
				expect(runtime.session.getSessionActionRecoverySnapshot()).toEqual({
					...(restart ? { formatVersion: 1 } : { formatVersion: 2, userQueueSuspended: true }),
					actions: snapshot.actions,
				});
				expect(conversationMessages(runtime.session).filter((message) => message.role === "user")).toHaveLength(0);
				if (restart) expect(runtime.session.abortAndSendQueued()).toBe(false);
				expect(runtime.session.resumeQueuedWork()).toBe(true);
				await runtime.session.waitForSessionInputIdle();
				expect(
					conversationMessages(runtime.session)
						.filter((message) => message.role === "user")
						.map(getMessageText),
				).toEqual(["refinement-drain held input"]);
			} finally {
				release.resolve();
				planRelease.resolve();
				await refinement;
				await result;
			}
		},
	);

	it.each([
		{ method: "steer" as const, recover: false },
		{ method: "followUp" as const, recover: false },
		{ method: "steer" as const, recover: true },
	])(
		"PAPI-318: preserves initially parked nextTurn context ($method, recovery=$recover)",
		async ({ method, recover }) => {
			const entered = forkInputDeferred();
			const release = forkInputDeferred();
			let failBuild = false;
			const { runtime, faux } = await createRuntimeForTest(
				(pi) => {
					pi.on("session_before_fork", async () => {
						entered.resolve();
						await release.promise;
					});
				},
				{
					onCreateRuntime: () => {
						if (failBuild) throw new Error("parked context build failure");
					},
				},
			);
			await runtime.session.prompt("seed");
			const source = runtime.session;
			const requests: string[][] = [];
			faux.setResponses([
				(context) => {
					requests.push(context.messages.map(getMessageText));
					return fauxAssistantMessage("parked context reply");
				},
			]);
			runtime.setRebindSession((session) => session.bindExtensions({}));
			const fork = runtime.fork(source.getUserMessagesForForking()[0]!.entryId);
			const result = fork.then(
				() => "resolved",
				(error: Error) => error.message,
			);
			try {
				await entered.promise;
				await source.sendCustomMessage(
					{
						customType: "independent-initial-context",
						content: "initial independent prefix sentinel",
						display: false,
					},
					{ deliverAs: "nextTurn" },
				);
				const delivery = source.waitForAgentMessagePromptDelivery("parked-context-owner").then(
					() => "delivered",
					(error: Error) => error.message,
				);
				await source[method]("direct queued context input", undefined, {
					agentMessageId: "parked-context-owner",
					resumeIfIdle: true,
				});
				const snapshot = source.getSessionActionRecoverySnapshot();
				expect(snapshot.actions).toHaveLength(1);
				failBuild = recover;
				release.resolve();
				expect(await result).toBe(recover ? "parked context build failure" : "resolved");
				if (recover) {
					failBuild = false;
					await runtime.newSession();
				}
				expect(await delivery).toBe("delivered");
				await runtime.session.waitForSessionInputIdle();
				expect(requests).toHaveLength(1);
				expect(requests[0]!.filter((text) => text.includes("initial independent prefix sentinel"))).toHaveLength(1);
				expect(
					conversationMessages(runtime.session)
						.filter((message) => message.role === "user")
						.map(getMessageText),
				).toEqual(["direct queued context input"]);
			} finally {
				release.resolve();
				await result;
			}
		},
	);

	it("emits session_before_fork and session_start and honors cancellation", async () => {
		const events: RecordedSessionEvent[] = [];
		let cancelNextFork = false;
		const { runtime } = await createRuntimeForTest((pi: ExtensionAPI) => {
			pi.on("session_before_fork", (event) => {
				events.push(event);
				if (cancelNextFork) {
					cancelNextFork = false;
					return { cancel: true };
				}
			});
			pi.on("session_shutdown", (event) => {
				events.push(event);
			});
			pi.on("session_start", (event) => {
				events.push(event);
			});
		});

		events.length = 0;
		await runtime.session.prompt("hello");
		const userMessage = runtime.session.getUserMessagesForForking()[0]!;
		const previousSessionFile = runtime.session.sessionFile;

		const successResult = await runtime.fork(userMessage.entryId);
		expect(successResult.cancelled).toBe(false);
		expect(successResult.selectedText).toBe("hello");
		await runtime.session.bindExtensions({});
		expect(events).toEqual([
			{ type: "session_before_fork", entryId: userMessage.entryId, position: "before" },
			{ type: "session_shutdown", reason: "fork", targetSessionFile: runtime.session.sessionFile },
			{ type: "session_start", reason: "fork", previousSessionFile },
		]);

		events.length = 0;
		cancelNextFork = true;
		const cancelResult = await runtime.fork(userMessage.entryId);
		expect(cancelResult).toEqual({ cancelled: true });
		expect(events).toEqual([{ type: "session_before_fork", entryId: userMessage.entryId, position: "before" }]);

		events.length = 0;
		cancelNextFork = true;
		const cancelAtResult = await runtime.fork("missing-entry", { position: "at" });
		expect(cancelAtResult).toEqual({ cancelled: true });
		expect(events).toEqual([{ type: "session_before_fork", entryId: "missing-entry", position: "at" }]);
	});

	it("forks before a selected middle prompt and preserves its selection metadata", async () => {
		const { runtime } = await createRuntimeForTest(() => {});
		await runtime.session.prompt("Say one");
		await runtime.session.prompt("Say two");
		await runtime.session.prompt("Say three");
		const userMessages = runtime.session.getUserMessagesForForking();
		expect(userMessages.map((message) => message.text)).toEqual(["Say one", "Say two", "Say three"]);

		const result = await runtime.fork(userMessages[1]!.entryId);

		expect(result).toEqual({ cancelled: false, selectedText: "Say two" });
		expect(
			conversationMessages(runtime.session).map((message) =>
				message.role === "user"
					? typeof message.content === "string"
						? message.content
						: message.content
								.filter((part): part is { type: "text"; text: string } => part.type === "text")
								.map((part) => part.text)
								.join("")
					: message.role,
			),
		).toEqual(["Say one", "assistant"]);
		expect(runtime.session.sessionFile).toBeDefined();
	});

	it("forks before the first prompt in-memory and preserves its selection metadata", async () => {
		const { runtime } = await createRuntimeForTest(() => {}, { inMemory: true });
		await runtime.session.prompt("Say one");
		const userMessages = runtime.session.getUserMessagesForForking();

		const result = await runtime.fork(userMessages[0]!.entryId);

		expect(result).toEqual({ cancelled: false, selectedText: "Say one" });
		expect(conversationMessages(runtime.session)).toEqual([]);
		expect(runtime.session.sessionFile).toBeUndefined();
	});

	it("duplicates the current active branch when forking at the current position", async () => {
		const { runtime } = await createRuntimeForTest(() => {});
		await runtime.session.prompt("hello");
		await runtime.session.prompt("again");

		const beforeMessages = conversationMessages(runtime.session).map((message) => ({
			role: message.role,
			text:
				message.role === "user"
					? typeof message.content === "string"
						? message.content
						: message.content
								.filter((part): part is { type: "text"; text: string } => part.type === "text")
								.map((part) => part.text)
								.join("")
					: undefined,
		}));
		const previousSessionFile = runtime.session.sessionFile;
		const leafId = runtime.session.sessionManager.getLeafId();
		expect(leafId).toBeTruthy();

		const result = await runtime.fork(leafId!, { position: "at" });
		expect(result).toEqual({ cancelled: false, selectedText: undefined });
		expect(runtime.session.sessionFile).not.toBe(previousSessionFile);
		expect(
			conversationMessages(runtime.session).map((message) => ({
				role: message.role,
				text:
					message.role === "user"
						? typeof message.content === "string"
							? message.content
							: message.content
									.filter((part): part is { type: "text"; text: string } => part.type === "text")
									.map((part) => part.text)
									.join("")
						: undefined,
			})),
		).toEqual(beforeMessages);
	});

	it("duplicates the current active branch in-memory when forking at the current position", async () => {
		const { runtime } = await createRuntimeForTest(() => {}, { inMemory: true });

		await runtime.session.prompt("hello");
		await runtime.session.prompt("again");

		const beforeMessages = conversationMessages(runtime.session).map((message) => ({
			role: message.role,
			text:
				message.role === "user"
					? typeof message.content === "string"
						? message.content
						: message.content
								.filter((part): part is { type: "text"; text: string } => part.type === "text")
								.map((part) => part.text)
								.join("")
					: undefined,
		}));
		const leafId = runtime.session.sessionManager.getLeafId();
		expect(leafId).toBeTruthy();
		expect(runtime.session.sessionFile).toBeUndefined();

		const result = await runtime.fork(leafId!, { position: "at" });
		expect(result).toEqual({ cancelled: false, selectedText: undefined });
		expect(runtime.session.sessionFile).toBeUndefined();
		expect(
			conversationMessages(runtime.session).map((message) => ({
				role: message.role,
				text:
					message.role === "user"
						? typeof message.content === "string"
							? message.content
							: message.content
									.filter((part): part is { type: "text"; text: string } => part.type === "text")
									.map((part) => part.text)
									.join("")
						: undefined,
			})),
		).toEqual(beforeMessages);
	});

	it("throws when forking with an invalid entry id", async () => {
		const { runtime } = await createRuntimeForTest(() => {});
		await expect(runtime.fork("missing-entry")).rejects.toThrow("Invalid entry ID for forking");
	});

	it("updates the runtime session cwd on cross-cwd session replacement", async () => {
		const firstDir = join(tmpdir(), `pi-runtime-cwd-a-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		const secondDir = join(tmpdir(), `pi-runtime-cwd-b-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		mkdirSync(firstDir, { recursive: true });
		mkdirSync(secondDir, { recursive: true });
		const { runtime, faux, tempDir } = await createRuntimeForTest(() => {}, { cwd: firstDir });
		const otherAuthStorage = AuthStorage.inMemory();
		otherAuthStorage.setRuntimeApiKey(faux.getModel().provider, "faux-key");
		const otherRuntimeOptions = {
			agentDir: tempDir,
			authStorage: otherAuthStorage,
			resourceLoaderOptions: {
				extensionFactories: [
					(pi: ExtensionAPI) => {
						pi.registerProvider(faux.getModel().provider, {
							baseUrl: faux.getModel().baseUrl,
							apiKey: "faux-key",
							api: faux.api,
							models: faux.models.map((registeredModel) => ({
								id: registeredModel.id,
								name: registeredModel.name,
								api: registeredModel.api,
								reasoning: registeredModel.reasoning,
								input: registeredModel.input,
								cost: registeredModel.cost,
								contextWindow: registeredModel.contextWindow,
								maxTokens: registeredModel.maxTokens,
							})),
						});
					},
				],
				noSkills: true,
				noPromptTemplates: true,
				noThemes: true,
			},
		};
		const createOtherRuntime: CreateAgentSessionRuntimeFactory = async ({
			cwd,
			sessionManager,
			sessionStartEvent,
		}) => {
			const services = await createAgentSessionServices({
				...otherRuntimeOptions,
				cwd,
			});
			return {
				...(await createAgentSessionFromServices({
					services,
					sessionManager,
					sessionStartEvent,
					model: faux.getModel(),
				})),
				services,
				diagnostics: services.diagnostics,
			};
		};
		const otherRuntime = await createAgentSessionRuntime(createOtherRuntime, {
			cwd: secondDir,
			agentDir: tempDir,
			sessionManager: SessionManager.create(secondDir, join(secondDir, "sessions")),
		});
		cleanups.push(async () => {
			await otherRuntime.dispose();
		});
		await otherRuntime.session.prompt("other");
		const otherSessionFile = otherRuntime.session.sessionFile!;
		await otherRuntime.dispose();

		await runtime.switchSession(otherSessionFile);

		expect(realpathSync(runtime.session.sessionManager.getCwd())).toBe(realpathSync(secondDir));
		expect(realpathSync(runtime.cwd)).toBe(realpathSync(secondDir));
	});

	it("restores model and thinking state from the destination session", async () => {
		const { runtime, faux, tempDir } = await createRuntimeForTest(() => {}, {
			bootstrapModel: false,
			bootstrapThinkingLevel: false,
		});
		const otherDir = join(tempDir, "other");
		mkdirSync(otherDir, { recursive: true });
		const otherAuthStorage = AuthStorage.inMemory();
		otherAuthStorage.setRuntimeApiKey(faux.getModel().provider, "faux-key");
		const otherRuntimeOptions = {
			agentDir: tempDir,
			authStorage: otherAuthStorage,
			resourceLoaderOptions: {
				extensionFactories: [
					(pi: ExtensionAPI) => {
						pi.registerProvider(faux.getModel().provider, {
							baseUrl: faux.getModel().baseUrl,
							apiKey: "faux-key",
							api: faux.api,
							models: faux.models.map((registeredModel) => ({
								id: registeredModel.id,
								name: registeredModel.name,
								api: registeredModel.api,
								reasoning: registeredModel.reasoning,
								input: registeredModel.input,
								cost: registeredModel.cost,
								contextWindow: registeredModel.contextWindow,
								maxTokens: registeredModel.maxTokens,
							})),
						});
					},
				],
				noSkills: true,
				noPromptTemplates: true,
				noThemes: true,
			},
		};
		const createOtherRuntime: CreateAgentSessionRuntimeFactory = async ({
			cwd,
			sessionManager,
			sessionStartEvent,
		}) => {
			const services = await createAgentSessionServices({
				...otherRuntimeOptions,
				cwd,
			});
			return {
				...(await createAgentSessionFromServices({
					services,
					sessionManager,
					sessionStartEvent,
					model: faux.getModel(),
				})),
				services,
				diagnostics: services.diagnostics,
			};
		};
		const otherRuntime = await createAgentSessionRuntime(createOtherRuntime, {
			cwd: otherDir,
			agentDir: tempDir,
			sessionManager: SessionManager.create(otherDir, join(otherDir, "sessions")),
		});
		cleanups.push(async () => {
			await otherRuntime.dispose();
		});
		await otherRuntime.session.setModel(faux.getModel("faux-2")!);
		otherRuntime.session.setThinkingLevel("off");
		await otherRuntime.session.prompt("hello");
		const targetSessionFile = otherRuntime.session.sessionFile!;
		await otherRuntime.dispose();

		await runtime.switchSession(targetSessionFile);

		expect(runtime.session.model?.id).toBe("faux-2");
		expect(runtime.session.thinkingLevel).toBe("off");
	});

	it("runs beforeSessionInvalidate after session_shutdown and before rebindSession", async () => {
		const phases: string[] = [];
		const { runtime } = await createRuntimeForTest((pi: ExtensionAPI) => {
			pi.on("session_shutdown", () => {
				phases.push("session_shutdown");
			});
		});
		const oldSession = runtime.session;
		runtime.setBeforeSessionInvalidate(() => {
			phases.push("beforeSessionInvalidate");
			expect(oldSession.extensionRunner.createContext().cwd).toBe(oldSession.sessionManager.getCwd());
		});
		runtime.setRebindSession(async () => {
			phases.push("rebindSession");
		});

		await runtime.newSession();

		expect(phases).toEqual(["session_shutdown", "beforeSessionInvalidate", "rebindSession"]);
		expect(() => oldSession.extensionRunner.createContext().cwd).toThrow("stale after session replacement or reload");
		runtime.setBeforeSessionInvalidate(undefined);
		runtime.setRebindSession(undefined);
	});

	it("releases a replacement lease when current-session teardown fails", async () => {
		vi.stubEnv(SESSION_LEASES_ENABLED_ENV, "1");
		vi.stubEnv(SESSION_LEASE_OWNER_ID_ENV, "runtime-events");
		const { runtime } = await createRuntimeForTest(() => {});
		runtime.setBeforeSessionInvalidate(() => {
			throw new Error("teardown failed");
		});

		await expect(runtime.newSession()).rejects.toThrow("teardown failed");
		runtime.setBeforeSessionInvalidate(undefined);
		const leaseRoot = join(runtime.services.agentDir, "session-leases");
		expect(readdirSync(leaseRoot).filter((entry) => entry.endsWith(".lock"))).toHaveLength(1);
	});

	/**
	 * The runtime rebinds extensions before `withSession` runs, the callback targets the replacement
	 * session, and stale pi/ctx handles from the replaced session stop working.
	 */
	describe("regression #2860: replaced session callbacks", () => {
		/** Re-create the production rebind wiring so command contexts can replace the live session. */
		async function bindCommandContextActions(runtime: AgentSessionRuntime): Promise<void> {
			const rebindSession = async (): Promise<void> => {
				const session = runtime.session;
				await session.bindExtensions({
					commandContextActions: {
						waitForIdle: () => session.agent.waitForIdle(),
						newSession: async (options) => runtime.newSession(options),
						fork: async (entryId, options) => ({ cancelled: (await runtime.fork(entryId, options)).cancelled }),
						navigateTree: async (targetId, options) => ({
							cancelled: (await session.navigateTree(targetId, { ...options })).cancelled,
						}),
						switchSession: async (sessionPath, options) => runtime.switchSession(sessionPath, options),
						reload: async () => {
							await session.reload();
						},
					},
				});
			};
			runtime.setRebindSession(rebindSession);
			await rebindSession();
		}

		function conversation(runtime: AgentSessionRuntime): string[] {
			return conversationMessages(runtime.session).map((message) => `${message.role}:${getMessageText(message)}`);
		}

		it("rebinds before withSession, targets the replacement session, and invalidates stale pi/ctx", async () => {
			const events: string[] = [];
			let staleCtxThrows = false;
			let stalePiThrows = false;
			let oldSessionFile: string | undefined;
			let replacementSessionFile: string | undefined;
			let instanceId = 0;
			const { runtime, faux } = await createRuntimeForTest((pi: ExtensionAPI) => {
				const currentInstance = ++instanceId;
				pi.on("session_start", () => {
					events.push(`start:${currentInstance}`);
				});
				pi.on("session_shutdown", () => {
					events.push(`shutdown:${currentInstance}`);
				});
				pi.registerCommand("repro", {
					description: "repro",
					handler: async (_args, ctx) => {
						oldSessionFile = ctx.sessionManager.getSessionFile();
						await ctx.newSession({
							parentSession: oldSessionFile,
							withSession: async (replacedCtx) => {
								events.push(`with:${currentInstance}`);
								replacementSessionFile = replacedCtx.sessionManager.getSessionFile();
								try {
									ctx.sessionManager.getSessionFile();
								} catch {
									staleCtxThrows = true;
								}
								try {
									pi.sendUserMessage("stale message");
								} catch {
									stalePiThrows = true;
								}
								await replacedCtx.sendUserMessage("Hello from the new session!");
							},
						});
					},
				});
			});
			faux.setResponses([fauxAssistantMessage("hello reply")]);
			await bindCommandContextActions(runtime);
			// The shared harness binds extensions once before the rebind wiring; start from that point.
			events.length = 0;

			await runtime.session.prompt("/repro");

			expect(events).toEqual(["shutdown:1", "start:2", "with:1"]);
			expect(replacementSessionFile).toBeDefined();
			expect(replacementSessionFile).not.toBe(oldSessionFile);
			expect([staleCtxThrows, stalePiThrows]).toEqual([true, true]);
			expect(conversation(runtime)).toEqual(["user:Hello from the new session!", "assistant:hello reply"]);
		});

		it.each(["new", "fork", "switch"] as const)(
			"PAPI-318: committed %s callback can replace through its fresh public context",
			async (method) => {
				let target = "";
				const committedIds: string[] = [];
				const { runtime } = await createRuntimeForTest((pi) => {
					pi.registerCommand("replace-again", {
						description: "replace from the committed callback",
						handler: async (_args, ctx) => {
							const options = {
								withSession: async (next: ReplacedSessionContext) => {
									committedIds.push(next.sessionManager.getSessionId());
									expect((await next.newSession()).cancelled).toBe(false);
								},
							};
							if (method === "new") await ctx.newSession(options);
							else if (method === "switch") await ctx.switchSession(target, options);
							else {
								const leaf = ctx.sessionManager.getLeafId();
								if (!leaf) throw new Error("Missing fork leaf");
								await ctx.fork(leaf, { ...options, position: "at" });
							}
						},
					});
				});
				await bindCommandContextActions(runtime);
				await runtime.session.prompt("seed");
				target = runtime.session.sessionFile!;
				if (method === "switch") {
					await runtime.newSession();
					await runtime.session.prompt("second seed");
				}
				const replacements: string[] = [];
				const unsubscribe = runtime.onSessionReplaced((session) => {
					replacements.push(session.sessionId);
				});
				try {
					await runtime.session.prompt("/replace-again");
					expect(replacements).toHaveLength(2);
					expect(committedIds).toEqual([replacements[0]]);
					expect(runtime.session.sessionId).toBe(replacements[1]);
					expect(replacements[1]).not.toBe(replacements[0]);
					expect(conversation(runtime)).toEqual([]);
				} finally {
					unsubscribe();
				}
			},
		);

		it.each([false, true])(
			"PAPI-318: committed callback failure=%s cannot release a newer replacement owner",
			async (failCallback) => {
				const entered = forkInputDeferred();
				const release = forkInputDeferred();
				const { runtime } = await createRuntimeForTest(() => {});
				await bindCommandContextActions(runtime);
				let binds = 0;
				const replacements: string[] = [];
				const unsubscribe = runtime.onSessionReplaced((session) => {
					replacements.push(session.sessionId);
				});
				runtime.setRebindSession(async (session) => {
					await session.bindExtensions({});
					if (++binds === 2) {
						entered.resolve();
						await release.promise;
					}
				});
				let nested: Promise<{ cancelled: boolean }> | undefined;
				try {
					const result = runtime.session.createReplacedSessionContext().newSession({
						withSession: async (next) => {
							await next.sendUserMessage("nested fork seed");
							const leaf = next.sessionManager.getLeafId();
							if (!leaf) throw new Error("Missing nested fork leaf");
							nested = runtime.fork(leaf, { position: "at" });
							await entered.promise;
							if (failCallback) throw new Error("committed callback failed");
						},
					});
					if (failCallback) await expect(result).rejects.toThrow("committed callback failed");
					else expect(await result).toEqual({ cancelled: false });
					await expect(runtime.newSession()).rejects.toThrow("Session replacement is already in progress");
					expect(replacements).toHaveLength(1);
					release.resolve();
					if (!nested) throw new Error("Nested replacement was not started");
					expect(await nested).toMatchObject({ cancelled: false });
					expect(replacements).toHaveLength(2);
					expect(runtime.session.sessionId).toBe(replacements[1]);
					expect(conversation(runtime)).toEqual(["user:nested fork seed", "assistant:one"]);
					await runtime.newSession();
					expect(replacements).toHaveLength(3);
				} finally {
					release.resolve();
					await nested;
					unsubscribe();
				}
			},
		);

		it("supports withSession for fork", async () => {
			const { runtime, faux } = await createRuntimeForTest((pi: ExtensionAPI) => {
				pi.registerCommand("fork-it", {
					description: "fork-it",
					handler: async (_args, ctx) => {
						const leafId = ctx.sessionManager.getLeafId();
						if (!leafId) throw new Error("Missing leaf id");
						await ctx.fork(leafId, {
							position: "at",
							withSession: async (replacedCtx) => {
								await replacedCtx.sendUserMessage("fork callback message");
							},
						});
					},
				});
			});
			faux.setResponses([fauxAssistantMessage("seed reply"), fauxAssistantMessage("fork reply")]);
			await bindCommandContextActions(runtime);

			await runtime.session.prompt("seed");
			await runtime.session.prompt("/fork-it");

			expect(conversation(runtime)).toEqual([
				"user:seed",
				"assistant:seed reply",
				"user:fork callback message",
				"assistant:fork reply",
			]);
		});

		it("supports withSession for switchSession", async () => {
			let targetSessionPath = "";
			const { runtime, faux } = await createRuntimeForTest((pi: ExtensionAPI) => {
				pi.registerCommand("switch-it", {
					description: "switch-it",
					handler: async (_args, ctx) => {
						await ctx.switchSession(targetSessionPath, {
							withSession: async (replacedCtx) => {
								await replacedCtx.sendUserMessage("switch callback message");
							},
						});
					},
				});
			});
			faux.setResponses([
				fauxAssistantMessage("root reply"),
				fauxAssistantMessage("target reply"),
				fauxAssistantMessage("switch reply"),
			]);
			await bindCommandContextActions(runtime);

			await runtime.session.prompt("root");
			const originalSessionPath = runtime.session.sessionFile;
			expect((await runtime.newSession()).cancelled).toBe(false);
			await runtime.session.prompt("target");
			targetSessionPath = runtime.session.sessionFile!;
			await runtime.switchSession(originalSessionPath!);

			await runtime.session.prompt("/switch-it");

			expect(runtime.session.sessionFile).toBe(targetSessionPath);
			expect(conversation(runtime)).toEqual([
				"user:target",
				"assistant:target reply",
				"user:switch callback message",
				"assistant:switch reply",
			]);
		});
	});
});

it("PAPI-56 uses renewed credentials on the next request without changing the selected route", async () => {
	// SDK startup can fetch the MCP catalog; keep the fixture offline.
	const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Offline test fixture"));
	const provider = "faux-papi-56-selected";
	const otherProvider = "faux-papi-56-unrelated";
	let harness: Harness | undefined;
	let session: AgentSession | undefined;
	try {
		harness = await createHarness({ provider, withConfiguredAuth: false });
		const model = harness.getModel();
		const authPath = join(testHome, "auth.json");
		const writer = AuthStorage.create(authPath);
		const expires = Date.now() + 60 * 60 * 1000;
		const credential = (accountId: string, access: string): OAuthCredential => ({
			type: "oauth",
			accountId,
			access,
			refresh: `synthetic-refresh-${access}`,
			expires,
		});
		const initial = credential("selected", "synthetic-selected-original");
		const renewed = credential("selected", "synthetic-selected-renewed");
		writer.set(provider, initial);
		writer.set(otherProvider, credential("unrelated", "synthetic-unrelated-original"));
		const authStorage = AuthStorage.create(authPath);
		const modelRegistry = ModelRegistry.inMemory(authStorage);
		const refreshToken = vi.fn(async () => {
			throw new Error("The fixture credentials have not expired");
		});
		registerOAuthProvider({
			id: provider,
			name: "PAPI-56 faux OAuth provider",
			login: async () => {
				throw new Error("Unexpected login");
			},
			refreshToken,
			getApiKey: (credentials) => credentials.access,
		});
		const route = { provider, api: model.api, id: model.id, baseUrl: model.baseUrl };
		const routes: Array<typeof route> = [];
		const keys: Array<string | undefined> = [];
		const capture: FauxResponseFactory = (_context, options, _state, requestModel) => {
			const { provider, api, id, baseUrl } = requestModel;
			routes.push({ provider, api, id, baseUrl });
			keys.push(options?.apiKey);
			return fauxAssistantMessage("ok");
		};
		harness.setResponses([capture, capture, capture, capture]);
		({ session } = await createAgentSession({
			cwd: harness.tempDir,
			agentDir: testHome,
			authStorage,
			modelRegistry,
			model,
			resourceLoader: createTestResourceLoader(),
			sessionManager: SessionManager.inMemory(harness.tempDir),
			settingsManager: SettingsManager.inMemory(),
		}));

		await session.prompt("Initial request");
		writer.set(otherProvider, credential("unrelated", "synthetic-unrelated-renewed"));
		await session.prompt("Request after unrelated account renewal");
		writer.set(provider, renewed);
		await session.prompt("Request after selected account renewal");

		expect(keys.slice(0, 2)).toEqual([initial.access, initial.access]);
		expect(keys[2]).toBe(renewed.access);

		writer.set(provider, credential("different", "synthetic-different-account"));
		await session.prompt("Request after a different account is selected in the writer");

		expect(routes).toEqual([route, route, route, route]);
		expect(keys[3]).toBe(renewed.access);
		expect(refreshToken).not.toHaveBeenCalled();
	} finally {
		await session?.disposeAsync();
		harness?.cleanup();
		unregisterOAuthProvider(provider);
		fetch.mockRestore();
	}
});

describe("PAPI-27 AgentSession ipython deadlines", () => {
	it.each([
		{ name: "default code-only call", settings: {}, timeout: undefined, limitMs: 60_000 },
		{
			name: "configured milliseconds above 180 seconds",
			settings: { pythonCellTimeoutMs: 240_001 },
			timeout: undefined,
			limitMs: 240_001,
		},
		{
			name: "zero disables even an explicit override",
			settings: { pythonCellTimeoutMs: 0 },
			timeout: 1,
			limitMs: undefined,
		},
		{ name: "explicit seconds override", settings: { pythonCellTimeoutMs: 240_001 }, timeout: 1, limitMs: 1_000 },
	])("enforces $name at the offline model boundary", async ({ settings, timeout, limitMs }) => {
		const python = await persistentShellTestPython();
		const reached = createDeferred<void>();
		const release = createDeferred<void>();
		let harness: Harness | undefined;
		let manager: ReplKernelManager | undefined;
		let prompt: Promise<void> | undefined;
		const modelResults: string[] = [];
		const observedErrors: boolean[] = [];
		try {
			harness = await createHarness({
				settings,
				persistSession: true,
				extensionFactories:
					limitMs === 240_001
						? [
								(pi) => {
									pi.on("tool_result", (event) => {
										observedErrors.push(event.isError);
									});
								},
							]
						: undefined,
			});
			manager = new ReplKernelManager({
				python,
				cwd: harness.tempDir,
				env: { PYTHONPATH: resolve(import.meta.dirname, "../../../../prime-agent-runtime/src") },
				hostHandlers: {
					test_barrier: async () => {
						reached.resolve();
						await release.promise;
						return {};
					},
				},
			});
			await manager.start();
			// Select this test's real kernel; retain the built-in tool and its actual execution/results.
			vi.spyOn(IpythonKernelProvisioner.prototype, "ensure").mockResolvedValue(manager);
			harness.setResponses([
				fauxAssistantMessage(fauxToolCall("ipython", { code: "x = 41\nx + 1" }, { id: "short" }), {
					stopReason: "toolUse",
				}),
				(context) => {
					modelResults.push(getMessageText(context.messages.at(-1)));
					return fauxAssistantMessage("short complete");
				},
			]);
			await harness.session.prompt("Run a short Python cell.");
			expect(modelResults).toEqual(["42"]);
			expect(harness.session.messages.find((message) => message.role === "toolResult")).toMatchObject({
				isError: false,
			});

			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
			const args = {
				code: "from rlm import host_request\nprint('before limit')\nawait host_request('test_barrier')\nx + 1",
				...(timeout === undefined ? {} : { timeout }),
			};
			harness.setResponses([
				fauxAssistantMessage(fauxToolCall("ipython", args, { id: "bounded" }), { stopReason: "toolUse" }),
				(context) => {
					modelResults.push(getMessageText(context.messages.at(-1)));
					return fauxAssistantMessage("outcome inspected");
				},
			]);
			prompt = harness.session.prompt("Run the waiting Python cell and inspect its result.");
			void prompt.catch(() => undefined);
			await reached.promise;
			if (limitMs === 240_001) {
				await vi.advanceTimersByTimeAsync(180_001);
				expect(harness.eventsOfType("tool_execution_end")).toHaveLength(1);
				await vi.advanceTimersByTimeAsync(61_000);
			} else {
				await vi.advanceTimersByTimeAsync((limitMs ?? 300_000) + 1_000);
			}
			// Also settles missing-wiring production: success after this release must fail the timeout assertions.
			release.resolve();
			await prompt;
			const result = harness.session.messages.filter((message) => message.role === "toolResult").at(-1);
			if (limitMs === undefined) {
				expect(result).toMatchObject({ isError: false });
				expect(modelResults[1]).toMatch(/before limit\s+42/);
				expect(result).not.toHaveProperty("details.cellTimeout");
			} else {
				expect(result).toMatchObject({ isError: true, details: { status: "error", cellTimeout: { limitMs } } });
				expect(modelResults[1]).toContain(`${limitMs} ms wall-time limit`);
				expect(modelResults[1]).toContain("before limit");
			}
			expect(observedErrors).toEqual(limitMs === 240_001 ? [false, true] : []);
			harness.sessionManager.flushNow();
			const saved = SessionManager.open(harness.sessionManager.getSessionFile()!).buildSessionContext().messages;
			expect(saved.filter((message) => message.role === "toolResult")).toEqual(
				harness.session.messages.filter((message) => message.role === "toolResult"),
			);
			const shortCall = saved.find((message) => message.role === "assistant");
			expect(shortCall).toMatchObject({
				content: [{ type: "toolCall", name: "ipython", arguments: { code: "x = 41\nx + 1" } }],
			});
		} finally {
			release.resolve();
			vi.useRealTimers();
			await manager?.shutdown();
			await prompt?.catch(() => undefined);
			await harness?.session.disposeAsync();
			harness?.cleanup();
			vi.restoreAllMocks();
		}
	});
});

describe("ENG-4620 fast mode settings", () => {
	let harness: Harness | undefined;
	const fastModeSessions: AgentSession[] = [];

	afterEach(() => {
		for (const session of fastModeSessions.splice(0)) {
			session.dispose();
		}
		harness?.cleanup();
		harness = undefined;
	});

	/** Codex models support the priority tier; gpt-5.3 and gpt-4-turbo do not. */
	async function createFastModeHarness(
		models: string[],
		options: { api?: string; provider?: string; persistSession?: boolean } = {},
	): Promise<Harness> {
		harness = await createHarness({
			api: options.api ?? "openai-codex-responses",
			provider: options.provider ?? "openai-codex",
			models: models.map((id) => ({ id })),
			persistSession: options.persistSession,
		});
		return harness;
	}

	function createFastModeSession(
		current: Harness,
		modelId?: string,
		sessionManager = SessionManager.inMemory(current.tempDir),
	) {
		return createAgentSession({
			cwd: current.tempDir,
			authStorage: current.authStorage,
			model: modelId === undefined ? current.getModel() : current.getModel(modelId),
			resourceLoader: createTestResourceLoader(),
			sessionManager,
			settingsManager: current.settingsManager,
		});
	}

	it.each([
		{
			name: "explicit model selection clamps an unsupported model and restores the preference",
			api: "openai-codex-responses",
			provider: "openai-codex",
			models: ["gpt-5.4", "gpt-5.3"],
			switchTo: async (current: Harness, modelId: string) => {
				await current.session.setModel(current.getModel(modelId)!);
				return current.session.serviceTier;
			},
		},
		{
			name: "cycling models returns the effective service tier",
			api: "openai-codex-responses",
			provider: "openai-codex",
			models: ["gpt-5.4", "gpt-5.3"],
			switchTo: async (current: Harness, modelId: string) => {
				current.session.setScopedModels(current.models.map((model) => ({ model })));
				const result = await current.session.cycleModel();
				expect(result?.model.id).toBe(modelId);
				return result?.serviceTier;
			},
		},
		{
			name: "OpenAI API-key models admit fast mode and clamp unsupported ones",
			api: "openai-responses",
			provider: "openai",
			models: ["gpt-5.5", "gpt-4-turbo"],
			switchTo: async (current: Harness, modelId: string) => {
				await current.session.setModel(current.getModel(modelId)!);
				return current.session.serviceTier;
			},
		},
	])("$name", async ({ api, provider, models, switchTo }) => {
		const [supported, unsupported] = models as [string, string];
		const current = await createFastModeHarness(models, { api, provider });

		current.session.setServiceTier("priority");
		expect(current.session.serviceTier).toBe("priority");

		expect(await switchTo(current, unsupported)).toBe("default");
		// The clamp is transient: the saved preference is untouched.
		expect(current.settingsManager.getDefaultServiceTier()).toBe("priority");

		expect(await switchTo(current, supported)).toBe("priority");
	});

	it("a clamped tier request keeps the requested preference for the parent and its children", async () => {
		const current = await createFastModeHarness(["gpt-5.5", "gpt-4-turbo"], {
			api: "openai-responses",
			provider: "openai",
		});

		current.session.setServiceTier("priority");
		expect(current.settingsManager.getDefaultServiceTier()).toBe("priority");

		await current.session.setModel(current.getModel("gpt-4-turbo")!);
		expect(current.session.serviceTier).toBe("default");

		current.session.setServiceTier("flex");
		expect(current.session.serviceTier).toBe("default");
		expect(current.settingsManager.getDefaultServiceTier()).toBe("priority");

		current.setResponses([fauxAssistantMessage("child answer")]);
		const published = new Promise<string>((resolve) =>
			current.session.subscribe((event) => {
				if (event.type === "rlm_child_update" && event.child.status === "running") resolve(event.child.id);
			}),
		);
		void current.session.runRlmChild("do the work", { model: "openai/gpt-5.5" });
		const child = current.session.getRlmChildSession(await published);
		expect(child!.sessionManager.buildSessionContext().serviceTier).toBe("flex");
		await current.session.setModel(current.getModel("gpt-5.5")!);
		expect(current.session.serviceTier).toBe("flex");
	});

	it("persists the preference across settings manager restarts", async () => {
		const current = await createFastModeHarness(["gpt-5.4"]);
		const agentDir = join(current.tempDir, "agent");
		const settingsManager = SettingsManager.create(current.tempDir, agentDir);

		settingsManager.setDefaultServiceTier("priority");
		await settingsManager.flush();

		expect(SettingsManager.create(current.tempDir, agentDir).getDefaultServiceTier()).toBe("priority");
	});

	it("uses the saved preference for new sessions and preserves it across tree navigation", async () => {
		const current = await createFastModeHarness(["gpt-5.4"]);
		const targetId = current.sessionManager.appendMessage(userMsg("first"));
		current.sessionManager.appendMessage(assistantMsg("reply"));
		current.session.setServiceTier("priority");
		current.sessionManager.appendMessage(userMsg("second"));
		expect(current.settingsManager.getDefaultServiceTier()).toBe("priority");

		await current.session.navigateTree(targetId, { summarize: false });
		expect(current.session.serviceTier).toBe("priority");

		const { session } = await createFastModeSession(current);
		fastModeSessions.push(session);
		expect(session.serviceTier).toBe("priority");

		session.setServiceTier("default");
		const { session: nextSession } = await createFastModeSession(current);
		fastModeSessions.push(nextSession);
		expect(nextSession.serviceTier).toBe("default");
	});

	it.each([
		{
			name: "a temporary clamp is not persisted into a resumed session",
			persistSession: true,
			setup: async (current: Harness) => {
				current.sessionManager.appendMessage(userMsg("hello"));
				current.session.setServiceTier("priority");
				await current.session.setModel(current.getModel("gpt-5.3")!);
				expect(current.session.serviceTier).toBe("default");
				current.session.dispose();
				return current.sessionManager;
			},
		},
		{
			name: "a new session starting on an unsupported model still stores the preference",
			persistSession: false,
			setup: async (current: Harness) => {
				const sessionManager = SessionManager.inMemory(current.tempDir);
				current.settingsManager.setDefaultServiceTier("priority");
				const { session } = await createFastModeSession(current, "gpt-5.3", sessionManager);
				fastModeSessions.push(session);
				expect(session.serviceTier).toBe("default");
				session.dispose();
				return sessionManager;
			},
		},
	])("$name", async ({ persistSession, setup }) => {
		const current = await createFastModeHarness(["gpt-5.4", "gpt-5.3"], { persistSession });

		const sessionManager = await setup(current);

		expect(sessionManager.buildSessionContext().serviceTier).toBe("priority");
		const { session: supportedSession } = await createFastModeSession(current, "gpt-5.4", sessionManager);
		fastModeSessions.push(supportedSession);
		expect(supportedSession.serviceTier).toBe("priority");
	});
});
