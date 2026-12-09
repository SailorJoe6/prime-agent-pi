import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Component, type Container, getKeybindings, setKeybindings, Text, TUI } from "@earendil-works/pi-tui";
import stripAnsi from "strip-ansi";
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { VirtualTerminal } from "../../tui/test/virtual-terminal.js";
import type { FactoryRunAction, FactoryRunGraph, FactoryRunsRead } from "../src/core/kernel/shared.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import type { AgentConnection } from "../src/modes/agent-connection/index.js";
import { SubagentSummaryLine } from "../src/modes/interactive/components/subagent-summary-line.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { initTheme, stopThemeWatcher } from "../src/modes/interactive/theme/theme.js";
import type * as clipboard from "../src/utils/clipboard.js";
import { createDeferred } from "./suite/scheduling.js";

const copyToClipboardWithOutcome = vi.hoisted(() => vi.fn<typeof clipboard.copyToClipboardWithOutcome>());

vi.mock("../src/utils/clipboard.js", async (importOriginal) => ({
	...(await importOriginal<typeof clipboard>()),
	copyToClipboardWithOutcome,
}));

type SubmitContext = {
	defaultEditor: { onSubmit?: (text: string) => Promise<void> };
	editor: { getText: () => string; setText: (text: string) => void };
	[key: string]: unknown;
};

type Prototype = {
	setupEditorSubmitHandler(this: SubmitContext): void;
};

const prototype = InteractiveMode.prototype as unknown as Prototype;

function makeSubmitContext() {
	const prompt = vi.fn(async () => undefined);
	let editorText = "";
	const context: SubmitContext = {
		defaultEditor: {},
		editor: {
			getText: () => editorText,
			setText: (text: string) => {
				editorText = text;
			},
		},
		agentConnection: { prompt },
		showError: vi.fn(),
		showStatus: vi.fn(),
		echoLocalCommand: vi.fn(),
		handleSessionCommand: vi.fn(async () => undefined),
		showTreeSelector: vi.fn(async () => undefined),
		showSettingsSelector: vi.fn(async () => undefined),
		showHeartbeatManager: vi.fn(async () => undefined),
		submittedInputBehavior: "steer",
		inputSubmissionGeneration: 0,
		inputSubmissionsPending: 0,
		pendingPromptStashReleases: [],
		promptStashState: {},
		pendingSubmittedPromptStash: undefined,
		snapshotPromptStash: vi.fn(() => ({ text: "" })),
		promptStash: undefined,
		promptStashSessionId: "session-1",
		sessionId: "session-1",
		clearShortcutGuide: vi.fn(),
	};
	return context;
}

describe("InteractiveMode no-argument command usage errors", () => {
	beforeAll(() => initTheme("dark"));

	it("rejects arguments to /tree with a usage error instead of prompting", async () => {
		const context = makeSubmitContext();
		const prompt = (context.agentConnection as { prompt: ReturnType<typeof vi.fn> }).prompt;
		prototype.setupEditorSubmitHandler.call(context);
		// The real editor clears its buffer before onSubmit runs; the usage
		// error must put the draft back for editing (as /clear does).
		// The real editor clears its buffer BEFORE invoking onSubmit.
		context.editor.setText("");
		await context.defaultEditor.onSubmit?.("/tree fix the bug");
		expect(context.showError).toHaveBeenCalledWith("Usage: /tree");
		expect(prompt).not.toHaveBeenCalled();
		expect(context.showTreeSelector).not.toHaveBeenCalled();
		expect(context.editor.getText()).toBe("/tree fix the bug");
	});

	it("still opens the tree selector without arguments", async () => {
		const context = makeSubmitContext();
		prototype.setupEditorSubmitHandler.call(context);
		await context.defaultEditor.onSubmit?.("/tree");
		expect(context.showTreeSelector).toHaveBeenCalledTimes(1);
		expect(context.showError).not.toHaveBeenCalled();
	});

	it.each(["settings", "session", "heartbeats"])("rejects arguments to /%s", async (command) => {
		const context = makeSubmitContext();
		const prompt = (context.agentConnection as { prompt: ReturnType<typeof vi.fn> }).prompt;
		prototype.setupEditorSubmitHandler.call(context);
		await context.defaultEditor.onSubmit?.(`/${command} stray argument`);
		expect(context.showError).toHaveBeenCalledWith(`Usage: /${command}`);
		expect(prompt).not.toHaveBeenCalled();
	});

	it("toggles /speed on and off, parses explicit args, and rejects invalid arguments", async () => {
		const context = makeSubmitContext();
		Object.setPrototypeOf(context, InteractiveMode.prototype); // runs the real setSpeedDisplay
		const footer = { setSpeedEnabled: vi.fn(), setSpeedText: vi.fn() };
		Object.assign(context, { footer, speedDisplayEnabled: false });
		Object.assign(context, { ui: { requestRender: vi.fn() }, uiServices: { settingsManager: {} } });
		prototype.setupEditorSubmitHandler.call(context);
		await context.defaultEditor.onSubmit?.("/speed");
		expect(footer.setSpeedEnabled).toHaveBeenLastCalledWith(true);
		await context.defaultEditor.onSubmit?.("/speed off");
		expect(footer.setSpeedEnabled).toHaveBeenLastCalledWith(false);
		expect(footer.setSpeedText).toHaveBeenCalledWith(undefined);
		await context.defaultEditor.onSubmit?.("/speed banana");
		expect(context.showError).toHaveBeenCalledWith("Usage: /speed [on|off]");
		expect((context.agentConnection as { prompt: ReturnType<typeof vi.fn> }).prompt).not.toHaveBeenCalled();
	});
});

