import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Agent } from "@earendil-works/pi-agent-core";
import { type AssistantMessage, type AssistantMessageEvent, EventStream, type Model } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { AgentSession } from "../src/core/agent-session.js";
import {
	AgentSessionRuntime,
	type CreateAgentSessionRuntimeFactory,
	createAgentSessionFromServices,
	createAgentSessionServices,
} from "../src/core/agent-session-runtime.js";
import { AuthStorage } from "../src/core/auth-storage.js";
import * as kernelBootstrap from "../src/core/kernel/bootstrap.js";
import { createDeferred, ReplKernelManager } from "../src/core/kernel/index.js";
import type { SnapshotResult } from "../src/core/kernel/state-snapshot.js";
import { ModelRegistry } from "../src/core/model-registry.js";
import { SessionManager } from "../src/core/session-manager.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import { InProcessAgentConnection } from "../src/modes/agent-connection/in-process-agent-connection.js";
import { runRpcMode, runRpcModeWithConnection } from "../src/modes/rpc/rpc-mode.js";
import { getCodingAgentFixtureModel } from "./fixture-models.js";
import { persistentShellTestPython } from "./fixtures/persistent-shell-runtime.js";
import { createHarness } from "./suite/harness.js";
import { createTestResourceLoader } from "./utilities.js";

const rpcIo = vi.hoisted(() => ({
	outputLines: [] as string[],
	lineHandler: undefined as ((line: string) => void) | undefined,
	onInputReady: undefined as (() => void) | undefined,
	onOutput: undefined as ((line: string) => void) | undefined,
}));

vi.mock("../src/core/output-guard.js", () => ({
	takeOverStdout: vi.fn(),
	writeRawStdout: (line: string) => {
		rpcIo.outputLines.push(line);
		rpcIo.onOutput?.(line);
	},
}));

vi.mock("../src/modes/interactive/theme/theme.js", () => ({ theme: {} }));

vi.mock("../src/modes/rpc/jsonl.js", () => ({
	attachJsonlLineReader: vi.fn((_stream: NodeJS.ReadableStream, onLine: (line: string) => void) => {
		rpcIo.lineHandler = onLine;
		rpcIo.onInputReady?.();
		return () => {};
	}),
	serializeJsonLine: (value: unknown) => `${JSON.stringify(value)}\n`,
}));

class MockAssistantStream extends EventStream<AssistantMessageEvent, AssistantMessage> {
	constructor() {
		super(
			(event) => event.type === "done" || event.type === "error",
			(event) => {
				if (event.type === "done") return event.message;
				if (event.type === "error") return event.error;
				throw new Error("Unexpected event type");
			},
		);
	}
}

function createAssistantMessage(text: string): AssistantMessage {
	return {
		role: "assistant",
		content: [{ type: "text", text }],
		api: "anthropic-messages",
		provider: "anthropic",
		model: "claude-sonnet-4-5",
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "stop",
		timestamp: Date.now(),
	};
}

type ParsedOutputLine = Record<string, unknown>;

function parseOutputLines(outputLines: string[]): ParsedOutputLine[] {
	return outputLines
		.flatMap((line) => line.split("\n"))
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as ParsedOutputLine);
}

