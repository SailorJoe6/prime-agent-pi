import { ChildProcess } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import type { Socket } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR, ENV_LEGACY_SESSION_DIR, ENV_SESSION_DIR } from "../src/config.js";
import {
	type AgentFamilyCatalogEntry,
	assertAgentFamilyReach,
	sessionNameReservationKey,
} from "../src/core/agent-messages.js";
import {
	type CreateAgentSessionRuntimeFactory,
	createAgentSessionFromServices,
	createAgentSessionServices,
} from "../src/core/agent-session-runtime.js";
import { createDeferred } from "../src/core/kernel/shared.js";
import { canonicalSessionPath } from "../src/core/session-lease.js";
import { readSessionInfo, SessionManager } from "../src/core/session-manager.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import { DaemonAgentConnection } from "../src/modes/agent-connection/daemon-agent-connection.js";
import { AgentsViewMode } from "../src/modes/agents-view/agents-view-mode.js";
import type { PersistentShellStore } from "../src/modes/agents-view/persistent-shell-store.js";
import type { ActiveSessionState, DaemonSocketClient } from "../src/modes/daemon/active-session-state.js";
import { workerRosterEntryFromSummary } from "../src/modes/daemon/agent-roster.js";
import { DaemonCatalogClient } from "../src/modes/daemon/daemon-catalog-process.js";
import {
	DaemonClient,
	getDaemonPersistentShellCatalog,
	listDaemonPersistentShells,
	readDaemonPersistentShellOutput,
	stopDaemonPersistentShell,
} from "../src/modes/daemon/daemon-client.js";
import { AgentDaemon } from "../src/modes/daemon/daemon-mode.js";
import {
	DAEMON_DEFAULT_SERVER_CAPABILITIES,
	DAEMON_PROTOCOL_INFO,
	DAEMON_SCHEMA_REVISION,
	type DaemonCommand,
	type DaemonOutbound,
	type DaemonRequestProgress,
	type DaemonResponse,
	type DaemonSavedSessionPage,
	meetsDaemonCommandCompatibility,
	success,
} from "../src/modes/daemon/daemon-protocol.js";
import type { SessionSummary } from "../src/modes/daemon/daemon-session-list.js";
import { summaryForActiveSession } from "../src/modes/daemon/daemon-session-list.js";
import { DaemonSupervisor } from "../src/modes/daemon/daemon-supervisor.js";
import type { DaemonWorkerFrameHeader } from "../src/modes/daemon/daemon-worker-protocol.js";
import { RlmSpawnLedger } from "../src/modes/daemon/rlm-ledger.js";
import { listDaemonSavedSessionsPage } from "../src/modes/daemon/saved-session-catalog.js";
import { SubagentSummaryLine } from "../src/modes/interactive/components/subagent-summary-line.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { attachJsonlLineReader } from "../src/modes/rpc/jsonl.js";
import type { PrivateFrame } from "../src/modes/session-worker/private-framing.js";
import * as childProcess from "../src/utils/child-process.js";
import { getCodingAgentFixtureModel } from "./fixture-models.js";
import { persistentShellTestPython } from "./fixtures/persistent-shell-runtime.js";
import { seedSupervisorRoster } from "./fixtures/roster-seed.js";

interface SupervisorInternals {
	handleWorkerFrame(worker: WorkerFixture, frame: PrivateFrame<DaemonWorkerFrameHeader>): void;
	workers: Map<string, WorkerFixture>;
	applyWorkerRosterDelta(
		worker: WorkerFixture,
		delta: {
			type: "roster_delta";
			entries: ReturnType<typeof workerRosterEntryFromSummary>[];
			removedAgentIds?: string[];
		},
	): void;
	start(): Promise<void>;
	cleanupSupervisorResources(): Promise<void>;
	refreshWorkerSummaries(worker: WorkerFixture): Promise<void>;
	launchWorker(command: Extract<DaemonCommand, { type: "create" }>): Promise<WorkerFixture>;
	findSummaryInWorker(worker: WorkerFixture, selector: string): SessionSummary | undefined;
	createOrReuseWorker(
		clientId: string,
		command: { type: "create"; name?: string; sessionPath?: string; lifecycle?: "client_owned" },
	): Promise<WorkerFixture>;
	assertSupervisorSavedSessionNameAvailable(sessionPath: string, name: string): Promise<void>;
	assertSavedSiblingNameAvailable(
		siblings: Array<Record<string, unknown>>,
		target: Record<string, unknown>,
		name: string,
	): void;
	familyCatalogEntry(summary: SessionSummary): AgentFamilyCatalogEntry;
	handleCommand(client: object, command: Record<string, unknown>): Promise<unknown>;
	seedRosterLedger(): Promise<void>;
}

interface WorkerFixture {
	descriptor: {
		workerId: string;
		lifecycle: "ready" | "starting";
		rootActiveSessionId: string;
		rootSessionId: string;
		pid: number;
		authenticationToken: string;
		ownerClientId?: string;
		createCommand: { config: { cwd: string }; sessionPath?: string };
	};
	client: {
		request: ReturnType<typeof vi.fn>;
		requestWorker: ReturnType<typeof vi.fn>;
	};
	summaries: Map<string, SessionSummary>;
}

const tempDirs: string[] = [];

afterEach(() => {
	try {
		for (const directory of tempDirs.splice(0)) rmSync(directory, { recursive: true, force: true });
	} finally {
		vi.unstubAllEnvs();
		vi.restoreAllMocks();
	}
});

function summary(overrides: Partial<SessionSummary> & Pick<SessionSummary, "id" | "sessionId">): SessionSummary {
	return {
		lifecycle: "live",
		activity: "idle",
		isSessionActive: false,
		cwd: "/tmp/project",
		isStreaming: false,
		isCompacting: false,
		attachedClients: 0,
		messageCount: 1,
		sessionActions: { queuedCount: 0, steering: [], followUps: [] },
		...overrides,
	};
}

function worker(workerId: string, summaries: SessionSummary[] = []): WorkerFixture {
	return {
		descriptor: {
			workerId,
			lifecycle: "ready",
			rootActiveSessionId: `${workerId}-root-active`,
			rootSessionId: `${workerId}-root-session`,
			pid: 1,
			authenticationToken: `${workerId}-token`,
			createCommand: { config: { cwd: "/tmp/project" } },
		},
		client: {
			request: vi.fn(),
			requestWorker: vi.fn(),
		},
		summaries: new Map(summaries.map((entry) => [entry.activeSessionId ?? entry.id, entry])),
	};
}