describe("InteractiveMode settings", () => {
	beforeAll(() => initTheme("dark"));

	it("PAPI-46 changes the web search provider in /settings and persists both choices", async () => {
		const tempDir = mkdtempSync(join(tmpdir(), "prime-web-search-settings-"));
		onTestFinished(() => rmSync(tempDir, { recursive: true, force: true }));
		const settingsManager = SettingsManager.create(tempDir, tempDir);
		const context = makeSubmitContext();
		Object.setPrototypeOf(context, InteractiveMode.prototype);
		delete context.showSettingsSelector;
		const showSelector = vi.fn((create: (done: () => void) => { component: Component; focus: Component }) =>
			create(() => {}),
		);
		Object.assign(context, {
			uiServices: { settingsManager },
			agentConnection: { getState: async () => ({ autoCompactionEnabled: true, availableThinkingLevels: [] }) },
			applyConnectionStateSnapshot: () => {},
			showSelector,
		});
		prototype.setupEditorSubmitHandler.call(context);

		await context.defaultEditor.onSubmit!("/settings");
		const { focus } = showSelector.mock.results[0].value;
		focus.handleInput!("websearchprovider");
		expect(stripAnsi(focus.render(120).join("\n"))).toMatch(/Web search provider\s+serper/);
		focus.handleInput!("\r");
		await settingsManager.flush();
		expect(SettingsManager.create(tempDir, tempDir).getWebSearchProvider()).toBe("eco");

		await context.defaultEditor.onSubmit!("/settings");
		const reopened = showSelector.mock.results[1].value.focus;
		reopened.handleInput!("websearchprovider");
		expect(stripAnsi(reopened.render(120).join("\n"))).toMatch(/Web search provider\s+eco/);
		reopened.handleInput!("\r");
		await settingsManager.flush();
		expect(SettingsManager.create(tempDir, tempDir).getWebSearchProvider()).toBe("serper");
		expect(context.showError).not.toHaveBeenCalled();
	});
});