function getPromptResponses(outputLines: string[], id: string): ParsedOutputLine[] {
	return parseOutputLines(outputLines).filter(
		(record) => record.id === id && record.type === "response" && record.command === "prompt",
	);
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function createRuntimeHost(options: { withAuth: boolean; responseDelayMs: number; model?: Model<any> }): {
	runtimeHost: AgentSessionRuntime;
	session: AgentSession;
	cleanup: () => Promise<void>;
} {
	const tempDir = join(tmpdir(), `pi-rpc-prompt-${Date.now()}-${Math.random().toString(36).slice(2)}`);
	mkdirSync(tempDir, { recursive: true });

	const model = options.model ?? getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5");
	if (!model) {
		throw new Error("Test model not found");
	}

	const agent = new Agent({
		getApiKey: () => "test-key",
		initialState: {
			model,
			systemPrompt: "Test",
			tools: [],
		},
		streamFn: (_model, _context, _options) => {
			const stream = new MockAssistantStream();
			queueMicrotask(() => {
				stream.push({ type: "start", partial: createAssistantMessage("") });
				setTimeout(() => {
					stream.push({ type: "done", reason: "stop", message: createAssistantMessage("done") });
				}, options.responseDelayMs);
			});
			return stream;
		},
	});

	const sessionManager = SessionManager.inMemory();
	const settingsManager = SettingsManager.create(tempDir, tempDir);
	const authStorage = AuthStorage.create(join(tempDir, "auth.json"));
	const modelRegistry = ModelRegistry.create(authStorage, tempDir);
	if (options.withAuth) {
		authStorage.setRuntimeApiKey("anthropic", "test-key");
	}

	const session = new AgentSession({
		agent,
		sessionManager,
		settingsManager,
		cwd: tempDir,
		modelRegistry,
		resourceLoader: createTestResourceLoader(),
	});

	const runtimeHost = {
		session,
		newSession: vi.fn(async () => ({ cancelled: true })),
		switchSession: vi.fn(async () => ({ cancelled: true })),
		fork: vi.fn(async () => ({ cancelled: true, selectedText: "" })),
		dispose: vi.fn(async () => {}),
		setRebindSession: vi.fn(),
	} as unknown as AgentSessionRuntime;

	return {
		runtimeHost,
		session,
		cleanup: async () => {
			try {
				if (session.isStreaming) {
					await session.abort();
				}
			} catch {
				// ignore test cleanup failures
			}
			session.dispose();
			if (existsSync(tempDir)) {
				rmSync(tempDir, { recursive: true });
			}
		},
	};
}

async function startRpcMode(options: { withAuth: boolean; responseDelayMs: number; model?: Model<any> }): Promise<{
	lineHandler: (line: string) => void;
	session: AgentSession;
	cleanup: () => Promise<void>;
}> {
	rpcIo.outputLines = [];
	rpcIo.lineHandler = undefined;

	const { runtimeHost, session, cleanup } = createRuntimeHost(options);
	void runRpcMode(runtimeHost);
	await vi.waitFor(() => expect(rpcIo.lineHandler).toBeDefined());

	return { lineHandler: rpcIo.lineHandler!, session, cleanup };
}

describe("RPC prompt response semantics", () => {
	describe("PAPI-197 final namespace RPC reopen", () => {
		it("waits for the active same-file final snapshot before restoring the latest variable", async () => {
			const python = await persistentShellTestPython(process.env.PRIME_AGENT_KERNEL_PYTHON);
			const selectPython = vi.spyOn(kernelBootstrap, "ensureKernelPython").mockResolvedValue(python);
			const initial = await createHarness({ persistSession: true });
			const inputReady = createDeferred<void>();
			const snapshotEntered = createDeferred<void>();
			const snapshotRelease = createDeferred<void>();
			onTestFinished(() => snapshotRelease.resolve());
			const responses = new Map<string, ReturnType<typeof createDeferred<ParsedOutputLine>>>();
			const signals = ["SIGTERM", "SIGHUP"] as const;
			const originalSignals = new Map(signals.map((signal) => [signal, process.listeners(signal)]));
			const originalEnd = process.stdin.listeners("end");
			const services = await createAgentSessionServices({
				cwd: initial.tempDir,
				agentDir: initial.tempDir,
				authStorage: initial.authStorage,
				telemetryDisabled: true,
				resourceLoaderOptions: { noExtensions: true, noSkills: true, noPromptTemplates: true },
			});
			const build: CreateAgentSessionRuntimeFactory = async (options) => {
				const created = await createAgentSessionFromServices({
					services,
					sessionManager: options.sessionManager,
					model: initial.getModel(),
					tools: ["ipython"],
					prewarmIpythonKernel: false,
				});
				return { ...created, services, diagnostics: [] };
			};
			const runtime = new AgentSessionRuntime(initial.session, services, build);
			const connection = new InProcessAgentConnection(runtime);
			let released = false;
			let prematureRestore = false;
			let reopen: Promise<ParsedOutputLine> | undefined;
			let sourceManager: ReplKernelManager | undefined;
			const execute = async (code: string) => {
				const tool = runtime.session.agent.state.tools.find((tool) => tool.name === "ipython");
				if (!tool) throw new Error("Missing real ipython tool");
				const result = await tool.execute("p197-rpc", { code });
				expect(result).not.toHaveProperty("isError", true);
				return result.content;
			};
			try {
				initial.sessionManager.flushNow();
				const file = initial.session.sessionFile!;
				expect(existsSync(file)).toBe(true);
				await execute("p197_last = 41");
				const manager = Reflect.get(initial.session, "_ipythonKernelProvisioner").manager as ReplKernelManager;
				sourceManager = manager;
				await manager.snapshotState();
				const captureOwner = manager as unknown as {
					captureSnapshot(options?: { executionTimeoutMs?: number }): Promise<SnapshotResult | null>;
				};
				const capture = captureOwner.captureSnapshot.bind(manager);
				vi.spyOn(captureOwner, "captureSnapshot").mockImplementation(async (options) => {
					if (options?.executionTimeoutMs !== undefined) {
						snapshotEntered.resolve();
						await snapshotRelease.promise;
					}
					return capture(options);
				});
				const restore = ReplKernelManager.prototype.restoreState;
				vi.spyOn(ReplKernelManager.prototype, "restoreState").mockImplementation(function (
					this: ReplKernelManager,
					...args
				) {
					if (this !== manager && !released) prematureRestore = true;
					return restore.apply(this, args);
				});
				rpcIo.onInputReady = () => inputReady.resolve();
				rpcIo.onOutput = (line) => {
					const value = JSON.parse(line) as ParsedOutputLine;
					if (typeof value.id === "string" && value.type === "response") responses.get(value.id)?.resolve(value);
				};
				for (const signal of signals) originalSignals.set(signal, process.listeners(signal));
				void runRpcModeWithConnection(connection);
				await inputReady.promise;
				const request = (id: string, command: object) => {
					const done = createDeferred<ParsedOutputLine>();
					responses.set(id, done);
					rpcIo.lineHandler!(JSON.stringify({ id, ...command }));
					return done.promise;
				};
				vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
				await execute("p197_last = 42");
				reopen = request("reopen", { type: "switch_session", sessionPath: file });
				await snapshotEntered.promise;
				const heldState = await request("held-state", { type: "get_state" });
				expect(heldState).toMatchObject({ success: true, data: { sessionFile: file } });
				expect(parseOutputLines(rpcIo.outputLines).some((line) => line.id === "reopen")).toBe(false);
				expect(prematureRestore).toBe(false);
				released = true;
				snapshotRelease.resolve();
				expect(await reopen).toMatchObject({
					command: "switch_session",
					success: true,
					data: { cancelled: false },
				});
				expect(runtime.session).not.toBe(initial.session);
				expect(runtime.session.sessionFile).toBe(file);
				expect(await execute("print(p197_last)")).toEqual([{ type: "text", text: "42\n" }]);
				expect(prematureRestore).toBe(false);
			} finally {
				released = true;
				snapshotRelease.resolve();
				await reopen?.catch(() => undefined);
				await sourceManager?.shutdown({ snapshot: false, drainHostRequests: true });
				await connection.dispose();
				for (const signal of signals) {
					for (const listener of process.listeners(signal)) {
						if (!originalSignals.get(signal)!.includes(listener)) process.off(signal, listener as () => void);
					}
				}
				for (const listener of process.stdin.listeners("end")) {
					if (!originalEnd.includes(listener)) process.stdin.off("end", listener as () => void);
				}
				rpcIo.onInputReady = undefined;
				rpcIo.onOutput = undefined;
				vi.useRealTimers();
				vi.restoreAllMocks();
				selectPython.mockRestore();
				initial.cleanup();
			}
		});
	});

	afterEach(() => {
		rpcIo.outputLines = [];
		rpcIo.lineHandler = undefined;
	});

	it("emits one failure response when prompt preflight rejects", async () => {
		const { lineHandler, cleanup } = await startRpcMode({
			withAuth: false,
			responseDelayMs: 0,
			model: {
				id: "fake-model",
				name: "Fake Model",
				api: "openai-completions",
				provider: "fake-provider",
				baseUrl: "https://example.invalid",
				reasoning: false,
				input: [],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 0,
				maxTokens: 0,
			},
		});

		try {
			lineHandler(JSON.stringify({ id: "b1", type: "prompt", message: "Hello" }));

			await vi.waitFor(() => {
				const responses = getPromptResponses(rpcIo.outputLines, "b1");
				expect(responses).toHaveLength(1);
				expect(responses[0]).toMatchObject({
					id: "b1",
					type: "response",
					command: "prompt",
					success: false,
					error: expect.stringContaining(
						"No API key found for fake-provider.\n\nUse /login to log into a provider via OAuth or API key. See:",
					),
				});
			});
		} finally {
			await cleanup();
		}
	});

	it("emits one success response when prompt preflight succeeds", async () => {
		const { lineHandler, session, cleanup } = await startRpcMode({ withAuth: true, responseDelayMs: 250 });

		try {
			lineHandler(JSON.stringify({ id: "b2", type: "prompt", message: "Hello" }));

			await vi.waitFor(() => {
				const responses = getPromptResponses(rpcIo.outputLines, "b2");
				expect(responses).toHaveLength(1);
				expect(responses[0]).toMatchObject({
					id: "b2",
					type: "response",
					command: "prompt",
					success: true,
				});
			});
			await vi.waitFor(() => {
				expect(parseOutputLines(rpcIo.outputLines).some((record) => record.type === "agent_start")).toBe(true);
			});
			expect(session.isStreaming).toBe(true);
		} finally {
			await cleanup();
		}
	});

	it("emits one success response when prompt is queued during streaming", async () => {
		const { lineHandler, cleanup } = await startRpcMode({ withAuth: true, responseDelayMs: 100 });

		try {
			lineHandler(JSON.stringify({ id: "b3-start", type: "prompt", message: "Start" }));
			await vi.waitFor(() => {
				expect(getPromptResponses(rpcIo.outputLines, "b3-start")).toHaveLength(1);
			});

			rpcIo.outputLines = [];
			lineHandler(
				JSON.stringify({
					id: "b3",
					type: "prompt",
					message: "Queue this",
					streamingBehavior: "followUp",
				}),
			);

			await vi.waitFor(() => {
				const responses = getPromptResponses(rpcIo.outputLines, "b3");
				expect(responses).toHaveLength(1);
				expect(responses[0]).toMatchObject({
					id: "b3",
					type: "response",
					command: "prompt",
					success: true,
				});
			});

			await sleep(150);
		} finally {
			await cleanup();
		}
	});

	it("preserves omitted global scope on RPC refine commands", async () => {
		const { lineHandler, session, cleanup } = await startRpcMode({ withAuth: true, responseDelayMs: 0 });
		const refine = vi.spyOn(session, "refine").mockResolvedValue({
			id: "refine_rpc",
			summary: "RPC refinement",
			rationale: "Test refine scope default",
			expectedOutcome: "Preserve local default",
			appliedEdits: [],
			harnessStatePath: "/tmp/harness_state.json",
			scope: "local",
		});

		try {
			lineHandler(JSON.stringify({ id: "r1", type: "refine", instructions: "record local lesson" }));

			await vi.waitFor(() => {
				expect(refine).toHaveBeenCalledWith({
					instructions: "record local lesson",
					rollbackId: undefined,
					global: undefined,
				});
				expect(parseOutputLines(rpcIo.outputLines)).toEqual(
					expect.arrayContaining([
						expect.objectContaining({
							id: "r1",
							type: "response",
							command: "refine",
							success: true,
						}),
					]),
				);
			});
		} finally {
			await cleanup();
		}
	});
});
