import type * as ChildProcessModule from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate as nextImmediate } from "node:timers/promises";
import { fauxAssistantMessage, fauxToolCall, type TextContent } from "@earendil-works/pi-ai";
import { Type } from "typebox";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as DaemonUpdateRestartModule from "../src/cli/daemon-update-restart.js";
import {
	acquireDaemonUpdateRestartCoordinator,
	type DaemonUpdateRestartStatus,
	DaemonUpdateRestartStatusWriter,
	waitForActiveDaemonUpdateRestartCoordinator,
} from "../src/cli/daemon-update-restart.js";
import type * as NativeUpdateModule from "../src/cli/native-update.js";
import { getNativeUpdatePlan, NativeReleaseUnavailableError } from "../src/cli/native-update.js";
import type * as ConfigModule from "../src/config.js";
import {
	ENV_AGENT_DIR,
	getDaemonUpdateRestartManifestPath,
	getLegacyDaemonUpdateRestartManifestPath,
	SELF_UPDATE_INTERACTIVE_CHILD_ENV,
	SELF_UPDATE_NOT_ATTEMPTED_EXIT_CODE,
	VERSION,
} from "../src/config.js";
import type { AgentSessionRuntimeMetadata } from "../src/core/agent-session-runtime.js";
import { AgentSessionRuntime } from "../src/core/agent-session-runtime.js";
import type { AgentSessionServices } from "../src/core/agent-session-services.js";
import { McpManager } from "../src/core/mcp/mcp-manager.js";
import { SessionManager } from "../src/core/session-manager.js";
import type { ActiveSessionState, DaemonSocketClient } from "../src/modes/daemon/active-session-state.js";
import type * as DaemonClientModule from "../src/modes/daemon/daemon-client.js";
import { AgentDaemon } from "../src/modes/daemon/daemon-mode.js";
import type { DaemonUpdateRestartManifest } from "../src/modes/daemon/daemon-protocol.js";
import { DAEMON_PROTOCOL_VERSION, DAEMON_SCHEMA_ID } from "../src/modes/daemon/daemon-protocol.js";
import type * as DaemonSocketModule from "../src/modes/daemon/daemon-socket.js";
import { DaemonSupervisor } from "../src/modes/daemon/daemon-supervisor.js";
import type { DaemonWorkerCommand } from "../src/modes/daemon/daemon-worker-protocol.js";
import {
	handlePackageCommand,
	prepareDaemonUpdateRestart,
	runDaemonUpdateRestartCoordinator,
} from "../src/package-manager-cli.js";
import { createHarness, getUserTexts, type Harness } from "./suite/harness.js";
import { createTestResourceLoader } from "./utilities.js";

interface MockSessionSummary {
	id: string;
	activeSessionId?: string;
	isStreaming: boolean;
	isCompacting: boolean;
	isBashRunning?: boolean;
	hasRunningRlmChildren?: boolean;
	sessionActions: { queuedCount: number; steering: string[]; followUps: string[] };
}

type MockRunningDaemonProbe = { reachable: false } | { reachable: true; activeSessions?: MockSessionSummary[] };

interface MockCustomMessage {
	role: "custom";
	customType: string;
	content: string;
	display: boolean;
	timestamp: number;
	details?: unknown;
}

interface MockRecoveryAction {
	id: string;
	source: "internal";
	delivery: "next_turn_boundary" | "when_run_idle";
	wake: "immediate" | "on_lower_boundary" | "external_resume";
	queueKey?: string;
	snapshot?: unknown;
	agentMessageId?: string;
	payload: { kind: "turn" | "session_command"; text: string; [key: string]: unknown };
}

interface MockUpdateRestartSession {
	activeSessionId: string;
	sessionId: string;
	sessionFile: string;
	cwd: string;
	config: Record<string, unknown>;
	runtimeMetadata?: AgentSessionRuntimeMetadata;
	queue: {
		actions: { formatVersion: 1 | 2; userQueueSuspended?: true; actions: MockRecoveryAction[] };
		nextTurn: MockCustomMessage[];
	};
	shouldResume: boolean;
	wasStreaming: boolean;
	wasCompacting: boolean;
	wasBashRunning: boolean;
	hadRunningRlmChildren: boolean;
	wasRetrying: boolean;
	hadAcceptedPromptInFlight: boolean;
}

interface MockUpdateRestartManifest {
	formatVersion: 1;
	createdAt: string;
	sessions: MockUpdateRestartSession[];
}

function createMockTurnExecutionPolicy(): Record<string, unknown> {
	return {
		preparation: {
			initialRefineBarrier: "skip",
			flushPendingBashBeforeValidation: false,
			validateModelAndAuth: true,
			awaitPendingModelSelection: true,
			preTurnCompaction: "beforeModelSelection",
			finalRefineBarrier: "always",
		},
		runBeforeAgentStart: true,
		nextTurnContextTiming: "commit",
		preserveEmptyExtensionPrompt: true,
		completionIncludesRetryChain: true,
	};
}

interface MockDaemonRequest {
	type: string;
	activeSessionId?: string;
	message?: string;
	agentMessageId?: string;
	customMessage?: MockCustomMessage;
	prefixMessages?: MockCustomMessage[];
	content?: unknown;
	messages?: MockCustomMessage[];
	queueKey?: string;
	snapshot?: unknown;
	sessionPath?: string;
	runtimeMetadata?: AgentSessionRuntimeMetadata;
}

type MockDaemonResponse = { success: true; data?: unknown } | { success: false; error: string };

const mockState = vi.hoisted(() => ({
	requestHandler: undefined as ((request: MockDaemonRequest) => Promise<MockDaemonResponse>) | undefined,
	calls: [] as string[],
	createActiveSessionIds: [] as string[],
	createThrowSessionPaths: [] as string[],
	daemonProbe: { reachable: true, activeSessions: [] } as MockRunningDaemonProbe,
	daemonProbeAfterShutdown: undefined as MockRunningDaemonProbe | undefined,
	hello: { protocol: { version: 0 } } as {
		protocol: { version: number };
		schemaId?: string;
		schemaRevision?: number;
		serverCapabilities?: string[];
		supervisorGeneration?: string;
		supervisorOwnerToken?: string;
		supervisorPid?: number;
		supervisorProcessStartId?: string;
		supervisorSocketPath?: string;
	},
	helloCount: 0,
	realClientSocket: undefined as string | undefined,
	lastCoordinatorStatus: undefined as DaemonUpdateRestartStatus | undefined,
	listResponse: undefined as MockDaemonResponse | undefined,
	noticeError: undefined as string | undefined,
	prepareError: undefined as string | undefined,
	prepareManifest: {
		formatVersion: 1,
		createdAt: "2026-07-07T00:00:00.000Z",
		sessions: [],
	} as MockUpdateRestartManifest,
	preparedManifestPath: "",
	prepareResponse: undefined as MockDaemonResponse | undefined,
	promptFailures: 0,
	probeSocketPaths: [] as string[],
	requestThrowTypes: [] as string[],
	disconnectRequestTypes: [] as string[],
	disconnectAfterPersistRequestTypes: [] as string[],
	requestPayloads: [] as MockDaemonRequest[],
	helloWaitFailures: 0,
	restoreActionFailures: 0,
	restoreNextTurnFailures: 0,
	socketPath: "",
	successorProcessStartId: "replacement-start" as string | undefined,
	successorSocketPath: undefined as string | undefined,
	spawnExitCodes: [] as number[],
	shutdownResult: true,
}));

function useFixedOwnerHello(): void {
	mockState.hello = {
		protocol: { version: DAEMON_PROTOCOL_VERSION },
		schemaId: DAEMON_SCHEMA_ID,
		supervisorGeneration: "fixed-owner",
		supervisorOwnerToken: "owner-token",
		supervisorPid: process.pid,
		supervisorProcessStartId: "process-start",
		supervisorSocketPath: mockState.socketPath,
	};
}

vi.mock("../src/config.js", async (importOriginal) => ({
	...(await importOriginal<typeof ConfigModule>()),
	isBunBinary: true,
}));

vi.mock("../src/cli/native-update.js", async (importOriginal) => {
	const original = await importOriginal<typeof NativeUpdateModule>();
	return { ...original, getNativeUpdatePlan: vi.fn() };
});

vi.mock("child_process", async (importOriginal) => ({
	...(await importOriginal<typeof ChildProcessModule>()),
	spawn: vi.fn((command: string, args: string[]) => {
		mockState.calls.push(`spawn:${command} ${args.join(" ")}`);
		const exitCode = mockState.spawnExitCodes.shift() ?? 0;
		const child = {
			on(event: string, listener: unknown) {
				if (event === "close") {
					queueMicrotask(() => {
						(listener as (code: number | null, signal: string | null) => void)(exitCode, null);
					});
				}
				return child;
			},
		};
		return child;
	}),
}));