describe("daemon supervisor passive subagent topology", () => {
	it("finds a child summary by its displayed session ID suffix", () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-child-suffix-"));
		tempDirs.push(directory);
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const child = summary({
			id: "bbbb6666777788889999cccc",
			activeSessionId: "bbbb6666777788889999cccc",
			sessionId: "aaaa6666777788889999dddd",
		});
		const resident = worker("first", [child]);
		seedSupervisorRoster(supervisor, resident);

		expect(supervisor.findSummaryInWorker(resident, "88889999cccc")).toEqual({ ...child, rosterStatus: "idle" });
	});

	it("rejects an explicit root name that collides with a saved root", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-root-name-"));
		tempDirs.push(directory);
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const launchWorker = vi.fn();
		Object.assign(supervisor, {
			catalog: {
				list: vi.fn(async () => [
					{
						id: "saved-root",
						name: "duplicate-root",
						path: join(directory, "saved.jsonl"),
						cwd: directory,
						created: new Date(0),
						modified: new Date(0),
						messageCount: 0,
						firstMessage: "",
						allMessagesText: "",
					},
				]),
			},
			launchWorker,
		});
		await supervisor.seedRosterLedger();

		await expect(
			supervisor.createOrReuseWorker("client", { type: "create", name: "duplicate-root" }),
		).rejects.toThrow("an agent of that name already exists at depth 0 under this parent");
		expect(launchWorker).not.toHaveBeenCalled();
	});

	it("rejects a forked root name that collides with another saved root", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-forked-root-name-"));
		tempDirs.push(directory);
		const sourceManager = SessionManager.create(directory, join(directory, "sessions"));
		sourceManager.newSession({ rlmDepth: 0 });
		sourceManager.flushNow();
		const sourcePath = sourceManager.getSessionFile();
		if (!sourcePath) throw new Error("Missing source session path");
		const forkedManager = SessionManager.forkFrom(sourcePath, directory, join(directory, "sessions"));
		const forkedPath = forkedManager.getSessionFile();
		if (!forkedPath) throw new Error("Missing forked session path");
		const forkedInfo = await readSessionInfo(forkedPath);
		if (!forkedInfo) throw new Error("Missing forked session info");
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		Object.assign(supervisor, {
			catalog: {
				siblings: vi.fn(async () => [forkedInfo]),
				list: vi.fn(async () => [
					{
						id: "other-root",
						name: "duplicate-root",
						path: join(directory, "other.jsonl"),
						cwd: directory,
						created: new Date(0),
						modified: new Date(0),
						messageCount: 0,
						firstMessage: "",
						allMessagesText: "",
						rlmDepth: 0,
					},
				]),
			},
		});
		await supervisor.seedRosterLedger();

		await expect(supervisor.assertSupervisorSavedSessionNameAvailable(forkedPath, "duplicate-root")).rejects.toThrow(
			"an agent of that name already exists at depth 0 under this parent",
		);
	});

	it("normalizes explicit root names before supervisor validation and launch", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-normalized-root-name-"));
		tempDirs.push(directory);
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const launchWorker = vi.fn();
		Object.assign(supervisor, {
			catalog: {
				list: vi.fn(async () => [
					{
						id: "saved-root",
						name: "duplicate-root",
						path: join(directory, "saved.jsonl"),
						cwd: directory,
						created: new Date(0),
						modified: new Date(0),
						messageCount: 0,
						firstMessage: "",
						allMessagesText: "",
					},
				]),
			},
			launchWorker,
		});
		await supervisor.seedRosterLedger();

		await expect(
			supervisor.createOrReuseWorker("client", { type: "create", name: "  duplicate-root  " }),
		).rejects.toThrow('Agent name "duplicate-root" is unavailable');
		await expect(supervisor.createOrReuseWorker("client", { type: "create", name: "   " })).rejects.toThrow(
			"Session name cannot be empty",
		);
		expect(launchWorker).not.toHaveBeenCalled();
	});

	it("checks inactive root renames against every saved root", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-saved-root-rename-"));
		tempDirs.push(directory);
		const targetPath = join(directory, "target.jsonl");
		const duplicatePath = join(directory, "duplicate.jsonl");
		const target = {
			id: "target",
			path: targetPath,
			cwd: directory,
			created: new Date(0),
			modified: new Date(0),
			messageCount: 0,
			firstMessage: "",
			allMessagesText: "",
		};
		const duplicate = { ...target, id: "duplicate", path: duplicatePath, name: "taken" };
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		Object.assign(supervisor, {
			rlmLedgerSiblings: vi.fn(async () => [target]),
			catalog: {
				list: vi.fn(async () => [target, duplicate]),
			},
		});
		await supervisor.seedRosterLedger();

		await expect(supervisor.assertSupervisorSavedSessionNameAvailable(targetPath, "taken")).rejects.toThrow(
			"an agent of that name already exists at depth 0 under this parent",
		);
	});

	it("retains a legacy child's parent edge when its depth is unknown", () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-legacy-family-"));
		tempDirs.push(directory);
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const parentPath = join(directory, "parent.jsonl");
		const child = supervisor.familyCatalogEntry(
			summary({
				id: "legacy-child-active",
				sessionId: "legacy-child",
				parentSessionPath: parentPath,
			}),
		);
		const parent = supervisor.familyCatalogEntry(
			summary({ id: "parent-active", sessionId: "parent", sessionFile: parentPath, rlmDepth: 0 }),
		);
		const unrelated = supervisor.familyCatalogEntry(
			summary({ id: "unrelated-active", sessionId: "unrelated", rlmDepth: 0 }),
		);
		const forkedRoot = supervisor.familyCatalogEntry(
			summary({
				id: "forked-root-active",
				sessionId: "forked-root",
				parentSessionPath: parentPath,
				rlmDepth: 0,
			}),
		);

		expect(child).toMatchObject({ depth: 1, parentSessionPath: parent.sessionPath });
		expect(forkedRoot).not.toHaveProperty("parentSessionPath");
		expect(() => assertAgentFamilyReach(child, parent)).not.toThrow();
		expect(() => assertAgentFamilyReach(child, unrelated)).toThrow(
			"Agent reach is limited to parent, siblings, and children",
		);
	});

	it("compares legacy and modern saved siblings at one neutral depth", () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-legacy-sibling-name-"));
		tempDirs.push(directory);
		const parentSessionPath = join(directory, "parent.jsonl");
		const base = {
			cwd: directory,
			created: new Date(0),
			modified: new Date(0),
			messageCount: 0,
			firstMessage: "",
			allMessagesText: "",
		};
		const target = { ...base, id: "target", path: join(directory, "target.jsonl"), parentSessionPath, rlmDepth: 1 };
		const legacy = { ...base, id: "legacy", path: join(directory, "legacy.jsonl"), parentSessionPath, name: "taken" };
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;

		expect(() => supervisor.assertSavedSiblingNameAvailable([target, legacy], target, "taken")).toThrow(
			"an agent of that name already exists at depth 1 under this parent",
		);
	});

	it("publishes an opening reservation before named create validation awaits (PAPI-68)", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-named-create-race-"));
		tempDirs.push(directory);
		const sessionPath = join(directory, "session.jsonl");
		let enterSiblings!: () => void;
		const siblingsEntered = new Promise<void>((resolve) => {
			enterSiblings = resolve;
		});
		let releaseSiblings!: () => void;
		const siblingGate = new Promise<void>((resolve) => {
			releaseSiblings = resolve;
		});
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const resident = worker("opened");
		const launchWorker = vi.fn(async () => resident);
		Object.assign(supervisor, {
			catalog: {
				resolve: vi.fn(async () => sessionPath),
				list: vi.fn(async () => []),
			},
			rlmLedgerSiblings: vi.fn(async () => {
				enterSiblings();
				await siblingGate;
				return [];
			}),
			launchWorker,
		});

		const opens: Promise<WorkerFixture>[] = [];
		try {
			opens.push(supervisor.createOrReuseWorker("client", { type: "create", name: "named", sessionPath }));
			await siblingsEntered;
			const starting = worker("starting");
			starting.descriptor.lifecycle = "starting";
			starting.descriptor.createCommand = { config: { cwd: "/tmp/project" }, sessionPath };
			supervisor.workers.set(starting.descriptor.workerId, starting);
			opens.push(supervisor.createOrReuseWorker("client", { type: "create", sessionPath }));
			releaseSiblings();
			expect(await Promise.all(opens)).toEqual([resident, resident]);
			expect(launchWorker).toHaveBeenCalledOnce();
		} finally {
			releaseSiblings();
			await Promise.allSettled(opens);
			supervisor.workers.clear();
			rmSync(directory, { recursive: true, force: true });
		}
	});

	it("enforces session ownership when joining an in-flight open", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-pending-owner-"));
		tempDirs.push(directory);
		const sessionPath = join(directory, "session.jsonl");
		let releaseLaunch!: () => void;
		const launchGate = new Promise<void>((resolve) => {
			releaseLaunch = resolve;
		});
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const resident = worker("opened");
		resident.descriptor.ownerClientId = "owner";
		const launchWorker = vi.fn(async () => {
			await launchGate;
			return resident;
		});
		Object.assign(supervisor, { launchWorker });

		const create = { type: "create" as const, sessionPath, lifecycle: "client_owned" as const };
		const first = supervisor.createOrReuseWorker("owner", create);
		const sameOwner = supervisor.createOrReuseWorker("owner", create);
		const otherClient = supervisor.createOrReuseWorker("intruder", create);
		const expectations = Promise.all([
			expect(first).resolves.toBe(resident),
			expect(sameOwner).resolves.toBe(resident),
			expect(otherClient).rejects.toMatchObject({ code: "session_already_active" }),
		]);
		releaseLaunch();
		await expectations;
		expect(launchWorker).toHaveBeenCalledOnce();
	});

	it("rejoins an open registered while reclaiming a stale worker registration", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-reclaim-rejoin-"));
		tempDirs.push(directory);
		const sessionPath = join(directory, "session.jsonl");
		let releaseReclaim!: () => void;
		const reclaimGate = new Promise<void>((resolve) => {
			releaseReclaim = resolve;
		});
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const stale = worker("stale");
		stale.descriptor.createCommand = { config: { cwd: directory }, sessionPath };
		supervisor.workers.set(stale.descriptor.workerId, stale);
		const resident = worker("opened");
		resident.descriptor.ownerClientId = "owner";
		const launchWorker = vi.fn(async () => resident);
		const reclaimStaleWorkerRegistration = vi.fn(async () => {
			await reclaimGate;
			supervisor.workers.delete(stale.descriptor.workerId);
			return true;
		});
		Object.assign(supervisor, { launchWorker, reclaimStaleWorkerRegistration });

		const create = { type: "create" as const, sessionPath, lifecycle: "client_owned" as const };
		const first = supervisor.createOrReuseWorker("owner", create);
		const second = supervisor.createOrReuseWorker("owner", create);
		const intruder = supervisor.createOrReuseWorker("intruder", create);
		const expectations = Promise.all([
			expect(first).resolves.toBe(resident),
			expect(second).resolves.toBe(resident),
			expect(intruder).rejects.toMatchObject({ code: "session_already_active" }),
		]);
		releaseReclaim();
		await expectations;
		expect(launchWorker).toHaveBeenCalledOnce();
	});

	it("propagates an in-flight open failure to joiners", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-pending-failure-"));
		tempDirs.push(directory);
		const sessionPath = join(directory, "session.jsonl");
		let releaseLaunch!: () => void;
		const launchGate = new Promise<void>((resolve) => {
			releaseLaunch = resolve;
		});
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const launchWorker = vi.fn(async () => {
			await launchGate;
			throw new Error("launch exploded");
		});
		Object.assign(supervisor, { launchWorker });

		const create = { type: "create" as const, sessionPath, lifecycle: "client_owned" as const };
		const first = supervisor.createOrReuseWorker("owner", create);
		const joiner = supervisor.createOrReuseWorker("intruder", create);
		const expectations = Promise.all([
			expect(first).rejects.toThrow("launch exploded"),
			expect(joiner).rejects.toThrow("launch exploded"),
		]);
		releaseLaunch();
		await expectations;
	});

	it("uses injective structural session name reservation keys", () => {
		expect(sessionNameReservationKey({ name: "b:c", depth: 1, parentSessionPath: "/a" })).not.toBe(
			sessionNameReservationKey({ name: "c", depth: 1, parentSessionPath: "/a:b" }),
		);
		expect(sessionNameReservationKey({ name: "worker", depth: 1, parentSessionPath: "/a" })).toBe(
			sessionNameReservationKey({ name: "worker", depth: 1, parentSessionPath: "/a" }),
		);
	});

	it("holds a root rename reservation until the worker commits", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-root-rename-race-"));
		tempDirs.push(directory);
		const firstSummary = summary({
			id: "first-active",
			activeSessionId: "first-active",
			sessionId: "first-session",
			rlmDepth: 0,
		});
		const secondSummary = summary({
			id: "second-active",
			activeSessionId: "second-active",
			sessionId: "second-session",
			rlmDepth: 0,
		});
		let releaseRename: () => void = () => {};
		const renameGate = new Promise<void>((resolve) => {
			releaseRename = resolve;
		});
		const firstWorker = worker("first", [firstSummary]);
		firstWorker.client.request.mockImplementation(async (command: { type: string }) => {
			if (command.type === "list") return success(undefined, "list", { sessions: [firstSummary] });
			await renameGate;
			return success(undefined, "rename", firstSummary);
		});
		const secondWorker = worker("second", [secondSummary]);
		secondWorker.client.request.mockResolvedValue(success(undefined, "rename", secondSummary));
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		supervisor.workers.set("first", firstWorker);
		supervisor.workers.set("second", secondWorker);
		seedSupervisorRoster(supervisor, firstWorker, secondWorker);
		Object.assign(supervisor, { catalog: { list: vi.fn(async () => []) } });
		const client = { id: "client", attachedActiveSessionIds: new Set<string>() };

		const first = supervisor.handleCommand(client, {
			type: "rename",
			activeSessionId: "first-active",
			name: "shared-root",
		});
		await vi.waitFor(() =>
			expect(firstWorker.client.request).toHaveBeenCalledWith(
				expect.objectContaining({ type: "rename" }),
				expect.any(Number),
			),
		);
		await expect(
			supervisor.handleCommand(client, {
				type: "rename",
				activeSessionId: "second-active",
				name: "shared-root",
			}),
		).rejects.toThrow("an agent of that name already exists at depth 0 under this parent");
		expect(secondWorker.client.request).not.toHaveBeenCalled();
		releaseRename();
		await expect(first).resolves.toMatchObject({ success: true });
	});

	it("allows only a resident worker token to rename a client-owned session", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-worker-rename-"));
		tempDirs.push(directory);
		const ownedSummary = summary({
			id: "owned-active",
			activeSessionId: "owned-active",
			sessionId: "owned-session",
			rlmDepth: 0,
		});
		const ownedWorker = worker("owned", [ownedSummary]);
		ownedWorker.descriptor.ownerClientId = "interactive-client";
		ownedWorker.client.request.mockResolvedValue(success(undefined, "set_session_name"));
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		supervisor.workers.set("owned", ownedWorker);
		seedSupervisorRoster(supervisor, ownedWorker);
		Object.assign(supervisor, { catalog: { list: vi.fn(async () => []) } });
		const workerClient = { id: "daemon-client:worker", attachedActiveSessionIds: new Set<string>() };

		await expect(
			supervisor.handleCommand(workerClient, {
				type: "set_session_name",
				activeSessionId: "owned-active",
				name: "renamed-by-worker",
				workerToken: "owned-token",
			}),
		).resolves.toMatchObject({ success: true });
		expect(ownedWorker.client.request).toHaveBeenCalledWith(
			expect.objectContaining({ type: "set_session_name", activeSessionId: "owned-active" }),
			expect.any(Number),
		);

		ownedWorker.client.request.mockClear();
		for (const workerToken of [undefined, "foreign-token"]) {
			await expect(
				supervisor.handleCommand(workerClient, {
					type: "set_session_name",
					activeSessionId: "owned-active",
					name: "unauthorized",
					...(workerToken ? { workerToken } : {}),
				}),
			).rejects.toThrow("Unknown active session: owned-active");
		}
		expect(ownedWorker.client.request).not.toHaveBeenCalledWith(
			expect.objectContaining({ type: "set_session_name" }),
			expect.any(Number),
		);
	});

	it("serializes active saved-session renames until the worker commits", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-active-saved-rename-race-"));
		tempDirs.push(directory);
		const parentSessionPath = join(directory, "parent.jsonl");
		const firstPath = join(directory, "first.jsonl");
		const secondPath = join(directory, "second.jsonl");
		const firstSummary = summary({
			id: "first-active",
			activeSessionId: "first-active",
			sessionId: "first-session",
			sessionFile: firstPath,
			parentSessionPath,
			rlmDepth: 1,
		});
		const secondSummary = summary({
			id: "second-active",
			activeSessionId: "second-active",
			sessionId: "second-session",
			sessionFile: secondPath,
			parentSessionPath,
			rlmDepth: 1,
		});
		let releaseRename: () => void = () => {};
		const renameGate = new Promise<void>((resolve) => {
			releaseRename = resolve;
		});
		const firstWorker = worker("first", [firstSummary]);
		firstWorker.client.request.mockImplementation(async () => {
			await renameGate;
			return success(undefined, "rename_saved_session", firstSummary);
		});
		const secondWorker = worker("second", [secondSummary]);
		secondWorker.client.request.mockResolvedValue(success(undefined, "rename_saved_session", secondSummary));
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		supervisor.workers.set("first", firstWorker);
		supervisor.workers.set("second", secondWorker);
		seedSupervisorRoster(supervisor, firstWorker, secondWorker);
		Object.assign(supervisor, {
			catalog: {
				siblings: vi.fn(async () => []),
				list: vi.fn(async () => []),
			},
		});
		const client = { id: "client", attachedActiveSessionIds: new Set<string>() };

		const first = supervisor.handleCommand(client, {
			type: "rename_saved_session",
			activeSessionId: "first-active",
			sessionPath: firstPath,
			name: "shared",
		});
		await vi.waitFor(() =>
			expect(firstWorker.client.request).toHaveBeenCalledWith(
				expect.objectContaining({ type: "rename_saved_session" }),
				expect.any(Number),
			),
		);
		await expect(
			supervisor.handleCommand(client, {
				type: "rename_saved_session",
				activeSessionId: "second-active",
				sessionPath: secondPath,
				name: "shared",
			}),
		).rejects.toThrow("an agent of that name already exists at depth 1 under this parent");
		expect(secondWorker.client.request).not.toHaveBeenCalled();
		releaseRename();
		await expect(first).resolves.toMatchObject({ success: true });
	});

	it("serializes same-scope inactive renames across catalog validation and commit", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-saved-rename-race-"));
		tempDirs.push(directory);
		const firstPath = join(directory, "first.jsonl");
		const secondPath = join(directory, "second.jsonl");
		const parentSessionPath = join(directory, "parent.jsonl");
		const saved = [firstPath, secondPath].map((path, index) => ({
			id: `saved-${index}`,
			path,
			cwd: directory,
			created: new Date(0),
			modified: new Date(0),
			messageCount: 0,
			firstMessage: "",
			allMessagesText: "",
			parentSessionPath,
			rlmDepth: 1,
		}));
		let releaseRename: () => void = () => {};
		const renameGate = new Promise<void>((resolve) => {
			releaseRename = resolve;
		});
		const rename = vi.fn(async () => renameGate);
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		Object.assign(supervisor, {
			rlmLedgerSiblings: vi.fn(async () => saved),
			rlmSpawnLedger: vi.fn(() => ({ appendRenameByChildPath: vi.fn(async () => {}) })),
			catalog: {
				rename,
			},
		});
		const client = {};

		const first = supervisor.handleCommand(client, {
			type: "rename_saved_session",
			sessionPath: firstPath,
			name: "shared",
		});
		await vi.waitFor(() => expect(rename).toHaveBeenCalledOnce());
		await expect(
			supervisor.handleCommand(client, {
				type: "rename_saved_session",
				sessionPath: secondPath,
				name: "shared",
			}),
		).rejects.toThrow("an agent of that name already exists at depth 1 under this parent");
		releaseRename();
		await expect(first).resolves.toMatchObject({ success: true });
	});

	it("reserves named child creates by parent scope until worker launch completes", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-child-create-race-"));
		tempDirs.push(directory);
		const parentSessionPath = join(directory, "parent.jsonl");
		const child = (id: string) => ({
			id,
			path: join(directory, `${id}.jsonl`),
			cwd: directory,
			created: new Date(0),
			modified: new Date(0),
			messageCount: 0,
			firstMessage: "",
			allMessagesText: "",
			parentSessionPath,
			rlmDepth: 1,
		});
		const firstChild = child("first-child");
		const secondChild = child("second-child");
		let releaseLaunch: () => void = () => {};
		const launchGate = new Promise<void>((resolve) => {
			releaseLaunch = resolve;
		});
		const launched = worker("opened");
		const launchWorker = vi.fn(async () => {
			await launchGate;
			return launched;
		});
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		Object.assign(supervisor, {
			rlmLedgerSiblings: vi.fn(async (path: string) => [path === firstChild.path ? firstChild : secondChild]),
			catalog: {
				resolve: vi.fn(async (path: string) => path),
			},
			launchWorker,
		});

		const first = supervisor.createOrReuseWorker("client", {
			type: "create",
			name: "shared-child",
			sessionPath: firstChild.path,
		});
		await vi.waitFor(() => expect(launchWorker).toHaveBeenCalledOnce());
		await expect(
			supervisor.createOrReuseWorker("client", {
				type: "create",
				name: "shared-child",
				sessionPath: secondChild.path,
			}),
		).rejects.toThrow("an agent of that name already exists at depth 1 under this parent");
		releaseLaunch();
		await expect(first).resolves.toBe(launched);
	});

	it("PAPI-26 joins inactive and resident shell owners on explicit socket reads without kernel hydration", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-shells-"));
		tempDirs.push(directory);
		const sessionDir = join(directory, "sessions");
		const runtimeRoot = fileURLToPath(new URL("../../../prime-agent-runtime/", import.meta.url));
		vi.stubEnv("PRIME_AGENT_KERNEL_PYTHON", await persistentShellTestPython(process.env.PRIME_AGENT_KERNEL_PYTHON));
		// The service must use supervisor config, not the ambient session directory.
		vi.stubEnv("PRIME_AGENT_SESSION_DIR", join(directory, "other-sessions"));
		vi.stubEnv("PYTHONPATH", join(runtimeRoot, "src"));
		const saved = SessionManager.create(directory, sessionDir);
		saved.flushNow();
		const owner = saved.getSessionId();
		const writeShell = (sessionId: string, shellId: string, output: string, base = directory) => {
			const record = join(base, "session-artifacts", sessionId, "persistent-shells", sessionId, shellId);
			mkdirSync(record, { recursive: true });
			writeFileSync(
				join(record, "request.json"),
				JSON.stringify({ schemaVersion: 1, sessionId, shellId, creatingCatalog: realpathSync(sessionDir) }),
			);
			writeFileSync(join(record, "output"), output);
			writeFileSync(
				join(record, "result.json"),
				JSON.stringify({
					schemaVersion: 1,
					sessionId,
					shellId,
					exitCode: 0,
					duration: 0.25,
					outputBytes: Buffer.byteLength(output),
				}),
			);
		};
		writeShell(owner, "saved-shell", "saved output");
		writeShell("resident-owner", "resident-shell", "resident output");
		writeFileSync(
			join(sessionDir, "resident-owner.jsonl"),
			`${JSON.stringify({
				type: "session",
				version: 3,
				id: "resident-owner",
				timestamp: new Date().toISOString(),
				cwd: directory,
			})}\n`,
		);
		const orphanId = "11111111-2222-4333-8444-555555555555";
		const orphanBase = join(directory, "session-artifacts", owner);
		writeShell(orphanId, "orphan-shell", "orphan output", orphanBase);
		const ledger = new RlmSpawnLedger(directory, sessionDir);
		const orphanPath = join(orphanBase, "sub-1234abcd", `${orphanId}.jsonl`);
		await ledger.appendSpawn({
			childId: "sub-orphan",
			parent: saved.getSessionFile()!,
			child: orphanPath,
			depth: 1,
			name: "orphan",
		});
		await ledger.appendDelete({ childId: "sub-orphan", child: orphanPath, reason: "user" });
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory, sessionDir },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const launchWorker = vi.fn(() => {
			throw new Error("read attempted kernel hydration");
		});
		Object.assign(supervisor, { launchWorker });
		const client = new DaemonClient(join(directory, "daemon.sock"));
		try {
			await supervisor.start();
			const resident = worker("resident", [
				summary({ id: "resident-active", activeSessionId: "resident-active", sessionId: "resident-owner" }),
			]);
			supervisor.workers.set("resident", resident);
			seedSupervisorRoster(supervisor, resident);
			await client.connect();
			const hello = await client.waitForHello();
			expect(hello.protocol.version).toBe(7);
			expect(hello.serverCapabilities).toContain("persistent_shells");
			expect(hello.serverCapabilities).toContain("persistent_shell_stop");
			expect(
				meetsDaemonCommandCompatibility(hello, {
					minProtocol: 7,
					minSchemaRevision: 39,
					capability: "persistent_shell_catalog",
				}),
			).toBe(true);
			// A pre-feature client still uses the unchanged list command and response.
			const legacy = await client.request({ type: "list" });
			expect(legacy).toMatchObject({
				success: true,
				data: { sessions: [expect.objectContaining({ sessionId: "resident-owner" })] },
			});
			const catalogId = await getDaemonPersistentShellCatalog(client, { cwd: directory, sessionDir });
			const shells = await listDaemonPersistentShells(client, catalogId);
			expect(shells).toEqual(
				expect.arrayContaining([
					expect.objectContaining({
						sessionId: owner,
						shellId: "saved-shell",
						state: "completed",
						ownership: "owned",
						ownerSessionId: owner,
						exitCode: 0,
					}),
					expect.objectContaining({
						sessionId: "resident-owner",
						ownership: "owned",
						ownerSessionId: "resident-owner",
					}),
					expect.objectContaining({ sessionId: orphanId, ownership: "orphan" }),
				]),
			);
			expect(shells).toHaveLength(3);
			expect(JSON.stringify(shells)).not.toContain("output");
			await expect(readDaemonPersistentShellOutput(client, owner, "saved-shell", catalogId)).resolves.toEqual({
				sessionId: owner,
				shellId: "saved-shell",
				output: "saved output",
			});
			await expect(stopDaemonPersistentShell(client, owner, "saved-shell", catalogId)).rejects.toThrow(
				"Persistent shell stop unavailable",
			);
			await expect(readDaemonPersistentShellOutput(client, owner, "saved-shell", catalogId)).resolves.toEqual({
				sessionId: owner,
				shellId: "saved-shell",
				output: "saved output",
			});
			const rejectedStop = await client.request({
				type: "stop_persistent_shell",
				sessionId: "../private-secret",
				shellId: "saved-shell",
			});
			expect(rejectedStop).toMatchObject({ success: false, error: "Persistent shell stop unavailable" });
			expect(JSON.stringify(rejectedStop)).not.toContain("private-secret");
			expect(JSON.stringify(rejectedStop)).not.toContain(directory);
			const rejected = await client.request({
				type: "get_persistent_shell_output",
				sessionId: "../private-secret",
				shellId: "saved-shell",
			});
			expect(rejected).toMatchObject({ success: false, error: "Persistent shell output unavailable" });
			expect(JSON.stringify(rejected)).not.toContain("private-secret");
			expect(JSON.stringify(rejected)).not.toContain(directory);
			vi.stubEnv("PRIME_AGENT_KERNEL_PYTHON", join(directory, "private-secret-runner"));
			const failedInventory = await client.request({ type: "list_persistent_shells", catalogId });
			expect(failedInventory).toMatchObject({ success: false, error: "Persistent shell inventory unavailable" });
			expect(JSON.stringify(failedInventory)).not.toContain("private-secret");
			expect(JSON.stringify(failedInventory)).not.toContain(directory);
			expect(launchWorker).not.toHaveBeenCalled();
			expect(resident.client.request).not.toHaveBeenCalled();
		} finally {
			client.close();
			supervisor.workers.clear();
			await supervisor.cleanupSupervisorResources();
		}
	});

	it.each([
		{ hasSelectedRecords: false, active: false, shared: false },
		{ hasSelectedRecords: true, active: false, shared: false },
		{ hasSelectedRecords: false, active: true, shared: false },
		{ hasSelectedRecords: true, active: true, shared: false },
		{ hasSelectedRecords: false, active: false, shared: true },
		{ hasSelectedRecords: true, active: false, shared: true },
		{ hasSelectedRecords: false, active: true, shared: true },
		{ hasSelectedRecords: true, active: true, shared: true },
	])(
		"PAPI-26 routes list, output and stop to the client roster catalog, not the supervisor catalog ($hasSelectedRecords, active=$active, shared=$shared)",
		async ({ hasSelectedRecords, active, shared }) => {
			const directory = mkdtempSync(join(tmpdir(), "prime-shell-catalog-"));
			tempDirs.push(directory);
			const selected = join(directory, "selected");
			const ambient = join(directory, "ambient");
			const supervisorRoot = join(directory, "supervisor");
			const sessionDirFor = (agentDir: string) =>
				shared
					? join(
							directory,
							`sessions-${agentDir === selected ? "selected" : agentDir === ambient ? "ambient" : "supervisor"}`,
						)
					: join(agentDir, "sessions");
			const sessionDir = sessionDirFor(selected);
			vi.stubEnv(ENV_AGENT_DIR, ambient);
			vi.stubEnv(ENV_SESSION_DIR, "");
			vi.stubEnv(ENV_LEGACY_SESSION_DIR, "");
			const writeRecord = (
				agentDir: string,
				output: string,
				sameOwner?: string,
				savedDir = sessionDirFor(agentDir),
				creatingCatalog = sessionDirFor(agentDir),
			) => {
				const saved = SessionManager.create(agentDir, savedDir);
				saved.flushNow();
				const sessionId = sameOwner ?? saved.getSessionId();
				const record = join(
					dirname(savedDir),
					"session-artifacts",
					sessionId,
					"persistent-shells",
					sessionId,
					"saved-shell",
				);
				mkdirSync(record, { recursive: true });
				writeFileSync(
					join(record, "request.json"),
					JSON.stringify({
						schemaVersion: 1,
						sessionId,
						shellId: "saved-shell",
						creatingCatalog: canonicalSessionPath(creatingCatalog),
					}),
				);
				writeFileSync(join(record, "output"), output);
				writeFileSync(
					join(record, "result.json"),
					JSON.stringify({ schemaVersion: 1, sessionId, shellId: "saved-shell", exitCode: 0, duration: 0.25 }),
				);
				return sessionId;
			};
			writeRecord(ambient, "ambient output");
			const supervisorOwner = writeRecord(supervisorRoot, "supervisor output");
			const owner = hasSelectedRecords ? writeRecord(selected, "selected output") : undefined;
			if (owner && !shared) writeRecord(supervisorRoot, "wrong catalog output", owner);
			const ambiguous = owner && shared ? writeRecord(selected, "ambiguous output") : undefined;
			if (ambiguous) {
				const foreignDir = sessionDirFor(supervisorRoot);
				mkdirSync(foreignDir, { recursive: true });
				writeFileSync(
					join(foreignDir, `${ambiguous}.jsonl`),
					`${JSON.stringify({
						type: "session",
						version: 3,
						id: ambiguous,
						timestamp: new Date().toISOString(),
						cwd: supervisorRoot,
					})}\n`,
				);
			}
			const orphanDir = join(shared ? directory : selected, "session-artifacts", owner ?? "absent", "sub-1234abcd");
			const orphan = owner ? writeRecord(selected, "attributed orphan output", undefined, orphanDir) : undefined;
			if (orphan && owner) {
				const orphanPath = join(orphanDir, `${orphan}.jsonl`);
				rmSync(orphanPath);
				const ledger = new RlmSpawnLedger(supervisorRoot, sessionDir);
				await ledger.appendSpawn({
					childId: "sub-orphan",
					parent: join(sessionDir, `${owner}.jsonl`),
					child: orphanPath,
					depth: 1,
					name: "orphan",
				});
				await ledger.appendDelete({ childId: "sub-orphan", child: orphanPath, reason: "user" });
			}
			const unattributed = writeRecord(
				selected,
				"foreign bound output",
				undefined,
				sessionDir,
				sessionDirFor(supervisorRoot),
			);
			const unattributedPath = join(sessionDir, `${unattributed}.jsonl`);
			rmSync(unattributedPath);
			if (owner)
				await new RlmSpawnLedger(supervisorRoot, sessionDir).appendSpawn({
					childId: "sub-unattributed",
					parent: join(sessionDir, `${owner}.jsonl`),
					child: unattributedPath,
					depth: 1,
					name: "unknown identity",
				});
			const recordFor = (root: string, id: string) =>
				join(shared ? directory : root, "session-artifacts", id, "persistent-shells", id, "saved-shell");
			// Benign bridge fixture: read only these completed records; launch no shell process.
			vi.spyOn(childProcess, "execFileHidden").mockImplementation((_file, args, _options, callback) => {
				const index = args.indexOf("rlm._persistent_shell");
				if (index < 0) throw new Error("Unexpected fixture bridge command");
				const [action, shellRoot, sessionId, shellId] = args.slice(index + 1);
				if (!shellRoot || !sessionId) throw new Error("Missing fixture shell identity");
				const readRecord = (id: string) =>
					JSON.parse(readFileSync(join(shellRoot, sessionId, id, "result.json"), "utf8")) as {
						sessionId: string;
						shellId: string;
						exitCode: number;
						duration: number;
					};
				if (action === "--stop" && shellId)
					writeFileSync(join(shellRoot, sessionId, shellId, "stop.fixture"), "selected");
				const result =
					action === "--inventory"
						? {
								schemaVersion: 1,
								shells: readdirSync(join(shellRoot, sessionId)).map((id) => ({
									...readRecord(id),
									state: "completed",
								})),
							}
						: action === "--inspect" && shellId
							? { schemaVersion: 1, ...readRecord(shellId), state: "completed" }
							: action === "--output" && shellId
								? {
										schemaVersion: 1,
										...readRecord(shellId),
										state: "completed",
										output: readFileSync(join(shellRoot, sessionId, shellId, "output"), "utf8"),
									}
								: { schemaVersion: 1, sessionId, shellId, stopped: true };
				callback(null, JSON.stringify(result), "");
				return new ChildProcess();
			});
			const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
				defaultSessionConfig: { agentDir: supervisorRoot, cwd: supervisorRoot },
				descriptorDir: join(selected, "workers"),
			}) as unknown as SupervisorInternals;
			const client = new DaemonClient(join(directory, "daemon.sock"));
			const foreignClient = new DaemonClient(join(directory, "daemon.sock"));
			const resident = worker("selected", [
				summary({
					id: "selected-root-active",
					activeSessionId: "selected-root-active",
					sessionId: "selected-root-session",
					cwd: selected,
				}),
				summary({
					id: "foreign-active",
					activeSessionId: "foreign-active",
					sessionId: supervisorOwner,
					cwd: supervisorRoot,
				}),
			]);
			Object.assign(resident.descriptor, { sessionDir });
			const context = active ? { activeSessionId: "selected-root-active" } : { cwd: selected, sessionDir };
			try {
				await supervisor.start();
				supervisor.workers.set("selected", resident);
				seedSupervisorRoster(supervisor, resident);
				await client.connect();
				await client.waitForHello();
				const roster = await client.request({ type: "list_saved_sessions", ...context, scope: "all" });
				expect(roster.success).toBe(true);
				const catalogId = await getDaemonPersistentShellCatalog(client, context);
				expect(catalogId).toEqual(expect.any(String));
				if (!catalogId) throw new Error("Missing approved catalog");
				expect(roster.success && (roster.data as { shellCatalogId: string }).shellCatalogId).toBe(catalogId);
				await foreignClient.connect();
				for (const token of [undefined, "unavailable-catalog", catalogId]) {
					const target = token === catalogId ? foreignClient : client;
					for (const type of [
						"list_persistent_shells",
						"get_persistent_shell_output",
						"stop_persistent_shell",
					] as const) {
						const rejected = await target.request({
							type,
							catalogId: token,
							sessionId: owner ?? supervisorOwner,
							shellId: "saved-shell",
						});
						expect(rejected.success).toBe(false);
						expect(JSON.stringify(rejected)).not.toContain(directory);
					}
				}
				const shells = await listDaemonPersistentShells(client, catalogId);
				if (hasSelectedRecords) {
					if (!owner) throw new Error("Missing selected fixture owner");
					if (!orphan) throw new Error("Missing attributed orphan");
					expect(shells).toHaveLength(ambiguous ? 3 : 2);
					if (ambiguous) {
						await expect(
							readDaemonPersistentShellOutput(client, ambiguous, "saved-shell", catalogId),
						).resolves.toMatchObject({ output: "ambiguous output" });
						await expect(
							stopDaemonPersistentShell(client, ambiguous, "saved-shell", catalogId),
						).resolves.toMatchObject({ stopped: true });
					}
					expect(shells).toEqual(
						expect.arrayContaining([
							{
								sessionId: owner,
								shellId: "saved-shell",
								ownerSessionId: owner,
								ownership: "owned",
								state: "completed",
								exitCode: 0,
								duration: 0.25,
							},
							{
								sessionId: orphan,
								shellId: "saved-shell",
								ownership: "orphan",
								state: "completed",
								exitCode: 0,
								duration: 0.25,
							},
						]),
					);
					await expect(readDaemonPersistentShellOutput(client, orphan, "saved-shell", catalogId)).resolves.toEqual(
						{ sessionId: orphan, shellId: "saved-shell", output: "attributed orphan output" },
					);
					await expect(stopDaemonPersistentShell(client, orphan, "saved-shell", catalogId)).resolves.toEqual({
						sessionId: orphan,
						shellId: "saved-shell",
						stopped: true,
					});
					await expect(readDaemonPersistentShellOutput(client, owner, "saved-shell", catalogId)).resolves.toEqual({
						sessionId: owner,
						shellId: "saved-shell",
						output: "selected output",
					});
					await expect(stopDaemonPersistentShell(client, owner, "saved-shell", catalogId)).resolves.toEqual({
						sessionId: owner,
						shellId: "saved-shell",
						stopped: true,
					});
					expect(readFileSync(join(recordFor(selected, owner), "stop.fixture"), "utf8")).toBe("selected");
					if (!shared) expect(existsSync(join(recordFor(supervisorRoot, owner), "stop.fixture"))).toBe(false);
				} else {
					expect(shells).toEqual([]);
				}
				for (const rejectedOwner of [supervisorOwner, unattributed]) {
					await expect(
						readDaemonPersistentShellOutput(client, rejectedOwner, "saved-shell", catalogId),
					).rejects.toThrow("Persistent shell output unavailable");
					await expect(stopDaemonPersistentShell(client, rejectedOwner, "saved-shell", catalogId)).rejects.toThrow(
						"Persistent shell stop unavailable",
					);
					expect(existsSync(join(recordFor(supervisorRoot, rejectedOwner), "stop.fixture"))).toBe(false);
				}
				await expect(stopDaemonPersistentShell(client, supervisorOwner, "saved-shell", catalogId)).rejects.toThrow(
					"Persistent shell stop unavailable",
				);
				expect(existsSync(join(recordFor(supervisorRoot, supervisorOwner), "stop.fixture"))).toBe(false);
				const otherCatalog = await getDaemonPersistentShellCatalog(foreignClient, {
					cwd: supervisorRoot,
					sessionDir: sessionDirFor(supervisorRoot),
				});
				const otherShells = await listDaemonPersistentShells(foreignClient, otherCatalog);
				expect(otherShells).toEqual(
					expect.arrayContaining([expect.objectContaining({ sessionId: supervisorOwner })]),
				);
				expect(JSON.stringify(otherShells)).not.toContain(directory);
				expect(JSON.stringify(otherShells)).not.toContain("creatingCatalog");
				await expect(
					readDaemonPersistentShellOutput(foreignClient, supervisorOwner, "saved-shell", otherCatalog),
				).resolves.toMatchObject({ output: "supervisor output" });
				await expect(
					stopDaemonPersistentShell(foreignClient, supervisorOwner, "saved-shell", otherCatalog),
				).resolves.toMatchObject({ stopped: true });
				if (shared && owner) {
					await expect(
						readDaemonPersistentShellOutput(foreignClient, owner, "saved-shell", otherCatalog),
					).rejects.toThrow("Persistent shell output unavailable");
					await expect(
						stopDaemonPersistentShell(foreignClient, owner, "saved-shell", otherCatalog),
					).rejects.toThrow("Persistent shell stop unavailable");
				}
				expect(resident.client.request).not.toHaveBeenCalled();
			} finally {
				client.close();
				foreignClient.close();
				supervisor.workers.clear();
				await supervisor.cleanupSupervisorResources();
			}
		},
	);

	it.each([
		{ initial: "saved", summaryFirst: false },
		{ initial: "saved", summaryFirst: true },
		{ initial: "explicit", summaryFirst: false },
		{ initial: "explicit", summaryFirst: true },
		{ initial: "same-file", summaryFirst: false },
		{ initial: "same-file", summaryFirst: true },
		{ initial: "fileless", summaryFirst: false },
		{ initial: "fileless", summaryFirst: true },
	])(
		"PAPI-26 follows the effective attached catalog from $initial (summary first=$summaryFirst)",
		async ({ initial, summaryFirst }) => {
			const directory = mkdtempSync(join(tmpdir(), "prime-shell-switch-"));
			tempDirs.push(directory);
			const firstDir = join(directory, "first");
			const secondDir = join(directory, "second");
			const defaultDir = join(directory, "default");
			const launchDir =
				initial === "explicit" || initial === "same-file"
					? join(directory, "explicit-launch")
					: initial === "fileless"
						? defaultDir
						: firstDir;
			mkdirSync(launchDir, { recursive: true });
			const first = SessionManager.create(directory, firstDir);
			const second = SessionManager.create(directory, secondDir);
			first.appendMessage({ role: "user", content: "offline shell owner fixture", timestamp: 0 });
			first.flushNow();
			second.flushNow();
			for (const manager of initial === "fileless" ? [second] : [first, second]) {
				const record = join(manager.getSessionArtifactDir()!, "persistent-shells", manager.getSessionId(), "shell");
				mkdirSync(record, { recursive: true });
				writeFileSync(
					join(record, "request.json"),
					JSON.stringify({
						schemaVersion: 1,
						sessionId: manager.getSessionId(),
						shellId: "shell",
						creatingCatalog: realpathSync(manager === first ? launchDir : manager.getSessionDir()),
					}),
				);
			}
			if (initial === "same-file") {
				const record = join(first.getSessionArtifactDir()!, "persistent-shells", first.getSessionId(), "resumed");
				mkdirSync(record, { recursive: true });
				writeFileSync(
					join(record, "request.json"),
					JSON.stringify({
						schemaVersion: 1,
						sessionId: first.getSessionId(),
						shellId: "resumed",
						creatingCatalog: realpathSync(firstDir),
					}),
				);
			}
			// Benign app-owned inventory fixture; no shell process or stop operation.
			vi.spyOn(childProcess, "execFileHidden").mockImplementation((_file, args, _options, callback) => {
				const at = args.indexOf("rlm._persistent_shell");
				if (at < 0) throw new Error("Unexpected bridge command");
				const [action, , sessionId, shellId] = args.slice(at + 1);
				const item = { sessionId, shellId: shellId ?? "shell", state: "running" };
				if (!["--inventory", "--inspect", "--output", "--stop"].includes(action))
					throw new Error("Unexpected shell action");
				callback(
					null,
					JSON.stringify(
						action === "--inventory"
							? { schemaVersion: 1, shells: [item] }
							: {
									schemaVersion: 1,
									...item,
									...(action === "--output"
										? { output: "verified selected output" }
										: action === "--stop"
											? { stopped: true }
											: {}),
								},
					),
					"",
				);
				return new ChildProcess();
			});
			const build: CreateAgentSessionRuntimeFactory = async (options) => {
				const services = await createAgentSessionServices({
					cwd: options.cwd,
					agentDir: options.agentDir,
					telemetryDisabled: true,
					resourceLoaderOptions: { noExtensions: true, noSkills: true, noPromptTemplates: true },
				});
				const result = await createAgentSessionFromServices({
					...options.sessionOptions,
					services,
					sessionManager: options.sessionManager,
					model: getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5")!,
					tools: [],
					telemetryDisabled: true,
					prewarmIpythonKernel: false,
				});
				return { ...result, services, diagnostics: [] };
			};
			// Run the real worker handlers/runtime in-process, not another daemon instance.
			const host = new AgentDaemon(join(directory, "unused-worker.sock"), {
				defaultSessionConfig: { cwd: directory, agentDir: directory, sessionDir: defaultDir },
				createRuntime: build,
			}) as unknown as {
				createRuntime(command: DaemonCommand): Promise<ActiveSessionState>;
				handleCommand(client: DaemonSocketClient, command: DaemonCommand): Promise<DaemonResponse | undefined>;
				closeSession(state: ActiveSessionState, reason: "shutdown"): Promise<void>;
			};
			const supervisor = new DaemonSupervisor(join(directory, "unused-supervisor.sock"), {
				defaultSessionConfig: { cwd: directory, agentDir: directory, sessionDir: defaultDir },
				descriptorDir: join(directory, "workers"),
			}) as unknown as SupervisorInternals;
			Object.assign(supervisor, {
				catalog: {
					list: (_cwd: string | undefined, dir: string) => SessionManager.listAll(undefined, dir),
					stop: async () => {},
				},
			});
			const stream = new PassThrough();
			const socketClient: DaemonSocketClient = {
				id: "switch-fixture",
				socket: stream as unknown as Socket,
				attachedActiveSessionIds: new Set(),
				detachInput: () => {},
				supportsExtensionUi: false,
				capabilities: new Set(),
			};
			const client = new DaemonClient(join(directory, "unused-client.sock"));
			const listeners = new Set<(message: DaemonOutbound) => void>();
			vi.spyOn(client, "onMessage").mockImplementation((listener) => {
				listeners.add(listener);
				return () => {
					listeners.delete(listener);
				};
			});
			vi.spyOn(client, "waitForHello").mockResolvedValue({
				type: "daemon_hello",
				socketPath: "fixture",
				clientId: socketClient.id,
				protocol: DAEMON_PROTOCOL_INFO,
				schemaRevision: DAEMON_SCHEMA_REVISION,
				serverCapabilities: [
					...DAEMON_DEFAULT_SERVER_CAPABILITIES,
					"persistent_shell_catalog",
					"persistent_shell_coverage",
					"persistent_shells",
					"persistent_shell_stop",
				],
			});
			let resident: WorkerFixture | undefined;
			const detachReader = attachJsonlLineReader(stream, (line) => {
				const outbound = JSON.parse(line) as DaemonOutbound;
				if (resident && outbound.type === "session_replaced") {
					supervisor.handleWorkerFrame(resident, {
						header: { kind: "outbound", outboundType: outbound.type, activeSessionId: outbound.activeSessionId },
						payload: Buffer.from(line),
					});
				}
				for (const listener of listeners) listener(outbound);
			});
			const gate = new PassThrough();
			const stderr = new PassThrough();
			let state: ActiveSessionState | undefined;
			let connection: DaemonAgentConnection | undefined;
			let stopDock: (() => void) | undefined;
			try {
				mkdirSync(join(directory, "workers"), { recursive: true });
				const child = Object.assign(new ChildProcess(), {
					pid: 2147483647,
					stdio: [null, null, stderr, gate],
					stderr,
				});
				gate.on("finish", () => child.emit("close", 0, null));
				vi.spyOn(childProcess, "spawnHidden").mockImplementation(() => {
					queueMicrotask(() => child.emit("spawn"));
					return child;
				});
				Object.assign(supervisor, {
					connectWorker: async (resident: WorkerFixture) => {
						resident.client = {
							requestWorker: vi.fn(),
							request: vi.fn(async (command: DaemonCommand) => {
								if (command.type === "create") {
									Object.assign(host, { restoreActiveSessionId: resident.descriptor.rootActiveSessionId });
									state = await host.createRuntime(command);
									return success(command.id, "create", summaryForActiveSession(state));
								}
								if (!state || command.type !== "list") throw new Error("Unexpected worker request");
								return success(command.id, "list", { sessions: [summaryForActiveSession(state)] });
							}),
						};
						return resident.client;
					},
					subscribeWorker: async () => {},
					assertRecoveryAllowed: async () => {},
					onWorkerResidencyGained: () => {},
				});
				resident = await supervisor.launchWorker({
					type: "create",
					...(initial === "fileless" ? { noSession: true } : { sessionPath: first.getSessionFile()! }),
					...(initial === "explicit" || initial === "same-file" ? { config: { sessionDir: launchDir } } : {}),
				});
				if (!state) throw new Error("Worker did not open its runtime");
				const current: ActiveSessionState = state;
				if (initial === "fileless") expect(current.runtime.session.sessionFile).toBeUndefined();
				else
					expect(realpathSync(current.runtime.session.sessionManager.getSessionDir())).toBe(
						realpathSync(launchDir),
					);
				const launched = resident;
				let previousAgentId = current.runtime.session.sessionId;
				const publishMetadata = async () => {
					const entry = summaryForActiveSession(current);
					if (summaryFirst) await supervisor.refreshWorkerSummaries(launched);
					const next = workerRosterEntryFromSummary(entry);
					supervisor.applyWorkerRosterDelta(launched, {
						type: "roster_delta",
						entries: [next],
						removedAgentIds: previousAgentId === next.agentId ? [] : [previousAgentId],
					});
					previousAgentId = next.agentId;
					if (!summaryFirst) await supervisor.refreshWorkerSummaries(launched);
				};
				await publishMetadata();
				vi.spyOn(client, "request").mockImplementation(async (command) => {
					await publishMetadata();
					if (
						command.type === "list_saved_sessions_page" ||
						command.type === "list_persistent_shells" ||
						command.type === "get_persistent_shell_output" ||
						command.type === "stop_persistent_shell"
					) {
						return (await supervisor.handleCommand(socketClient, command)) as DaemonResponse;
					}
					const response = await host.handleCommand(socketClient, command);
					if (!response) throw new Error("Missing worker response");
					await publishMetadata();
					return response;
				});
				connection = new DaemonAgentConnection(client, current.activeSessionId, { supportsExtensionUi: false });
				await connection.attach();
				const attached = connection;
				const dock = Object.assign(Object.create(InteractiveMode.prototype), {
					agentConnection: attached,
					connectionState: { sessionId: current.runtime.session.sessionId },
					subagentSummaryLine: new SubagentSummaryLine(),
				}) as {
					connectionState: { sessionId: string };
					subagentSummaryLine: SubagentSummaryLine;
					ui: { requestRender(): void };
					startShellActivity(): void;
					stopShellActivity?: () => void;
				};
				const refresh = async () => {
					const rendered = createDeferred<void>();
					dock.ui = { requestRender: () => rendered.resolve() };
					dock.startShellActivity();
					stopDock = () => dock.stopShellActivity?.();
					await rendered.promise;
					const text = dock.subagentSummaryLine.render(180).join("\n");
					stopDock();
					return text;
				};
				expect(await attached.listPersistentShells()).toEqual(
					initial === "fileless" ? [] : [expect.objectContaining({ sessionId: first.getSessionId() })],
				);
				const initialDock = await refresh();
				if (initial === "fileless") expect(initialDock).not.toContain("running");
				else expect(initialDock).toContain("Shells: 1 running");
				if (initial === "explicit" || initial === "same-file") {
					const view = new AgentsViewMode(
						{
							config: { cwd: directory, sessionDir: launchDir },
							uiServices: {
								settingsManager: SettingsManager.inMemory({ theme: "dark" }),
								modelRegistry: current.runtime.session.modelRegistry,
								getInitialCwd: () => directory,
								getInitialSessionName: () => undefined,
								getThemes: () => [],
							},
						},
						{ savedSessions: [], savedCatalogLoaded: true },
					) as unknown as {
						client: DaemonClient;
						shellStore: PersistentShellStore;
						rows: Array<{ summary: SessionSummary }>;
						selectedIndex: number;
						applySessionList(summaries: SessionSummary[], authoritative: boolean): void;
						refreshPersistentShells(): Promise<void>;
						followShellOwner(): Promise<void>;
						render(width: number): string[];
						finish(result: { type: "exit" }): void;
					};
					view.client = client;
					const unknown = join(
						first.getSessionArtifactDir()!,
						"persistent-shells",
						first.getSessionId(),
						"unknown",
					);
					mkdirSync(unknown, { recursive: true });
					const unboundRequest = JSON.stringify({
						schemaVersion: 1,
						sessionId: first.getSessionId(),
						shellId: "unknown",
					});
					writeFileSync(join(unknown, "request.json"), unboundRequest);
					const connected = vi.spyOn(client, "isConnected", "get").mockReturnValue(true);
					try {
						view.applySessionList([summaryForActiveSession(current)], true);
						await view.refreshPersistentShells();
						const shell = view.shellStore.snapshot().projection.shells[0];
						expect(shell).toMatchObject({ ownership: "owned", ownerSessionId: first.getSessionId() });
						expect(view.render(180).join("\n")).toContain("1 shells");
						expect(view.shellStore.snapshot().status).toBe("incomplete");
						expect(view.shellStore.snapshot().projection.shells).toHaveLength(1);
						expect(await attached.readPersistentShellInventory()).toMatchObject({
							incomplete: true,
							shells: [expect.objectContaining({ shellId: "shell" })],
						});
						expect(await refresh()).toContain("Shells: incomplete · 1 verified running");
						// Old clients cannot represent partial coverage; keep their complete-only failure.
						await expect(attached.listPersistentShells()).rejects.toThrow(
							"Persistent shell inventory unavailable",
						);
						view.shellStore.select(shell);
						await view.shellStore.readSelected(client);
						expect(view.shellStore.snapshot().output).toBe("verified selected output");
						await view.shellStore.stopSelected(client);
						expect(view.shellStore.snapshot().stopStatus).toBe("stopped");
						expect(readFileSync(join(unknown, "request.json"), "utf8")).toBe(unboundRequest);
						view.shellStore.select(shell);
						await view.followShellOwner();
						expect(view.rows[view.selectedIndex]?.summary).toMatchObject({
							sessionId: first.getSessionId(),
							activeSessionId: current.activeSessionId,
						});
					} finally {
						connected.mockRestore();
						view.finish({ type: "exit" });
						rmSync(unknown, { recursive: true });
					}
				}
				const oldManager = current.runtime.session.sessionManager;
				const oldId = current.runtime.session.sessionId;
				const oldFile = current.runtime.session.sessionFile;
				const resumed = initial === "same-file" ? first : second;
				expect(await attached.switchSession(resumed.getSessionFile()!)).toEqual({ cancelled: false });
				expect(current.runtime.session.sessionManager).not.toBe(oldManager);
				if (initial === "same-file") {
					expect(current.runtime.session.sessionId).toBe(oldId);
					expect(current.runtime.session.sessionFile).toBe(oldFile);
				}
				expect(realpathSync(current.runtime.session.sessionManager.getSessionDir())).toBe(
					realpathSync(resumed.getSessionDir()),
				);
				expect(await attached.listPersistentShells()).toEqual([
					expect.objectContaining({
						sessionId: resumed.getSessionId(),
						shellId: initial === "same-file" ? "resumed" : "shell",
						ownership: "owned",
					}),
				]);
				dock.connectionState = { sessionId: current.runtime.session.sessionId };
				expect(await refresh()).toContain("Shells: 1 running");
				const explicit = await getDaemonPersistentShellCatalog(client, { cwd: directory, sessionDir: launchDir });
				expect(await listDaemonPersistentShells(client, explicit)).toEqual(
					initial === "fileless"
						? []
						: [
								expect.objectContaining({
									sessionId: first.getSessionId(),
									shellId: "shell",
									...(initial === "explicit" || initial === "same-file" ? { ownership: "orphan" } : {}),
								}),
							],
				);
				expect(current.runtime.session.agent.state.tools).toEqual([]);
			} finally {
				stopDock?.();
				await connection?.dispose();
				if (state) await host.closeSession(state, "shutdown");
				detachReader();
				stream.destroy();
				gate.destroy();
				stderr.destroy();
				client.close();
				supervisor.workers.clear();
				await supervisor.cleanupSupervisorResources();
			}
		},
	);

	it("PAPI-31 bounds actual socket pages, searches the full roster, and preserves legacy listing", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-pages-"));
		tempDirs.push(directory);
		const sessionDir = join(directory, "sessions");
		const runtimeRoot = fileURLToPath(new URL("../../../prime-agent-runtime/", import.meta.url));
		const venv = join(runtimeRoot, ".kernel-venv");
		vi.stubEnv(
			"PRIME_AGENT_KERNEL_PYTHON",
			process.platform === "win32" ? join(venv, "Scripts", "python.exe") : join(venv, "bin", "python"),
		);
		vi.stubEnv("PRIME_AGENT_KERNEL_VENV", venv);
		vi.stubEnv("PYTHONPATH", join(runtimeRoot, "src"));
		const paths: string[] = [];
		mkdirSync(sessionDir);
		for (let i = 0; i < 207; i++) {
			const id = `page-${i}`;
			const timestamp = new Date(1700000000000 + i).toISOString();
			const path = join(sessionDir, `${id}.jsonl`);
			writeFileSync(
				path,
				[
					JSON.stringify({
						type: "session",
						version: 3,
						id,
						timestamp,
						cwd: directory,
						rlmDepth: i === 0 ? 1 : 0,
						...(i === 0 ? { parentSession: join(sessionDir, "page-206.jsonl") } : {}),
						...(i === 1 ? { rosterParentSession: join(sessionDir, "page-206.jsonl") } : {}),
					}),
					JSON.stringify({
						type: "message",
						id: "message",
						parentId: null,
						timestamp,
						message: {
							role: "user",
							content: i === 0 ? "buried unique phrase" : `entry ${i}`,
							timestamp: 1700000000000 + i,
						},
					}),
					"",
				].join("\n"),
			);
			paths.push(path);
		}
		const supervisor = new DaemonSupervisor(join(directory, "daemon.sock"), {
			defaultSessionConfig: { agentDir: directory, cwd: directory, sessionDir },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const client = new DaemonClient(join(directory, "daemon.sock"));
		try {
			await supervisor.start();
			await client.connect();
			await client.waitForHello();
			const updates: DaemonRequestProgress[] = [];
			const response = await client.request(
				{ type: "list_saved_sessions_page", cwd: directory, sessionDir, scope: "all", limit: 1000 },
				30000,
				{ onProgress: (update) => updates.push(update) },
			);
			if (!response.success) throw new Error(response.error);
			const page = response.data as DaemonSavedSessionPage;
			expect(updates).toEqual([]);
			expect(page.sessions.map((session) => session.path)).toEqual(paths.slice(7).reverse());
			expect(page).toMatchObject({ total: 207, nextOffset: 200 });
			const remainder = await listDaemonSavedSessionsPage(client, { cwd: directory, sessionDir }, "all", {
				offset: page.nextOffset,
			});
			expect(remainder.sessions.map((session) => session.path)).toEqual(paths.slice(0, 7).reverse());
			expect(remainder.nextOffset).toBeUndefined();
			expect(remainder.sessions[0]!.created).toBeInstanceOf(Date);
			const found = await listDaemonSavedSessionsPage(client, { cwd: directory, sessionDir }, "all", {
				query: '"buried unique phrase"',
			});
			expect(found.sessions.map((session) => session.path)).toEqual([paths[206], paths[0]]);
			expect(page.rollups?.[`file:${realpathSync(paths[206]!)}`]).toMatchObject({
				descendantCount: 1,
				cost: 0,
				hasChildren: true,
			});
			expect(Object.keys(page.rollups!)).toHaveLength(200);
			const subtree = await listDaemonSavedSessionsPage(client, { cwd: directory, sessionDir }, "all", {
				scopeSessionId: "page-206",
			});
			expect(subtree.sessions.map((session) => session.path)).toEqual([paths[206], paths[1], paths[0]]);
			const anchored = await listDaemonSavedSessionsPage(client, { cwd: directory, sessionDir }, "all", {
				anchors: [paths[0]!],
			});
			expect(anchored.sessions).toHaveLength(200);
			expect(anchored.sessions.slice(0, 2).map((session) => session.path)).toEqual([paths[206], paths[0]]);
			expect(anchored.nextOffset).toBe(200);
			// An old client still gets the original full response and progress protocol.
			const legacy = await client.request(
				{ type: "list_saved_sessions", cwd: directory, sessionDir, scope: "all" },
				30000,
				{ onProgress: (update) => updates.push(update) },
			);
			expect(legacy.success && (legacy.data as { sessions: unknown[] }).sessions).toHaveLength(207);
			expect(updates.some((update) => update.type === "session_list_item")).toBe(true);
			const invalid = await client.request({
				type: "list_saved_sessions_page",
				cwd: directory,
				sessionDir,
				scope: "all",
				offset: -1,
			});
			expect(invalid.success).toBe(false);
		} finally {
			client.close();
			await supervisor.cleanupSupervisorResources();
		}
	});

	it("dispatches authenticated peer queries and excludes disconnected workers", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime-supervisor-passive-peers-"));
		tempDirs.push(directory);
		const socketPath = join(directory, "daemon.sock");
		const supervisor = new DaemonSupervisor(socketPath, {
			defaultSessionConfig: { agentDir: directory, cwd: directory },
			descriptorDir: join(directory, "workers"),
		}) as unknown as SupervisorInternals;
		const client = new DaemonClient(socketPath);
		const catalogStart = vi.spyOn(DaemonCatalogClient.prototype, "start").mockResolvedValue();

		const passive = summary({
			id: "passive-session",
			sessionId: "passive-session",
			sessionFile: join(directory, "passive.jsonl"),
			sessionName: "passive-worker",
			runtimeKind: "subagent",
			rlmChildId: "passive-child",
		});
		const firstRoot = summary({
			id: "first-root-active",
			activeSessionId: "first-root-active",
			sessionId: "first-root-session",
			runtimeKind: "top-level",
		});
		const secondRoot = summary({
			id: "second-root-active",
			activeSessionId: "second-root-active",
			sessionId: "second-root-session",
		});
		const disconnectedRoot = summary({
			id: "disconnected-root-active",
			activeSessionId: "disconnected-root-active",
			sessionId: "disconnected-root-session",
		});
		const first = worker("first", [firstRoot, passive]);
		const second = worker("second", [secondRoot]);
		const disconnected = worker("disconnected", [disconnectedRoot]);
		Object.assign(disconnected, { client: undefined });

		try {
			await supervisor.start();
			expect(catalogStart).not.toHaveBeenCalled();
			supervisor.workers.set("first", first);
			supervisor.workers.set("second", second);
			supervisor.workers.set("disconnected", disconnected);
			seedSupervisorRoster(supervisor, first, second, disconnected);
			await client.connect();
			await client.request({ type: "list_saved_sessions", cwd: directory, scope: "all" });
			expect(catalogStart).toHaveBeenCalledTimes(1);

			await expect(
				client.request({ type: "list_agent_peers", workerToken: "invalid-token" }),
			).resolves.toMatchObject({
				success: false,
				error: "Worker authentication failed",
			});
			const response = await client.request({
				type: "list_agent_peers",
				workerToken: second.descriptor.authenticationToken,
			});
			expect(response).toMatchObject({
				success: true,
				data: {
					peers: [
						expect.objectContaining({
							activeSessionId: "first-root-active",
							sessionId: "first-root-session",
							runtimeKind: "top-level",
						}),
					],
				},
			});
		} finally {
			client.close();
			supervisor.workers.clear();
			await supervisor.cleanupSupervisorResources();
		}
	});
});
