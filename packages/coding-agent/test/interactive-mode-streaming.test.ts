import { readFileSync, writeFileSync } from "node:fs";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { type AssistantMessage, fauxAssistantMessage, fauxToolCall, type Usage } from "@earendil-works/pi-ai";
import { Container, getKeybindings, type MarkdownTheme, setKeybindings, Text, type TUI } from "@earendil-works/pi-tui";
import stripAnsi from "strip-ansi";
import { Type } from "typebox";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { VirtualTerminal } from "../../tui/test/virtual-terminal.js";
import { ENV_AGENT_DIR } from "../src/config.js";
import type { AgentSessionRuntime } from "../src/core/agent-session-runtime.js";
import type { ReadonlyFooterDataProvider } from "../src/core/footer-data-provider.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import type { FileEntry } from "../src/core/session-manager.js";
import { createEditToolDefinition } from "../src/core/tools/edit.js";
import { InProcessAgentConnection } from "../src/modes/agent-connection/in-process-agent-connection.js";
import type { AgentConnectionEventListener, AgentConnectionSessionEvent } from "../src/modes/agent-connection/index.js";
import { AgentActivityTracker } from "../src/modes/interactive/agent-activity.js";
import type { AssistantMessageComponent } from "../src/modes/interactive/components/assistant-message.js";
import type { FileChangeSummary } from "../src/modes/interactive/components/edit-summary.js";
import { FooterComponent } from "../src/modes/interactive/components/footer.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { createInteractiveModeUiServices } from "../src/modes/interactive/interactive-mode-services.js";
import { getMarkdownTheme, initTheme, onThemeChange, stopThemeWatcher } from "../src/modes/interactive/theme/theme.js";

import * as toolsManager from "../src/utils/tools-manager.js";
import { createHarness, type Harness } from "./suite/harness.js";

const EMPTY_USAGE: Usage = {
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
	totalTokens: 0,
	cost: {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		total: 0,
	},
};

type HandleEventThis = {
	isInitialized: boolean;
	settingsManager: { getShowTerminalProgress(): boolean };
	connectionState: { isStreaming: boolean };
	toolOutputExpanded: boolean;
	footer: { invalidate(): void };
	ui: TUI;
	chatContainer: Container;
	recapContainer: Container;
	sessionRecap: string | undefined;
	hideThinkingBlock: boolean;
	hiddenThinkingLabel: string;
	streamingComponent: AssistantMessageComponent | undefined;
	streamingMessage: AssistantMessage | undefined;
	pendingTools: Map<string, ToolExecutionComponent>;
	agentRunFileChanges: Map<string, FileChangeSummary>;
	updateConnectionStateFromEvent(event: AgentConnectionSessionEvent): void;
	getMarkdownThemeWithSettings(): MarkdownTheme;
	getOrCreatePendingToolComponent(): Promise<ToolExecutionComponent | undefined>;
	getRetryAttempt(): number;
	getCurrentCwd(): string;
	stopWorkingLoader(): void;
	resetPendingToolState(): void;
	checkShutdownRequested(): Promise<void>;
	applyOptimisticContextUsage(): void;
	refreshConnectionContextUsage(): Promise<void>;
	refreshTopBarCost(): void;
	clearShortcutGuide(): void;
	addMessageToChat(): void;
};
type HandleEvent = (this: HandleEventThis, event: AgentConnectionSessionEvent) => Promise<void>;