vi.mock("../src/cli/daemon-update-restart.js", async (importOriginal) => {
	const original = await importOriginal<typeof DaemonUpdateRestartModule>();
	return {
		...original,
		launchDaemonUpdateRestartCoordinator: vi.fn(async (options: { socketPath: string }) => {
			mockState.calls.push(`launch-coordinator:${options.socketPath}`);
			return {
				version: 1,
				requestId: "test-request",
				socketPath: options.socketPath,
				phase: "complete",
				coordinator: { pid: process.pid },
				counts: { total: 0, restored: 0, resumed: 0, failed: 0 },
				startedAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			};
		}),
	};
});

vi.mock("../src/modes/daemon/daemon-socket.js", async (importOriginal) => ({
	...(await importOriginal<typeof DaemonSocketModule>()),
	defaultDaemonSocketPath: () => mockState.socketPath,
}));

vi.mock("../src/modes/daemon/daemon-supervisor-ownership.js", () => ({
	acquireDaemonShutdownAdmission: vi.fn(async () => {
		mockState.calls.push("acquire-daemon-shutdown-admission");
		return {
			assertOrRenew: vi.fn(async () => {
				mockState.calls.push("renew-daemon-shutdown-admission");
			}),
			release: vi.fn(async () => {
				mockState.calls.push("release-daemon-shutdown-admission");
			}),
		};
	}),
	persistDaemonStartupFenceFromOwner: vi.fn(async () => {
		mockState.calls.push("persist-daemon-startup-fence");
	}),
	waitForDaemonStartupFence: vi.fn(async () => {
		mockState.calls.push("wait-daemon-startup-fence");
	}),
}));

vi.mock("../src/cli/daemon-launch.js", () => ({
	ensureInteractiveDaemonRunning: vi.fn(async () => {
		mockState.calls.push("ensure-daemon");
	}),
	isDaemonSessionSummary: (value: unknown) => {
		if (!value || typeof value !== "object") {
			return false;
		}
		const summary = value as { activeSessionId?: unknown; id?: unknown };
		return typeof summary.activeSessionId === "string" || typeof summary.id === "string";
	},
	isSessionBusy: (summary: MockSessionSummary) =>
		summary.isStreaming ||
		summary.isCompacting ||
		summary.isBashRunning === true ||
		summary.hasRunningRlmChildren === true ||
		summary.sessionActions.queuedCount > 0,
	probeRunningDaemonSessions: vi.fn(async (socketPath: string) => {
		mockState.calls.push("probe-daemon");
		mockState.probeSocketPaths.push(socketPath);
		return mockState.daemonProbe;
	}),
	shutdownConnectedDaemonAndWait: vi.fn(async () => {
		mockState.calls.push("shutdown-daemon");
		if (mockState.daemonProbeAfterShutdown) {
			mockState.daemonProbe = mockState.daemonProbeAfterShutdown;
		}
		return mockState.shutdownResult;
	}),
}));

vi.mock("../src/modes/daemon/daemon-client.js", async (importOriginal) => {
	const actual = await importOriginal<typeof DaemonClientModule>();
	class MockDaemonClient {
		private connected = false;
		private observedHello: typeof mockState.hello | undefined;

		constructor(readonly socketPath: string) {}

		get hello(): typeof mockState.hello | undefined {
			return this.observedHello;
		}

		async connect(): Promise<void> {
			mockState.calls.push(`daemon-connect:${this.socketPath}`);
			this.connected = true;
		}

		get isConnected(): boolean {
			return this.connected;
		}

		async waitForHello(): Promise<{
			protocol: { version: number };
			schemaId?: string;
			appVersion: string;
			supervisorGeneration?: string;
			supervisorOwnerToken?: string;
			supervisorPid?: number;
			supervisorProcessStartId?: string;
			supervisorSocketPath?: string;
		}> {
			if (mockState.helloWaitFailures > 0) {
				mockState.helloWaitFailures--;
				throw new Error("hello timed out");
			}
			const helloCount = mockState.helloCount++;
			const hello =
				helloCount === 0
					? {
							appVersion: VERSION,
							...mockState.hello,
						}
					: {
							protocol: { version: DAEMON_PROTOCOL_VERSION },
							schemaId: DAEMON_SCHEMA_ID,
							schemaRevision: mockState.hello.schemaRevision,
							serverCapabilities: mockState.hello.serverCapabilities,
							appVersion: VERSION,
							supervisorPid: 1002,
							supervisorGeneration: "replacement-generation",
							supervisorOwnerToken: "replacement-owner-token",
							...(mockState.successorProcessStartId
								? { supervisorProcessStartId: mockState.successorProcessStartId }
								: {}),
							supervisorSocketPath: mockState.successorSocketPath ?? mockState.socketPath,
						};
			this.observedHello = hello;
			return hello;
		}

		async request(request: MockDaemonRequest): Promise<MockDaemonResponse> {
			this.observedHello ??= mockState.hello;
			mockState.calls.push(`daemon-request:${request.type}`);
			mockState.requestPayloads.push(request);
			if (mockState.requestHandler) return mockState.requestHandler(request);
			if (mockState.disconnectRequestTypes.includes(request.type)) {
				this.connected = false;
				throw new Error(`${request.type} disconnected`);
			}
			if (mockState.requestThrowTypes.includes(request.type)) {
				throw new Error(`${request.type} failed`);
			}
			if (request.type === "append_custom_message" && mockState.noticeError) {
				throw new Error(mockState.noticeError);
			}
			if (request.type === "list" && mockState.listResponse) {
				return mockState.listResponse;
			}
			if (request.type === "prepare_update_restart") {
				if (mockState.prepareError) {
					return { success: false, error: mockState.prepareError };
				}
				const response = mockState.prepareResponse ?? { success: true, data: mockState.prepareManifest };
				if (response.success) {
					writeFileSync(mockState.preparedManifestPath, `${JSON.stringify(response.data)}\n`);
					if (mockState.disconnectAfterPersistRequestTypes.includes(request.type)) {
						this.connected = false;
						throw new Error(`${request.type} disconnected after persist`);
					}
				}
				return response;
			}
			if (request.type === "create") {
				if (request.sessionPath && mockState.createThrowSessionPaths.includes(request.sessionPath)) {
					throw new Error("create failed");
				}
				const activeSessionId = mockState.createActiveSessionIds.shift() ?? "restored-active";
				return { success: true, data: { id: activeSessionId, activeSessionId } };
			}
			if (request.type === "restore_actions" && mockState.restoreActionFailures > 0) {
				mockState.restoreActionFailures--;
				return { success: false, error: "restore failed" };
			}
			if (request.type === "restore_next_turn" && mockState.restoreNextTurnFailures > 0) {
				mockState.restoreNextTurnFailures--;
				return { success: false, error: "restore failed" };
			}
			if (request.type === "prompt" && mockState.promptFailures > 0) {
				mockState.promptFailures--;
				return { success: false, error: "prompt failed" };
			}
			return { success: true };
		}

		close(): void {
			this.connected = false;
		}
	}
	function TestDaemonClient(socketPath: string) {
		return socketPath === mockState.realClientSocket
			? new actual.DaemonClient(socketPath)
			: new MockDaemonClient(socketPath);
	}
	return { ...actual, DaemonClient: TestDaemonClient };
});

