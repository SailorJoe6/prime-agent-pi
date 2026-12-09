import {
	chmodSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	statSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import * as os from "node:os";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AssistantMessage, Usage } from "@earendil-works/pi-ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as config from "../src/config.js";
import type { AgentSessionEvent } from "../src/core/agent-session.js";
import * as platformMetadata from "../src/core/platform-fidelity.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import {
	captureAgentCommandUsed,
	getOrCreateTelemetryInstallationId,
	installAgentTelemetry,
	type TelemetryBatch,
	TelemetryClient,
	type TelemetryEvent,
	type TelemetryEventName,
	type TelemetrySink,
} from "../src/core/telemetry.js";

function uuidGenerator(): () => string {
	let counter = 0;
	return () => {
		counter++;
		return `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`;
	};
}

function assistantMessage(): AssistantMessage {
	return {
		role: "assistant",
		content: [{ type: "text", text: "private response" }],
		api: "openai-responses",
		provider: "openai",
		model: "gpt-5",
		usage: {
			input: 100,
			output: 20,
			cacheRead: 50,
			cacheWrite: 0,
			totalTokens: 170,
			cost: {
				input: 0.001,
				output: 0.002,
				cacheRead: 0.0001,
				cacheWrite: 0,
				total: 0.0031,
			},
		},
		stopReason: "stop",
		timestamp: 1,
	};
}

class FakeTelemetrySink implements TelemetrySink {
	readonly events: Array<{ name: TelemetryEventName; properties: Record<string, string | number | boolean | null> }> =
		[];
	flushCount = 0;

	capture(name: TelemetryEventName, properties: Record<string, string | number | boolean | null>): void {
		this.events.push({ name, properties });
	}

	async flush(): Promise<void> {
		this.flushCount++;
	}
}

class FakeAgentSession {
	private listener?: (event: AgentSessionEvent) => void;
	private disposeCallback?: () => void | Promise<void>;

	subscribe(listener: (event: AgentSessionEvent) => void): () => void {
		this.listener = listener;
		return () => {
			this.listener = undefined;
		};
	}

	registerDisposeCallback(callback: () => void | Promise<void>): void {
		this.disposeCallback = callback;
	}

	emit(event: AgentSessionEvent): void {
		this.listener?.(event);
	}

	dispose(): void {
		void this.disposeCallback?.();
	}

	async disposeAsync(): Promise<void> {
		await this.disposeCallback?.();
	}
}

class FakeAgentSessionWithModelUsage extends FakeAgentSession {
	private usageListener?: (usage: Usage) => void;

	subscribeModelUsage(listener: (usage: Usage) => void): () => void {
		this.usageListener = listener;
		return () => {
			this.usageListener = undefined;
		};
	}

	emitModelUsage(usage: Usage): void {
		this.usageListener?.(usage);
	}
}

afterEach(() => {
	vi.unstubAllEnvs();
});