function createFakeInteractiveModeThis(): HandleEventThis {
	const fakeThis = {
		isInitialized: true,
		settingsManager: { getShowTerminalProgress: () => false },
		connectionState: { isStreaming: false },
		toolOutputExpanded: false,
		footer: { invalidate: vi.fn() },
		activityTracker: new AgentActivityTracker(),
		ui: { requestRender: vi.fn() } as unknown as TUI,
		chatContainer: new Container(),
		recapContainer: new Container(),
		sessionRecap: "Updated files",
		hideThinkingBlock: false,
		hiddenThinkingLabel: "Thinking...",
		streamingComponent: undefined,
		streamingMessage: undefined,
		pendingMessagesContainer: new Container(),
		pendingBashComponents: [],
		pendingTools: new Map<string, ToolExecutionComponent>(),
		agentRunFileChanges: new Map<string, FileChangeSummary>(),
		updateConnectionStateFromEvent: vi.fn(),
		getMarkdownThemeWithSettings: () => getMarkdownTheme(),
		getOrCreatePendingToolComponent: vi.fn(async () => undefined),
		getRetryAttempt: () => 0,
		getCurrentCwd: () => "/tmp",
		stopWorkingLoader: vi.fn(),
		resetPendingToolState: vi.fn(),
		checkShutdownRequested: vi.fn(async () => {}),
		applyOptimisticContextUsage: vi.fn(),
		refreshConnectionContextUsage: vi.fn(async () => {}),
		refreshTopBarCost: vi.fn(),
		clearShortcutGuide: vi.fn(),
		addMessageToChat: vi.fn(),
	};
	Object.setPrototypeOf(fakeThis, InteractiveMode.prototype);
	return fakeThis;
}

function createAssistantMessage(text: string, usage: Usage = EMPTY_USAGE): AssistantMessage {
	return {
		role: "assistant",
		content: [{ type: "text", text }],
		api: "test-api",
		provider: "test-provider",
		model: "test-model",
		usage,
		stopReason: "stop",
		timestamp: Date.now(),
	};
}

function renderChat(container: Container): string {
	return stripAnsi(container.render(120).join("\n"));
}

describe("InteractiveMode streaming events", () => {
	beforeAll(() => {
		initTheme("dark");
	});

	test("does not block later compaction events on the agent-end stats refresh", async () => {
		const fakeThis = createFakeInteractiveModeThis();
		let resolveRefresh!: () => void;
		fakeThis.refreshConnectionContextUsage = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					resolveRefresh = resolve;
				}),
		);
		const handleEvent = (InteractiveMode.prototype as unknown as { handleEvent: HandleEvent }).handleEvent;

		await expect(handleEvent.call(fakeThis, { type: "agent_end", messages: [] })).resolves.toBeUndefined();
		expect(fakeThis.refreshConnectionContextUsage).toHaveBeenCalledOnce();
		resolveRefresh();
	});

	test("keeps attached partial assistant text when agent_end arrives without message_end", async () => {
		const fakeThis = createFakeInteractiveModeThis();
		const handleEvent = (InteractiveMode.prototype as unknown as { handleEvent: HandleEvent }).handleEvent;

		await handleEvent.call(fakeThis, {
			type: "message_update",
			message: createAssistantMessage("partial response"),
			assistantMessageEvent: {
				type: "text_delta",
				contentIndex: 0,
				delta: "partial response",
				partial: createAssistantMessage("partial response"),
			},
		});
		await handleEvent.call(fakeThis, { type: "agent_end", messages: [] });

		expect(renderChat(fakeThis.chatContainer)).toContain("partial response");
		expect(fakeThis.streamingComponent).toBeUndefined();
		expect(fakeThis.streamingMessage).toBeUndefined();
	});
	describe("speed display tok/sec tracking", () => {
		const speedLine = (footer: FooterComponent) => stripAnsi(footer.render(200).join("\n"));
		const makeSpeedThis = (enabled = true) => {
			const fakeThis = createFakeInteractiveModeThis();
			const footer = new FooterComponent({ getGitBranch: () => null } as ReadonlyFooterDataProvider);
			footer.setSpeedEnabled(enabled);
			Object.assign(fakeThis as Record<string, unknown>, { footer, speedDisplayEnabled: enabled });
			return { fakeThis, footer };
		};
		const speedPrototype = InteractiveMode.prototype as unknown as {
			handleEvent(this: Record<string, unknown>, event: AgentConnectionSessionEvent): Promise<void>;
			recordSpeedSample(this: Record<string, unknown>, message: AssistantMessage): void;
		};
		afterEach(() => vi.restoreAllMocks());
		test("records output tok/s per completed assistant message with a session average", async () => {
			const { fakeThis, footer } = makeSpeedThis();
			const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
			const first = createAssistantMessage("first", { ...EMPTY_USAGE, output: 100, totalTokens: 100 });
			now.mockReturnValue(3_000);
			await speedPrototype.handleEvent.call(fakeThis, { type: "message_end", message: first });
			expect(speedLine(footer)).toBe("50.0 tok/s");
			const second = createAssistantMessage("second", { ...EMPTY_USAGE, output: 300, totalTokens: 300 });
			now.mockReturnValue(5_500);
			await speedPrototype.handleEvent.call(fakeThis, { type: "message_end", message: second });
			expect(speedLine(footer)).toBe("120 tok/s · avg 88.9");
		});
		test.each<[string, boolean, number, number, string, Record<string, unknown>]>([
			["zero output tokens", true, 0, 2_000, "9.9 tok/s", { timestamp: 1_000 }],
			["zero duration", true, 100, 0, "9.9 tok/s", {}],
			["aborted message", true, 50, 2_000, "9.9 tok/s", { stopReason: "aborted", timestamp: 1_000 }],
			["stripped usage and timestamp", true, 100, 2_000, "9.9 tok/s", { usage: undefined, timestamp: undefined }],
			["display disabled", false, 100, 2_000, "", {}],
		])("skips the sample when %s", (_label, enabled, output, durationMs, expected, overrides) => {
			const { fakeThis, footer } = makeSpeedThis(enabled);
			footer.setSpeedText("9.9 tok/s");
			vi.spyOn(Date, "now").mockReturnValue(1_000 + durationMs);
			const message = Object.assign(createAssistantMessage("partial", { ...EMPTY_USAGE, output }), overrides);
			speedPrototype.recordSpeedSample.call(fakeThis, message);
			expect(speedLine(footer)).toBe(expected);
		});
	});
});

