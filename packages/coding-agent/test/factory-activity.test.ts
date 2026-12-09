import { describe, expect, it, vi } from "vitest";
import { FactoryActivity, formatFactoryActivity } from "../src/modes/agents-view/factory-activity.js";
import type { DaemonTransportClient } from "../src/modes/daemon/daemon-client.js";
import { DAEMON_PROTOCOL_INFO, DAEMON_SCHEMA_REVISION } from "../src/modes/daemon/daemon-protocol.js";

function transport(request: DaemonTransportClient["request"]) {
	return {
		hello: {
			type: "daemon_hello",
			clientId: "fixture",
			socketPath: "fixture",
			protocol: DAEMON_PROTOCOL_INFO,
			schemaRevision: DAEMON_SCHEMA_REVISION,
			serverCapabilities: ["factory_counts"],
		} satisfies NonNullable<DaemonTransportClient["hello"]>,
		isConnected: true,
		request,
	};
}

describe("Agents view factory activity", () => {
	it("PAPI-66 reads only a bounded set of visible IDs, and labels stored, running and paused counts separately", async () => {
		const request = vi.fn<DaemonTransportClient["request"]>(async (command) => ({
			type: "response",
			command: command.type,
			success: true,
			data: { storedSpecs: 2, running: 1, paused: 3 },
		}));
		const activity = new FactoryActivity(() => {});
		const client = transport(request);
		const visible = Array.from({ length: 60 }, (_, i) => `row${i}`);
		activity.setVisible(client, ["row0", ...visible]);
		await activity.refresh();
		const commands = request.mock.calls.map(([command]) => command);
		expect(commands).toEqual(
			visible.slice(0, 24).map((activeSessionId) => ({ type: "read_factory_counts", activeSessionId })),
		);
		expect(formatFactoryActivity(activity.get("row0"))).toMatch(/2 factories.*1 running.*3 paused/);
		expect(activity.get("row59")).toBeUndefined();
		activity.setVisible(client, ["row59"]);
		expect(activity.get("row0")).toBeUndefined();
		await activity.refresh();
		expect(activity.get("row59")).toEqual({ storedSpecs: 2, running: 1, paused: 3 });
	});

	it("PAPI-66 does not apply late counts from a previous viewport and omits unknown and empty metadata", async () => {
		let resolve!: (value: Awaited<ReturnType<DaemonTransportClient["request"]>>) => void;
		let start!: () => void;
		const started = new Promise<void>((done) => {
			start = done;
		});
		const pending = new Promise<Awaited<ReturnType<DaemonTransportClient["request"]>>>((done) => {
			resolve = done;
		});
		const request = vi
			.fn<DaemonTransportClient["request"]>()
			.mockImplementationOnce(async () => {
				start();
				return pending;
			})
			.mockResolvedValue({ type: "response", command: "read_factory_counts", success: true });
		const activity = new FactoryActivity(() => {});
		const client = transport(request);
		activity.setVisible(client, ["old"]);
		const old = activity.refresh();
		await started;
		activity.setVisible(client, ["new"]);
		resolve({ type: "response", command: "read_factory_counts", success: true, data: { running: 2, paused: 0 } });
		await old;
		await activity.refresh();
		expect(activity.get("old")).toBeUndefined();
		expect(formatFactoryActivity(activity.get("new"))).toBeUndefined();
		expect(formatFactoryActivity({ running: 0, paused: 0, storedSpecs: 0 })).toBeUndefined();
		expect(formatFactoryActivity({ running: 0, paused: 0, storedSpecs: 1 })).toContain("1 factory");
		expect(formatFactoryActivity({ running: 0, paused: 1 })).toBe("Factory: 1 paused");
	});
});
