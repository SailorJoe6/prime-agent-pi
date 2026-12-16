import { Container, TUI } from "@earendil-works/pi-tui";
import { afterEach, describe, expect, test, vi } from "vitest";
import { VirtualTerminal } from "../../tui/test/virtual-terminal.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";

type FakeUi = {
	start: () => void;
	stop: () => void;
	requestRender: (force?: boolean) => void;
};

type HandleCtrlZThis = {
	ui: FakeUi;
};

type ProcessSignalHandler = () => void;

type InteractiveModePrototypeWithHandleCtrlZ = {
	handleCtrlZ(this: HandleCtrlZThis): void;
};

function callHandleCtrlZ(context: HandleCtrlZThis): void {
	(interactiveModePrototype as InteractiveModePrototypeWithHandleCtrlZ).handleCtrlZ.call(context);
}

const interactiveModePrototype = InteractiveMode.prototype as unknown;

describe("InteractiveMode.handleCtrlZ", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test("shows a status message and skips suspend on Windows", () => {
		const ui: FakeUi = {
			start: vi.fn(),
			stop: vi.fn(),
			requestRender: vi.fn(),
		};
		const showStatus = vi.fn();
		const context: HandleCtrlZThis & { showStatus: (message: string) => void } = { ui, showStatus };
		const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform");
		Object.defineProperty(process, "platform", {
			configurable: true,
			value: "win32",
		});
		const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
		const processOnSpy = vi.spyOn(process, "on");
		const processOnceSpy = vi.spyOn(process, "once");
		const processKillSpy = vi.spyOn(process, "kill");

		try {
			callHandleCtrlZ(context);
		} finally {
			if (platformDescriptor) {
				Object.defineProperty(process, "platform", platformDescriptor);
			}
		}

		expect(showStatus).toHaveBeenCalledWith("Suspend to background is not supported on Windows");
		expect(ui.stop).not.toHaveBeenCalled();
		expect(setIntervalSpy).not.toHaveBeenCalled();
		expect(processOnSpy).not.toHaveBeenCalledWith("SIGINT", expect.any(Function));
		expect(processOnceSpy).not.toHaveBeenCalledWith("SIGCONT", expect.any(Function));
		expect(processKillSpy).not.toHaveBeenCalled();
	});

	test("keeps the process alive while suspended and restores the TUI on SIGCONT", () => {
		const ui: FakeUi = {
			start: vi.fn(),
			stop: vi.fn(),
			requestRender: vi.fn(),
		};
		const context: HandleCtrlZThis = { ui };
		const keepAliveHandle = setTimeout(() => undefined, 0);
		clearTimeout(keepAliveHandle);

		let sigintHandler: ProcessSignalHandler | undefined;
		let sigcontHandler: ProcessSignalHandler | undefined;

		const setIntervalSpy = vi.spyOn(globalThis, "setInterval").mockReturnValue(keepAliveHandle);
		const clearIntervalSpy = vi.spyOn(globalThis, "clearInterval").mockImplementation(() => undefined);
		const processOnSpy = vi.spyOn(process, "on").mockImplementation(((event: string, listener: () => void) => {
			if (event === "SIGINT") {
				sigintHandler = listener;
			}
			return process;
		}) as typeof process.on);
		const processOnceSpy = vi.spyOn(process, "once").mockImplementation(((event: string, listener: () => void) => {
			if (event === "SIGCONT") {
				sigcontHandler = listener;
			}
			return process;
		}) as typeof process.once);
		const removeListenerSpy = vi
			.spyOn(process, "removeListener")
			.mockImplementation(((_event: string, _listener: () => void) => process) as typeof process.removeListener);
		const processKillSpy = vi.spyOn(process, "kill").mockImplementation(() => true);

		callHandleCtrlZ(context);

		expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 2 ** 30);
		expect(processOnSpy).toHaveBeenCalledWith("SIGINT", expect.any(Function));
		expect(processOnceSpy).toHaveBeenCalledWith("SIGCONT", expect.any(Function));
		expect(ui.stop).toHaveBeenCalledTimes(1);
		expect(processKillSpy).toHaveBeenCalledWith(0, "SIGTSTP");
		expect(sigintHandler).toBeDefined();
		expect(sigcontHandler).toBeDefined();

		sigcontHandler?.();

		expect(clearIntervalSpy).toHaveBeenCalledWith(keepAliveHandle);
		expect(removeListenerSpy).toHaveBeenCalledWith("SIGINT", sigintHandler);
		expect(ui.start).toHaveBeenCalledTimes(1);
		expect(ui.requestRender).toHaveBeenCalledWith(true);
	});

	test.each([
		{ case: "following", following: true, truncate: false },
		{ case: "manually scrolled", following: false, truncate: false },
		{ case: "manually scrolled with a shorter transcript", following: false, truncate: true },
	])("PAPI-203 preserves the transcript viewport after resume ($case)", async ({ following, truncate }) => {
		const terminal = new VirtualTerminal(60, 10);
		const ui = new TUI(terminal);
		const transcript = new Container();
		const dock = new Container();
		const lines = Array.from({ length: 30 }, (_, i) => `row-${i}`);
		let rendered: (() => void) | undefined;
		transcript.addChild({
			render: () => {
				const callback = rendered;
				rendered = undefined;
				callback?.();
				return lines;
			},
			invalidate: () => {},
		});
		dock.addChild({ render: () => ["prompt"], invalidate: () => {} });
		ui.addChild(transcript);
		ui.addChild(dock);
		const afterRender = () =>
			new Promise<void>((resolve) => {
				rendered = resolve;
			});
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			ui,
			fullscreenEnabled: true,
			headerContainer: new Container(),
			mainViewContainer: transcript,
			widgetContainerAbove: new Container(),
			queuedMessagesContainer: new Container(),
			sideQuestionContainer: new Container(),
			widgetContainerBelow: new Container(),
			promptDock: dock,
			topBar: new Container(),
			uiServices: { settingsManager: { getFullscreenMouse: () => true } },
		}) as HandleCtrlZThis & { applyFullscreen(enabled: boolean): void };
		const stdoutTty = Object.getOwnPropertyDescriptor(process.stdout, "isTTY");
		const platform = Object.getOwnPropertyDescriptor(process, "platform");
		Object.defineProperty(process.stdout, "isTTY", { configurable: true, value: true });
		Object.defineProperty(process, "platform", { configurable: true, value: "darwin" });
		try {
			const started = afterRender();
			ui.start();
			mode.applyFullscreen(true);
			await started;
			await terminal.flush();
			if (!following) {
				const scrolled = afterRender();
				ui.scrollBy(-5);
				await scrolled;
				await terminal.flush();
			}
			const snapshot = () => ({
				rows: terminal.getViewport().filter((line) => line.startsWith("row-")),
				following: ui.getScrollInfo()?.following,
			});
			const before = snapshot();
			const wasAlternate = terminal.getActiveBufferType();
			const mouseBefore = terminal.mouseTrackingActive;
			let resume: ProcessSignalHandler | undefined;
			vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
			const interrupt = vi.spyOn(process, "on").mockImplementation(() => process);
			const cont = vi.spyOn(process, "once").mockImplementation(((event: string, listener: ProcessSignalHandler) => {
				if (event === "SIGCONT") resume = listener;
				return process;
			}) as typeof process.once);
			const remove = vi.spyOn(process, "removeListener").mockImplementation(() => process);
			const kill = vi.spyOn(process, "kill").mockImplementation(() => true);
			let suspendedAlt = true;
			let suspendedMouse = true;
			const didResume = afterRender();
			try {
				callHandleCtrlZ(mode);
				suspendedAlt = terminal.altScreenActive;
				suspendedMouse = terminal.mouseTrackingActive;
				expect(kill).toHaveBeenCalledExactlyOnceWith(0, "SIGTSTP");
				if (!resume) throw new Error("Missing captured SIGCONT callback");
				if (truncate) lines.length = 18;
				resume();
			} finally {
				kill.mockRestore();
				remove.mockRestore();
				cont.mockRestore();
				interrupt.mockRestore();
				vi.useRealTimers();
			}
			await didResume;
			await terminal.flush();
			const resumed = snapshot();
			const appended = afterRender();
			lines.push("row-new");
			ui.requestRender();
			await appended;
			await terminal.flush();
			const after = snapshot();
			expect({
				wasAlternate,
				mouseBefore,
				suspendedAlt,
				suspendedMouse,
				active: terminal.getActiveBufferType(),
				mouseAfter: terminal.mouseTrackingActive,
			}).toEqual({
				wasAlternate: "alternate",
				mouseBefore: true,
				suspendedAlt: false,
				suspendedMouse: false,
				active: "alternate",
				mouseAfter: true,
			});
			expect(before.following).toBe(following);
			expect(before.rows.at(-1)?.split(/\s/, 1)[0]).toBe(following ? "row-29" : "row-24");
			if (truncate) {
				expect(resumed.following).toBe(false);
				expect(resumed.rows.map((line) => line.split(/\s/, 1)[0])).toEqual(lines.slice(9, 18));
			} else {
				expect(resumed).toEqual(before);
			}
			expect(after).toEqual(following ? { following: true, rows: [...before.rows.slice(1), "row-new"] } : resumed);
		} finally {
			ui.stop();
			if (stdoutTty) Object.defineProperty(process.stdout, "isTTY", stdoutTty);
			else Reflect.deleteProperty(process.stdout, "isTTY");
			if (platform) Object.defineProperty(process, "platform", platform);
		}
	});

	test("cleans up the temporary handlers if suspension fails", () => {
		const ui: FakeUi = {
			start: vi.fn(),
			stop: vi.fn(),
			requestRender: vi.fn(),
		};
		const context: HandleCtrlZThis = { ui };
		const keepAliveHandle = setTimeout(() => undefined, 0);
		clearTimeout(keepAliveHandle);
		const suspendError = new Error("suspend failed");

		const setIntervalSpy = vi.spyOn(globalThis, "setInterval").mockReturnValue(keepAliveHandle);
		const clearIntervalSpy = vi.spyOn(globalThis, "clearInterval").mockImplementation(() => undefined);
		vi.spyOn(process, "on").mockImplementation(
			((_event: string, _listener: () => void) => process) as typeof process.on,
		);
		const removeListenerSpy = vi
			.spyOn(process, "removeListener")
			.mockImplementation(((_event: string, _listener: () => void) => process) as typeof process.removeListener);
		vi.spyOn(process, "once").mockImplementation(
			((_event: string, _listener: () => void) => process) as typeof process.once,
		);
		vi.spyOn(process, "kill").mockImplementation(() => {
			throw suspendError;
		});

		expect(() => callHandleCtrlZ(context)).toThrow(suspendError);
		expect(ui.stop).toHaveBeenCalledTimes(1);
		expect(setIntervalSpy).toHaveBeenCalledTimes(1);
		expect(clearIntervalSpy).toHaveBeenCalledWith(keepAliveHandle);
		expect(removeListenerSpy).toHaveBeenCalledWith("SIGINT", expect.any(Function));
		expect(ui.start).not.toHaveBeenCalled();
		expect(ui.requestRender).not.toHaveBeenCalled();
	});
});