test.each([
	{ toolName: "quiet_fixture", rowText: "Quiet fixture", legacyStatus: /\berror\b/, args: {} },
	{
		toolName: "ipython",
		rowText: "fixture_wait()",
		legacyStatus: /^\s*✗\s+python\b/,
		args: { code: "fixture_wait()" },
	},
])(
	"PAPI-32 shows quiet $toolName elapsed time and preserves its abort time on disk reopen",
	async ({ toolName, rowText, legacyStatus, args }) => {
		const previousKeys = getKeybindings();
		const harnesses: Harness[] = [];
		const active: { mode?: InteractiveMode } = {};
		function stopInteractive() {
			active.mode?.stop();
			delete active.mode;
		}
		let turn: Promise<void> | undefined;
		let releaseTool!: () => void;
		const release = new Promise<void>((resolve) => {
			releaseTool = resolve;
		});
		let signalStarted!: () => void;
		const started = new Promise<void>((resolve) => {
			signalStarted = resolve;
		});
		const onAbort = vi.fn();
		// Substitute only the executor: `ipython` still selects the real default cell renderer.
		const execute = vi.fn<AgentTool["execute"]>(async (_id, _args, signal) => {
			signal?.addEventListener("abort", onAbort, { once: true });
			signalStarted();
			await release;
			signal?.removeEventListener("abort", onAbort);
			return { content: [], details: {} };
		});
		const tool: AgentTool = {
			name: toolName,
			label: "Quiet fixture",
			description: "Wait without emitting tool updates",
			parameters: toolName === "ipython" ? Type.Object({ code: Type.String() }) : Type.Object({}),
			execute,
		};
		async function openInteractive(harness: Harness) {
			// The runtime host only wires session replacement; the session and connection are real.
			const runtime = { session: harness.session, setRebindSession() {} } as AgentSessionRuntime;
			const connection = new InProcessAgentConnection(runtime);
			const terminal = new VirtualTerminal(120, 40);
			const mode = new InteractiveMode({
				agentConnection: connection,
				uiServices: createInteractiveModeUiServices(harness.session),
			});
			active.mode = mode;
			Object.assign((mode as unknown as { ui: TUI }).ui, { terminal });
			await mode.init();
			return { connection, terminal };
		}
		const settings = { theme: "dark", quietStartup: true };
		const toolRow = (terminal: VirtualTerminal) => terminal.getScrollBuffer().find((row) => row.includes(rowText));
		async function frame(terminal: VirtualTerminal, elapsed = 35) {
			// Let the real TUI schedule and render a frame, then drain xterm's write queue.
			await vi.advanceTimersByTimeAsync(elapsed);
			const flush = terminal.flush();
			await vi.advanceTimersByTimeAsync(1);
			await flush;
			return toolRow(terminal) ?? "";
		}
		try {
			const harness = await createHarness({ persistSession: true, tools: [tool], settings });
			harnesses.push(harness);
			vi.stubEnv(ENV_AGENT_DIR, harness.tempDir);
			initTheme("dark");
			vi.spyOn(KeybindingsManager, "create").mockReturnValue(new KeybindingsManager());
			vi.spyOn(toolsManager, "ensureTool").mockResolvedValue(undefined);
			vi.spyOn(toolsManager, "ensureToolWithStatus").mockResolvedValue({ status: "available", path: "fixture-rg" });
			vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
			const { connection, terminal } = await openInteractive(harness);
			harness.setResponses([
				fauxAssistantMessage(fauxToolCall(tool.name, args, { id: "quiet-call" }), { stopReason: "toolUse" }),
			]);
			turn = connection.promptAndWait("Start the quiet fixture");
			await started;
			expect(await frame(terminal)).toMatch(/\brunning\b.*\b0\.0s\b/);
			expect(await frame(terminal, 1500)).toMatch(/\brunning\b.*\b1\.5s\b/);
			expect(harness.eventsOfType("tool_execution_update")).toHaveLength(0);

			await connection.abort();
			await turn;
			const aborted = /\baborted\b.*\b1\.5s\b/;
			expect(onAbort).toHaveBeenCalledOnce();
			const abortedRow = await frame(terminal);
			expect(abortedRow).toMatch(aborted);
			expect(await frame(terminal, 5_000)).toBe(abortedRow);
			stopInteractive();

			const sessionFile = harness.sessionManager.getSessionFile();
			if (!sessionFile) throw new Error("Expected fixture session to be persisted");
			const saved = readFileSync(sessionFile, "utf8");
			const reopened = await createHarness({ existingSessionFile: sessionFile, tools: [tool], settings });
			harnesses.push(reopened);
			const { terminal: reopenedTerminal } = await openInteractive(reopened);
			const reopenedRow = await frame(reopenedTerminal);
			expect(reopenedRow).toMatch(aborted);
			expect(await frame(reopenedTerminal, 5_000)).toBe(reopenedRow);
			stopInteractive();
			expect(readFileSync(sessionFile, "utf8")).toBe(saved);

			// Mirror a pre-PAPI-32 transcript: the ordinary tool error without timing metadata.
			const legacyFile = `${sessionFile}.legacy.jsonl`;
			const legacy = saved
				.trimEnd()
				.split("\n")
				.map((line) => {
					const entry = JSON.parse(line) as FileEntry;
					if (entry.type === "message" && entry.message.role === "toolResult") delete entry.message.interrupted;
					return JSON.stringify(entry);
				});
			writeFileSync(legacyFile, `${legacy.join("\n")}\n`);
			const legacyHarness = await createHarness({ existingSessionFile: legacyFile, tools: [tool], settings });
			harnesses.push(legacyHarness);
			const { terminal: legacyTerminal } = await openInteractive(legacyHarness);
			const legacyRow = await frame(legacyTerminal);
			expect(legacyRow).toMatch(legacyStatus);
			expect(legacyRow).not.toMatch(/\baborted\b|\d+(?:\.\d+)?s\b/);
			expect(execute).toHaveBeenCalledOnce();
		} finally {
			releaseTool();
			await turn?.catch(() => {});
			stopInteractive();
			stopThemeWatcher();
			onThemeChange(() => {});
			setKeybindings(previousKeys);
			for (const harness of harnesses.reverse()) harness.cleanup();
			vi.useRealTimers();
			vi.restoreAllMocks();
			vi.unstubAllEnvs();
		}
	},
);