describe("telemetry identity and transport", () => {
	it("persists a stable 0600 installation id and replaces invalid state", () => {
		const agentDir = mkdtempSync(join(tmpdir(), "prime-agent-telemetry-"));
		const path = join(agentDir, "telemetry.json");
		const randomId = uuidGenerator();

		const first = getOrCreateTelemetryInstallationId(agentDir, randomId);
		expect(getOrCreateTelemetryInstallationId(agentDir, randomId)).toBe(first);
		expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({ version: 1, installationId: first });
		expect(statSync(path).mode & 0o777).toBe(0o600);

		writeFileSync(path, "not-json");
		const replaced = getOrCreateTelemetryInstallationId(agentDir, randomId);
		expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({ version: 1, installationId: replaced });
		expect(getOrCreateTelemetryInstallationId(agentDir, randomId)).toBe(replaced);
	});

	it("does not follow a telemetry state symlink", async () => {
		const agentDir = mkdtempSync(join(tmpdir(), "prime-agent-telemetry-"));
		const targetPath = join(agentDir, "target.json");
		const telemetryPath = join(agentDir, "telemetry.json");
		writeFileSync(targetPath, "do not overwrite");
		symlinkSync(targetPath, telemetryPath);
		const client = new TelemetryClient({ agentDir, randomId: uuidGenerator() });

		expect(() => client.capture("agent started", {})).not.toThrow();
		await expect(client.flush()).resolves.toBeUndefined();

		expect(readFileSync(targetPath, "utf8")).toBe("do not overwrite");
		expect(lstatSync(telemetryPath).isSymbolicLink()).toBe(true);
	});

	it("batches events through the configured Prime endpoint", async () => {
		const agentDir = mkdtempSync(join(tmpdir(), "prime-agent-telemetry-"));
		const requests: Array<{ url: string; init: RequestInit }> = [];
		const client = new TelemetryClient({
			agentDir,
			endpoint: "https://api.example.test/api/v1/agent-analytics/events",
			fetch: async (input, init) => {
				requests.push({ url: String(input), init: init ?? {} });
				return new Response(null, { status: 204 });
			},
			randomId: uuidGenerator(),
			now: () => Date.UTC(2026, 6, 23),
		});

		client.capture("agent started", { version: "1.2.3", os_family: "darwin" });
		await client.flush();

		expect(requests).toHaveLength(1);
		expect(requests[0].url).toBe("https://api.example.test/api/v1/agent-analytics/events");
		const body = JSON.parse(String(requests[0].init.body)) as { installation_id: string; events: TelemetryEvent[] };
		expect(body.installation_id).toMatch(/^[0-9a-f-]{36}$/);
		expect(body.events).toEqual([
			expect.objectContaining({
				name: "agent started",
				timestamp: "2026-07-23T00:00:00.000Z",
				properties: { version: "1.2.3", os_family: "darwin" },
			}),
		]);
	});

	it("drains every queued batch before flush resolves", async () => {
		const batchSizes: number[] = [];
		const client = new TelemetryClient({
			agentDir: mkdtempSync(join(tmpdir(), "prime-agent-telemetry-")),
			fetch: async (_input, init) => {
				const body = JSON.parse(String(init?.body)) as { events: TelemetryEvent[] };
				batchSizes.push(body.events.length);
				return new Response(null, { status: 204 });
			},
			randomId: uuidGenerator(),
			batchSize: 2,
		});

		for (let index = 0; index < 5; index++) client.capture("agent started", { index });
		await client.flush();

		expect(batchSizes.reduce((total, size) => total + size, 0)).toBe(5);
		expect(batchSizes.every((size) => size <= 2)).toBe(true);
	});

	it("never throws when the endpoint fails or local state cannot be written", async () => {
		const failing = new TelemetryClient({
			agentDir: mkdtempSync(join(tmpdir(), "prime-agent-telemetry-")),
			fetch: async () => {
				throw new Error("network failed");
			},
			randomId: uuidGenerator(),
		});
		failing.capture("agent started", {});
		await expect(failing.flush()).resolves.toBeUndefined();

		const parent = mkdtempSync(join(tmpdir(), "prime-agent-telemetry-"));
		const agentDir = join(parent, "not-a-directory");
		writeFileSync(agentDir, "occupied");
		const unwritable = new TelemetryClient({ agentDir, randomId: uuidGenerator() });
		expect(() => unwritable.capture("agent started", {})).not.toThrow();
		await expect(unwritable.flush()).resolves.toBeUndefined();
	});
});

vi.mock("node:os", async (importOriginal) => {
	const actual = await importOriginal<typeof os>();
	return { ...actual, platform: vi.fn(actual.platform), arch: vi.fn(actual.arch) };
});

const commandHostFixture = {
	os_family: "linux",
	architecture: "x64",
	install_method: "pnpm",
	libc: "musl",
	libc_version: "fixture-libc",
	cpu_baseline: "no_avx2",
	os_release: "fixture-kernel",
	os_product_version: "fixture-os",
} as const;

function stubCommandHostMetadata(): void {
	const { os_family, architecture, install_method, ...fidelity } = commandHostFixture;
	vi.mocked(os.platform).mockReturnValue(os_family);
	vi.mocked(os.arch).mockReturnValue(architecture);
	vi.spyOn(config, "detectInstallMethod").mockReturnValue(install_method);
	vi.spyOn(platformMetadata, "platformFidelity").mockReturnValue(fidelity);
}

