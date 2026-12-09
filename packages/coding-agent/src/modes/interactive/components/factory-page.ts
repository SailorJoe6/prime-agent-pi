import { type Component, getKeybindings, truncateToWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import stripAnsi from "strip-ansi";
import type {
	FactoryRunAction,
	FactoryRunActionResult,
	FactoryRunGraph,
	FactoryRunsRead,
} from "../../../core/kernel/shared.js";
import { formatKeyText, keyText } from "./keybinding-hints.js";

export interface FactoryPageSelection {
	runId: string;
	nodeId?: string;
}

type StopTarget = { runId: string; childId?: string };

interface FactoryPageOptions {
	read(): Promise<FactoryRunsRead>;
	act(runId: string, action: FactoryRunAction): Promise<FactoryRunActionResult>;
	stopChild(childId: string): Promise<boolean>;
	open(selection: FactoryPageSelection, childId: string): Promise<boolean>;
	initialSelection?: FactoryPageSelection;
	isCurrentSession(): boolean;
	getRows(): number;
	requestRender(): void;
	onClose(): void;
}

const clean = (text: string) =>
	Array.from(stripAnsi(text), (c) => {
		const code = c.charCodeAt(0);
		return code < 32 || (code >= 127 && code <= 159) ? " " : c;
	}).join("");
const label = (action: FactoryRunAction) => (action === "stop" ? "Stop" : "Resume");
const canStopRun = (run: FactoryRunGraph) =>
	run.state === "running" ||
	run.state === "paused" ||
	((run.state === "done" || run.state === "error") && run.active_nodes.length > 0);
const sameSelection = (a?: FactoryPageSelection, b?: FactoryPageSelection) =>
	a?.runId === b?.runId && a?.nodeId === b?.nodeId;
const sameStop = (a?: StopTarget, b?: StopTarget) => a?.runId === b?.runId && a?.childId === b?.childId;
const stateSession = (run: FactoryRunGraph, nodeId: string) => {
	const sessions = run.state_sessions;
	return sessions && Object.hasOwn(sessions, nodeId) ? sessions[nodeId] : undefined;
};
const statusText = {
	absent: "No Python kernel in this session.",
	unsupported: "This session’s runtime does not support factory controls.",
	unavailable: "Factory runs are unavailable. The page will retry the read.",
};

function factoryHint(action: "confirm" | "cancel"): string {
	const keys = getKeybindings();
	const primary = `tui.select.${action}` as const;
	const alias = action === "cancel" ? "app.factory.back" : "app.factory.confirm";
	const occupied = new Set(
		(["up", "down", "pageUp", "pageDown", "confirm", "cancel"] as const).flatMap((id) =>
			keys.getKeys(`tui.select.${id}`),
		),
	);
	return [
		keyText(primary),
		...keys
			.getKeys(alias)
			.filter((key) => !occupied.has(key))
			.map((key) => formatKeyText(key)),
	]
		.filter(Boolean)
		.join("/");
}

export interface FactoryRunCounts {
	running: number;
	paused: number;
	storedSpecs?: number;
}

export function countFactoryRuns(runs: readonly FactoryRunGraph[], storedSpecs?: number): FactoryRunCounts {
	const counts = { running: 0, paused: 0, storedSpecs };
	for (const run of runs) {
		if (run.state === "paused") counts.paused++;
		else counts.running++; // The read supplies only live graphs, including runs with active residents.
	}
	return counts;
}

export class FactoryPage implements Component {
	private read: FactoryRunsRead | undefined;
	private selection: FactoryPageSelection | undefined;
	private armed: StopTarget | undefined;
	private pendingRead: Promise<void> | undefined;
	private busy = false;
	private closed = false;
	private notice: string | undefined;
	private timer: ReturnType<typeof setInterval> | undefined;
	private diagramOffset = 0;
	private diagramPageSize = 1;
	private followSelection = true;

	constructor(private readonly options: FactoryPageOptions) {
		this.selection = options.initialSelection;
	}

	start(): void {
		this.timer = setInterval(() => {
			if (!this.busy) void this.refresh();
		}, 1000);
		void this.refresh();
	}

	dispose(): void {
		this.closed = true;
		clearInterval(this.timer);
	}

	private isCurrent(): boolean {
		if (this.closed) return false;
		if (this.options.isCurrentSession()) return true;
		this.options.onClose();
		return false;
	}

	private get runs(): FactoryRunGraph[] {
		return this.read?.status === "ok" ? this.read.runs : [];
	}

	private get selected(): FactoryRunGraph | undefined {
		return this.runs.find((run) => run.run_id === this.selection?.runId);
	}

	private async refresh(): Promise<void> {
		if (!this.isCurrent()) return;
		if (this.pendingRead) return this.pendingRead;
		this.pendingRead = this.readRuns();
		try {
			await this.pendingRead;
		} finally {
			this.pendingRead = undefined;
		}
	}

	private async readRuns(): Promise<void> {
		try {
			const read = await this.options.read();
			if (!this.isCurrent()) return;
			this.read = read;
		} catch {
			if (!this.isCurrent()) return;
			this.read = { status: "unavailable" };
		}
		// A transient read failure does not discard the return position.
		if (this.read.status === "ok") {
			const run = this.selected;
			const nodeId = this.selection?.nodeId;
			if (!run || (nodeId !== undefined && !stateSession(run, nodeId))) {
				const runId = run?.run_id ?? this.runs[0]?.run_id;
				this.select(runId === undefined ? undefined : { runId });
			}
		}
		if (this.armed && !sameStop(this.armed, this.stopTarget())) {
			this.notice = "Stop is no longer available for that target.";
			this.armed = undefined;
		}
		this.options.requestRender();
	}

	private select(selection: FactoryPageSelection | undefined): void {
		this.selection = selection;
		this.followSelection = true;
	}

	private move(delta: number): void {
		const rows = this.runs.flatMap((run) => [
			{ runId: run.run_id },
			...run.machine.order
				.filter((nodeId) => stateSession(run, nodeId))
				.map((nodeId) => ({ runId: run.run_id, nodeId })),
		]);
		if (rows.length === 0) return;
		const index = rows.findIndex((row) => sameSelection(row, this.selection));
		this.select(rows[(index + delta + rows.length) % rows.length]);
	}

	private stopTarget(): StopTarget | undefined {
		const run = this.selected;
		if (!run || !canStopRun(run)) return;
		const nodeId = this.selection?.nodeId;
		if (nodeId === undefined) return { runId: run.run_id };
		const child = stateSession(run, nodeId);
		if (child?.active) return { runId: run.run_id, childId: child.child_id };
	}

	private async useSelection(action: FactoryRunAction | "open", stopTarget?: StopTarget): Promise<void> {
		const selection = this.selection;
		if (!selection) return;
		this.busy = true;
		try {
			// A read started before the keystroke cannot authorize dispatch.
			await this.pendingRead;
			await this.refresh();
			if (!this.isCurrent() || !sameSelection(selection, this.selection)) return;
			const run = this.selected;
			if (!run) return;
			if (action === "open") {
				const child = selection.nodeId === undefined ? undefined : stateSession(run, selection.nodeId);
				if (child && !(await this.options.open(selection, child.child_id))) {
					this.notice = "That state session is not available.";
				}
				return;
			}
			if (action === "resume" && (selection.nodeId !== undefined || run.state !== "paused")) return;
			if (action === "stop" && (!stopTarget || !sameStop(stopTarget, this.stopTarget()))) {
				this.notice = "Stop target changed. Confirm the new target separately.";
				return;
			}
			this.notice = `${label(action)} requested…`;
			this.options.requestRender();
			const result = stopTarget?.childId
				? (await this.options.stopChild(stopTarget.childId))
					? { status: "ok" as const }
					: { status: "error" as const, error: "That state session is not running." }
				: await this.options.act(run.run_id, action);
			if (!this.isCurrent()) return;
			this.notice =
				result.status === "ok"
					? stopTarget?.childId
						? "State stop requested."
						: `${label(action)} completed.`
					: result.status === "error"
						? `${label(action)} rejected: ${clean(result.error)}`
						: `Could not confirm ${label(action).toLowerCase()}: ${statusText[result.status]}`;
			await this.refresh();
		} catch (error) {
			this.notice = `${action === "open" ? "Open" : label(action)} failed: ${clean(error instanceof Error ? error.message : String(error))}`;
		} finally {
			this.busy = false;
			if (this.isCurrent()) this.options.requestRender();
		}
	}

	handleInput(data: string): void {
		if (!this.isCurrent()) return;
		const keys = getKeybindings();
		const move = keys.matches(data, "tui.select.up") ? -1 : keys.matches(data, "tui.select.down") ? 1 : 0;
		const pageUp = keys.matches(data, "tui.select.pageUp");
		const pageDown = keys.matches(data, "tui.select.pageDown");
		const confirm = keys.matches(data, "tui.select.confirm");
		const useAlias = move === 0 && !pageUp && !pageDown && !confirm;
		const back = keys.matches(data, "tui.select.cancel") || (useAlias && keys.matches(data, "app.factory.back"));
		const armed = this.armed;
		this.armed = undefined;
		if (back) {
			this.options.onClose();
		} else if (!this.busy) {
			if (move) {
				this.notice = undefined;
				this.move(move);
			} else if (pageUp || pageDown) {
				this.followSelection = false;
				this.diagramOffset = Math.max(0, this.diagramOffset + (pageUp ? -1 : 1) * this.diagramPageSize);
			} else if (confirm || keys.matches(data, "app.factory.confirm")) {
				if (this.selection?.nodeId !== undefined) void this.useSelection("open");
			} else if (keys.matches(data, "app.agents.delete")) {
				const target = this.stopTarget();
				if (target && sameStop(target, armed)) void this.useSelection("stop", target);
				else if (target) this.armed = target;
			} else if (
				keys.matches(data, "app.factory.resume") &&
				this.selected?.state === "paused" &&
				this.selection?.nodeId === undefined
			) {
				void this.useSelection("resume");
			}
		}
		if (!this.closed) this.options.requestRender();
	}

	invalidate(): void {}

	render(width: number): string[] {
		const run = this.selected;
		const lines = ["Factory runs"];
		const stopKey = keyText("app.agents.delete");
		const hint = this.armed
			? `Stop ${this.armed.childId ? "this state" : "this run"}? ${stopKey} again to confirm`
			: [
					`${keyText("tui.select.up")}/${keyText("tui.select.down")} move`,
					this.selection?.nodeId !== undefined && `${factoryHint("confirm")} open session`,
					this.stopTarget() && stopKey && `${stopKey} stop`,
					this.selection?.nodeId === undefined &&
						run?.state === "paused" &&
						`${keyText("app.factory.resume")} resume`,
					`${factoryHint("cancel")} close`,
				]
					.filter(Boolean)
					.join(" · ");
		if (run) {
			const index = this.runs.indexOf(run);
			const name = clean(run.name ?? "");
			const displayName = name.trim() ? name : clean(run.spec_id);
			lines.push(
				`${this.selection?.nodeId === undefined ? ">" : " "} ${index + 1}/${this.runs.length}  ${displayName} [${clean(run.state)}]`,
			);
			const active = new Set(run.active_nodes);
			const pythonByNode = new Map(run.machine.states?.map(({ id, python }) => [id, python]));
			let selectedLine = 0;
			const diagram = [
				"Diagram (* active)",
				...run.machine.order.map((node) => {
					const python = pythonByNode.get(node);
					const suffix = python ? ` (py ${clean(python.import)}.${clean(python.callable)})` : "";
					const marker = this.selection?.nodeId === node ? ">" : stateSession(run, node) ? "·" : " ";
					return `${marker}${active.has(node) ? "*" : " "} ${clean(node)}${suffix}`;
				}),
				...run.machine.transitions.map(
					({ from, to }) => `${(Array.isArray(from) ? from : [from]).map(clean).join(" + ")} → ${clean(to)}`,
				),
			].flatMap((line, index, all) => {
				if (line.startsWith(">")) {
					selectedLine = all
						.slice(0, index)
						.reduce((n, preceding) => n + wrapTextWithAnsi(preceding, Math.max(width, 1)).length, 0);
				}
				return wrapTextWithAnsi(line, Math.max(width, 1));
			});
			this.diagramPageSize = Math.max(1, this.options.getRows() - lines.length - 4);
			if (this.followSelection) {
				if (selectedLine < this.diagramOffset) this.diagramOffset = selectedLine;
				else if (selectedLine >= this.diagramOffset + this.diagramPageSize) {
					this.diagramOffset = selectedLine - this.diagramPageSize + 1;
				}
			}
			this.diagramOffset = Math.min(this.diagramOffset, Math.max(0, diagram.length - this.diagramPageSize));
			lines.push(...diagram.slice(this.diagramOffset, this.diagramOffset + this.diagramPageSize));
			if (diagram.length > this.diagramPageSize) {
				lines.push(`${keyText("tui.select.pageUp")}/${keyText("tui.select.pageDown")} diagram`);
			}
		} else {
			lines.push(
				!this.read
					? "Reading factory runs…"
					: this.read.status === "ok"
						? "No Factory runs to display."
						: statusText[this.read.status],
			);
		}
		if (this.notice) lines.push(this.notice);
		lines.push(hint);
		return lines.map((line) => truncateToWidth(line, width));
	}
}
