import type { DaemonTransportClient } from "../daemon/daemon-client.js";
import { DAEMON_COMMAND_COMPATIBILITY, meetsDaemonCommandCompatibility } from "../daemon/daemon-protocol.js";

type FactoryActivityClient = Pick<DaemonTransportClient, "hello" | "isConnected" | "request">;
interface FactoryCounts {
	running: number;
	paused: number;
	storedSpecs?: number;
}

const MAX_VISIBLE_READS = 24;
const CONCURRENT_READS = 4;

export class FactoryActivity {
	private client: FactoryActivityClient | undefined;
	private hello: FactoryActivityClient["hello"];
	private ids: string[] = [];
	private counts = new Map<string, FactoryCounts>();
	private generation = 0;
	private pending: Promise<void> | undefined;

	constructor(private readonly onChange: () => void) {}

	setVisible(client: FactoryActivityClient | undefined, activeIds: readonly string[]): void {
		const hello = client?.hello;
		const ids =
			client?.isConnected &&
			hello &&
			meetsDaemonCommandCompatibility(hello, DAEMON_COMMAND_COMPATIBILITY.read_factory_counts)
				? [...new Set(activeIds)].slice(0, MAX_VISIBLE_READS)
				: [];
		const changedConnection = client !== this.client || hello !== this.hello;
		if (!changedConnection && ids.length === this.ids.length && ids.every((id) => this.ids.includes(id))) return;
		this.client = client;
		this.hello = hello;
		this.ids = ids;
		this.generation++;
		if (changedConnection) this.counts.clear();
		else for (const id of this.counts.keys()) if (!ids.includes(id)) this.counts.delete(id);
		if (ids.length > 0) void this.refresh();
	}

	get(activeSessionId: string | undefined): FactoryCounts | undefined {
		return activeSessionId === undefined ? undefined : this.counts.get(activeSessionId);
	}

	refresh(): Promise<void> {
		this.pending ??= Promise.resolve()
			.then(() => this.readVisible())
			.finally(() => {
				this.pending = undefined;
			});
		return this.pending;
	}

	private async readVisible(): Promise<void> {
		for (;;) {
			const { client, generation, hello, ids } = this;
			if (!client?.isConnected || client.hello !== hello || ids.length === 0) return;
			for (let start = 0; start < ids.length && this.generation === generation; start += CONCURRENT_READS) {
				const reads = await Promise.all(
					ids.slice(start, start + CONCURRENT_READS).map(async (id) => {
						try {
							const response = await client.request({ type: "read_factory_counts", activeSessionId: id }, 2500, {
								recoverable: false,
							});
							return [id, response.success ? parseCounts(response.data) : undefined] as const;
						} catch {
							return [id, undefined] as const;
						}
					}),
				);
				if (this.generation !== generation || !client.isConnected || client.hello !== hello) break;
				let changed = false;
				for (const [id, counts] of reads) {
					const previous = this.counts.get(id);
					if (counts) this.counts.set(id, counts);
					else this.counts.delete(id);
					changed ||= formatFactoryActivity(previous) !== formatFactoryActivity(counts);
				}
				if (changed) this.onChange();
			}
			if (this.generation === generation) return;
		}
	}
}

function isCount(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function parseCounts(value: unknown): FactoryCounts | undefined {
	if (typeof value !== "object" || value === null) return undefined;
	const { running, paused, storedSpecs } = value as Partial<Record<keyof FactoryCounts, unknown>>;
	if (!isCount(running) || !isCount(paused)) return undefined;
	return { running, paused, storedSpecs: isCount(storedSpecs) ? storedSpecs : undefined };
}

export function formatFactoryActivity(counts: FactoryCounts | undefined): string | undefined {
	if (!counts || counts.running + counts.paused + (counts.storedSpecs ?? 0) === 0) return undefined;
	const { running, paused, storedSpecs } = counts;
	const runs = [running > 0 ? `${running} running` : undefined, paused > 0 ? `${paused} paused` : undefined]
		.filter(Boolean)
		.join(", ");
	if (storedSpecs === undefined) return `Factory: ${runs}`;
	const specs = `${storedSpecs} ${storedSpecs === 1 ? "factory" : "factories"}`;
	return runs ? `${specs} (${runs})` : specs;
}