test.each([
	{ name: "bash", args: { command: "echo quiet" } },
	{ name: "edit", args: { path: "quiet.txt", edits: [{ oldText: "old", newText: "new" }] } },
	{ name: "ipython", args: { code: `await quiet_operation("${"x".repeat(160)}")` } },
])("PAPI-33 keeps staggered $name clocks independent and settles only the finished card", async ({ name, args }) => {
	const previousKeys = getKeybindings();
	try {
		initTheme("dark");
		setKeybindings(new KeybindingsManager());
		vi.useFakeTimers({ toFake: ["performance"] });
		const mode = createFakeInteractiveModeThis();
		Object.assign(mode, { startedToolCalls: new Map<string, number>(), settledToolsAwaitingResult: new Map() });
		const definition = name === "edit" ? createEditToolDefinition("/tmp") : undefined;
		const first = new ToolExecutionComponent(name, "first", args, {}, definition, mode.ui, "/tmp");
		const second = new ToolExecutionComponent(name, "second", args, {}, definition, mode.ui, "/tmp");
		for (const [id, card] of [
			["first", first],
			["second", second],
		] as const) {
			mode.pendingTools.set(id, card);
			mode.chatContainer.addChild(card);
		}
		const handleEvent = (InteractiveMode.prototype as unknown as { handleEvent: HandleEvent }).handleEvent;
		const start = (id: string) =>
			handleEvent.call(mode, { type: "tool_execution_start", toolCallId: id, toolName: name, args });
		const row = (card: ToolExecutionComponent) => stripAnsi(card.render(80)[0]);
		expect(row(second)).not.toMatch(/running.*\d+\.\ds/);
		await start("first");
		vi.advanceTimersByTime(1_000);
		await start("second");
		vi.advanceTimersByTime(500);
		expect(row(first)).toMatch(/running.*1\.5s/);
		expect(row(second)).toMatch(/running.*0\.5s/);
		// Partial output must not reset either call's start.
		await handleEvent.call(mode, {
			type: "tool_execution_update",
			toolCallId: "first",
			toolName: name,
			args,
			partialResult: { content: [{ type: "text", text: "partial" }], details: {} },
		});
		expect(row(first)).toMatch(/running.*1\.5s/);
		await handleEvent.call(mode, {
			type: "tool_execution_end",
			toolCallId: "first",
			toolName: name,
			isError: false,
			result: { content: [], details: { status: "ok", durationMs: 125 } },
		});
		const settled = row(first);
		expect(settled).not.toContain("running");
		if (name === "ipython") {
			// The completed layout intentionally leaves the supplied duration after the preview.
			expect(stripAnsi(first.render(300).join("\n"))).toContain("125ms");
		} else if (name === "bash") {
			expect(settled).toContain("done");
		} else {
			expect(stripAnsi(first.render(80).join("\n"))).toContain("quiet.txt");
		}
		vi.advanceTimersByTime(2_000);
		expect(row(first)).toBe(settled);
		expect(row(second)).toMatch(/running.*2\.5s/);
	} finally {
		vi.useRealTimers();
		setKeybindings(previousKeys);
		vi.restoreAllMocks();
	}
});

