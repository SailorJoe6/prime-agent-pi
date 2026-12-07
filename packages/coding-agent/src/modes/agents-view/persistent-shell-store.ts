import {
	type DaemonTransportClient,
	readDaemonPersistentShellInventory,
	readDaemonPersistentShellOutput,
	stopDaemonPersistentShell,
} from "../daemon/daemon-client.js";
import type { DaemonPersistentShell } from "../daemon/daemon-protocol.js";

export interface PersistentShellProjection {
	shells: DaemonPersistentShell[];
	runningByOwner: ReadonlyMap<string, number>;
	orphanRunning: number;
	unverifiedRunning: number;
	totalRunning: number;
}

export function persistentShellKey(shell: Pick<DaemonPersistentShell, "sessionId" | "shellId">): string {
	return JSON.stringify([shell.sessionId, shell.shellId]);
}

export function projectPersistentShells(rows: readonly DaemonPersistentShell[]): PersistentShellProjection {
	const shells = [...new Map(rows.map((shell) => [persistentShellKey(shell), shell])).values()];
	const runningByOwner = new Map<string, number>();
	let orphanRunning = 0;
	let unverifiedRunning = 0;
	let totalRunning = 0;
	for (const shell of shells) {
		if (shell.state !== "running") continue;
		totalRunning++;
		if (shell.ownership === "owned" && shell.ownerSessionId) {
			runningByOwner.set(shell.ownerSessionId, (runningByOwner.get(shell.ownerSessionId) ?? 0) + 1);
		} else if (shell.ownership === "orphan") {
			orphanRunning++;
		} else {
			unverifiedRunning++;
		}
	}
	return { shells, runningByOwner, orphanRunning, unverifiedRunning, totalRunning };
}

type InventoryStatus = "idle" | "loading" | "ready" | "incomplete" | "unavailable" | "error";
type StopStatus = "idle" | "stopping" | "stopped" | "unavailable" | "error";

export class PersistentShellStore {
	private status: InventoryStatus = "idle";
	private catalogId?: string;
	private projection = projectPersistentShells([]);
	private selectedKey?: string;
	private output?: string;
	private outputStatus: InventoryStatus = "idle";
	private stopStatus: StopStatus = "idle";
	private refreshGeneration = 0;
	private selectionGeneration = 0;
	private readGeneration = 0;
	private stopGeneration = 0;
	private disposed = false;
	private readonly listeners = new Set<() => void>();

	snapshot(): {
		status: InventoryStatus;
		projection: PersistentShellProjection;
		selected?: DaemonPersistentShell;
		output?: string;
		outputStatus: InventoryStatus;
		stopStatus: StopStatus;
	} {
		return {
			status: this.status,
			projection: this.projection,
			selected: this.projection.shells.find((shell) => persistentShellKey(shell) === this.selectedKey),
			output: this.output,
			outputStatus: this.outputStatus,
			stopStatus: this.stopStatus,
		};
	}

	onUpdate(listener: () => void): () => void {
		if (!this.disposed) this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	private notify(): void {
		if (!this.disposed) for (const listener of this.listeners) listener();
	}

	private invalidateActions(preserveOutput = false): void {
		this.selectionGeneration++;
		this.readGeneration++;
		this.stopGeneration++;
		if (!preserveOutput || this.outputStatus !== "ready") {
			this.output = undefined;
			this.outputStatus = "idle";
		}
		this.stopStatus = "idle";
	}

	invalidate(): void {
		if (this.disposed) return;
		this.refreshGeneration++;
		this.invalidateActions();
		this.status = "unavailable";
		this.projection = projectPersistentShells([]);
		this.selectedKey = undefined;
		this.notify();
	}

	async refresh(
		client: DaemonTransportClient,
		catalog: string | undefined | Promise<string | undefined> = undefined,
	): Promise<void> {
		if (this.disposed) return;
		const generation = ++this.refreshGeneration;
		this.invalidateActions(true);
		this.status = "loading";
		this.notify();
		try {
			const catalogId = await catalog;
			if (this.disposed || generation !== this.refreshGeneration) return;
			if (catalogId !== this.catalogId) {
				this.invalidateActions();
				this.projection = projectPersistentShells([]);
				this.selectedKey = undefined;
			}
			this.catalogId = catalogId;
			const inventory = await readDaemonPersistentShellInventory(client, catalogId);
			if (this.disposed || generation !== this.refreshGeneration) return;
			if (inventory === undefined) {
				this.status = "unavailable";
				this.invalidateActions();
			} else {
				this.projection = projectPersistentShells(inventory.shells);
				this.status = inventory.incomplete ? "incomplete" : "ready";
				const selected = this.snapshot().selected;
				if (!selected || selected.state === "unavailable") this.invalidateActions();
			}
		} catch {
			if (this.disposed || generation !== this.refreshGeneration) return;
			this.status = "error";
		}
		this.notify();
	}

	select(shell?: Pick<DaemonPersistentShell, "sessionId" | "shellId">): void {
		if (this.disposed) return;
		const key = shell ? persistentShellKey(shell) : undefined;
		if (key === this.selectedKey) return;
		this.selectedKey = key;
		this.invalidateActions();
		this.notify();
	}

	async readSelected(client: DaemonTransportClient): Promise<void> {
		if (this.disposed) return;
		const shell = this.snapshot().selected;
		const selection = this.selectionGeneration;
		const generation = ++this.readGeneration;
		this.output = undefined;
		if (!shell || (this.status !== "ready" && this.status !== "incomplete") || shell.state === "unavailable") {
			this.outputStatus = "unavailable";
			this.notify();
			return;
		}
		this.outputStatus = "loading";
		this.notify();
		try {
			const result = await readDaemonPersistentShellOutput(client, shell.sessionId, shell.shellId, this.catalogId);
			if (this.disposed || selection !== this.selectionGeneration || generation !== this.readGeneration) return;
			if (!result) this.outputStatus = "unavailable";
			else if (persistentShellKey(result) !== persistentShellKey(shell)) this.outputStatus = "error";
			else {
				this.output = result.output;
				this.outputStatus = "ready";
			}
		} catch {
			if (this.disposed || selection !== this.selectionGeneration || generation !== this.readGeneration) return;
			this.outputStatus = "error";
		}
		this.notify();
	}

	async stopSelected(client: DaemonTransportClient): Promise<void> {
		if (this.disposed || this.stopStatus === "stopping") return;
		const shell = this.snapshot().selected;
		const selection = this.selectionGeneration;
		const generation = ++this.stopGeneration;
		if (
			!shell ||
			(this.status !== "ready" && this.status !== "incomplete") ||
			shell.state !== "running" ||
			!(shell.ownership === "orphan" || (shell.ownership === "owned" && shell.ownerSessionId))
		) {
			this.stopStatus = "unavailable";
			this.notify();
			return;
		}
		this.stopStatus = "stopping";
		this.notify();
		try {
			const result = await stopDaemonPersistentShell(client, shell.sessionId, shell.shellId, this.catalogId);
			if (this.disposed || selection !== this.selectionGeneration || generation !== this.stopGeneration) return;
			this.stopStatus = !result
				? "unavailable"
				: persistentShellKey(result) === persistentShellKey(shell) && result.stopped
					? "stopped"
					: "error";
		} catch {
			if (this.disposed || selection !== this.selectionGeneration || generation !== this.stopGeneration) return;
			this.stopStatus = "error";
		}
		this.notify();
	}

	dispose(): void {
		this.disposed = true;
		this.invalidateActions();
		this.listeners.clear();
	}
}