describe("self-update daemon restart", () => {
	let tempDir: string;
	let agentDir: string;
	let projectDir: string;
	let originalAgentDir: string | undefined;
	let originalCwd: string;
	let originalExitCode: typeof process.exitCode;
	let originalUpdateChild: string | undefined;

	async function performUpdateAndRunCoordinator(originActiveSessionId?: string): Promise<void> {
		await handlePackageCommand(["update", "--self", "--daemon-socket", mockState.socketPath]);
		const restartDirectory = join(agentDir, "update-restarts");
		mkdirSync(restartDirectory, { recursive: true });
		mockState.lastCoordinatorStatus = await runDaemonUpdateRestartCoordinator({
			socketPath: mockState.socketPath,
			agentDir,
			statusPath: join(restartDirectory, "test-status.json"),
			originActiveSessionId,
		});
	}

	function createAcceptedRecoveryManifest(nextTurn: MockCustomMessage[] = []): MockUpdateRestartManifest {
		return {
			formatVersion: 1,
			createdAt: "2026-07-07T00:00:00.000Z",
			sessions: [
				{
					activeSessionId: "old-active",
					sessionId: "session-1",
					sessionFile: join(projectDir, "session.jsonl"),
					cwd: projectDir,
					config: { cwd: projectDir, agentDir },
					queue: {
						actions: {
							formatVersion: 1,
							actions: [
								{
									id: "accepted-action",
									source: "internal",
									delivery: "when_run_idle",
									wake: "external_resume",
									agentMessageId: "agentmsg_accepted",
									payload: {
										kind: "turn",
										text: "accepted work",
										records: [
											{
												id: "accepted-action-primary",
												role: "primary",
												message: { role: "user", content: "accepted work", timestamp: 1 },
												ownerActionId: "accepted-action",
											},
										],
										executionPolicy: createMockTurnExecutionPolicy(),
										queueVisible: false,
										acceptedAgentMessage: false,
										acceptedBeforeCompletion: true,
									},
								},
							],
						},
						nextTurn,
					},
					shouldResume: true,
					wasStreaming: false,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: true,
				},
			],
		};
	}

	beforeEach(() => {
		tempDir = join(tmpdir(), `pi-self-update-daemon-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		agentDir = join(tempDir, "agent");
		projectDir = join(tempDir, "project");
		mockState.hello = { protocol: { version: DAEMON_PROTOCOL_VERSION }, schemaId: DAEMON_SCHEMA_ID };
		mockState.helloCount = 0;
		mockState.lastCoordinatorStatus = undefined;
		mockState.listResponse = undefined;
		mockState.noticeError = undefined;
		mockState.prepareError = undefined;
		mockState.socketPath = join(tempDir, "daemon.sock");
		mockState.successorProcessStartId = "replacement-start";
		mockState.successorSocketPath = undefined;
		mockState.requestHandler = undefined;
		mockState.calls = [];
		mockState.createActiveSessionIds = [];
		mockState.createThrowSessionPaths = [];
		mockState.daemonProbe = { reachable: true, activeSessions: [] };
		mockState.daemonProbeAfterShutdown = undefined;
		mockState.disconnectAfterPersistRequestTypes = [];
		mockState.disconnectRequestTypes = [];
		mockState.prepareManifest = { formatVersion: 1, createdAt: "2026-07-07T00:00:00.000Z", sessions: [] };
		mockState.preparedManifestPath = getDaemonUpdateRestartManifestPath(mockState.socketPath, agentDir);
		mockState.prepareResponse = undefined;
		mockState.helloWaitFailures = 0;
		mockState.promptFailures = 0;
		mockState.probeSocketPaths = [];
		mockState.requestThrowTypes = [];
		mockState.requestPayloads = [];
		mockState.restoreActionFailures = 0;
		mockState.restoreNextTurnFailures = 0;
		mockState.spawnExitCodes = [];
		mockState.shutdownResult = true;
		mkdirSync(agentDir, { recursive: true });
		mkdirSync(join(agentDir, "daemon-update-restarts"), { recursive: true });
		mkdirSync(projectDir, { recursive: true });

		originalAgentDir = process.env[ENV_AGENT_DIR];
		originalCwd = process.cwd();
		originalExitCode = process.exitCode;
		originalUpdateChild = process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV];
		process.exitCode = undefined;
		process.env[ENV_AGENT_DIR] = agentDir;
		process.chdir(projectDir);
		vi.mocked(getNativeUpdatePlan)
			.mockReset()
			.mockResolvedValue({
				targetVersion: "999.0.0",
				command: {
					command: "unprepared",
					args: [],
					display: "prime-agent update",
					prepare: async () => {
						mockState.calls.push("prepare-installer");
						return {
							command: "/usr/bin/env",
							args: ["sh", "installer", "999.0.0"],
							cleanup: () => {
								mockState.calls.push("cleanup-installer");
							},
						};
					},
				},
			});
	});

	afterEach(() => {
		process.chdir(originalCwd);
		process.exitCode = originalExitCode;
		if (originalAgentDir === undefined) {
			delete process.env[ENV_AGENT_DIR];
		} else {
			process.env[ENV_AGENT_DIR] = originalAgentDir;
		}
		if (originalUpdateChild === undefined) {
			delete process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV];
		} else {
			process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV] = originalUpdateChild;
		}
		rmSync(tempDir, { recursive: true, force: true });
	});

	it("PAPI-192 restores actual saved sessions and held actions after a durable manifest loses its commit reply", async () => {
		const harnesses: Harness[] = [];
		const managers: McpManager[] = [];
		const runtimes: AgentSessionRuntime[] = [];
		let markStarted!: () => void;
		const started = new Promise<void>((resolve) => {
			markStarted = resolve;
		});
		let releaseBody!: (result: { content: TextContent[]; details: undefined }) => void;
		const body = new Promise<{ content: TextContent[]; details: undefined }>((resolve) => {
			releaseBody = resolve;
		});
		let toolExecutions = 0;
		const tool = {
			name: "papi192_gate",
			label: "Gate",
			description: "Wait for fixture release",
			parameters: Type.Object({}),
			execute: async () => {
				toolExecutions++;
				markStarted();
				return body;
			},
		};
		async function harness(existingSessionFile?: string): Promise<Harness> {
			const result = await createHarness({ persistSession: true, existingSessionFile, tools: [tool] });
			harnesses.push(result);
			return result;
		}
		function services(h: Harness): AgentSessionServices {
			const mcpManager = new McpManager({ authStorage: h.authStorage, noBackgroundVerification: true });
			managers.push(mcpManager);
			return {
				cwd: h.tempDir,
				agentDir,
				authStorage: h.authStorage,
				settingsManager: h.settingsManager,
				modelRegistry: h.session.modelRegistry,
				resourceLoader: createTestResourceLoader(),
				mcpManager,
				diagnostics: [],
				ownsMcpManager: false,
			};
		}
		function runtime(h: Harness): AgentSessionRuntime {
			const result = new AgentSessionRuntime(h.session, services(h), async () => {
				throw new Error("Unexpected runtime replacement");
			});
			runtimes.push(result);
			return result;
		}
		type BoundaryDaemon = {
			sessions: Map<string, ActiveSessionState>;
			updateRestart?: { id: symbol };
			handleWorkerCommand(client: DaemonSocketClient, command: DaemonWorkerCommand): Promise<void>;
			commitPreparedUpdateRestart(id: symbol): Promise<DaemonUpdateRestartManifest>;
			handleLine(client: DaemonSocketClient, line: string): Promise<void>;
			cronScheduler: { stop(): void };
		};
		const source = await harness();
		const held = await harness();
		let turn: Promise<unknown> = Promise.resolve();
		const worker = new AgentDaemon(mockState.socketPath, {
			defaultSessionConfig: { cwd: projectDir, agentDir },
			worker: { authenticationToken: "faux-token", restoreActiveSessionId: "A" },
			createRuntime: async () => {
				throw new Error("Unexpected source creation");
			},
		}) as unknown as BoundaryDaemon;
		const recovered = new Map<string, Harness>();
		const replacement = new AgentDaemon(mockState.socketPath, {
			defaultSessionConfig: { cwd: projectDir, agentDir },
			createRuntime: async (options) => {
				const file = options.sessionManager.getSessionFile();
				if (!file) throw new Error("Missing restore file");
				const restored = await harness(file);
				restored.setResponses([fauxAssistantMessage("continued A")]);
				recovered.set(file, restored);
				const restoredServices = services(restored);
				return {
					session: restored.session,
					services: restoredServices,
					diagnostics: [],
					extensionsResult: restoredServices.resourceLoader.getExtensions(),
				};
			},
		}) as unknown as BoundaryDaemon;
		function client(writes: string[], onWrite?: (chunk: string) => void): DaemonSocketClient {
			return {
				id: "faux-client",
				socket: {
					destroyed: false,
					write: (chunk: string) => {
						writes.push(chunk);
						onWrite?.(chunk);
						return true;
					},
				},
				attachedActiveSessionIds: new Set(),
				detachInput: () => {},
				supportsExtensionUi: false,
				capabilities: new Set(),
			} as unknown as DaemonSocketClient;
		}
		const workerWrites: string[] = [];
		const workerClient = client(workerWrites);
		const restoreWrites: string[] = [];
		let onRestoreWrite: (chunk: string) => void = () => {};
		const restoreClient = client(restoreWrites, (chunk) => onRestoreWrite(chunk));
		try {
			held.setResponses([fauxAssistantMessage("B seed complete")]);
			await held.session.prompt("B seed");
			await held.session.restoreFollowUpMessage("B parked payload", undefined, {
				queueKey: "B-stable-key",
				agentMessageId: "agentmsg_B_held",
			});
			held.session.requestAbort();
			const heldSnapshot = structuredClone(held.session.getSessionActionRecoverySnapshot());
			for (const [activeSessionId, h] of [
				["A", source],
				["B", held],
			] as const) {
				worker.sessions.set(activeSessionId, {
					activeSessionId,
					runtime: runtime(h),
					clients: new Set(),
					pendingAttaches: 0,
					extensionUiRequests: new Map(),
					eventGeneration: activeSessionId,
					lastEventSequence: 0,
				});
			}
			const sourceFile = source.session.sessionFile;
			const heldFile = held.session.sessionFile;
			if (!sourceFile || !heldFile) throw new Error("Missing saved sessions");
			source.setResponses([
				fauxAssistantMessage(fauxToolCall("papi192_gate", {}, { id: "A-original-call" }), {
					stopReason: "toolUse",
				}),
			]);
			turn = source.session.prompt("A original task").catch((error) => error);
			await started;
			let savedBytes = "";
			let commitCompleted = false;
			const transport = {
				hello: {
					schemaRevision: 47,
					serverCapabilities: ["queued_action_suspension"],
					protocol: { version: DAEMON_PROTOCOL_VERSION },
				},
				requestWorker: async (command: DaemonWorkerCommand) => {
					if (command.type === "worker_prepare_update") {
						workerWrites.length = 0;
						await worker.handleWorkerCommand(workerClient, { ...command, id: "prepare" });
						return JSON.parse(workerWrites.join("").trim());
					}
					if (command.type !== "worker_commit_update" || !worker.updateRestart)
						throw new Error("Unexpected worker command");
					savedBytes = readFileSync(mockState.preparedManifestPath, "utf8");
					await worker.commitPreparedUpdateRestart(worker.updateRestart.id);
					commitCompleted = true;
					throw new Error("commit completed; acknowledgement dropped");
				},
			};
			const resident = {
				descriptor: { workerId: "owned-faux-worker", lifecycle: "ready", rootActiveSessionId: "A" },
				client: transport,
			};
			// Only the process stop transport is replaced: no worker process exists in this source fixture.
			const supervisor = Object.assign(Object.create(DaemonSupervisor.prototype), {
				workers: new Map([["owned-faux-worker", resident]]),
				defaultSessionConfig: { agentDir },
				socketPath: mockState.socketPath,
				log: () => {},
				stopWorker: async () => {},
			}) as {
				prepareUpdateRestartFenced(deadline: number, preserve: boolean): Promise<DaemonUpdateRestartManifest>;
			};
			await supervisor.prepareUpdateRestartFenced(Date.now() + 30_000, true);
			await turn;
			expect(commitCompleted).toBe(true);
			expect(worker.sessions.size).toBe(0);
			expect(readFileSync(mockState.preparedManifestPath, "utf8")).toBe(savedBytes);
			const saved = JSON.parse(savedBytes) as DaemonUpdateRestartManifest;
			expect(saved.sessions.map((session) => session.sessionId)).toEqual([
				source.session.sessionId,
				held.session.sessionId,
			]);
			expect(saved.sessions[0]).toMatchObject({ activeSessionId: "A", sessionFile: sourceFile, shouldResume: true });
			expect(saved.sessions[1]).toMatchObject({ activeSessionId: "B", sessionFile: heldFile, shouldResume: false });
			expect(saved.sessions[1]!.queue.actions).toEqual(heldSnapshot);
			const originalResults = SessionManager.open(sourceFile)
				.buildSessionContext()
				.messages.filter((message) => message.role === "toolResult");
			expect(originalResults).toHaveLength(1);
			expect(originalResults[0]).toMatchObject({ toolCallId: "A-original-call", isError: true });
			mockState.daemonProbe = { reachable: false };
			useFixedOwnerHello();
			mockState.hello.schemaRevision = 47;
			mockState.hello.serverCapabilities = ["queued_action_suspension"];
			let requestId = 0;
			mockState.requestHandler = async (request) => {
				const id = `restore-${++requestId}`;
				let receive!: (response: MockDaemonResponse) => void;
				const response = new Promise<MockDaemonResponse>((resolve) => {
					receive = resolve;
				});
				onRestoreWrite = (chunk) => {
					for (const line of chunk.trim().split("\n")) {
						const frame = JSON.parse(line);
						if (frame.type === "response" && frame.id === id) receive(frame);
					}
				};
				await replacement.handleLine(
					restoreClient,
					JSON.stringify({ ...request, id, expandPromptTemplates: false }),
				);
				return response;
			};
			const status = await runDaemonUpdateRestartCoordinator({
				socketPath: mockState.socketPath,
				agentDir,
				statusPath: join(agentDir, "lost-ack-status.json"),
			});
			const restoredA = recovered.get(sourceFile);
			const restoredB = recovered.get(heldFile);
			if (!restoredA || !restoredB) throw new Error("Saved sessions not recreated");
			await restoredA.session.waitForSessionInputIdle();
			await restoredB.session.waitForSessionInputIdle();
			expect(status.phase).toBe("complete");
			expect(restoredA.session.sessionId).toBe(source.session.sessionId);
			expect(restoredB.session.sessionId).toBe(held.session.sessionId);
			expect(restoredB.session.getSessionActionRecoverySnapshot()).toEqual(heldSnapshot);
			expect(getUserTexts(restoredB)).toEqual(["B seed"]);
			expect(restoredB.faux.state.callCount).toBe(0);
			expect(getUserTexts(restoredA).filter((text) => text === "A original task")).toHaveLength(1);
			expect(restoredA.faux.state.callCount).toBe(1);
			expect(toolExecutions).toBe(1);
			expect(
				SessionManager.open(sourceFile)
					.buildSessionContext()
					.messages.filter((message) => message.role === "toolResult"),
			).toEqual(originalResults);
			expect(existsSync(mockState.preparedManifestPath)).toBe(false);
		} finally {
			releaseBody({ content: [{ type: "text", text: "late tool body" }], details: undefined });
			await turn;
			mockState.requestHandler = undefined;
			await worker.handleWorkerCommand(workerClient, { type: "worker_cancel_update", id: "fixture-cleanup" });
			worker.cronScheduler.stop();
			replacement.cronScheduler.stop();
			for (const state of replacement.sessions.values()) await state.runtime.dispose();
			for (const r of runtimes) await r.dispose();
			for (const manager of managers) manager.dispose();
			for (const h of harnesses) h.cleanup();
		}
	});

	it("scopes prepared restart manifests to the exact daemon socket", () => {
		const otherSocketPath = join(tempDir, "other-daemon.sock");

		expect(getDaemonUpdateRestartManifestPath(mockState.socketPath, agentDir)).not.toBe(
			getDaemonUpdateRestartManifestPath(otherSocketPath, agentDir),
		);
	});

	it.each([
		["unreadable", "{"],
		["unknown-format", JSON.stringify({ formatVersion: 0, createdAt: "stale", sessions: [] })],
	])("ignores a %s pending restart manifest when probing", async (_name, contents) => {
		writeFileSync(mockState.preparedManifestPath, contents);

		await expect(prepareDaemonUpdateRestart(mockState.socketPath, agentDir)).resolves.toEqual(
			mockState.prepareManifest,
		);
		expect(mockState.calls).toContain("daemon-request:prepare_update_restart");
	});

	it("uses the interactive no-change sentinel only when self-update is unchanged", async () => {
		process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV] = "1";
		vi.mocked(getNativeUpdatePlan).mockResolvedValueOnce({ targetVersion: VERSION });

		await expect(handlePackageCommand(["update", "--self"])).resolves.toBe(true);

		expect(process.exitCode).toBe(SELF_UPDATE_NOT_ATTEMPTED_EXIT_CODE);
		expect(mockState.calls).toEqual([]);
	});

	it.each(["--stable", "--preview", "--nightly"])(
		"PAPI-61 leaves a missing %s release and daemon untouched",
		async (channel) => {
			process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV] = "1";
			vi.mocked(getNativeUpdatePlan).mockRejectedValueOnce(new NativeReleaseUnavailableError());

			await expect(handlePackageCommand(["update", "--self", channel, "--force"])).resolves.toBe(true);

			expect(process.exitCode).toBe(SELF_UPDATE_NOT_ATTEMPTED_EXIT_CODE);
			expect(mockState.calls).toEqual([]);
			expect(existsSync(join(agentDir, "settings.json"))).toBe(false);
		},
	);

	it.each(["--preview", "--nightly"])(
		"PAPI-61 persists %s in the v0.9.8 settings format after a successful update",
		async (channel) => {
			await expect(handlePackageCommand(["update", "--self", channel, "--force"])).resolves.toBe(true);

			expect(JSON.parse(readFileSync(join(agentDir, "settings.json"), "utf8"))).toEqual({
				updateChannel: "nightly",
			});
		},
	);

	it.each([false, true])(
		"PAPI-61 honors a saved nightly opt-in without reconfirming (explicit --preview: %s)",
		async (explicitPreview) => {
			const settingsPath = join(agentDir, "settings.json");
			const saved = JSON.stringify({ updateChannel: "nightly" });
			writeFileSync(settingsPath, saved);
			process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV] = "1";
			vi.mocked(getNativeUpdatePlan).mockResolvedValueOnce({ targetVersion: VERSION });
			const ttyDescriptor = Object.getOwnPropertyDescriptor(process.stdin, "isTTY");
			Object.defineProperty(process.stdin, "isTTY", { value: false, configurable: true });
			try {
				const flags = explicitPreview ? ["--preview"] : [];
				await expect(handlePackageCommand(["update", "--self", ...flags])).resolves.toBe(true);
				expect(getNativeUpdatePlan).toHaveBeenCalledWith({ force: false, rollback: false, channel: "preview" });
				expect(process.exitCode).toBe(SELF_UPDATE_NOT_ATTEMPTED_EXIT_CODE);
				expect(readFileSync(settingsPath, "utf8")).toBe(saved);
			} finally {
				if (ttyDescriptor) Object.defineProperty(process.stdin, "isTTY", ttyDescriptor);
				else Reflect.deleteProperty(process.stdin, "isTTY");
			}
		},
	);

	it("does not use the no-change sentinel when interactive self-update is cancelled", async () => {
		process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV] = "1";
		mockState.daemonProbe = {
			reachable: true,
			activeSessions: [
				{
					id: "busy",
					activeSessionId: "busy",
					isStreaming: true,
					isCompacting: false,
					sessionActions: { queuedCount: 0, steering: [], followUps: [] },
				},
			],
		};
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			await expect(handlePackageCommand(["update", "--self"])).resolves.toBe(true);

			expect(process.exitCode).toBe(1);
			expect(mockState.calls).toEqual(["probe-daemon"]);
		} finally {
			errorSpy.mockRestore();
		}
	});

	it("does not prepare or stop the daemon when the package update fails", async () => {
		mockState.spawnExitCodes = [23];
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		try {
			await expect(handlePackageCommand(["update", "--self"])).resolves.toBe(true);

			expect(process.exitCode).toBe(1);
			expect(mockState.calls).toEqual([
				"probe-daemon",
				"prepare-installer",
				"spawn:/usr/bin/env sh installer 999.0.0",
				"cleanup-installer",
			]);
			expect(mockState.calls.some((call) => call === "daemon-request:prepare_update_restart")).toBe(false);
			expect(mockState.calls.some((call) => call === "shutdown-daemon")).toBe(false);
		} finally {
			errorSpy.mockRestore();
			logSpy.mockRestore();
		}
	});

	it("defers the exact custom-socket restart to the interactive parent", async () => {
		process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV] = "1";
		const customSocketPath = join(tempDir, "custom", "daemon.sock");

		await expect(handlePackageCommand(["update", "--self", "--daemon-socket", customSocketPath])).resolves.toBe(true);

		expect(mockState.probeSocketPaths).toEqual([customSocketPath]);
		expect(mockState.calls).toEqual([
			"probe-daemon",
			"prepare-installer",
			"spawn:/usr/bin/env sh installer 999.0.0",
			"cleanup-installer",
		]);
		expect(mockState.calls.some((call) => call.startsWith("launch-coordinator:"))).toBe(false);
	});

	it("PAPI-319 prepares an update after a delayed predecessor greeting", async () => {
		const socketPath = join(tempDir, "delayed.sock");
		const frames: Array<{ id: string; command: { type: string; commandId?: string } }> = [];
		const peerErrors: unknown[] = [];
		let receivedBeforeHello = false;
		let sentHello = false;
		const peers = new Set<Socket>();
		let accept!: (peer: { socket: Socket; closed: Promise<void> }) => void;
		const accepted = new Promise<{ socket: Socket; closed: Promise<void> }>((resolve) => {
			accept = resolve;
		});
		const server = createServer((socket) => {
			peers.add(socket);
			const closed = new Promise<void>((resolve) => {
				socket.once("close", () => {
					peers.delete(socket);
					resolve();
				});
			});
			socket.on("error", (error) => peerErrors.push(error));
			socket.setEncoding("utf8");
			let pending = "";
			socket.on("data", (data) => {
				receivedBeforeHello ||= !sentHello;
				pending += data;
				let newline = pending.indexOf("\n");
				while (newline >= 0) {
					const line = pending.slice(0, newline);
					pending = pending.slice(newline + 1);
					try {
						const frame = JSON.parse(line);
						frames.push(frame);
						if (frame.command.type === "prepare_update_restart") {
							socket.write(
								`${JSON.stringify({ type: "response", id: frame.id, command: frame.command.type, success: false, error: "faux preparation refusal" })}\n`,
							);
						}
					} catch (error) {
						peerErrors.push(error);
						socket.destroy();
					}
					newline = pending.indexOf("\n");
				}
			});
			accept({ socket, closed });
		});
		mockState.realClientSocket = socketPath;
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
		try {
			server.listen(socketPath);
			await once(server, "listening");
			const result = runDaemonUpdateRestartCoordinator({
				socketPath,
				agentDir,
				statusPath: join(agentDir, "delayed-status.json"),
			});
			const { socket, closed } = await accepted;
			await nextImmediate();
			await vi.advanceTimersByTimeAsync(3_500);
			expect(frames).toEqual([]);
			sentHello = true;
			if (!socket.destroyed && !socket.readableEnded && socket.writable)
				socket.write(
					`${JSON.stringify({ type: "daemon_hello", socketPath, protocol: { name: "prime-agent.daemon", version: DAEMON_PROTOCOL_VERSION }, schemaId: DAEMON_SCHEMA_ID, appVersion: VERSION, clientId: "p319" })}\n`,
				);
			const status = await result;
			await closed;
			expect(status.message).toContain("faux preparation refusal");
			expect(receivedBeforeHello).toBe(false);
			expect(peerErrors).toEqual([]);
			expect(frames.map((frame) => frame.command.type)).toEqual(["prepare_update_restart", "ack_result"]);
			expect(frames[1]?.command.commandId).toBe(frames[0]?.id);
			expect(status.phase).toBe("failed");
		} finally {
			mockState.realClientSocket = undefined;
			vi.useRealTimers();
			for (const socket of peers) socket.destroy();
			await new Promise<void>((resolve) => server.close(() => resolve()));
		}
	});

	it("serializes coordinators per exact socket", async () => {
		const registryDir = join(tempDir, "restart-registry");
		const first = await acquireDaemonUpdateRestartCoordinator({
			requestId: "first",
			socketPath: mockState.socketPath,
			statusPath: join(agentDir, "first.json"),
			registryDir,
		});
		try {
			await expect(
				acquireDaemonUpdateRestartCoordinator({
					requestId: "second",
					socketPath: mockState.socketPath,
					statusPath: join(agentDir, "second.json"),
					registryDir,
				}),
			).rejects.toThrow("already running");
		} finally {
			await first.release();
		}
	});

	it("waits for the active coordinator before a concurrent loser completes", async () => {
		const activeStatusPath = join(agentDir, "active-status.json");
		const activeStatus = new DaemonUpdateRestartStatusWriter(
			activeStatusPath,
			"active-request",
			mockState.socketPath,
		);
		activeStatus.update({ phase: "preparing" });
		const activeLease = await acquireDaemonUpdateRestartCoordinator({
			requestId: "active-request",
			socketPath: mockState.socketPath,
			statusPath: activeStatusPath,
		});
		let settled = false;
		try {
			const loser = runDaemonUpdateRestartCoordinator({
				socketPath: mockState.socketPath,
				agentDir,
				statusPath: join(agentDir, "loser-status.json"),
			}).finally(() => {
				settled = true;
			});

			await new Promise((resolveDelay) => setTimeout(resolveDelay, 100));
			expect(settled).toBe(false);
			activeStatus.update({
				phase: "complete",
				counts: { total: 1, restored: 1, resumed: 0, failed: 0 },
				message: "active coordinator completed",
			});

			await expect(loser).resolves.toMatchObject({
				phase: "complete",
				counts: { total: 1, restored: 1, resumed: 0, failed: 0 },
				message: "active coordinator completed",
			});
			expect(mockState.calls).not.toContain("probe-daemon");
		} finally {
			await activeLease.release();
		}
	});

	it("returns a terminal status written immediately before coordinator exit", async () => {
		const statusPath = join(agentDir, "exit-race-status.json");
		const statusWriter = new DaemonUpdateRestartStatusWriter(statusPath, "exit-race", mockState.socketPath);
		statusWriter.update({ phase: "preparing" });
		const killSpy = vi.spyOn(process, "kill").mockImplementation(() => {
			statusWriter.update({ phase: "complete" });
			const error = new Error("process exited") as NodeJS.ErrnoException;
			error.code = "ESRCH";
			throw error;
		});

		try {
			await expect(
				waitForActiveDaemonUpdateRestartCoordinator({
					version: 1,
					token: "exit-race-token",
					requestId: "exit-race",
					pid: 999_999,
					socketPath: mockState.socketPath,
					statusPath,
					createdAt: new Date().toISOString(),
				}),
			).resolves.toMatchObject({ phase: "complete" });
		} finally {
			killSpy.mockRestore();
		}
	});

	it("rejects a successor that answers for another socket", async () => {
		mockState.successorSocketPath = join(tempDir, "wrong-daemon.sock");

		await performUpdateAndRunCoordinator();

		expect(mockState.lastCoordinatorStatus).toMatchObject({
			phase: "failed",
			message: expect.stringContaining("does not match"),
		});
		expect(mockState.requestPayloads.some((request) => request.type === "create")).toBe(false);
	});

	it("accepts a fixed replacement owner when process start ids are unavailable", async () => {
		mockState.hello = {
			protocol: { version: 2 },
			supervisorGeneration: "predecessor-generation",
			supervisorOwnerToken: "predecessor-owner-token",
			supervisorPid: 1001,
			supervisorSocketPath: mockState.socketPath,
		};
		mockState.successorProcessStartId = undefined;

		await performUpdateAndRunCoordinator();

		expect(mockState.lastCoordinatorStatus).toMatchObject({
			phase: "complete",
			successor: {
				pid: 1002,
				supervisorGeneration: "replacement-generation",
				supervisorOwnerToken: "replacement-owner-token",
			},
		});
	});

	it("clears the prepared manifest after fallback restoration when shutdown fails", async () => {
		mockState.shutdownResult = false;
		mockState.prepareManifest = {
			formatVersion: 1,
			createdAt: "2026-07-07T00:00:00.000Z",
			sessions: [
				{
					activeSessionId: "old-active",
					sessionId: "session-id",
					sessionFile: join(tempDir, "session.jsonl"),
					cwd: tempDir,
					config: {},
					queue: { actions: { formatVersion: 1, actions: [] }, nextTurn: [] },
					shouldResume: false,
					wasStreaming: false,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: false,
				},
			],
		};

		await performUpdateAndRunCoordinator();

		expect(mockState.lastCoordinatorStatus).toMatchObject({
			phase: "failed",
			counts: { total: 1, restored: 1, resumed: 0, failed: 0 },
		});
		expect(existsSync(mockState.preparedManifestPath)).toBe(false);
	});

	it("starts a successor when shutdown identity confirmation times out after the socket is gone", async () => {
		mockState.shutdownResult = false;
		mockState.daemonProbeAfterShutdown = { reachable: false };
		mockState.prepareManifest = {
			formatVersion: 1,
			createdAt: "2026-07-07T00:00:00.000Z",
			sessions: [
				{
					activeSessionId: "old-active",
					sessionId: "session-id",
					sessionFile: join(tempDir, "session.jsonl"),
					cwd: tempDir,
					config: {},
					queue: { actions: { formatVersion: 1, actions: [] }, nextTurn: [] },
					shouldResume: false,
					wasStreaming: false,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: false,
				},
			],
		};

		await performUpdateAndRunCoordinator();

		expect(mockState.lastCoordinatorStatus).toMatchObject({
			phase: "complete",
			counts: { total: 1, restored: 1, resumed: 0, failed: 0 },
		});
		expect(mockState.calls).toContain("ensure-daemon");
		expect(existsSync(mockState.preparedManifestPath)).toBe(false);
	});

	it("continues queued-work restoration when the update notice request rejects", async () => {
		mockState.noticeError = "socket closed";
		mockState.prepareManifest = {
			formatVersion: 1,
			createdAt: "2026-07-07T00:00:00.000Z",
			sessions: [
				{
					activeSessionId: "old-active",
					sessionId: "session-id",
					sessionFile: join(tempDir, "session.jsonl"),
					cwd: tempDir,
					config: {},
					queue: {
						actions: { formatVersion: 1, actions: [] },
						nextTurn: [
							{
								role: "custom",
								customType: "queued-context",
								content: "preserve me",
								display: false,
								timestamp: 1,
							},
						],
					},
					shouldResume: false,
					wasStreaming: false,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: false,
				},
			],
		};
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			await performUpdateAndRunCoordinator("old-active");

			expect(mockState.lastCoordinatorStatus).toMatchObject({
				phase: "complete",
				counts: { total: 1, restored: 1, resumed: 0, failed: 0 },
			});
			expect(mockState.requestPayloads.map((request) => request.type)).toContain("restore_next_turn");
		} finally {
			errorSpy.mockRestore();
		}
	});

	it("restarts the daemon only after the package update succeeds", async () => {
		useFixedOwnerHello();
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		try {
			await expect(performUpdateAndRunCoordinator()).resolves.toBeUndefined();

			expect(process.exitCode).toBeUndefined();
			const spawnIndex = mockState.calls.findIndex((call) => call.startsWith("spawn:/usr/bin/env "));
			const launchIndex = mockState.calls.indexOf(`launch-coordinator:${mockState.socketPath}`);
			const fenceIndex = mockState.calls.indexOf("persist-daemon-startup-fence");
			const prepareIndex = mockState.calls.indexOf("daemon-request:prepare_update_restart");
			const admissionIndex = mockState.calls.indexOf("acquire-daemon-shutdown-admission");
			const shutdownIndex = mockState.calls.indexOf("shutdown-daemon");
			const startupFenceIndex = mockState.calls.indexOf("wait-daemon-startup-fence");
			const releaseAdmissionIndex = mockState.calls.indexOf("release-daemon-shutdown-admission");
			const ensureIndex = mockState.calls.indexOf("ensure-daemon");
			expect(spawnIndex).toBeGreaterThanOrEqual(0);
			expect(launchIndex).toBeGreaterThan(spawnIndex);
			expect(admissionIndex).toBeGreaterThan(launchIndex);
			expect(prepareIndex).toBeGreaterThan(admissionIndex);
			expect(fenceIndex).toBeGreaterThan(prepareIndex);
			expect(shutdownIndex).toBeGreaterThan(fenceIndex);
			expect(startupFenceIndex).toBeGreaterThan(shutdownIndex);
			expect(releaseAdmissionIndex).toBeGreaterThan(startupFenceIndex);
			expect(ensureIndex).toBeGreaterThan(releaseAdmissionIndex);
			expect(ensureIndex).toBeGreaterThan(shutdownIndex);
			expect(statSync(join(agentDir, "update-restarts", "test-status.json")).mode & 0o777).toBe(0o600);
		} finally {
			errorSpy.mockRestore();
			logSpy.mockRestore();
		}
	});

	it("does not persist a predecessor fence when restart preparation fails", async () => {
		useFixedOwnerHello();

		for (const prepareResponse of [
			{ success: false, error: "prepare failed" } as const,
			{
				success: true,
				data: { formatVersion: 1, createdAt: "2026-07-07T00:00:00.000Z", sessions: "invalid" },
			} as const,
		]) {
			mockState.calls = [];
			mockState.prepareResponse = prepareResponse;
			await expect(prepareDaemonUpdateRestart(mockState.socketPath, agentDir)).rejects.toThrow();
			expect(mockState.calls).toContain("daemon-request:prepare_update_restart");
			expect(mockState.calls).not.toContain("persist-daemon-startup-fence");
		}
	});

	it("persists a fixed predecessor fence when the hello arrives after the initial probe", async () => {
		useFixedOwnerHello();
		mockState.helloWaitFailures = 1;

		await expect(prepareDaemonUpdateRestart(mockState.socketPath, agentDir)).resolves.toEqual(
			mockState.prepareManifest,
		);

		const prepareIndex = mockState.calls.indexOf("daemon-request:prepare_update_restart");
		const fenceIndex = mockState.calls.indexOf("persist-daemon-startup-fence");
		expect(prepareIndex).toBeGreaterThanOrEqual(0);
		expect(fenceIndex).toBeGreaterThan(prepareIndex);
	});

	it("recovers and clears a legacy manifest when the predecessor disconnects after persisting it", async () => {
		useFixedOwnerHello();
		const legacyManifestPath = getLegacyDaemonUpdateRestartManifestPath(agentDir);
		mockState.preparedManifestPath = legacyManifestPath;
		mockState.disconnectAfterPersistRequestTypes = ["prepare_update_restart"];
		mockState.prepareManifest = {
			formatVersion: 1,
			createdAt: "2026-07-07T00:00:00.000Z",
			sessions: [
				{
					activeSessionId: "old-active",
					sessionId: "session-id",
					sessionFile: join(tempDir, "session.jsonl"),
					cwd: tempDir,
					config: { apiKey: "legacy-secret" },
					queue: { actions: { formatVersion: 1, actions: [] }, nextTurn: [] },
					shouldResume: false,
					wasStreaming: false,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: false,
				},
			],
		};

		await performUpdateAndRunCoordinator();

		expect(mockState.lastCoordinatorStatus).toMatchObject({
			phase: "complete",
			counts: { total: 1, restored: 1, resumed: 0, failed: 0 },
		});
		expect(mockState.calls).toContain("persist-daemon-startup-fence");
		expect(existsSync(legacyManifestPath)).toBe(false);
		expect(existsSync(getDaemonUpdateRestartManifestPath(mockState.socketPath, agentDir))).toBe(false);
	});

	it("fences a pending prepared restart only after verifying the live daemon is empty", async () => {
		useFixedOwnerHello();
		const pendingManifest: MockUpdateRestartManifest = {
			formatVersion: 1,
			createdAt: "2026-07-07T00:00:00.000Z",
			sessions: [
				{
					activeSessionId: "pending-active",
					sessionId: "pending-session",
					sessionFile: join(projectDir, "pending.jsonl"),
					cwd: projectDir,
					config: { cwd: projectDir, agentDir },
					queue: { actions: { formatVersion: 1, actions: [] }, nextTurn: [] },
					shouldResume: false,
					wasStreaming: false,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: false,
				},
			],
		};
		writeFileSync(
			getDaemonUpdateRestartManifestPath(mockState.socketPath, agentDir),
			JSON.stringify(pendingManifest),
		);
		mockState.requestThrowTypes = ["list"];

		await expect(prepareDaemonUpdateRestart(mockState.socketPath, agentDir)).rejects.toThrow("list failed");
		expect(mockState.calls).not.toContain("persist-daemon-startup-fence");

		mockState.calls = [];
		mockState.requestThrowTypes = [];
		mockState.listResponse = { success: true, data: { sessions: [] } };
		await expect(prepareDaemonUpdateRestart(mockState.socketPath, agentDir)).resolves.toEqual(pendingManifest);
		const listIndex = mockState.calls.indexOf("daemon-request:list");
		const fenceIndex = mockState.calls.indexOf("persist-daemon-startup-fence");
		expect(listIndex).toBeGreaterThanOrEqual(0);
		expect(fenceIndex).toBeGreaterThan(listIndex);
		expect(mockState.calls).not.toContain("daemon-request:prepare_update_restart");

		mockState.calls = [];
		mockState.listResponse = {
			success: true,
			data: {
				sessions: [
					{
						id: "live-active",
						isStreaming: false,
						isCompacting: false,
						sessionActions: { queuedCount: 0, steering: [], followUps: [] },
					},
				],
			},
		};
		mockState.disconnectRequestTypes = ["prepare_update_restart"];
		writeFileSync(
			getDaemonUpdateRestartManifestPath(mockState.socketPath, agentDir),
			JSON.stringify(pendingManifest),
		);

		await expect(prepareDaemonUpdateRestart(mockState.socketPath, agentDir)).rejects.toThrow(
			"prepare_update_restart disconnected",
		);
		expect(existsSync(getDaemonUpdateRestartManifestPath(mockState.socketPath, agentDir))).toBe(false);
	});

	it("skips predecessor fencing when the daemon hello has no fixed-owner identity", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		try {
			await expect(performUpdateAndRunCoordinator()).resolves.toBeUndefined();

			expect(mockState.calls).not.toContain("persist-daemon-startup-fence");
			expect(mockState.calls).toContain("daemon-request:prepare_update_restart");
		} finally {
			errorSpy.mockRestore();
			logSpy.mockRestore();
		}
	});

	it.each([
		{ empty: false, fails: false },
		{ empty: true, fails: false },
		{ empty: false, fails: true },
	])("PAPI-192 preserves held payload and failed checkpoints (%j)", async ({ empty, fails }) => {
		mockState.hello.schemaRevision = 47;
		mockState.hello.serverCapabilities = ["queued_action_suspension"];
		const manifest = createAcceptedRecoveryManifest([
			{ role: "custom", customType: "papi192-context", content: "pending context", display: false, timestamp: 1 },
		]);
		const session = manifest.sessions[0]!;
		for (const action of session.queue.actions.actions) {
			action.payload.queueVisible = true;
			action.payload.acceptedBeforeCompletion = false;
		}
		session.queue.actions = {
			formatVersion: 2,
			userQueueSuspended: true,
			actions: empty ? [] : session.queue.actions.actions,
		};
		session.shouldResume = false;
		session.hadAcceptedPromptInFlight = false;
		mockState.prepareManifest = manifest;
		mockState.restoreActionFailures = fails ? 1 : 0;
		await performUpdateAndRunCoordinator();
		expect(mockState.requestPayloads).toContainEqual({
			type: "prepare_update_restart",
			preserveQueuedSuspension: true,
		});
		expect(mockState.requestPayloads).toContainEqual({
			type: "restore_actions",
			activeSessionId: "restored-active",
			snapshot: session.queue.actions,
		});
		expect(
			mockState.requestPayloads.filter((request) => request.type === "prompt" || request.type === "resume_queue"),
		).toEqual([]);
		expect(
			mockState.requestPayloads
				.filter((request) => request.type === "restore_actions" || request.type === "restore_next_turn")
				.map((request) => request.type),
		).toEqual(fails ? ["restore_actions"] : ["restore_actions", "restore_next_turn"]);
		const status = JSON.parse(readFileSync(join(agentDir, "update-restarts", "test-status.json"), "utf8"));
		expect(status.phase).toBe(fails ? "failed" : "complete");
		expect(status.counts).toEqual({ total: 1, restored: fails ? 0 : 1, resumed: 0, failed: fails ? 1 : 0 });
		expect(existsSync(mockState.preparedManifestPath)).toBe(fails);
	});

	it.each([false, true])("PAPI-192 never downgrades failed opted preparation (negotiated=%s)", async (negotiated) => {
		mockState.hello.schemaRevision = 47;
		mockState.hello.serverCapabilities = negotiated ? ["queued_action_suspension"] : [];
		mockState.prepareError = "Unknown daemon command: prepare_update_restart";
		await performUpdateAndRunCoordinator();
		expect(mockState.lastCoordinatorStatus!.phase).toBe(negotiated ? "failed" : "complete");
		expect(mockState.calls.includes("shutdown-daemon")).toBe(!negotiated);
		expect(mockState.requestPayloads.filter((request) => request.type === "prepare_update_restart")).toEqual([
			{ type: "prepare_update_restart", ...(negotiated ? { preserveQueuedSuspension: true } : {}) },
		]);
	});

	it("PAPI-192 keeps ordinary legacy prepare shape and rejects malformed held snapshots on disk", async () => {
		await prepareDaemonUpdateRestart(mockState.socketPath, agentDir);
		expect(mockState.requestPayloads).toContainEqual({ type: "prepare_update_restart" });
		const manifest = createAcceptedRecoveryManifest();
		const malformed = JSON.stringify({
			...manifest,
			sessions: [
				{
					...manifest.sessions[0],
					queue: { ...manifest.sessions[0]!.queue, actions: { formatVersion: 2, actions: [] } },
				},
			],
		});
		writeFileSync(mockState.preparedManifestPath, malformed);
		const previousRequestCount = mockState.requestPayloads.length;
		await expect(prepareDaemonUpdateRestart(mockState.socketPath, agentDir)).rejects.toThrow(
			"Invalid session action recovery suspension",
		);
		expect(readFileSync(mockState.preparedManifestPath, "utf8")).toBe(malformed);
		expect(mockState.requestPayloads).toHaveLength(previousRequestCount);
	});

	it("still resumes accepted prompts when accepted context restore fails", async () => {
		mockState.restoreActionFailures = 1;
		mockState.prepareManifest = createAcceptedRecoveryManifest();
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		try {
			await expect(performUpdateAndRunCoordinator("old-active")).resolves.toBeUndefined();

			expect(mockState.requestPayloads.some((request) => request.type === "restore_actions")).toBe(true);
			expect(mockState.requestPayloads.some((request) => request.type === "prompt")).toBe(true);
		} finally {
			errorSpy.mockRestore();
			logSpy.mockRestore();
		}
	});

	it("does not replay a continuation after restoring an accepted turn", async () => {
		mockState.prepareManifest = createAcceptedRecoveryManifest();
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		try {
			await expect(performUpdateAndRunCoordinator("old-active")).resolves.toBeUndefined();

			expect(mockState.requestPayloads.filter((request) => request.type === "restore_actions")).toHaveLength(1);
			expect(mockState.requestPayloads.some((request) => request.type === "prompt")).toBe(false);
			expect(mockState.requestPayloads.filter((request) => request.type === "resume_queue")).toHaveLength(1);
		} finally {
			errorSpy.mockRestore();
			logSpy.mockRestore();
		}
	});

	it("continues restoring later sessions when one session restore throws", async () => {
		const failedSessionFile = join(projectDir, "failed.jsonl");
		const restoredSessionFile = join(projectDir, "restored.jsonl");
		mockState.createThrowSessionPaths = [failedSessionFile];
		mockState.prepareManifest = {
			formatVersion: 1,
			createdAt: "2026-07-07T00:00:00.000Z",
			sessions: [
				{
					activeSessionId: "failed-active",
					sessionId: "failed-session",
					sessionFile: failedSessionFile,
					cwd: projectDir,
					config: { cwd: projectDir, agentDir },
					queue: { actions: { formatVersion: 1, actions: [] }, nextTurn: [] },
					shouldResume: true,
					wasStreaming: true,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: false,
				},
				{
					activeSessionId: "restored-active",
					sessionId: "restored-session",
					sessionFile: restoredSessionFile,
					cwd: projectDir,
					config: { cwd: projectDir, agentDir },
					queue: { actions: { formatVersion: 1, actions: [] }, nextTurn: [] },
					shouldResume: true,
					wasStreaming: true,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: false,
				},
			],
		};
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		try {
			await expect(performUpdateAndRunCoordinator()).resolves.toBeUndefined();

			expect(
				mockState.requestPayloads
					.filter((request) => request.type === "create")
					.map((request) => request.sessionPath),
			).toEqual([failedSessionFile, restoredSessionFile]);
			expect(
				mockState.requestPayloads.some(
					(request) => request.type === "prompt" && request.activeSessionId === "restored-active",
				),
			).toBe(true);
			expect(mockState.lastCoordinatorStatus?.counts).toEqual({
				total: 2,
				restored: 1,
				resumed: 1,
				failed: 1,
			});
			expect(mockState.lastCoordinatorStatus?.failures).toEqual([
				{ sessionFile: failedSessionFile, message: "create failed" },
			]);
		} finally {
			errorSpy.mockRestore();
			logSpy.mockRestore();
		}
	});

	it("restores subagent runtime metadata under the recreated parent session", async () => {
		const parentSessionFile = join(projectDir, "parent.jsonl");
		const childSessionFile = join(projectDir, "child.jsonl");
		mockState.createActiveSessionIds = ["new-parent", "new-child"];
		mockState.prepareManifest = {
			formatVersion: 1,
			createdAt: "2026-07-07T00:00:00.000Z",
			sessions: [
				{
					activeSessionId: "old-parent",
					sessionId: "parent-session",
					sessionFile: parentSessionFile,
					cwd: projectDir,
					config: { cwd: projectDir, agentDir },
					runtimeMetadata: { kind: "top-level", createdAt: 1 },
					queue: { actions: { formatVersion: 1, actions: [] }, nextTurn: [] },
					shouldResume: false,
					wasStreaming: false,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: false,
				},
				{
					activeSessionId: "old-child",
					sessionId: "child-session",
					sessionFile: childSessionFile,
					cwd: projectDir,
					config: { cwd: projectDir, agentDir },
					runtimeMetadata: {
						kind: "subagent",
						createdAt: 2,
						parentActiveSessionId: "old-parent",
						parentSessionId: "parent-session",
						parentSessionFile,
						rlmChildId: "child-1",
						prompt: "child task",
					},
					queue: { actions: { formatVersion: 1, actions: [] }, nextTurn: [] },
					shouldResume: false,
					wasStreaming: false,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: false,
				},
			],
		};
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		try {
			await expect(performUpdateAndRunCoordinator()).resolves.toBeUndefined();

			const createRequests = mockState.requestPayloads.filter((request) => request.type === "create");
			expect(createRequests).toHaveLength(2);
			expect(createRequests[0]).toMatchObject({
				sessionPath: parentSessionFile,
				runtimeMetadata: { kind: "top-level", createdAt: 1 },
			});
			expect(createRequests[1]).toMatchObject({
				sessionPath: childSessionFile,
				runtimeMetadata: {
					kind: "subagent",
					createdAt: 2,
					parentActiveSessionId: "new-parent",
					parentSessionId: "parent-session",
					parentSessionFile,
					rlmChildId: "child-1",
					prompt: "child task",
				},
			});
		} finally {
			errorSpy.mockRestore();
			logSpy.mockRestore();
		}
	});

	it("rejects malformed recovery actions while parsing the manifest", async () => {
		const manifest = createAcceptedRecoveryManifest();
		const session = manifest.sessions[0]!;
		const action = session.queue.actions.actions[0]!;
		const incompleteExecutionPolicy = createMockTurnExecutionPolicy();
		delete incompleteExecutionPolicy.nextTurnContextTiming;
		const cases: { name: string; action: MockRecoveryAction }[] = [
			{
				name: "turn without primary record",
				action: { ...action, payload: { ...action.payload, records: [] } },
			},
			{
				name: "non-array images",
				action: { ...action, payload: { ...action.payload, images: {} } },
			},
			{
				name: "turn execution policy missing next-turn context timing",
				action: {
					...action,
					payload: { ...action.payload, executionPolicy: incompleteExecutionPolicy },
				},
			},
			{
				name: "unknown session command",
				action: {
					...action,
					payload: {
						kind: "session_command",
						text: "/bogus",
						command: { name: "bogus", args: "", text: "/bogus" },
					},
				},
			},
		];

		for (const testCase of cases) {
			mockState.prepareResponse = {
				success: true,
				data: {
					...manifest,
					sessions: [
						{
							...session,
							queue: { ...session.queue, actions: { formatVersion: 1, actions: [testCase.action] } },
						},
					],
				},
			};
			await expect(prepareDaemonUpdateRestart(mockState.socketPath, agentDir), testCase.name).rejects.toThrow(
				"Daemon update restart response is missing session actions",
			);
		}
	});

	it("preserves complete queued actions and rejects unknown recovery formats", async () => {
		const customMessage: MockCustomMessage = {
			role: "custom",
			customType: "heartbeat_prompt",
			content: "heartbeat body",
			display: true,
			timestamp: Date.now(),
		};
		const recoveredAction: MockRecoveryAction = {
			id: "action-1",
			source: "internal",
			delivery: "when_run_idle",
			wake: "external_resume",
			queueKey: "heartbeat:job-1",
			agentMessageId: "agentmsg_followup",
			payload: {
				kind: "turn",
				text: "heartbeat body",
				customMessage,
				records: [
					{
						id: "action-1-primary",
						role: "primary",
						message: customMessage,
						ownerActionId: "action-1",
					},
				],
				executionPolicy: createMockTurnExecutionPolicy(),
				queueVisible: true,
				acceptedAgentMessage: false,
				acceptedBeforeCompletion: false,
			},
		};
		mockState.prepareManifest = {
			formatVersion: 1,
			createdAt: "2026-07-07T00:00:00.000Z",
			sessions: [
				{
					activeSessionId: "old-active",
					sessionId: "session-1",
					sessionFile: join(projectDir, "session.jsonl"),
					cwd: projectDir,
					config: { cwd: projectDir, agentDir },
					queue: { actions: { formatVersion: 1, actions: [recoveredAction] }, nextTurn: [] },
					shouldResume: true,
					wasStreaming: false,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: false,
				},
			],
		};
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		try {
			await expect(performUpdateAndRunCoordinator()).resolves.toBeUndefined();
			expect(mockState.requestPayloads).toContainEqual({
				type: "restore_actions",
				activeSessionId: "restored-active",
				snapshot: { formatVersion: 1, actions: [recoveredAction] },
			});
			mockState.prepareResponse = {
				success: true,
				data: { ...mockState.prepareManifest, formatVersion: 2 },
			};
			await expect(prepareDaemonUpdateRestart(mockState.socketPath, agentDir)).rejects.toThrow(
				"Unsupported daemon update restart format version: 2",
			);
		} finally {
			errorSpy.mockRestore();
			logSpy.mockRestore();
		}
	});

	it("resumes restored queued work when continuation replay fails", async () => {
		mockState.promptFailures = 1;
		const recoveredAction: MockRecoveryAction = {
			id: "action-queued",
			source: "internal",
			delivery: "when_run_idle",
			wake: "external_resume",
			agentMessageId: "agentmsg_followup",
			payload: {
				kind: "turn",
				text: "queued follow-up",
				records: [
					{
						id: "action-queued-primary",
						role: "primary",
						message: { role: "user", content: "queued follow-up", timestamp: 1 },
						ownerActionId: "action-queued",
					},
				],
				executionPolicy: createMockTurnExecutionPolicy(),
				queueVisible: true,
				acceptedAgentMessage: false,
				acceptedBeforeCompletion: false,
			},
		};
		mockState.prepareManifest = {
			formatVersion: 1,
			createdAt: "2026-07-07T00:00:00.000Z",
			sessions: [
				{
					activeSessionId: "old-active",
					sessionId: "session-1",
					sessionFile: join(projectDir, "session.jsonl"),
					cwd: projectDir,
					config: { cwd: projectDir, agentDir },
					queue: { actions: { formatVersion: 1, actions: [recoveredAction] }, nextTurn: [] },
					shouldResume: true,
					wasStreaming: false,
					wasCompacting: false,
					wasBashRunning: false,
					hadRunningRlmChildren: false,
					wasRetrying: false,
					hadAcceptedPromptInFlight: true,
				},
			],
		};
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		try {
			await expect(performUpdateAndRunCoordinator()).resolves.toBeUndefined();
			expect(mockState.requestPayloads.some((request) => request.type === "restore_actions")).toBe(true);
			expect(mockState.requestPayloads.some((request) => request.type === "resume_queue")).toBe(true);
		} finally {
			errorSpy.mockRestore();
			logSpy.mockRestore();
		}
	});
});