test.each(["standalone", "SDK call override", "SDK result override"])(
	"PAPI-33 leaves a custom edit self shell unchanged while running: %s",
	(kind) => {
		initTheme("dark");
		const mode = createFakeInteractiveModeThis();
		const stock = createEditToolDefinition("/tmp");
		const definition =
			kind === "SDK result override"
				? { ...stock, renderResult: () => new Text("Custom edit view", 0, 0) }
				: {
						...(kind === "SDK call override" ? stock : {}),
						name: "edit",
						label: "Custom edit",
						description: "Custom renderer",
						parameters: {},
						renderShell: "self" as const,
						renderCall: () => new Text("Custom edit view", 0, 0),
					};
		const card = new ToolExecutionComponent("edit", "custom", {}, {}, definition, mode.ui, "/tmp");
		card.updateResult({ content: [], isError: false }, true);
		const queued = card.render(80);
		expect(stripAnsi(queued.join("\n"))).toContain("Custom edit view");
		card.markExecutionStarted();
		expect(card.render(80)).toEqual(queued);
	},
);

test.each([false, true])(
	"PAPI-33 starts the stock edit clock only from an execution event after a streaming snapshot (start during load: %s)",
	async (startDuringLoad) => {
		const previousKeys = getKeybindings();
		try {
			initTheme("dark");
			setKeybindings(new KeybindingsManager());
			vi.useFakeTimers({ toFake: ["performance"] });
			const mode = createFakeInteractiveModeThis();
			const prototype = InteractiveMode.prototype as unknown as {
				restoreStreamingMessageFromSnapshot(this: HandleEventThis, message: AssistantMessage): Promise<void>;
				getOrCreatePendingToolComponent: HandleEventThis["getOrCreatePendingToolComponent"];
				handleEvent: HandleEvent;
			};
			const definition = createEditToolDefinition("/tmp");
			let finishLoad!: (value: typeof definition) => void;
			const loaded = new Promise<typeof definition>((resolve) => {
				finishLoad = resolve;
			});
			Object.assign(mode, {
				settingsManager: { getShowTerminalProgress: () => false, getShowImages: () => false },
				startedToolCalls: new Map<string, number>(),
				pendingToolCreations: new Set<string>(),
				pendingToolGeneration: 0,
				settledToolsAwaitingResult: new Map(),
				loadToolDefinition: () => loaded,
				getOrCreatePendingToolComponent: prototype.getOrCreatePendingToolComponent,
			});
			const message = {
				...createAssistantMessage(""),
				content: [fauxToolCall("edit", { path: "quiet.txt" }, { id: "snapshot-edit" })],
			};
			const restoring = prototype.restoreStreamingMessageFromSnapshot.call(mode, message);
			const start = () =>
				prototype.handleEvent.call(mode, {
					type: "tool_execution_start",
					toolCallId: "snapshot-edit",
					toolName: "edit",
					args: { path: "quiet.txt" },
				});
			vi.advanceTimersByTime(3_000);
			if (startDuringLoad) {
				await start();
				vi.advanceTimersByTime(1_250);
			}
			finishLoad(definition);
			await restoring;
			const card = mode.pendingTools.get("snapshot-edit");
			if (!card) throw new Error("Expected the snapshot edit card");
			const rendered = () => stripAnsi(card.render(80).join("\n"));
			expect(rendered()).toContain("quiet.txt");
			if (!startDuringLoad) {
				vi.advanceTimersByTime(2_000);
				expect(rendered()).not.toMatch(/running.*\d+\.\ds/);
				await prototype.handleEvent.call(mode, {
					type: "message_update",
					message,
					assistantMessageEvent: { type: "toolcall_delta", contentIndex: 0, delta: "", partial: message },
				});
				expect(rendered()).not.toMatch(/running.*\d+\.\ds/);
				await prototype.handleEvent.call(mode, {
					type: "message_end",
					message: { ...message, stopReason: "toolUse" },
				});
				expect(rendered()).not.toMatch(/running.*\d+\.\ds/);
				await start();
			}
			expect(rendered()).toMatch(startDuringLoad ? /running.*1\.3s/ : /running.*0\.0s/);
			vi.advanceTimersByTime(500);
			expect(rendered()).toMatch(startDuringLoad ? /running.*1\.8s/ : /running.*0\.5s/);
		} finally {
			vi.useRealTimers();
			setKeybindings(previousKeys);
			vi.restoreAllMocks();
		}
	},
);