describe("PAPI-8 local telemetry mirror", () => {
	let agentDir: string;
	let path: string;
	let backup: string;
	let batches: TelemetryBatch[];
	let fetchFixture: typeof fetch;

	beforeEach(() => {
		vi.stubEnv("PI_OFFLINE", "0");
		vi.stubEnv("DO_NOT_TRACK", "0");
		vi.stubEnv("PRIME_AGENT_TELEMETRY", "");
		agentDir = mkdtempSync(join(tmpdir(), "prime-agent-telemetry-"));
		path = join(agentDir, "telemetry.jsonl");
		backup = `${path}.1`;
		batches = [];
		fetchFixture = async (_input, init) => {
			batches.push(JSON.parse(String(init?.body)) as TelemetryBatch);
			return new Response(null, { status: 204 });
		};
	});

	afterEach(() => {
		vi.mocked(os.platform).mockReset();
		vi.mocked(os.arch).mockReset();
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		rmSync(agentDir, { recursive: true, force: true });
	});

	function createClient(settingsManager = SettingsManager.inMemory({ telemetry: { localMirror: true } })) {
		return new TelemetryClient({ agentDir, settingsManager, fetch: fetchFixture, randomId: uuidGenerator() });
	}

	function readLines(file: string): unknown[] {
		return readFileSync(file, "utf8")
			.split("\n")
			.filter(Boolean)
			.map((line) => JSON.parse(line));
	}

	it("mirrors the built-in command event without changing the transport payload", async () => {
		stubCommandHostMetadata();
		vi.stubGlobal("fetch", fetchFixture);
		await captureAgentCommandUsed({
			agentDir,
			settingsManager: SettingsManager.inMemory({ telemetry: { localMirror: true } }),
			commandName: "model",
			now: () => Date.UTC(2026, 6, 23),
			randomId: uuidGenerator(),
		});
		expect(batches).toHaveLength(1);
		expect(batches[0].events).toHaveLength(1);
		const { name, timestamp, properties } = batches[0].events[0];
		expect(name).toBe("agent command used");
		expect(timestamp).toBe("2026-07-23T00:00:00.000Z");
		expect(properties).toMatchObject(commandHostFixture);
		expect(readLines(path)).toEqual([{ name, timestamp, distinct_id: batches[0].installation_id, properties }]);
	});

	it.each(["exact cap", "crossing batch"])("rotates at the %s before the next nonempty batch", async (boundary) => {
		const client = createClient();
		await client.flush();
		expect(existsSync(path)).toBe(false);
		const cap = 5 * 1024 * 1024;
		const seed = '{"fixture":"retained"}';
		const size = boundary === "exact cap" ? cap : cap - 1;
		writeFileSync(path, `${seed.padEnd(size - 1)}\n`);
		writeFileSync(backup, '{"fixture":"expired"}\n');
		if (process.platform !== "win32") chmodSync(path, 0o644);
		await client.flush();
		expect(statSync(path).size).toBe(size);
		expect(readLines(backup)).toEqual([{ fixture: "expired" }]);

		client.capture("agent started", { sample: "first" });
		client.capture("agent session ended", { sample: "second" });
		await client.flush();
		const firstBatch = [
			expect.objectContaining({ properties: { sample: "first" } }),
			expect.objectContaining({ properties: { sample: "second" } }),
		];
		if (boundary === "crossing batch") {
			expect(statSync(path).size).toBeGreaterThan(cap);
			expect(readLines(path)).toEqual([{ fixture: "retained" }, ...firstBatch]);
			expect(readLines(backup)).toEqual([{ fixture: "expired" }]);
			client.capture("agent started", { sample: "after rotation" });
			await client.flush();
			expect(readLines(path)).toEqual([expect.objectContaining({ properties: { sample: "after rotation" } })]);
			expect(readLines(backup)).toEqual([{ fixture: "retained" }, ...firstBatch]);
		} else {
			expect(readLines(path)).toEqual(firstBatch);
			expect(readLines(backup)).toEqual([{ fixture: "retained" }]);
		}
		if (process.platform !== "win32") {
			expect([path, backup].map((file) => statSync(file).mode & 0o777)).toEqual([0o600, 0o600]);
		}
	});

	it("stops local writes when the mirror is off or master telemetry is disabled", async () => {
		const client = createClient();
		client.capture("agent started", { sample: "already queued" });
		vi.stubEnv("PRIME_AGENT_TELEMETRY", "0");
		await client.flush();
		expect(existsSync(path)).toBe(false);
		expect(batches).toHaveLength(1); // The mirror does not change existing remote queue semantics.

		stubCommandHostMetadata();
		vi.stubGlobal("fetch", fetchFixture);
		const settingsManager = SettingsManager.inMemory({ telemetry: { localMirror: true } });
		const commandFixture = {
			agentDir,
			commandName: "model",
			now: () => Date.UTC(2026, 6, 23),
			randomId: uuidGenerator(),
		};
		await captureAgentCommandUsed({ ...commandFixture, settingsManager });
		expect(batches).toHaveLength(1);
		expect(existsSync(path)).toBe(false);

		vi.stubEnv("PRIME_AGENT_TELEMETRY", "");
		await captureAgentCommandUsed({ ...commandFixture, settingsManager });
		const retained = readFileSync(path, "utf8");
		expect(readLines(path)).toEqual([
			expect.objectContaining({ properties: expect.objectContaining(commandHostFixture) }),
		]);
		await captureAgentCommandUsed({
			...commandFixture,
			settingsManager: SettingsManager.inMemory({ telemetry: { localMirror: false } }),
		});
		expect(batches).toHaveLength(3);
		for (const batch of batches.slice(1)) {
			expect(batch.events).toEqual([
				expect.objectContaining({ properties: expect.objectContaining(commandHostFixture) }),
			]);
		}
		expect(readFileSync(path, "utf8")).toBe(retained);
	});

	it("preserves remote delivery when the mirror cannot rotate", async () => {
		writeFileSync(path, " ".repeat(5 * 1024 * 1024));
		mkdirSync(backup);
		const client = createClient();
		client.capture("agent started", {});
		await client.flush();
		expect(batches).toHaveLength(1);
		expect(batches[0].events).toHaveLength(1);
		expect(statSync(path).size).toBe(5 * 1024 * 1024);
	});
});

