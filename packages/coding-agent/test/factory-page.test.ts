import { getKeybindings, setKeybindings } from "@earendil-works/pi-tui";
import { describe, expect, it, vi } from "vitest";
import type { FactoryRunGraph } from "../src/core/kernel/shared.js";
import { KeybindingsManager } from "../src/core/keybindings.js";
import { FactoryPage } from "../src/modes/interactive/components/factory-page.js";

const down = "\x1b[B";
const right = "\x1b[C";
const left = "\x1b[D";
const stop = "\x18";

function run(runId: string, childId: string, state = "running"): FactoryRunGraph {
	return {
		run_id: runId,
		spec_id: "sample",
		name: runId,
		state,
		machine: { order: ["python-only", "review"], transitions: [] },
		active_nodes: ["python-only", "review"],
		state_sessions: { review: { child_id: childId, active: state === "running" } },
	};
}

function fixture() {
	const previous = getKeybindings();
	setKeybindings(new KeybindingsManager());
	vi.useFakeTimers();
	let runs = [run("one", "attempt-1"), run("two", "other", "paused")];
	let page: FactoryPage;
	const act = vi.fn(async () => ({ status: "ok" as const }));
	const stopChild = vi.fn(async () => true);
	const open = vi.fn(async (_selection: { runId: string; nodeId: string }, _childId: string) => true);
	const close = vi.fn();
	const mount = (selection?: { runId: string; nodeId?: string }) => {
		page?.dispose();
		page = new FactoryPage({
			read: async () => ({ status: "ok", runs }),
			act,
			stopChild,
			open,
			initialSelection: selection,
			isCurrentSession: () => true,
			getRows: () => 20,
			requestRender: () => {},
			onClose: close,
		});
		page.start();
		return page;
	};
	return {
		act,
		stopChild,
		open,
		close,
		mount,
		setRuns: (updated: FactoryRunGraph[]) => {
			runs = updated;
		},
		dispose: () => {
			page.dispose();
			vi.useRealTimers();
			setKeybindings(previous);
		},
	};
}

describe("PAPI-66 Factory selection", () => {
	it("opens only a session row, returns by run/state identity, and does not stop work", async () => {
		const f = fixture();
		try {
			let page = f.mount();
			await vi.advanceTimersByTimeAsync(0);
			page.handleInput("\r");
			page.handleInput(right);
			page.handleInput(down);
			page.handleInput(right);
			await vi.advanceTimersByTimeAsync(0);
			expect(f.open).toHaveBeenCalledExactlyOnceWith({ runId: "one", nodeId: "review" }, "attempt-1");
			f.setRuns([run("two", "other", "paused"), run("one", "attempt-2")]);
			page = f.mount(f.open.mock.calls[0]?.[0]);
			await vi.advanceTimersByTimeAsync(0);
			page.handleInput("\r");
			await vi.advanceTimersByTimeAsync(0);
			expect(f.open).toHaveBeenLastCalledWith({ runId: "one", nodeId: "review" }, "attempt-2");
			page.handleInput(left);
			expect(f.close).toHaveBeenCalledTimes(1);
			expect(f.stopChild).not.toHaveBeenCalled();
			expect(f.act).not.toHaveBeenCalled();
		} finally {
			f.dispose();
		}
	});

	it("requires fresh confirmation after attempt replacement and resumes only the selected paused header", async () => {
		const f = fixture();
		try {
			const page = f.mount();
			await vi.advanceTimersByTimeAsync(0);
			page.handleInput(down);
			page.handleInput(stop);
			f.setRuns([run("one", "attempt-2"), run("two", "other", "paused")]);
			page.handleInput(stop);
			await vi.advanceTimersByTimeAsync(0);
			expect(f.stopChild).not.toHaveBeenCalled();
			page.handleInput(stop);
			page.handleInput(stop);
			await vi.advanceTimersByTimeAsync(0);
			expect(f.stopChild).toHaveBeenCalledExactlyOnceWith("attempt-2");
			page.handleInput("r");
			expect(f.act).not.toHaveBeenCalled();
			page.handleInput(down);
			page.handleInput("r");
			await vi.advanceTimersByTimeAsync(0);
			expect(f.act).toHaveBeenCalledExactlyOnceWith("two", "resume");
		} finally {
			f.dispose();
		}
	});
});