test("PAPI-33 counts execution-start receipt time while argument rendering blocks the subscription queue", async () => {
	const previousKeys = getKeybindings();
	let finishLoad!: (value: ReturnType<typeof createEditToolDefinition>) => void;
	let argumentEvent: void | Promise<void> = Promise.resolve();
	let startEvent: void | Promise<void> = Promise.resolve();
	try {
		initTheme("dark");
		setKeybindings(new KeybindingsManager());
		vi.useFakeTimers({ toFake: ["performance"] });
		const mode = createFakeInteractiveModeThis();
		const prototype = InteractiveMode.prototype as unknown as {
			subscribeToAgent(this: HandleEventThis): void;
			getOrCreatePendingToolComponent: HandleEventThis["getOrCreatePendingToolComponent"];
		};
		let listener!: AgentConnectionEventListener;
		let signalLoading!: () => void;
		const loading = new Promise<void>((resolve) => {
			signalLoading = resolve;
		});
		const loaded = new Promise<ReturnType<typeof createEditToolDefinition>>((resolve) => {
			finishLoad = resolve;
		});
		const startedToolCalls = new Map<string, number>();
		const showError = vi.fn();
		Object.assign(mode, {
			agentConnection: {
				subscribe: (callback: AgentConnectionEventListener) => {
					listener = callback;
					return () => {};
				},
			},
			sessionEventGeneration: 0,
			sessionEventQueue: Promise.resolve(),
			settingsManager: { getShowTerminalProgress: () => false, getShowImages: () => false },
			startedToolCalls,
			pendingToolCreations: new Set<string>(),
			pendingToolGeneration: 0,
			settledToolsAwaitingResult: new Map(),
			loadToolDefinition: () => {
				signalLoading();
				return loaded;
			},
			getOrCreatePendingToolComponent: prototype.getOrCreatePendingToolComponent,
			showError,
		});
		prototype.subscribeToAgent.call(mode);
		const args = { path: "queued.txt" };
		const message = {
			...createAssistantMessage(""),
			content: [fauxToolCall("edit", args, { id: "queued-edit" })],
		};
		argumentEvent = listener({
			type: "session_event",
			event: {
				type: "message_update",
				message,
				assistantMessageEvent: { type: "toolcall_delta", contentIndex: 0, delta: "", partial: message },
			},
		});
		await loading;
		vi.advanceTimersByTime(3_000);
		startEvent = listener({
			type: "session_event",
			event: { type: "tool_execution_start", toolCallId: "queued-edit", toolName: "edit", args },
		});
		vi.advanceTimersByTime(1_250);
		// Receipt records time, but card state must still follow the serialized event order.
		expect(mode.pendingTools.size).toBe(0);
		expect(startedToolCalls.size).toBe(0);
		finishLoad(createEditToolDefinition("/tmp"));
		await argumentEvent;
		await startEvent;
		const card = mode.pendingTools.get("queued-edit");
		if (!card) throw new Error("Expected the queued edit card");
		const rendered = () => stripAnsi(card.render(80).join("\n"));
		expect(rendered()).toContain("queued.txt");
		expect(rendered()).toMatch(/running.*1\.3s/);
		vi.advanceTimersByTime(500);
		expect(rendered()).toMatch(/running.*1\.8s/);
		await listener({
			type: "session_event",
			event: {
				type: "tool_execution_end",
				toolCallId: "queued-edit",
				toolName: "edit",
				isError: false,
				result: { content: [], details: {} },
			},
		});
		const settled = rendered();
		expect(settled).not.toContain("running");
		vi.advanceTimersByTime(2_000);
		expect(rendered()).toBe(settled);
		expect(showError).not.toHaveBeenCalled();
	} finally {
		finishLoad(createEditToolDefinition("/tmp"));
		await argumentEvent;
		await startEvent;
		vi.useRealTimers();
		setKeybindings(previousKeys);
		vi.restoreAllMocks();
	}
});