describe("agent telemetry aggregation", () => {
	beforeEach(() => {
		vi.stubEnv("PI_OFFLINE", "0");
		vi.stubEnv("DO_NOT_TRACK", "0");
		vi.stubEnv("PRIME_AGENT_TELEMETRY", "1");
	});

	it("includes platform fidelity properties on every event", async () => {
		vi.stubEnv("PRIME_AGENT_TELEMETRY", "1");
		const sink = new FakeTelemetrySink();

		await captureAgentCommandUsed({
			agentDir: "/not-used",
			settingsManager: SettingsManager.inMemory(),
			commandName: "model",
			sink,
		});

		const properties = sink.events[0]?.properties ?? {};
		expect(properties.libc).toMatch(/^(glibc|musl|none|unknown)$/);
		expect(properties.cpu_baseline).toMatch(/^(avx2|no_avx2|avx2_assumed|not_applicable|unknown)$/);
		expect(typeof properties.libc_version).toBe("string");
		expect(typeof properties.os_release).toBe("string");
		expect(typeof properties.os_product_version).toBe("string");
		// Non-identifying: no hostname, username, path, or hardware id fields.
		expect(Object.keys(properties).sort()).toEqual([
			"architecture",
			"command_name",
			"cpu_baseline",
			"execution_mode",
			"install_method",
			"libc",
			"libc_version",
			"os_family",
			"os_product_version",
			"os_release",
			"version",
		]);
	});

	it("emits aggregate metrics without message or tool content", () => {
		let timestamp = 1_000;
		const sink = new FakeTelemetrySink();
		const fakeSession = new FakeAgentSession();

		installAgentTelemetry(fakeSession, {
			agentDir: "/not-used",
			settingsManager: SettingsManager.inMemory(),
			executionMode: "interactive",
			sink,
			now: () => timestamp,
			randomId: uuidGenerator(),
		});

		const assistant = assistantMessage();
		fakeSession.emit({
			type: "session_action_update",
			actions: { queuedCount: 0, steering: [], followUps: [], active: { kind: "turn", phase: "running" } },
		});
		fakeSession.emit({ type: "agent_start" });
		fakeSession.emit({ type: "message_start", message: { role: "user", content: "private prompt", timestamp } });
		timestamp = 1_010;
		fakeSession.emit({ type: "turn_start" });
		timestamp = 1_035;
		fakeSession.emit({
			type: "message_update",
			message: assistant,
			assistantMessageEvent: {
				type: "text_delta",
				contentIndex: 0,
				delta: "private streamed text",
				partial: assistant,
			},
		});
		timestamp = 1_050;
		fakeSession.emit({
			type: "tool_execution_end",
			toolCallId: "private-tool-id",
			toolName: "bash",
			result: { private: "tool output" },
			isError: false,
		});
		timestamp = 1_100;
		fakeSession.emit({ type: "message_end", message: assistant });
		fakeSession.emit({ type: "turn_end", message: assistant, toolResults: [] });
		timestamp = 1_125;
		fakeSession.emit({ type: "agent_end", messages: [assistant] });
		fakeSession.emit({ type: "session_action_update", actions: { queuedCount: 0, steering: [], followUps: [] } });

		const run = sink.events.find((event) => event.name === "agent run completed");
		expect(run?.properties).toMatchObject({
			execution_mode: "interactive",
			outcome: "success",
			duration_ms: 125,
			visible_ttft_ms: 25,
			model_latency_ms: 90,
			turn_count: 1,
			tool_call_count: 1,
			total_tokens: 170,
			retry_count: 0,
		});
		expect(JSON.stringify(run)).not.toContain("private");

		timestamp = 1_200;
		fakeSession.dispose();
		const ended = sink.events.find((event) => event.name === "agent session ended");
		expect(ended?.properties).toMatchObject({ duration_ms: 200, prompt_count: 1, run_count: 1, total_tokens: 170 });
		expect(sink.flushCount).toBe(1);
	});

	it("PAPI-84 counts auxiliary model calls once and only attaches them to an active run", async () => {
		const sink = new FakeTelemetrySink();
		const session = new FakeAgentSessionWithModelUsage();
		installAgentTelemetry(session, {
			agentDir: "/not-used",
			settingsManager: SettingsManager.inMemory(),
			sink,
		});

		const assistant = assistantMessage();
		const auxiliary: Usage = {
			input: 11,
			output: 2,
			cacheRead: 3,
			cacheWrite: 4,
			totalTokens: 20,
			cost: { input: 0.01, output: 0.02, cacheRead: 0.03, cacheWrite: 0.04, total: 0.1 },
		};
		session.emitModelUsage(auxiliary);
		session.emit({
			type: "session_action_update",
			actions: { queuedCount: 0, steering: [], followUps: [], active: { kind: "turn", phase: "running" } },
		});
		session.emit({ type: "agent_start" });
		session.emit({ type: "message_end", message: assistant });
		session.emit({ type: "agent_end", messages: [assistant] });
		// A successful summary reports usage while the turn action is still active.
		session.emitModelUsage(auxiliary);
		session.emit({
			type: "compaction_end",
			reason: "threshold",
			result: { summary: "private summary", firstKeptEntryId: "entry", tokensBefore: 100, usage: auxiliary },
			aborted: false,
			willRetry: false,
		});
		session.emit({ type: "session_action_update", actions: { queuedCount: 0, steering: [], followUps: [] } });
		session.emitModelUsage(auxiliary);
		await session.disposeAsync();

		expect(sink.events.map(({ name }) => name)).toEqual([
			"agent started",
			"agent run completed",
			"agent session ended",
		]);
		expect(sink.events[1].properties).toMatchObject({
			model_call_count: 2,
			input_tokens: 111,
			output_tokens: 22,
			cache_read_tokens: 53,
			cache_write_tokens: 4,
			total_tokens: 190,
			compaction_count: 1,
		});
		expect(sink.events[2].properties).toMatchObject({
			run_count: 1,
			model_call_count: 4,
			input_tokens: 133,
			output_tokens: 26,
			cache_read_tokens: 59,
			cache_write_tokens: 12,
			total_tokens: 230,
		});
		expect(JSON.stringify(sink.events)).not.toContain("private");
	});

	it("awaits the final telemetry flush during async session disposal", async () => {
		const sink = new FakeTelemetrySink();
		const fakeSession = new FakeAgentSession();
		let releaseFlush: () => void = () => {};
		const flushGate = new Promise<void>((resolve) => {
			releaseFlush = resolve;
		});
		let flushStarted = false;
		vi.spyOn(sink, "flush").mockImplementation(async () => {
			flushStarted = true;
			await flushGate;
		});

		installAgentTelemetry(fakeSession, {
			agentDir: "/not-used",
			settingsManager: SettingsManager.inMemory(),
			sink,
		});

		let disposed = false;
		const disposal = fakeSession.disposeAsync().then(() => {
			disposed = true;
		});
		await vi.waitFor(() => expect(flushStarted).toBe(true));
		expect(disposed).toBe(false);
		releaseFlush();
		await disposal;
		expect(disposed).toBe(true);
	});
});