describe("PAPI-30 InteractiveMode clipboard feedback", () => {
	beforeAll(() => initTheme("dark"));
	beforeEach(() => copyToClipboardWithOutcome.mockReset());

	function setupCopyCommand(text: string) {
		const context = makeSubmitContext();
		Object.setPrototypeOf(context, InteractiveMode.prototype);
		Object.assign(context, { uiServices: { settingsManager: SettingsManager.inMemory() } });
		Object.assign(context.agentConnection as object, { getLastAssistantText: async () => text });
		prototype.setupEditorSubmitHandler.call(context);
		return context;
	}

	it.each([
		["native", /copied.*clipboard/i],
		["forwarded", /forwarded.*paste.*verify/i],
		["remote-only", /helper succeeded on the remote host; no terminal copy request sent/i],
	] as const)("reports %s after submitting /copy", async (outcome, feedback) => {
		const text = "Last assistant response\nSecond line";
		const context = setupCopyCommand(text);
		copyToClipboardWithOutcome.mockResolvedValueOnce(outcome);

		await context.defaultEditor.onSubmit!("/copy");

		expect(copyToClipboardWithOutcome).toHaveBeenLastCalledWith(text);
		expect(context.showStatus).toHaveBeenCalledWith(expect.stringMatching(/last agent message/i));
		expect(context.showStatus).toHaveBeenCalledWith(expect.stringMatching(feedback));
		expect(context.showError).not.toHaveBeenCalled();
	});

	it("reports the clipboard error after submitting /copy", async () => {
		const context = setupCopyCommand("Assistant response");
		copyToClipboardWithOutcome.mockRejectedValueOnce(new Error("Clipboard forwarding is disabled"));

		await context.defaultEditor.onSubmit!("/copy");

		expect(context.showError).toHaveBeenCalledWith(expect.stringMatching(/forwarding is disabled/i));
		expect(context.showStatus).not.toHaveBeenCalled();
	});

	it("reports forwarding after a fullscreen mouse drag", async () => {
		const previousKeys = getKeybindings();
		const cwd = mkdtempSync(join(tmpdir(), "prime-papi30-"));
		const createKeys = vi.spyOn(KeybindingsManager, "create").mockReturnValue(new KeybindingsManager());
		let mode: InteractiveMode | undefined;
		let tui: TUI | undefined;
		try {
			const agentConnection = {
				onBeforeSessionInvalidate: () => () => {},
			} satisfies Pick<AgentConnection, "onBeforeSessionInvalidate">;
			mode = new InteractiveMode({
				agentConnection: agentConnection as unknown as AgentConnection,
				uiServices: {
					settingsManager: SettingsManager.inMemory({ theme: "dark" }),
					getInitialCwd: () => cwd,
					getInitialSessionName: () => undefined,
					getThemes: () => [],
					get modelRegistry(): never {
						throw new Error("Clipboard test does not use the model registry");
					},
				},
			});
			const controls = mode as unknown as { ui: TUI; chatContainer: Container };
			tui = controls.ui;
			const terminal = new VirtualTerminal(120, 8);
			Object.assign(tui, { terminal });
			controls.chatContainer.addChild(new Text("Selected text", 0, 0));
			tui.start();
			tui.enterFullscreen({ scroll: [controls.chatContainer], dock: new Text("> prompt", 0, 0) });
			const render = () => (controls.ui as unknown as { doRender(): void }).doRender();
			render();
			const rows = await terminal.flushAndGetViewport();
			const row = rows.findIndex((line) => line.includes("Selected text")) + 1;
			expect(row).toBeGreaterThan(0);

			const copy = Promise.resolve("forwarded" as const);
			copyToClipboardWithOutcome.mockReturnValueOnce(copy);
			terminal.sendInput(`\x1b[<0;1;${row}M`);
			terminal.sendInput(`\x1b[<32;14;${row}M`);
			terminal.sendInput(`\x1b[<0;14;${row}m`);
			await copy;

			expect(copyToClipboardWithOutcome).toHaveBeenLastCalledWith("Selected text");
			render();
			const screen = (await terminal.flushAndGetViewport()).join("\n");
			expect(screen).toMatch(/selection.*forwarded.*paste.*verify/i);
		} finally {
			tui?.stop();
			mode?.stop();
			stopThemeWatcher();
			setKeybindings(previousKeys);
			createKeys.mockRestore();
			rmSync(cwd, { recursive: true, force: true });
		}
	});
});

describe("InteractiveMode factory page", () => {
	beforeAll(() => initTheme("dark"));

	function fixture(state: string, id = "first"): FactoryRunGraph {
		return {
			run_id: id,
			spec_id: `spec-${id}`,
			name: `Run ${id}`,
			state,
			active_nodes: ["prepare"],
			machine: { order: ["prepare", "finish"], transitions: [{ from: "prepare", to: "finish" }] },
		};
	}

	function settingsContext(initial: boolean, initialRead: FactoryRunsRead) {
		const context = makeSubmitContext();
		Object.setPrototypeOf(context, InteractiveMode.prototype);
		let enabled = initial;
		const setFactoryEnabled = vi.fn(async (value: boolean) => {
			enabled = value;
		});
		const read = vi.fn(async () => initialRead);
		const open = vi.fn();
		const activity = new SubagentSummaryLine();
		Object.assign(context, {
			subagentSummaryLine: activity,
			ui: { requestRender: vi.fn() },
			uiServices: { settingsManager: { getFactoryEnabled: () => enabled, setFactoryEnabled } },
			connectionState: { sessionId: "session-1" },
			agentConnection: { ...(context.agentConnection as object), readFactoryRuns: read },
			showFactoryPage: open,
		});
		prototype.setupEditorSubmitHandler.call(context);
		return { context, submit: context.defaultEditor.onSubmit!, read, open, setFactoryEnabled, activity };
	}

	it("PAPI-14 shares the factory setting across status, on, bare factory, and off", async () => {
		const { context, submit, read, open, setFactoryEnabled } = settingsContext(false, { status: "absent" });
		await submit("/factory status");
		expect(context.showStatus).toHaveBeenLastCalledWith(expect.stringMatching(/disabled/i));
		await submit("/factory");
		expect(open).not.toHaveBeenCalled();
		await submit("/factory on");
		await submit("/factory status");
		expect(context.showStatus).toHaveBeenLastCalledWith(expect.stringMatching(/enabled/i));
		await submit("/factory");
		expect(open).toHaveBeenCalledOnce();
		expect(read).toHaveBeenCalledOnce(); // Activity read after enabling.
		await submit("/factory off");
		expect(read).toHaveBeenCalledTimes(2);
		expect(setFactoryEnabled.mock.calls).toEqual([[true], [false]]);
		await submit("/factory nonsense");
		expect(context.editor.getText()).toBe("/factory nonsense");
		expect(context.showError).toHaveBeenCalledWith("Usage: /factory [on|off|status]");
		expect((context.agentConnection as { prompt: ReturnType<typeof vi.fn> }).prompt).not.toHaveBeenCalled();
	});

	it.each<FactoryRunsRead>([
		{ status: "ok", runs: [fixture("running")] },
		{ status: "ok", runs: [fixture("paused")] },
		{ status: "ok", runs: [fixture("stopping")] },
		{ status: "unsupported" },
		{ status: "unavailable" },
	])("PAPI-14 refuses off for a live or unreadable snapshot (%j), then allows it once settled", async (snapshot) => {
		const { context, submit, read, setFactoryEnabled } = settingsContext(true, snapshot);
		await submit("/factory off");
		expect(context.showError).toHaveBeenCalledWith(expect.stringMatching(/cannot disable/i));
		expect(setFactoryEnabled).not.toHaveBeenCalled();
		await submit("/factory status");
		expect(context.showStatus).toHaveBeenLastCalledWith(expect.stringMatching(/enabled/i));
		read.mockResolvedValue({ status: "ok", runs: [] });
		await submit("/factory off");
		expect(setFactoryEnabled.mock.calls).toEqual([[false]]);
		await submit("/factory status");
		expect(context.showStatus).toHaveBeenLastCalledWith(expect.stringMatching(/disabled/i));
	});

	async function withPage(
		run: (
			page: Component,
			setRead: (read: FactoryRunsRead) => void,
			context: SubmitContext,
			act: ReturnType<typeof vi.fn>,
			setFactoryEnabled: ReturnType<typeof vi.fn>,
		) => Promise<void>,
		keys = new KeybindingsManager({ "tui.select.confirm": "x", "tui.select.cancel": "z", "tui.select.down": "j" }),
	) {
		vi.useFakeTimers();
		const previousKeys = getKeybindings();
		setKeybindings(keys);
		const context = makeSubmitContext();
		Object.setPrototypeOf(context, InteractiveMode.prototype);
		let page: Component | undefined;
		let snapshot: FactoryRunsRead = { status: "ok", runs: [fixture("paused"), fixture("running", "second")] };
		let enabled = true;
		const setFactoryEnabled = vi.fn(async (value: boolean) => {
			enabled = value;
		});
		const act = vi.fn(async (_id: string, _action: FactoryRunAction) => ({ status: "ok" }));
		const read = vi.fn(async () => snapshot);
		const hide = vi.fn(() => {
			page = undefined;
		});
		Object.assign(context, {
			uiServices: { settingsManager: { getFactoryEnabled: () => enabled, setFactoryEnabled } },
			ui: {
				requestRender: vi.fn(),
				terminal: { rows: 24 },
				showOverlay: (component: Component) => {
					page = component;
					return { hide };
				},
			},
			connectionState: { sessionId: "session-1" },
			agentConnection: { ...(context.agentConnection as object), readFactoryRuns: read, actOnFactoryRun: act },
		});
		try {
			prototype.setupEditorSubmitHandler.call(context);
			await context.defaultEditor.onSubmit?.("/factory");
			expect(page).toBeDefined();
			await run(
				page!,
				(value) => {
					snapshot = value;
				},
				context,
				act,
				setFactoryEnabled,
			);
			expect((context.agentConnection as { prompt: ReturnType<typeof vi.fn> }).prompt).not.toHaveBeenCalled();
		} finally {
			(
				InteractiveMode.prototype as unknown as { closeFactoryPage(this: SubmitContext): void }
			).closeFactoryPage.call(context);
			setKeybindings(previousKeys);
			vi.useRealTimers();
		}
	}

	it("PAPI-63 Activity separates paused and running runs and drops a stale session read", async () => {
		vi.useFakeTimers();
		const running = fixture("running", "running");
		const paused = fixture("paused", "paused");
		const { context, submit, activity, read } = settingsContext(false, { status: "ok", runs: [running, paused] });
		const render = () => activity.render(80).map(stripAnsi).join("\n");
		const late = createDeferred<FactoryRunsRead>();
		try {
			await submit("/factory on");
			expect(render()).toMatch(/Factory.*1 running.*1 paused/);
			read.mockResolvedValueOnce({ status: "ok", runs: [paused] });
			await vi.advanceTimersToNextTimerAsync();
			expect(render()).toMatch(/Factory.*0 running.*1 paused/);
			read.mockImplementationOnce(() => late.promise);
			await vi.advanceTimersToNextTimerAsync();
			context.connectionState = { sessionId: "session-2" };
			read.mockResolvedValueOnce({ status: "ok", runs: [] });
			await submit("/factory on");
			late.resolve({ status: "ok", runs: [running, paused] });
			await vi.advanceTimersByTimeAsync(0);
			expect(render()).not.toContain("Factory");
		} finally {
			(context.stopFactoryActivity as (() => void) | undefined)?.();
			vi.useRealTimers();
		}
	});

	it.each([false, true])("PAPI-63 horizontal navigation with configured conflicts=%s", async (rebound) => {
		const keys = new KeybindingsManager(
			rebound
				? {
						"tui.select.down": "right",
						"tui.select.pageDown": "left",
						"tui.select.confirm": "x",
						"tui.select.cancel": "z",
					}
				: {},
		);
		await withPage(async (page, _setRead, context, act) => {
			const terminal = new VirtualTerminal(100, 24);
			const tui = new TUI(terminal);
			tui.addChild(page);
			tui.setFocus(page);
			tui.start();
			const input = (data: string) => terminal.sendInput(data);
			const screen = () => page.render(100).join("\n");
			const left = "\x1b[D";
			const right = "\x1b[C";
			try {
				await vi.advanceTimersByTimeAsync(0);
				input(right);
				if (rebound) {
					expect(screen()).toContain("Run second [running]");
					input(left);
					expect(context.factoryPage).toBeDefined();
					input("x"); // Run headers never open a control menu.
					input("z");
				} else {
					expect(screen()).toContain("Run first [paused]");
					input(left);
				}
				expect(context.factoryPage).toBeUndefined();
				expect(act).not.toHaveBeenCalled();
			} finally {
				tui.stop();
			}
		}, keys);
	});

	it("PAPI-66 returns to a completed run and state without treating it as live", async () => {
		await withPage(async (page, setRead, context, act, setFactoryEnabled) => {
			const live: FactoryRunGraph = {
				...fixture("running"),
				state_sessions: { prepare: { child_id: "state-child", active: true } },
			};
			setRead({ status: "ok", runs: [fixture("running", "second"), live] });
			const resolveFactoryChild = vi.fn(async () => ({ sessionId: "state-child-session" }));
			Object.assign(context, {
				connectionState: { sessionId: "session-1", cwd: "/tmp" },
				options: { returnToAgentsView: true, resolveFactoryChild },
				returnToAgentsView: vi.fn(async () => {}),
			});
			await vi.advanceTimersByTimeAsync(1000);
			page.handleInput?.("j");
			page.handleInput?.("x");
			await vi.advanceTimersByTimeAsync(0);
			expect(resolveFactoryChild).toHaveBeenCalledWith(
				expect.objectContaining({ sessionId: "session-1" }),
				"state-child",
			);
			const handoff = context.factoryHandoff as { selection: { runId: string; nodeId?: string } };
			expect(handoff.selection).toEqual({ runId: "first", nodeId: "prepare" });
			page.handleInput?.("z");

			const completed = {
				...live,
				state: "done",
				active_nodes: [],
				state_sessions: { prepare: { child_id: "state-child", active: false } },
			};
			const read = vi.fn(async (options?: { includeRecent?: true }) => ({
				status: "ok" as const,
				runs: options?.includeRecent ? [completed] : [],
				storedSpecs: 1,
			}));
			const stopChild = vi.fn();
			Object.assign(context.agentConnection as object, { readFactoryRuns: read, cancelRlmChild: stopChild });
			const controls = context as unknown as {
				showFactoryPage(selection: typeof handoff.selection): void;
				factoryPage?: { page: Component };
			};
			controls.showFactoryPage(handoff.selection);
			await vi.advanceTimersByTimeAsync(0);
			const returned = controls.factoryPage?.page;
			expect(returned?.render(80).join("\n")).toMatch(/Run first \[done\][\s\S]*> +prepare/);
			returned?.handleInput?.("\x18");
			returned?.handleInput?.("\x18");
			returned?.handleInput?.("\x1b[A"); // Completed run header cannot stop either.
			returned?.handleInput?.("\x18");
			returned?.handleInput?.("\x18");
			await vi.advanceTimersByTimeAsync(0);
			expect(act).not.toHaveBeenCalled();
			expect(stopChild).not.toHaveBeenCalled();
			await context.defaultEditor.onSubmit?.("/factory off");
			expect(read.mock.calls).toEqual([[{ includeRecent: true }], []]);
			expect(setFactoryEnabled).toHaveBeenCalledWith(false);
		});
	});

	it("PAPI-65 labels only Python nodes in the factory diagram", async () => {
		await withPage(async (page, setRead) => {
			const run = fixture("running");
			const machine = {
				...run.machine,
				states: [
					{ id: "finish", subagent: "formatter" },
					{ id: "prepare", python: { import: "example.tasks", callable: "prepare" } },
				],
			};
			setRead({ status: "ok", runs: [{ ...run, machine }] });
			await vi.advanceTimersByTimeAsync(1000);
			const diagram = page
				.render(80)
				.map((line) => stripAnsi(line).trimEnd())
				.join("\n");
			expect(diagram).toContain("* prepare (py example.tasks.prepare)\n   finish\nprepare → finish");
		});
	});

	it("PAPI-14 renders a live graph, sends exact actions with remapped keys, and restores navigation", async () => {
		await withPage(async (page, setRead, context, act) => {
			const first = fixture("paused");
			const second: FactoryRunGraph = {
				...fixture("running", "second"),
				active_nodes: ["scan"],
				machine: { order: ["scan", "report"], transitions: [{ from: "scan", to: "report" }] },
			};
			setRead({ status: "ok", runs: [first, second] });
			await vi.advanceTimersByTimeAsync(1000);
			const screen = () => page.render(80).join("\n");
			expect(screen()).toMatch(/R resume/);
			expect(screen()).toMatch(/Z.*close/);
			expect(screen()).toContain("Run first [paused]");
			expect(screen()).toContain("* prepare");
			expect(screen()).toContain("prepare → finish");
			expect(screen()).not.toContain("scan → report");
			page.handleInput?.("\r");
			page.handleInput?.("x");
			expect(act).not.toHaveBeenCalled();
			// A refresh can reorder the list without changing the selected run.
			setRead({ status: "ok", runs: [second, first] });
			await vi.advanceTimersByTimeAsync(1000);
			page.handleInput?.("r");
			await vi.advanceTimersByTimeAsync(0);
			expect(act.mock.calls).toEqual([["first", "resume"]]);
			page.handleInput?.("j");
			expect(screen()).toContain("Run second [running]");
			expect(screen()).toContain("* scan");
			expect(screen()).toContain("scan → report");
			expect(screen()).not.toContain("prepare → finish");
			page.handleInput?.("\x18");
			expect(screen()).toMatch(/Stop.*again to confirm/);
			page.handleInput?.("\x18");
			await vi.advanceTimersByTimeAsync(0);
			expect(act.mock.calls).toEqual([
				["first", "resume"],
				["second", "stop"],
			]);
			page.handleInput?.("z");
			expect(context.factoryPage).toBeUndefined();
			await context.defaultEditor.onSubmit?.("/tree");
			expect(context.showTreeSelector).toHaveBeenCalledOnce();
		});
	});

	it("PAPI-14 keeps a done run with a live resident visible and stoppable and refuses off", async () => {
		await withPage(async (page, setRead, context, act, setFactoryEnabled) => {
			// The runtime keeps a done graph in the live snapshot while its resident watch node is active.
			const run: FactoryRunGraph = {
				...fixture("done", "manuscript"),
				active_nodes: ["watch"],
				machine: { order: ["scan", "watch"], transitions: [{ from: "scan", to: "watch" }] },
			};
			setRead({ status: "ok", runs: [run] });
			await vi.advanceTimersByTimeAsync(1000);
			const screen = () => page.render(80).join("\n");
			expect(screen()).toContain("Run manuscript [done]");
			expect(screen()).toContain("* watch");

			await context.defaultEditor.onSubmit?.("/factory off");
			expect(context.showError).toHaveBeenCalledWith(expect.stringMatching(/cannot disable.*runs are live/i));
			expect(setFactoryEnabled).not.toHaveBeenCalled();
			await context.defaultEditor.onSubmit?.("/factory status");
			expect(context.showStatus).toHaveBeenLastCalledWith(expect.stringMatching(/enabled/i));

			page.handleInput?.("\x18");
			expect(screen()).toMatch(/Stop.*again to confirm/);
			page.handleInput?.("\x18");
			await vi.advanceTimersByTimeAsync(0);
			expect(act.mock.calls).toEqual([["manuscript", "stop"]]);
		});
	});

	it.each([
		{ variant: "null", name: null, expected: "shared-spec" },
		{ variant: "blank after stripping ANSI", name: "\x1b[32m \x1b[0m", expected: "shared-spec" },
		{ variant: "named", name: "\x1b[32mNamed run\x1b[0m", expected: "Named run" },
	])("PAPI-14 displays the $variant run label without targeting actions by label", async ({ name, expected }) => {
		await withPage(async (page, setRead, _context, act) => {
			const selected = { ...fixture("paused"), name, spec_id: "\x1b[36mshared-spec\x1b[0m" };
			const other = { ...fixture("paused", "second"), name: expected, spec_id: selected.spec_id };
			setRead({ status: "ok", runs: [selected, other] });
			await vi.advanceTimersByTimeAsync(1000);
			const screen = page.render(80).join("\n");
			expect(screen).toContain(`${expected} [paused]`);
			expect(screen).not.toContain("\x1b");
			setRead({ status: "ok", runs: [other, selected] });
			await vi.advanceTimersByTimeAsync(1000);
			page.handleInput?.("r");
			await vi.advanceTimersByTimeAsync(0);
			expect(act.mock.calls).toEqual([["first", "resume"]]);
		});
	});

	it("PAPI-14 invalidates a stale action on background refresh", async () => {
		await withPage(async (page, setRead, _context, act) => {
			await vi.advanceTimersByTimeAsync(0);
			page.handleInput?.("\x18");
			setRead({ status: "ok", runs: [fixture("running", "second")] });
			await vi.advanceTimersByTimeAsync(1000);
			const screen = page.render(80).join("\n");
			expect(screen).toContain("Run second [running]");
			expect(screen).not.toContain("> Resume");
			page.handleInput?.("\x18");
			await vi.advanceTimersByTimeAsync(0);
			expect(act).not.toHaveBeenCalled();
		});
	});

	it.each(["replaced", "resumed", "unavailable", "session-changed"] as const)(
		"PAPI-14 refuses a captured Resume on dispatch when %s",
		async (change) => {
			await withPage(async (page, setRead, context, act) => {
				await vi.advanceTimersByTimeAsync(0);
				expect(page.render(80).join("\n")).toContain("R resume");
				if (change === "session-changed") context.connectionState = { sessionId: "session-2" };
				else if (change === "unavailable") setRead({ status: "unavailable" });
				else setRead({ status: "ok", runs: [fixture("running", change === "replaced" ? "second" : "first")] });
				page.handleInput?.("r");
				await vi.advanceTimersByTimeAsync(0);
				if (change === "unavailable") expect(page.render(80).join("\n")).toContain("unavailable");
				expect(act).not.toHaveBeenCalled();
			});
		},
	);
});
