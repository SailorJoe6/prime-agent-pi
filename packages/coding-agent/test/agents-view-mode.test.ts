import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setKeybindings } from "@earendil-works/pi-tui";
import stripAnsi from "strip-ansi";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { KeybindingsManager } from "../src/core/keybindings.js";
import type { ModelRegistry } from "../src/core/model-registry.js";
import { readSessionInfo, SessionManager } from "../src/core/session-manager.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import { DaemonAgentConnection } from "../src/modes/agent-connection/daemon-agent-connection.js";
import type { AgentConnectionSavedSessionInfo } from "../src/modes/agent-connection/types.js";
import {
	AgentsViewMode,
	type AgentsViewPersistentState,
	type AgentsViewRunResult,
	createInitialAgentsViewPersistentState,
	runAgentsViewMode,
	waitThroughDaemonUpdateRestart,
} from "../src/modes/agents-view/agents-view-mode.js";
import * as agentsViewState from "../src/modes/agents-view/agents-view-state.js";
import {
	type AgentsViewRow,
	buildAgentsViewRows,
	resolveAgentsViewLeftResult,
	type UnifiedSessionRecord,
} from "../src/modes/agents-view/agents-view-state.js";
import type { PersistentShellStore } from "../src/modes/agents-view/persistent-shell-store.js";
import { DaemonSocketClosedError, type DaemonTransportClient } from "../src/modes/daemon/daemon-client.js";
import { DaemonSessionRecoveringError, DaemonUpdateRestartingError } from "../src/modes/daemon/daemon-errors.js";
import {
	DAEMON_PROTOCOL_VERSION,
	DAEMON_SCHEMA_REVISION,
	type DaemonCommand,
	type DaemonPersistentShell,
	type DaemonResponse,
	type DaemonSavedSessionInfo,
} from "../src/modes/daemon/daemon-protocol.js";
import { DaemonControlPlaneTransportError } from "../src/modes/daemon/daemon-routed-client.js";
import type { SessionSummary } from "../src/modes/daemon/daemon-session-list.js";
import { DaemonSupervisor } from "../src/modes/daemon/daemon-supervisor.js";
import { RlmSpawnLedger } from "../src/modes/daemon/rlm-ledger.js";
import type { DaemonSavedSessionPage } from "../src/modes/daemon/saved-session-catalog.js";
import * as savedSessionCatalog from "../src/modes/daemon/saved-session-catalog.js";
import { deserializeSavedSessionInfo } from "../src/modes/daemon/saved-session-info.js";
import { savedSessionPage } from "../src/modes/daemon/saved-session-page.js";
import type { InteractiveModeOptions, InteractiveModeRunResult } from "../src/modes/interactive/interactive-mode.js";
import type { InteractiveModeUiServices } from "../src/modes/interactive/interactive-mode-services.js";
import { initTheme, stopThemeWatcher } from "../src/modes/interactive/theme/theme.js";
import { WORKING_ICON_INTERVAL_MS } from "../src/modes/interactive/theme/working-icon.js";

const modeMocks = vi.hoisted(() => ({
	interactiveRun: vi.fn<(options: InteractiveModeOptions) => Promise<InteractiveModeRunResult>>(),
	teardownSessionUi: vi.fn(async () => undefined),
	dispose: vi.fn(async () => undefined),
	connectionPrompt: vi.fn(async () => undefined),
	clientRequest: vi.fn<() => Promise<unknown>>(),
}));

vi.mock("../src/config.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../src/config.js")>();
	return { ...actual, appendRotatingLog: vi.fn() };
});

vi.mock("../src/modes/daemon/daemon-client.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../src/modes/daemon/daemon-client.js")>();
	return {
		...actual,
		DaemonClient: class {
			connect = vi.fn(async () => undefined);
			close = vi.fn();
			request = modeMocks.clientRequest;
		},
	};
});

vi.mock("../src/modes/agent-connection/daemon-agent-connection.js", () => ({
	DaemonAgentConnection: Object.assign(function DaemonAgentConnection() {}, {
		attach: vi.fn(async () => ({ prompt: modeMocks.connectionPrompt, dispose: modeMocks.dispose })),
	}),
}));

vi.mock("../src/modes/interactive/interactive-mode.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../src/modes/interactive/interactive-mode.js")>();
	return {
		...actual,
		InteractiveMode: class {
			constructor(private readonly options: InteractiveModeOptions) {}
			run = () => modeMocks.interactiveRun(this.options);
			teardownSessionUi = modeMocks.teardownSessionUi;
		},
	};
});

function summary(overrides: Partial<SessionSummary> = {}): SessionSummary {
	return {
		id: "scope-active",
		activeSessionId: "scope-active",
		lifecycle: "live",
		activity: "idle",
		isSessionActive: false,
		sessionId: "scope-session",
		sessionFile: "/tmp/scope.jsonl",
		cwd: "/tmp",
		isStreaming: false,
		isCompacting: false,
		attachedClients: 0,
		messageCount: 1,
		sessionActions: { queuedCount: 0, steering: [], followUps: [] },
		...overrides,
	};
}

function invoke(method: string, self: object, ...args: unknown[]): unknown {
	const member = Reflect.get(AgentsViewMode.prototype, method) as ((...a: unknown[]) => unknown) | undefined;
	if (typeof member !== "function") throw new Error(`AgentsViewMode.${method} no longer exists`);
	return member.call(self, ...args);
}

describe("Agents view session rename", () => {
	it.each([
		{ kind: "agent", activeSessionId: "root-active" },
		{ kind: "subagent", activeSessionId: "child-active" },
		{ kind: "subagent", activeSessionId: undefined },
	] as const)("PAPI-20: renames the selected $kind ($activeSessionId)", async ({ kind, activeSessionId }) => {
		const sessionFile = "/tmp/selected-session.jsonl";
		const request = vi.fn(async () => ({ success: true }));
		const self = {
			rows: [
				{ kind: "subagent", selectable: true, summary: summary({ activeSessionId: "sibling-active" }) },
				{ kind, selectable: true, summary: summary({ activeSessionId, sessionFile, sessionName: "old-name" }) },
			],
			selectedIndex: 1,
			editor: { getText: () => "", isShowingAutocomplete: () => false, setText: vi.fn(), setPlaceholder: vi.fn() },
			isDeleteConfirmationVisible: () => false,
			ui: { requestRender: vi.fn() },
			keybindings: { matches: (_data: string, action: string) => action === "app.agents.rename" },
			clearStickyStatusMessage: vi.fn(),
			openSelected: vi.fn(),
			setReplyTarget: vi.fn(),
			setStatusMessage: vi.fn(),
			rebuildRows: vi.fn(),
			refreshSessions: vi.fn(async () => {}),
			refreshSavedSessionsIfLoaded: vi.fn(),
			requireClient: () => ({ request }),
			getSavedSessionCatalogContext: () => ({ cwd: "/tmp" }),
			enterRenameMode: () => invoke("enterRenameMode", self),
			exitRenameMode: () => invoke("exitRenameMode", self),
			confirmRename: (value: string) => invoke("confirmRename", self, value),
			renameSession: (target: SessionSummary, name: string) => invoke("renameSession", self, target, name),
		};

		invoke("handleInput", self, "configured-rename-key");
		await invoke("submit", self, " new-name ");

		expect(request.mock.calls).toEqual([
			[
				activeSessionId
					? { type: "rename", activeSessionId, name: "new-name" }
					: { type: "rename_saved_session", sessionPath: sessionFile, name: "new-name" },
			],
		]);
	});
});

function savedSession(id: string): AgentConnectionSavedSessionInfo {
	return {
		id,
		path: `/tmp/${id}.jsonl`,
		cwd: "/tmp",
		created: new Date(0),
		modified: new Date(0),
		messageCount: 1,
		firstMessage: id,
		allMessagesText: id,
	};
}

function deferredSavedCatalog() {
	let resolve!: (sessions: AgentConnectionSavedSessionInfo[]) => void;
	let reject!: (error: Error) => void;
	let onSession: ((session: AgentConnectionSavedSessionInfo) => void) | undefined;
	const promise = new Promise<AgentConnectionSavedSessionInfo[]>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	vi.spyOn(savedSessionCatalog, "listDaemonSavedSessions").mockImplementationOnce(
		async (_client, _context, _scope, callbacks) => {
			onSession = callbacks?.onSession;
			return promise;
		},
	);
	return {
		resolve,
		reject,
		emit(session: AgentConnectionSavedSessionInfo): void {
			if (!onSession) throw new Error("Saved catalog refresh has not started");
			onSession(session);
		},
	};
}

function catalogHarness(saved: AgentConnectionSavedSessionInfo[] = [], live: SessionSummary[] = []) {
	const persistentState: AgentsViewPersistentState = {
		savedSessions: saved,
		lastSuccessfulSavedSessions: saved,
		savedCatalogLoaded: true,
	};
	const self = {
		persistentState,
		lastListedSummaries: live,
		savedSessions: saved,
		lastSuccessfulSavedSessions: saved,
		heartbeats: [],
		rows: [] as AgentsViewRow[],
		selectedIndex: 0,
		savedCatalogGeneration: 0,
		heartbeatCatalogGeneration: 0,
		savedCatalogReady: true,
		savedCatalogRefreshPending: false,
		savedCatalogReconcileTimer: undefined as ReturnType<typeof setTimeout> | undefined,
		stopped: false,
		inactiveAgentIdentities: new Set<string>(),
		expandedSubagentParents: new Set<string>(),
		programShownParents: new Set<string>(),
		editor: { getText: vi.fn(() => "") },
		ui: { requestRender: vi.fn(), stop: vi.fn() },
		requireClient: () => ({}),
		getSavedSessionCatalogContext: () => ({ cwd: "/tmp" }),
		withPendingDeleteSession: (sessions: SessionSummary[]) => sessions,
		getFilteredRecords(): UnifiedSessionRecord[] {
			return invoke("getFilteredRecords", self) as UnifiedSessionRecord[];
		},
		reconcileCatalogs: vi.fn((): void => {
			invoke("reconcileCatalogs", self);
		}),
		rebuildRows: vi.fn((): void => {
			invoke("rebuildRows", self);
		}),
		rearmSavedSearchFetch(): void {
			invoke("rearmSavedSearchFetch", self);
		},
		armSavedSearchFetch: vi.fn(),
		applyPendingAncestorExpansion: vi.fn(),
		restoreSelection: vi.fn(),
		syncSelectedRowState: vi.fn(),
		resolveMissingSelectionAnchor: vi.fn(),
		clearCtrlCExitHint: vi.fn(),
		clearDeleteConfirmation: vi.fn(),
		setStatusMessage: vi.fn(),
	};
	return self;
}

const settingsManager = {
	getTheme: () => "dark",
	getShowHardwareCursor: () => false,
	getClearOnShrink: () => false,
	getEditorPaddingX: () => 0,
	getAutocompleteMaxVisible: () => 5,
};

describe("PAPI-76 saved agents-view spend", () => {
	function paidSession(root: string, dir: string, name: string, cost: number, parent?: string, depth = 0) {
		const manager = SessionManager.create(root, dir);
		manager.newSession({ rlmDepth: depth, ...(parent ? { parentSession: parent } : {}) });
		manager.appendSessionInfo(name);
		manager.appendMessage({ role: "user", content: "synthetic saved accounting fixture", timestamp: 1 });
		manager.appendMessage({
			role: "assistant",
			content: [{ type: "text", text: "fixture answer" }],
			api: "anthropic-messages",
			provider: "anthropic",
			model: "fixture",
			stopReason: "stop",
			timestamp: 2,
			usage: {
				input: 1,
				output: 1,
				cacheRead: 0,
				cacheWrite: 0,
				totalTokens: 2,
				cost: { input: cost, output: 0, cacheRead: 0, cacheWrite: 0, total: cost },
			},
		});
		manager.flushNow();
		const file = manager.getSessionFile();
		if (!file) throw new Error("Missing fixture transcript");
		return { manager, file };
	}

	async function savedCatalog(root: string, sessionsDir: string, discoveries: string[] = []) {
		const supervisor = new DaemonSupervisor(join(root, "fixture.sock"), {
			defaultSessionConfig: { agentDir: root, cwd: root, sessionDir: sessionsDir },
			descriptorDir: join(root, "workers"),
		}) as unknown as {
			catalog: object;
			handleCommand(client: object, command: object): Promise<DaemonResponse | undefined>;
		};
		// Real disk catalog and supervisor command, without starting IPC or workers.
		Object.assign(supervisor.catalog, {
			list: (cwd: string, dir: string, callbacks: Parameters<typeof SessionManager.list>[2]) =>
				SessionManager.list(cwd, dir, callbacks),
		});
		const client = {
			socket: {
				destroyed: false,
				write: (line: string) => {
					const frame = JSON.parse(line) as { type: string; id: string; session?: DaemonSavedSessionInfo };
					if (frame.type === "session_list_item") {
						expect(frame.id).toBe("papi76-catalog");
						if (!frame.session) throw new Error("Missing streamed session");
						discoveries.push(frame.session.id);
					}
					return true;
				},
			},
		};
		const response = await supervisor.handleCommand(client, {
			id: "papi76-catalog",
			type: "list_saved_sessions",
			cwd: root,
			sessionDir: sessionsDir,
			scope: "current",
		});
		if (!response?.success) throw new Error("Fixture saved catalog failed");
		return (response.data as { sessions: DaemonSavedSessionInfo[] }).sessions.map(deserializeSavedSessionInfo);
	}

	function rendered(saved: AgentConnectionSavedSessionInfo[], live: SessionSummary[] = []) {
		const view = new AgentsViewMode(
			{ config: {}, uiServices: createUiServices() },
			{
				savedSessions: saved,
				lastSuccessfulSavedSessions: saved,
				savedCatalogLoaded: true,
			},
		);
		Reflect.set(view, "lastListedSummaries", live);
		invoke("reconcileCatalogs", view);
		const expanded = Reflect.get(view, "expandedSubagentParents") as Set<string>;
		for (const record of Reflect.get(view, "unifiedRecords") as UnifiedSessionRecord[]) expanded.add(record.identity);
		invoke("rebuildRows", view);
		return stripAnsi(view.render(160).join("\n"));
	}

	it("retains $0.30 in the actual rendered parent after durable deletion and reload without showing the child", async () => {
		const root = mkdtempSync(join(tmpdir(), "papi76-render-"));
		try {
			setKeybindings(new KeybindingsManager());
			const sessionsDir = join(root, "sessions");
			const parent = paidSession(root, sessionsDir, "cost-parent", 0);
			const control = paidSession(root, sessionsDir, "no-child-control", 0.2);
			const child = paidSession(
				root,
				join(parent.manager.getSessionArtifactDir()!, "sub-11111111"),
				"hidden-worker",
				0.3,
				parent.file,
				1,
			);
			const ledger = new RlmSpawnLedger(root, sessionsDir);
			await ledger.appendSpawn({
				childId: "sub-11111111",
				parent: parent.file,
				child: child.file,
				depth: 1,
				name: "hidden-worker",
			});
			const initialCatalog = await savedCatalog(root, sessionsDir);
			const before = rendered(initialCatalog);
			expect(before.split("\n").find((line) => line.includes("cost-parent"))).toContain("$0.30");
			expect(before.split("\n").find((line) => line.includes("hidden-worker"))).toContain("$0.30");
			expect(before.split("\n").find((line) => line.includes("no-child-control"))).toContain("$0.20");
			const liveParent = summary({
				id: "live-parent",
				activeSessionId: "live-parent",
				sessionId: parent.manager.getSessionId(),
				sessionFile: parent.file,
				sessionName: "cost-parent",
				rlmDepth: 0,
				usage: { inputTokens: 1, outputTokens: 1, cost: 0.11 },
			});
			const liveChild = summary({
				id: "live-child",
				activeSessionId: "live-child",
				sessionId: child.manager.getSessionId(),
				sessionFile: child.file,
				sessionName: "hidden-worker",
				parentSessionPath: parent.file,
				runtimeKind: "subagent",
				rlmDepth: 1,
				usage: { inputTokens: 1, outputTokens: 1, cost: 0.3 },
			});
			expect(
				rendered(initialCatalog, [liveParent, liveChild])
					.split("\n")
					.find((line) => line.includes("cost-parent")),
			).toContain("$0.41");
			const transcript = readFileSync(child.file, "utf8");
			await ledger.appendDelete({ childId: "sub-11111111", child: child.file, reason: "user" });
			const freshLedger = new RlmSpawnLedger(root, sessionsDir);
			expect(await freshLedger.edges()).toEqual([]);
			expect(await freshLedger.edges(true)).toMatchObject([{ deleted: "user" }]);
			expect(readFileSync(child.file, "utf8")).toBe(transcript);
			const discoveries: string[] = [];
			const reloaded = await savedCatalog(root, sessionsDir, discoveries);
			expect(reloaded.map((row) => row.id).sort()).toEqual(
				[parent.manager.getSessionId(), control.manager.getSessionId()].sort(),
			);
			const after = rendered(reloaded);
			expect(after).not.toContain("hidden-worker");
			expect(after.split("\n").find((line) => line.includes("no-child-control"))).toContain("$0.20");
			expect(after.split("\n").find((line) => line.includes("cost-parent"))).toContain("$0.30");
			expect(discoveries.sort()).toEqual(reloaded.map((row) => row.id).sort());
			const reopened = SessionManager.open(parent.file);
			expect(reopened.getSessionId()).toBe(parent.manager.getSessionId());
			const live = summary({
				id: "reopened",
				activeSessionId: "reopened",
				sessionId: reopened.getSessionId(),
				sessionFile: parent.file,
				sessionName: "cost-parent",
				rlmDepth: 0,
				usage: { inputTokens: 1, outputTokens: 1, cost: 0.11 },
			});
			expect(
				rendered(reloaded, [live])
					.split("\n")
					.find((line) => line.includes("cost-parent")),
			).toContain("$0.41");
			expect((await readSessionInfo(child.file))?.usage?.cost).toBe(0.3);
		} finally {
			stopThemeWatcher();
			rmSync(root, { recursive: true, force: true });
		}
	});
	it.each(["leaf-first", "middle-first"])(
		"keeps nested spend and single discoveries through %s deletion and reload",
		async (order) => {
			const root = mkdtempSync(join(tmpdir(), "papi76-nested-"));
			try {
				setKeybindings(new KeybindingsManager());
				const sessionsDir = join(root, "sessions");
				const usage = (cost: number) => ({
					input: 1,
					output: 1,
					cacheRead: 0,
					cacheWrite: 0,
					totalTokens: 2,
					cost: { input: cost, output: 0, cacheRead: 0, cacheWrite: 0, total: cost },
				});
				const parent = paidSession(root, sessionsDir, "nested-parent", 0.1);
				const child = paidSession(
					root,
					join(parent.manager.getSessionArtifactDir()!, "sub-11111111"),
					"deleted-child",
					0.2,
					parent.file,
					1,
				);
				const grandchild = paidSession(
					root,
					join(child.manager.getSessionArtifactDir()!, "sub-22222222"),
					"deleted-grandchild",
					0.3,
					child.file,
					2,
				);
				const sibling = paidSession(
					root,
					join(parent.manager.getSessionArtifactDir()!, "sub-33333333"),
					"normal-sibling",
					0.4,
					parent.file,
					1,
				);
				child.manager.appendChildUsageAttribution(child.manager.getLeafId()!, usage(0.3), usage(0.5));
				child.manager.flushNow();
				parent.manager.appendChildUsageAttribution(parent.manager.getLeafId()!, usage(0.5), usage(0.6));
				parent.manager.flushNow();
				const ledger = new RlmSpawnLedger(root, sessionsDir);
				for (const [node, childId, ancestor, depth] of [
					[child, "sub-11111111", parent, 1],
					[grandchild, "sub-22222222", child, 2],
					[sibling, "sub-33333333", parent, 1],
				] as const)
					await ledger.appendSpawn({
						childId,
						child: node.file,
						parent: ancestor.file,
						depth,
						name: node.manager.getSessionName()!,
					});
				const before = rendered(await savedCatalog(root, sessionsDir));
				expect(before.split("\n").find((line) => line.includes("nested-parent"))).toContain("$1.00");
				expect(before.split("\n").find((line) => line.includes("normal-sibling"))).toContain("$0.40");
				const leafFirst = order === "leaf-first";
				await ledger.appendDelete({
					childId: leafFirst ? "sub-22222222" : "sub-11111111",
					child: leafFirst ? grandchild.file : child.file,
					reason: "user",
				});
				const discoveries: string[] = [];
				const intermediate = await savedCatalog(root, sessionsDir, discoveries);
				const oneDeleted = rendered(intermediate);
				expect(oneDeleted.split("\n").find((line) => line.includes("nested-parent"))).toContain("$1.00");
				expect(
					oneDeleted.split("\n").find((line) => line.includes(leafFirst ? "deleted-child" : "deleted-grandchild")),
				).toContain(leafFirst ? "$0.50" : "$0.30");
				expect(intermediate.map((row) => row.id)).not.toContain(
					leafFirst ? grandchild.manager.getSessionId() : child.manager.getSessionId(),
				);
				expect((await readSessionInfo(grandchild.file))?.parentSessionPath).toBe(child.file);
				expect(discoveries.sort()).toEqual(intermediate.map((row) => row.id).sort());
				const intermediateReload = rendered(await savedCatalog(root, sessionsDir));
				expect(intermediateReload.split("\n").find((line) => line.includes("nested-parent"))).toContain("$1.00");
				await ledger.appendDelete({
					childId: leafFirst ? "sub-11111111" : "sub-22222222",
					child: leafFirst ? child.file : grandchild.file,
					reason: "user",
				});
				for (const saved of [await savedCatalog(root, sessionsDir), await savedCatalog(root, sessionsDir)]) {
					const display = rendered(saved);
					expect(display.split("\n").find((line) => line.includes("nested-parent"))).toContain("$1.00");
					expect(display.split("\n").find((line) => line.includes("normal-sibling"))).toContain("$0.40");
					expect(display).not.toContain("deleted-child");
					expect(display).not.toContain("deleted-grandchild");
					expect(saved).toHaveLength(2);
				}
				expect((await readSessionInfo(parent.file))?.usage?.cost).toBeCloseTo(0.1);
				expect((await readSessionInfo(child.file))?.usage?.cost).toBeCloseTo(0.2);
				expect(
					(await new RlmSpawnLedger(root, sessionsDir).edges(true)).filter((edge) => edge.deleted),
				).toHaveLength(2);
			} finally {
				stopThemeWatcher();
				rmSync(root, { recursive: true, force: true });
			}
		},
	);
});

describe("AgentsViewMode", () => {
	beforeAll(() => setKeybindings(new KeybindingsManager()));
	beforeEach(() => vi.clearAllMocks());

	it("keeps the queried selection when a remembered session arrives later", () => {
		const remembered = summary({
			id: "remembered",
			activeSessionId: "remembered",
			sessionId: "remembered-session",
			sessionFile: "/tmp/remembered.jsonl",
			sessionName: "match remembered",
		});
		const fallback = summary({ sessionName: "match fallback" });
		const persistentState = createInitialAgentsViewPersistentState({ initialSession: remembered });
		persistentState.savedCatalogLoaded = true;
		const view = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistentState);
		try {
			Reflect.set(view, "lastListedSummaries", [fallback]);
			invoke("reconcileCatalogs", view);
			expect(Reflect.get(view, "selectionAnchorPending")).toBe(true);

			invoke("setSearchQuery", view, "match");
			expect(Reflect.get(view, "selectionAnchorPending")).toBe(false);
			expect(persistentState.selectedSessionKey?.sessionId).toBe(fallback.sessionId);

			Reflect.set(view, "lastListedSummaries", [remembered, fallback]);
			invoke("reconcileCatalogs", view);
			const rows = Reflect.get(view, "rows") as AgentsViewRow[];
			expect(rows[Reflect.get(view, "selectedIndex") as number]?.summary.sessionId).toBe(fallback.sessionId);
		} finally {
			stopThemeWatcher();
		}
	});

	it("loads the saved catalog on view entry without a search query", () => {
		const self = {
			savedSearchFetchStarted: false,
			persistentState: {},
			refreshSavedSessions: vi.fn(async () => true),
		};

		invoke("armSavedSearchFetch", self);

		expect(self.refreshSavedSessions).toHaveBeenCalledOnce();
		expect(self.savedSearchFetchStarted).toBe(true);
	});
	// [name, row state, daemon delete capability, cancel result, warning]
	// A subagent row is only ever stopped, never deleted, while its subtree still works.
	it.each([
		[
			"an idle row whose subtree still works",
			{ kind: "subagent", section: "idle", runningSubagentCount: 1, summary: summary({ id: "crew-parent" }) },
			true,
			true,
			undefined,
		],
		["a subagent that started running during confirmation", { section: "running" }, true, true, undefined],
		[
			"a daemon that cannot delete subagents",
			{ section: "inactive", runningSubagentCount: 0, summary: summary() },
			false,
			false,
			"The daemon cannot delete subagents; it was left unchanged",
		],
	] as const)("stops instead of deleting for %s", async (_name, row, supportsDelete, cancelled, warning) => {
		const request = vi.fn(async () => ({ success: true as const, data: { cancelled } }));
		const self = {
			requireClient: () => ({ request, supportsServerCapability: () => supportsDelete }),
			setStatusMessage: vi.fn(),
			refreshSessions: vi.fn(async () => true),
		};

		await invoke(
			"killSubagent",
			self,
			{ identity: "child-row", rootActiveSessionId: "root-active", childId: "passive-child" },
			row,
		);

		expect(request).toHaveBeenCalledWith({
			type: "cancel_rlm_child",
			activeSessionId: "root-active",
			childId: "passive-child",
		});
		expect(request).not.toHaveBeenCalledWith(expect.objectContaining({ type: "delete_rlm_subagent" }));
		if (warning) {
			expect(self.setStatusMessage).toHaveBeenCalledWith(warning, { render: false, tone: "warning" });
		}
	});

	it("re-resolves subagent state before choosing stop or delete intent", async () => {
		const child = summary({
			id: "passive-child-session",
			activeSessionId: undefined,
			sessionId: "passive-child-session",
			runtimeKind: "subagent",
			rlmChildId: "passive-child",
		});
		const request = vi.fn(async (command: { type: string }) => ({
			success: true as const,
			data: command.type === "cancel_rlm_child" ? { cancelled: false } : { deleted: true },
		}));
		const client = { request, supportsServerCapability: vi.fn(() => true) };
		const self = {
			rows: [
				{
					kind: "subagent",
					section: "running",
					summary: child,
					selectable: true,
					identity: "child-row",
					parentIdentity: "root-row",
				},
				{
					kind: "agent",
					section: "idle",
					summary: summary({ id: "root-active", activeSessionId: "root-active", sessionId: "root-session" }),
					selectable: true,
					identity: "root-row",
				},
			],
			selectedIndex: 0,
			pendingDeleteAgent: undefined,
			pendingKillSubagent: undefined,
			deleteConfirmExpiresAt: 0,
			deleteConfirmTimer: undefined,
			ui: { requestRender: vi.fn() },
			requireClient: () => client,
			setStatusMessage: vi.fn(),
			refreshSessions: vi.fn(async () => true),
			handleKillSubagentSelected(row: unknown) {
				return invoke("handleKillSubagentSelected", self, row);
			},
			findSubagentRootRow(row: unknown) {
				return invoke("findSubagentRootRow", self, row);
			},
			isDeleteConfirmationVisible() {
				return invoke("isDeleteConfirmationVisible", self);
			},
			showDeleteConfirmation() {
				return invoke("showDeleteConfirmation", self);
			},
			clearDeleteConfirmation(options: unknown) {
				return invoke("clearDeleteConfirmation", self, options);
			},
			killSubagent(pending: unknown, row: unknown) {
				return invoke("killSubagent", self, pending, row);
			},
		};

		await invoke("handleDeleteSelected", self);
		expect(request).not.toHaveBeenCalled();

		// The child finishes during confirmation. The second keypress must use the
		// current row state rather than the original running state.
		self.rows[0]!.section = "inactive";
		await invoke("handleDeleteSelected", self);
		expect(request).toHaveBeenCalledWith({
			type: "delete_rlm_subagent",
			activeSessionId: "root-active",
			childId: "passive-child",
		});
		expect(request).not.toHaveBeenCalledWith(expect.objectContaining({ type: "cancel_rlm_child" }));
		expect(self.setStatusMessage).toHaveBeenCalledWith("Subagent deleted", { render: false });
	});

	it.each(["direct", "agents view"])("PAPI-66 returns from the state to the Factory origin (%s)", async (from) => {
		const parent = summary();
		const child = summary({ id: "child-active", sessionId: "child", activeSessionId: "child-active", rlmDepth: 1 });
		const selection = { runId: "run-two", nodeId: "review" };
		const back = (source: SessionSummary): InteractiveModeRunResult => ({ type: "agents_view", source });
		const factoryHandoff = { target: child, selection };
		const runView = vi.spyOn(AgentsViewMode.prototype, "run");
		if (from === "agents view") {
			runView.mockResolvedValueOnce({ type: "open", summary: parent });
			modeMocks.interactiveRun.mockResolvedValueOnce({ ...back(parent), factoryHandoff });
		}
		runView.mockResolvedValue({ type: "exit" });
		modeMocks.interactiveRun.mockResolvedValueOnce(back(child)).mockResolvedValueOnce(back(parent));
		try {
			await runAgentsViewMode({
				socketPath: "/tmp/fake-daemon.sock",
				config: { cwd: "/tmp" } as never,
				uiServices: createUiServices(),
				initialSession: parent,
				...(from === "direct" ? { initialFactoryHandoff: factoryHandoff } : {}),
			});
			const attachmentIds = vi.mocked(DaemonAgentConnection.attach).mock.calls.map(([, id]) => id);
			expect(attachmentIds).toEqual(
				from === "direct"
					? [child.activeSessionId, parent.activeSessionId]
					: [parent.activeSessionId, child.activeSessionId, parent.activeSessionId],
			);
			const opened = modeMocks.interactiveRun.mock.calls.slice(-2).map(([options]) => options);
			expect(opened[0]?.sessionDepth).toBe(1);
			expect(opened[1]?.initialFactorySelection).toEqual(selection);
			expect(modeMocks.clientRequest).not.toHaveBeenCalledWith(
				expect.objectContaining({ type: "cancel_rlm_child" }),
			);
			expect(modeMocks.clientRequest).not.toHaveBeenCalledWith(
				expect.objectContaining({ type: "act_on_factory_run" }),
			);
		} finally {
			runView.mockRestore();
		}
	});

	it.each(["untouched", "used", "scoped", "replaced", "factory"] as const)(
		"PAPI-316 preserves exact New/Back selection across remounts (%s)",
		async (kind) => {
			const prior = summary({
				id: "prior",
				activeSessionId: "prior",
				sessionId: "prior",
				sessionFile: "/tmp/prior.jsonl",
			});
			const back = summary({ id: "back", activeSessionId: "back", sessionId: "back" });
			const draft = summary({
				id: "draft",
				activeSessionId: "draft",
				sessionId: "draft",
				sessionFile: "/tmp/draft.jsonl",
				messageCount: 0,
			});
			const child = summary({
				id: "child",
				activeSessionId: "child",
				sessionId: "child",
				sessionFile: "/tmp/child.jsonl",
				rlmDepth: 1,
			});
			const selection = { runId: "run-new", nodeId: "review" };
			let before: Pick<
				AgentsViewPersistentState,
				"selectedRowIdentity" | "selectedSessionKey" | "backSession" | "pendingExpandedAncestorSessionIds"
			>;
			let mounts = 0;
			const runView = vi.spyOn(AgentsViewMode.prototype, "run").mockImplementation(async function (
				this: AgentsViewMode,
			) {
				const state = Reflect.get(this, "persistentState") as AgentsViewPersistentState;
				if (mounts++ === 0) {
					invoke("selectSummary", this, prior);
					state.backSession = back;
					state.pendingExpandedAncestorSessionIds = ["ancestor"];
					(Reflect.get(this, "expandedSubagentParents") as Set<string>).add("file:/tmp/ancestor.jsonl");
					before = {
						selectedRowIdentity: state.selectedRowIdentity,
						selectedSessionKey: state.selectedSessionKey,
						backSession: state.backSession,
						pendingExpandedAncestorSessionIds: state.pendingExpandedAncestorSessionIds,
					};
					if (kind === "scoped") Reflect.set(this, "scopeKey", { sessionId: prior.sessionId });
					let opened: Extract<AgentsViewRunResult, { type: "open" }> | undefined;
					Reflect.set(this, "finish", (result: typeof opened) => {
						opened = result;
					});
					expect(await invoke("createNewSession", this)).toBe(true);
					if (!opened) throw new Error("New did not produce an open result");
					return opened;
				}
				const restored = kind === "untouched";
				const returned = kind === "replaced" ? { ...draft, sessionId: "replacement" } : draft;
				expect(state.selectedRowIdentity).toBe(
					restored ? before.selectedRowIdentity : agentsViewState.getAgentsViewSummaryIdentity(returned),
				);
				expect(state.selectedSessionKey?.sessionId).toBe(restored ? prior.sessionId : returned.sessionId);
				expect(state.backSession).toEqual(restored ? back : returned);
				if (restored)
					expect(state.pendingExpandedAncestorSessionIds).toEqual(before.pendingExpandedAncestorSessionIds);
				expect((Reflect.get(this, "expandedSubagentParents") as Set<string>).has("file:/tmp/ancestor.jsonl")).toBe(
					true,
				);
				invoke("applySessionList", this, [prior, returned], true);
				const rows = Reflect.get(this, "rows") as AgentsViewRow[];
				expect(rows[Reflect.get(this, "selectedIndex") as number]?.summary.sessionId).toBe(
					restored ? prior.sessionId : returned.sessionId,
				);
				return { type: "exit" };
			});
			modeMocks.clientRequest.mockResolvedValue({ success: true, data: draft });
			if (kind === "factory") {
				modeMocks.interactiveRun
					.mockResolvedValueOnce({
						type: "agents_view",
						source: draft,
						abandonedOrdinaryRoot: true,
						factoryHandoff: { target: child, selection },
					})
					.mockResolvedValueOnce({ type: "agents_view", source: child })
					.mockResolvedValueOnce({ type: "agents_view", source: draft });
			} else {
				modeMocks.interactiveRun.mockResolvedValueOnce({
					type: "agents_view",
					source: kind === "replaced" ? { ...draft, sessionId: "replacement" } : draft,
					abandonedOrdinaryRoot: kind !== "used",
				});
			}
			try {
				await runAgentsViewMode({
					socketPath: "/tmp/fake-daemon.sock",
					config: { cwd: "/tmp" } as never,
					uiServices: createUiServices(),
				});
				expect(mounts).toBe(2);
				const opened = modeMocks.interactiveRun.mock.calls.map(([options]) => options);
				expect(opened[0]?.newOrdinaryRoot).toEqual(
					kind === "scoped"
						? undefined
						: {
								sessionId: draft.sessionId,
								sessionFile: draft.sessionFile,
								activeSessionId: draft.activeSessionId,
							},
				);
				if (kind === "factory") {
					expect(vi.mocked(DaemonAgentConnection.attach).mock.calls.map(([, id]) => id)).toEqual([
						draft.activeSessionId,
						child.activeSessionId,
						draft.activeSessionId,
					]);
					expect(opened[2]?.initialFactorySelection).toEqual(selection);
				}
			} finally {
				runView.mockRestore();
				stopThemeWatcher();
			}
		},
	);

	it("uses the opened session as the crash-path back target", async () => {
		const opened = summary({ sessionName: "opened" });
		const previous = summary({ id: "previous", activeSessionId: "previous", sessionId: "previous" });
		const runView = vi
			.spyOn(AgentsViewMode.prototype, "run")
			.mockResolvedValueOnce({ type: "open", summary: opened })
			.mockImplementationOnce(function (this: AgentsViewMode) {
				const state = (this as unknown as { persistentState: AgentsViewPersistentState }).persistentState;
				expect(state.backSession).toMatchObject({ sessionId: opened.sessionId });
				return Promise.resolve({ type: "exit" });
			});
		modeMocks.interactiveRun.mockRejectedValueOnce(new Error("post-attach crash"));

		await runAgentsViewMode({
			socketPath: "/tmp/fake-daemon.sock",
			config: { cwd: "/tmp", telemetryDisabled: true } as never,
			initialSession: previous,
			uiServices: {
				settingsManager: settingsManager as never,
				modelRegistry: {} as never,
				getInitialCwd: () => "/tmp",
				getInitialSessionName: () => undefined,
				getThemes: () => [],
			},
		});

		expect(modeMocks.teardownSessionUi).toHaveBeenCalledWith({ preserveAltScreen: true });
		expect(modeMocks.dispose).toHaveBeenCalledOnce();
		expect(DaemonAgentConnection.attach).toHaveBeenCalledWith(
			expect.anything(),
			opened.activeSessionId,
			expect.objectContaining({ telemetryDisabled: true }),
		);
		runView.mockRestore();
	});

	// A frame change in either direction must invalidate the persisted scope root so the
	// next mount re-resolves it from the live catalog.
	it.each([
		["popping", "scope_back", 2, 1],
		["pushing", "open", 1, 2],
	] as const)(
		"invalidates the persisted scope root after %s a scope frame",
		async (_direction, resultType, initialFrames, expectedFrames) => {
			const parent = summary({ id: "parent", activeSessionId: "parent", sessionId: "parent" });
			const child = summary({ id: "child", activeSessionId: "child", sessionId: "child" });
			const frameOf = (session: SessionSummary) => ({
				scope: { sessionId: session.sessionId, activeSessionId: session.activeSessionId },
			});
			const stateOf = (view: AgentsViewMode) =>
				(view as unknown as { persistentState: AgentsViewPersistentState }).persistentState;
			const runView = vi
				.spyOn(AgentsViewMode.prototype, "run")
				.mockImplementationOnce(function (this: AgentsViewMode) {
					const state = stateOf(this);
					state.scopeFrames = initialFrames === 2 ? [frameOf(parent), frameOf(child)] : [frameOf(parent)];
					state.scopeRootSummary = initialFrames === 2 ? child : parent;
					return Promise.resolve(
						resultType === "scope_back"
							? {
									type: "scope_back" as const,
									selection: child,
									expandedAncestorSessionIds: [],
									hasChildren: false,
								}
							: { type: "open" as const, summary: child },
					);
				})
				.mockImplementationOnce(function (this: AgentsViewMode) {
					const state = stateOf(this);
					expect(state.scopeFrames).toHaveLength(expectedFrames);
					expect(state.scopeRootSummary).toBeUndefined();
					return Promise.resolve({ type: "exit" as const });
				});
			if (resultType === "open") {
				modeMocks.interactiveRun.mockResolvedValueOnce({
					type: "scoped_agents_view",
					source: {
						activeSessionId: child.activeSessionId,
						sessionFile: child.sessionFile,
						sessionId: child.sessionId,
						sessionName: child.sessionName,
						cwd: child.cwd,
					},
				} as never);
			}

			await runAgentsViewMode({
				socketPath: "/tmp/fake-daemon.sock",
				config: { cwd: "/tmp" } as never,
				uiServices: createUiServices(),
			});

			runView.mockRestore();
		},
	);

	it("does not discard scope while the saved-session refresh is in flight", async () => {
		let finishRefresh: ((value: { success: true; data: { sessions: unknown[] } }) => void) | undefined;
		const request = vi.fn(
			() =>
				new Promise<{ success: true; data: { sessions: unknown[] } }>((resolve) => {
					finishRefresh = resolve;
				}),
		);
		const scopeSummary = summary();
		const persistentState: AgentsViewPersistentState = {
			scopeFrames: [{ scope: { sessionId: scopeSummary.sessionId, activeSessionId: scopeSummary.activeSessionId } }],
		};
		const self: Record<string, unknown> = {
			options: { config: { cwd: "/tmp" } },
			persistentState,
			savedCatalogGeneration: 0,
			savedCatalogReady: true,
			savedCatalogRefreshPending: false,
			lastSuccessfulSavedSessions: [],
			savedSessions: [],
			requireClient: () => ({ request }),
			getSavedSessionCatalogContext: () => ({ cwd: "/tmp" }),
			reconcileCatalogs: vi.fn(),
			resolveMissingSelectionAnchor: vi.fn(),
		};

		const refresh = invoke("refreshSavedSessions", self) as Promise<boolean>;
		await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
		expect(self.savedCatalogReady).toBe(false);

		Object.assign(self, {
			lastListedSummaries: [],
			heartbeats: [],
			inactiveAgentIdentities: new Set(),
			pendingDeleteAgent: undefined,
			scopeKey: persistentState.scopeFrames?.[0]?.scope,
			expandedSubagentParents: new Set(),
			programShownParents: new Set(),
			editor: { getText: () => "" },
			getFilteredRecords: () => Reflect.get(self, "scopedRecords"),
			applyPendingAncestorExpansion: vi.fn(),
			restoreSelection: vi.fn(),
			ui: { requestRender: vi.fn() },
			setStatusMessage: vi.fn(),
			withPendingDeleteSession: (sessions: SessionSummary[]) => sessions,
		});
		self.reconcileCatalogs = () => invoke("reconcileCatalogs", self);
		invoke("reconcileCatalogs", self);
		expect(persistentState.scopeFrames).toHaveLength(1);

		const saved: AgentConnectionSavedSessionInfo = {
			path: "/tmp/scope.jsonl",
			id: "scope-session",
			cwd: "/tmp",
			created: new Date("2026-01-01T00:00:00Z"),
			modified: new Date("2026-01-01T00:00:00Z"),
			messageCount: 1,
			firstMessage: "scope",
			allMessagesText: "scope",
		};
		finishRefresh?.({
			success: true,
			data: {
				sessions: [
					{
						...saved,
						created: saved.created.toISOString(),
						modified: saved.modified.toISOString(),
					},
				],
			},
		});
		await expect(refresh).resolves.toBe(true);
		expect(persistentState.scopeFrames).toHaveLength(1);
	});

	it("carries the resolved scope root across view remounts", () => {
		const root = summary({ sessionName: "Scoped root" });
		const persistentState: AgentsViewPersistentState = {
			scopeFrames: [{ scope: { sessionId: root.sessionId, activeSessionId: root.activeSessionId } }],
		};
		const self: Record<string, unknown> = {
			persistentState,
			lastListedSummaries: [root],
			savedSessions: [],
			heartbeats: [],
			inactiveAgentIdentities: new Set(),
			pendingDeleteAgent: undefined,
			savedCatalogReady: true,
			scopeKey: persistentState.scopeFrames?.[0]?.scope,
			expandedSubagentParents: new Set(),
			programShownParents: new Set(),
			editor: { getText: () => "" },
			getFilteredRecords: () => Reflect.get(self, "scopedRecords"),
			applyPendingAncestorExpansion: vi.fn(),
			restoreSelection: vi.fn(),
			ui: { requestRender: vi.fn() },
			setStatusMessage: vi.fn(),
			withPendingDeleteSession: (sessions: SessionSummary[]) => sessions,
		};
		invoke("reconcileCatalogs", self);
		expect(persistentState.scopeRootSummary).toMatchObject({ sessionId: root.sessionId });

		const remount = new AgentsViewMode(
			{
				config: { cwd: "/tmp" } as never,
				uiServices: {
					settingsManager: settingsManager as never,
					modelRegistry: {} as never,
					getInitialCwd: () => "/tmp",
					getInitialSessionName: () => undefined,
					getThemes: () => [],
				},
			},
			persistentState,
		) as AgentsViewMode & Record<string, unknown>;
		const remountedRoot = Reflect.get(remount, "scopeRootSummary") as SessionSummary;
		expect(remountedRoot).toMatchObject({ sessionName: "Scoped root" });
		expect(resolveAgentsViewLeftResult(remountedRoot)).toMatchObject({
			type: "scope_back",
			selection: { sessionId: root.sessionId },
		});
	});

	it("restores expanded subagent lists across view remounts", () => {
		const persistentState: AgentsViewPersistentState = {};
		const view = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistentState);
		try {
			(Reflect.get(view, "expandedSubagentParents") as Set<string>).add("file:/tmp/root.jsonl");
			(Reflect.get(view, "programShownParents") as Set<string>).add("file:/tmp/root.jsonl");

			const remount = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistentState);
			expect((Reflect.get(remount, "expandedSubagentParents") as Set<string>).has("file:/tmp/root.jsonl")).toBe(
				true,
			);
			expect((Reflect.get(remount, "programShownParents") as Set<string>).has("file:/tmp/root.jsonl")).toBe(true);

			// A collapsed-back list persists that way too.
			(Reflect.get(remount, "expandedSubagentParents") as Set<string>).delete("file:/tmp/root.jsonl");
			const collapsedRemount = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistentState);
			expect(
				(Reflect.get(collapsedRemount, "expandedSubagentParents") as Set<string>).has("file:/tmp/root.jsonl"),
			).toBe(false);
		} finally {
			stopThemeWatcher();
		}
	});
});

function createUiServices(): InteractiveModeUiServices {
	return {
		settingsManager: SettingsManager.inMemory({ theme: "dark" }),
		modelRegistry: {} as ModelRegistry,
		getInitialCwd: () => process.cwd(),
		getInitialSessionName: () => undefined,
		getThemes: () => [],
	};
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("AgentsViewMode scoped roster", () => {
	it("PAPI-63 renders real roster children from two Factory runs only under their owner", () => {
		initTheme("dark");
		const root = summary();
		const other = summary({
			id: "other",
			activeSessionId: "other",
			sessionId: "other",
			sessionFile: "/tmp/other.jsonl",
		});
		const child = (id: string, name: string, parent: SessionSummary) =>
			summary({
				id,
				activeSessionId: id,
				sessionId: id,
				sessionFile: `/tmp/${id}.jsonl`,
				sessionName: name,
				parentActiveSessionId: parent.activeSessionId,
				runtimeKind: "subagent",
				rlmChildId: id,
				rosterStatus: "running",
			});
		const first = child("first-child", "draft-run_a-1", root);
		const second = child("second-child", "factory-run_b-1", root);
		const foreign = child("foreign-child", "review-run_c-1", other);
		const view = new AgentsViewMode(
			{ config: {}, uiServices: createUiServices() },
			createInitialAgentsViewPersistentState({
				initialScopeKey: { sessionId: root.sessionId, activeSessionId: root.activeSessionId },
				initialSession: root,
			}),
		);
		Object.defineProperty(Reflect.get(view, "ui").terminal, "rows", { get: () => 24 });
		try {
			invoke("applySessionList", view, [root, other, first, second, foreign], true);
			const rendered = view.render(100).map(stripAnsi).join("\n");
			expect(rendered).toContain("draft-run_a-1");
			expect(rendered).toContain("factory-run_b-1");
			expect(rendered).not.toContain("review-run_c-1");
		} finally {
			invoke("finish", view, { type: "exit" });
			stopThemeWatcher();
		}
	});
});

describe("AgentsViewMode selected child progress", () => {
	it("PAPI-57: hides a running child's note when arrow navigation selects its subagents expander", () => {
		initTheme("dark");
		const root = summary();
		const progressNote = "Scoped child progress";
		const child = summary({
			id: "child",
			activeSessionId: "child",
			sessionId: "child",
			sessionFile: "/tmp/child.jsonl",
			sessionName: "Scoped child",
			parentActiveSessionId: root.activeSessionId,
			runtimeKind: "subagent",
			rlmChildId: "child",
			rosterStatus: "running",
			progressNote,
		});
		const grandchild = summary({
			id: "grandchild",
			activeSessionId: "grandchild",
			sessionId: "grandchild",
			sessionFile: "/tmp/grandchild.jsonl",
			parentActiveSessionId: child.activeSessionId,
			runtimeKind: "subagent",
			rlmChildId: "grandchild",
			rosterStatus: "running",
		});
		const view = new AgentsViewMode(
			{ config: {}, uiServices: createUiServices() },
			createInitialAgentsViewPersistentState({
				initialScopeKey: { sessionId: root.sessionId, activeSessionId: root.activeSessionId },
				initialSession: root,
			}),
		);
		const request = vi.fn();
		Reflect.set(view, "client", { request });
		Reflect.set(view, "savedCatalogReady", true);
		Object.defineProperty(Reflect.get(view, "ui").terminal, "rows", { get: () => 24 });
		const render = () => view.render(80).map(stripAnsi).join("\n");
		try {
			invoke("applySessionList", view, [root, child, grandchild], true);
			expect(render()).toContain(progressNote);
			view.handleInput("\x1b[B");
			const expanderSelected = render();
			view.handleInput("\x1b[A");
			expect(render()).toContain(progressNote);
			expect(request).not.toHaveBeenCalled();
			expect(expanderSelected).not.toContain(progressNote);
		} finally {
			invoke("finish", view, { type: "exit" });
			stopThemeWatcher();
		}
	});

	it("PAPI-57: wraps only the selected running child's latest note without sending work", () => {
		initTheme("dark");
		const root = summary();
		const view = new AgentsViewMode(
			{ config: {}, uiServices: createUiServices() },
			createInitialAgentsViewPersistentState({
				initialScopeKey: { sessionId: root.sessionId, activeSessionId: root.activeSessionId },
				initialSession: root,
			}),
		);
		const request = vi.fn();
		Reflect.set(view, "client", { request });
		Reflect.set(view, "savedCatalogReady", true);
		let terminalRows = 24;
		Object.defineProperty(Reflect.get(view, "ui").terminal, "rows", { get: () => terminalRows });
		const child = (id: string, progressNote: string) => ({
			...summary({
				id,
				activeSessionId: id,
				sessionId: id,
				sessionFile: `/tmp/${id}.jsonl`,
				sessionName: id,
				parentActiveSessionId: root.activeSessionId,
				runtimeKind: "subagent",
				rlmChildId: id,
				rosterStatus: "running",
			}),
			progressNote,
		});
		const alpha = child("alpha", "Alpha-start checking source files with wide 字字 characters Alpha-end");
		const bravo = child("bravo", "Bravo-original");
		const apply = (children: SessionSummary[]) => invoke("applySessionList", view, [root, ...children], true);
		const render = () => view.render(36).map((line) => stripAnsi(line).trimEnd());
		try {
			apply([alpha, bravo]);
			const first = render();
			const alphaIndex = first.findIndex((line) => line.includes("alpha"));
			expect(alphaIndex).toBeGreaterThanOrEqual(0);
			expect(first[alphaIndex + 1]).toContain("Alpha-start");
			expect(first[alphaIndex + 2]).toContain("字字");
			expect(first.join("\n")).toContain("Alpha-end");
			expect(first.join("\n")).not.toContain("Bravo-original");

			view.handleInput("\x1b[B");
			const second = render();
			const bravoIndex = second.findIndex((line) => line.includes("bravo"));
			expect(bravoIndex).toBeGreaterThanOrEqual(0);
			expect(second[bravoIndex + 1]).toContain("Bravo-original");
			expect(second.join("\n")).not.toContain("Alpha-start");

			apply([alpha, { ...bravo, progressNote: "Bravo-updated" }]);
			expect(render().join("\n")).toContain("Bravo-updated");
			expect(render().join("\n")).not.toContain("Bravo-original");
			apply([alpha, { ...bravo, progressNote: " \t\n " }]);
			expect(render().join("\n")).not.toMatch(/Bravo-(original|updated)/);
			apply([alpha, { ...bravo, rosterStatus: "idle" }]);
			expect(render().join("\n")).not.toContain("Bravo-original");
			view.handleInput("\x1b[A");
			expect(render().join("\n")).toContain("Alpha-start");

			terminalRows = 16;
			apply([{ ...alpha, progressNote: `Alpha-start ${"still running ".repeat(80)}Alpha-end` }, bravo]);
			const short = render();
			const selected = short.findIndex((line) => line.includes("alpha"));
			expect(selected).toBeGreaterThanOrEqual(0);
			expect(short[selected + 1]).toContain("Alpha-start");
			expect(short.join("\n")).not.toContain("Alpha-end");

			expect(request).not.toHaveBeenCalled();
		} finally {
			invoke("finish", view, { type: "exit" });
			stopThemeWatcher();
		}
	});
});

describe("AgentsViewMode persistent catalog state", () => {
	it("applies an initial handoff scope from the first pushed roster refresh", async () => {
		const root = summary();
		const scope = { sessionId: root.sessionId, activeSessionId: root.activeSessionId };
		const persistentState = createInitialAgentsViewPersistentState({
			initialScopeKey: scope,
			initialSession: root,
		});
		persistentState.lastSuccessfulSavedSessions = [];
		const view = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistentState);
		Reflect.set(view, "rosterStore", { summaries: () => [root] });
		Reflect.set(view, "savedCatalogReady", true);

		try {
			await expect(invoke("refreshSessions", view)).resolves.toBeUndefined();
			expect(persistentState.scopeFrames).toEqual([{ scope, returnChat: root }]);
			expect(persistentState.lastSuccessfulLiveSummaries).toEqual([root]);
		} finally {
			stopThemeWatcher();
		}
	});

	it("re-arms reconnect from the heartbeat poll over a dead socket and never overwrites a sticky notice", async () => {
		const harness = (isConnected: boolean, statusMessageSticky: boolean) => {
			const client = {
				isConnected,
				request: vi.fn(async () => {
					throw new Error("heartbeats unavailable");
				}),
			};
			return {
				client,
				heartbeatCatalogGeneration: 0,
				reconnectPromise: undefined,
				daemonShutdownReceived: false,
				statusMessageSticky,
				requireClient: () => client,
				startClientReconnect: vi.fn(),
				setStatusMessage: vi.fn(),
			};
		};

		const reconnecting = harness(false, false);
		await expect(invoke("refreshHeartbeats", reconnecting)).resolves.toBe(false);
		expect(reconnecting.startClientReconnect).toHaveBeenCalledWith(reconnecting.client, expect.any(Error));
		expect(reconnecting.setStatusMessage).not.toHaveBeenCalled();

		const sticky = harness(true, true);
		await expect(invoke("refreshHeartbeats", sticky)).resolves.toBe(false);
		expect(sticky.startClientReconnect).not.toHaveBeenCalled();
		expect(sticky.setStatusMessage).not.toHaveBeenCalled();
	});

	it("keeps a live-only scope after a fresh instance's first live poll fails", async () => {
		const root = summary({
			id: "root-active",
			activeSessionId: "root-active",
			isSessionActive: true,
			runtimeKind: "top-level",
			sessionId: "root-session",
			cwd: process.cwd(),
		});
		const persistentState: AgentsViewPersistentState = {
			scopeFrames: [{ scope: { sessionId: root.sessionId, activeSessionId: root.activeSessionId } }],
			lastSuccessfulLiveSummaries: [root],
			lastSuccessfulSavedSessions: [],
		};
		const view = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistentState);
		Reflect.set(view, "client", {
			isConnected: true,
			request: vi.fn(async () => {
				throw new Error("transient list failure");
			}),
		});

		try {
			await expect(invoke("refreshSessions", view, { preserveStatusOnError: true })).resolves.toBeUndefined();
			expect(persistentState.scopeFrames).toEqual([
				{ scope: { sessionId: root.sessionId, activeSessionId: root.activeSessionId } },
			]);
		} finally {
			stopThemeWatcher();
		}
	});

	it("keeps a live-only scope through reconnect timeout and settles it on the next successful list", async () => {
		vi.useFakeTimers();
		const root = summary();
		const frame = { scope: { sessionId: root.sessionId, activeSessionId: root.activeSessionId } };
		const persistentState: AgentsViewPersistentState = {
			scopeFrames: [frame],
			lastSuccessfulLiveSummaries: [root],
			lastSuccessfulSavedSessions: [],
		};
		const view = new AgentsViewMode(
			{ config: {}, uiServices: createUiServices(), reconnectTimeoutMs: 0 },
			persistentState,
		);
		const client = { isConnected: false, reconnect: vi.fn() };
		Reflect.set(view, "client", client);
		Reflect.set(view, "savedCatalogReady", true);

		try {
			await expect(invoke("reconnectClient", view, client, new Error("disconnected"))).resolves.toBeUndefined();
			expect(persistentState.scopeFrames).toEqual([frame]);
			expect(Reflect.get(view, "lastListedSummaries")).toEqual([root]);

			Reflect.set(view, "client", { isConnected: true });
			Reflect.set(view, "rosterStore", { summaries: () => [] });
			await expect(invoke("refreshSessions", view)).resolves.toBeUndefined();
			expect(persistentState.scopeFrames).toEqual([]);
		} finally {
			vi.useRealTimers();
		}
	});

	it("applies the roster snapshot produced during reconnect heartbeat refresh", async () => {
		const beforeRefresh = summary({ id: "before", sessionId: "before" });
		const afterRefresh = summary({ id: "after", sessionId: "after" });
		let current = [beforeRefresh];
		let finishHeartbeatRefresh: (() => void) | undefined;
		const heartbeatRefresh = new Promise<void>((resolve) => {
			finishHeartbeatRefresh = resolve;
		});
		const client = { reconnect: vi.fn(async () => undefined) };
		const self = {
			options: { recoverDaemon: vi.fn(async () => undefined) },
			client,
			rosterStore: {
				attach: vi.fn(async () => true),
				summaries: vi.fn(() => current),
			},
			refreshHeartbeats: vi.fn(async () => {
				await heartbeatRefresh;
				return true;
			}),
			daemonShutdownReceived: false,
			reconnectTimedOut: true,
			setStatusMessage: vi.fn(),
			applySessionList: vi.fn(),
			armSavedSearchFetch: vi.fn(),
		};

		const reconnect = invoke("reconnectClient", self, client, new Error("disconnected")) as Promise<void>;
		await vi.waitFor(() => expect(self.refreshHeartbeats).toHaveBeenCalledOnce());
		current = [afterRefresh];
		finishHeartbeatRefresh?.();
		await reconnect;

		expect(self.applySessionList).toHaveBeenCalledWith([afterRefresh], true);
	});

	it("keeps a newly pushed scope and the existing live cache when its first poll fails", async () => {
		const root = summary();
		const other = summary({ id: "other-active", activeSessionId: "other-active", sessionId: "other-session" });
		const returnedRoot = { ...root, sessionName: "Updated root" };
		const scope = { sessionId: root.sessionId, activeSessionId: root.activeSessionId };
		let runs = 0;
		vi.spyOn(AgentsViewMode.prototype, "run").mockImplementation(async function (this: AgentsViewMode) {
			runs += 1;
			const persistentState = Reflect.get(this, "persistentState") as AgentsViewPersistentState;
			if (runs === 1) {
				persistentState.lastSuccessfulLiveSummaries = [other];
				persistentState.lastSuccessfulSavedSessions = [];
				return { type: "open", summary: root, hasChildren: false };
			}

			expect(persistentState.lastSuccessfulLiveSummaries).toEqual([other, returnedRoot]);
			Reflect.set(this, "client", {
				isConnected: true,
				request: vi.fn(async () => {
					throw new Error("transient list failure");
				}),
			});
			await expect(invoke("refreshSessions", this, { preserveStatusOnError: true })).resolves.toBeUndefined();
			expect(persistentState.scopeFrames).toEqual([{ scope, returnChat: returnedRoot }]);
			return { type: "exit" };
		});
		modeMocks.interactiveRun.mockResolvedValue({
			type: "scoped_agents_view",
			source: {
				activeSessionId: root.activeSessionId!,
				sessionId: root.sessionId,
				sessionName: returnedRoot.sessionName,
				cwd: root.cwd,
			},
		} as never);

		await runAgentsViewMode({
			config: { cwd: process.cwd() },
			socketPath: "/tmp/agents-view-test.sock",
			uiServices: createUiServices(),
		});

		expect(runs).toBe(2);
	});
});

describe("AgentsViewMode local saved paging", () => {
	function fixtures(): AgentConnectionSavedSessionInfo[] {
		return Array.from({ length: 600 }, (_, index) => ({
			...savedSession(`paged-${String(index).padStart(3, "0")}`),
			modified: new Date(1_000_000 - Math.floor(index / 3) * 1000),
			allMessagesText: index === 599 ? "oldestonlyneedle" : "ordinary session",
		})).reverse();
	}
	function rows(view: AgentsViewMode): AgentsViewRow[] {
		return Reflect.get(view, "rows") as AgentsViewRow[];
	}
	function savedIds(view: AgentsViewMode): string[] {
		return rows(view)
			.filter((row) => row.kind === "agent" && !row.record?.daemon)
			.map((row) => row.summary.sessionId);
	}
	function state(saved = fixtures()): AgentsViewPersistentState {
		return { savedSessions: saved, lastSuccessfulSavedSessions: saved, savedCatalogLoaded: true };
	}
	function goToEnd(view: AgentsViewMode): void {
		const remaining = rows(view).length - 1 - (Reflect.get(view, "selectedIndex") as number);
		for (let index = 0; index < remaining; index++) view.handleInput("\x1b[B");
	}

	it("PAPI-31: exposes newest 200 with path ties and reveals the next 200 at the navigation boundary", () => {
		const persistent = state();
		const view = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistent);
		try {
			invoke("reconcileCatalogs", view);
			const expected = Array.from({ length: 600 }, (_, index) => `paged-${String(index).padStart(3, "0")}`);
			expect(savedIds(view)).toEqual(expected.slice(0, 200));
			expect(Reflect.get(view, "unifiedRecords")).toHaveLength(600);
			expect(stripAnsi(invoke("renderHints", view, 200) as string)).toContain("400 older saved");
			goToEnd(view);
			expect(savedIds(view)).toHaveLength(200);
			view.handleInput("\x1b[B");
			expect(savedIds(view)).toEqual(expected.slice(0, 400));
			expect(rows(view)[Reflect.get(view, "selectedIndex") as number]?.summary.sessionId).toBe("paged-200");
			goToEnd(view);
			view.handleInput("\x1b[B");
			expect(savedIds(view)).toEqual(expected);
			expect(new Set(rows(view).map((row) => row.identity)).size).toBe(rows(view).length);
			expect(stripAnsi(invoke("renderHints", view, 200) as string)).not.toContain("older saved");
			const remount = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistent);
			invoke("reconcileCatalogs", remount);
			expect(savedIds(remount)).toEqual(expected);
		} finally {
			stopThemeWatcher();
		}
	});

	it("PAPI-31: searches the oldest catalog entry and preserves its anchor, live overlap and detached rows on clear/refresh", () => {
		const persistent = state();
		const overlap = summary({
			id: "overlap",
			activeSessionId: "overlap",
			sessionId: "paged-598",
			sessionFile: "/tmp/paged-598.jsonl",
		});
		const detached = summary({
			id: "detached",
			activeSessionId: "detached",
			sessionId: "detached",
			sessionFile: undefined,
		});
		persistent.lastSuccessfulLiveSummaries = [overlap, detached];
		const view = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistent);
		try {
			invoke("reconcileCatalogs", view);
			expect(savedIds(view)).toHaveLength(200);
			expect(rows(view).filter((row) => row.summary.sessionId === overlap.sessionId)).toHaveLength(1);
			expect(rows(view).some((row) => row.summary.sessionId === detached.sessionId)).toBe(true);
			invoke("setSearchQuery", view, "oldestonlyneedle");
			expect(savedIds(view)).toEqual(["paged-599"]);
			expect(persistent.selectedSessionKey?.sessionId).toBe("paged-599");
			invoke("setSearchQuery", view, "");
			expect(savedIds(view)).toHaveLength(201);
			expect(rows(view)[Reflect.get(view, "selectedIndex") as number]?.summary.sessionId).toBe("paged-599");
			Reflect.set(view, "savedSessions", [...persistent.savedSessions!].reverse());
			invoke("applySessionList", view, [detached, overlap], true);
			expect(rows(view)[Reflect.get(view, "selectedIndex") as number]?.summary.sessionId).toBe("paged-599");
			expect(savedIds(view)).toHaveLength(201);
			expect(rows(view).filter((row) => row.summary.sessionId === overlap.sessionId)).toHaveLength(1);
			expect(rows(view).some((row) => row.summary.sessionId === detached.sessionId)).toBe(true);
			const remount = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistent);
			invoke("reconcileCatalogs", remount);
			expect(rows(remount)[Reflect.get(remount, "selectedIndex") as number]?.summary.sessionId).toBe("paged-599");
			remount.handleInput("\x1b[B");
			expect(rows(remount)[Reflect.get(remount, "selectedIndex") as number]?.summary.sessionId).toBe("paged-200");
		} finally {
			stopThemeWatcher();
		}
	});

	it("PAPI-31: keeps an old ancestor for a live child and resolves an old saved scope from the full catalog", () => {
		const persistent = state();
		persistent.lastSuccessfulLiveSummaries = [
			summary({
				id: "child",
				activeSessionId: "child",
				sessionId: "child",
				sessionFile: "/tmp/child.jsonl",
				runtimeKind: "subagent",
				parentSessionPath: "/tmp/paged-599.jsonl",
				rlmDepth: 1,
			}),
		];
		const view = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistent);
		try {
			invoke("reconcileCatalogs", view);
			const parent = rows(view).find((row) => row.summary.sessionId === "paged-599" && row.kind === "agent");
			expect(parent).toMatchObject({ descendantCount: 1 });
			invoke("toggleSubagentList", view, parent);
			expect(rows(view).find((row) => row.summary.sessionId === "child")).toMatchObject({
				kind: "subagent",
				parentIdentity: parent!.identity,
			});
			persistent.scopeFrames = [{ scope: { sessionId: "paged-599" } }];
			const scoped = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistent);
			invoke("reconcileCatalogs", scoped);
			expect(persistent.scopeFrames).toHaveLength(1);
			expect(persistent.scopeRootSummary?.sessionId).toBe("paged-599");
			expect(rows(scoped).some((row) => row.summary.sessionId === "child")).toBe(true);
		} finally {
			stopThemeWatcher();
		}
	});

	it("PAPI-31: ranks unordered progressive batches and keeps searching until the catalog settles", async () => {
		vi.useFakeTimers();
		const view = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, state([]));
		Reflect.set(view, "client", {});
		const catalog = deferredSavedCatalog();
		const refresh = invoke("refreshSavedSessions", view) as Promise<boolean>;
		try {
			invoke("setSearchQuery", view, "oldestonlyneedle");
			expect(stripAnsi((invoke("renderSessionRows", view, 160, 10) as string[]).join("\n"))).toContain("Searching");
			const saved = fixtures();
			for (const session of saved.slice(1)) catalog.emit(session);
			await vi.advanceTimersByTimeAsync(75);
			expect(rows(view)).toEqual([]);
			invoke("setSearchQuery", view, "");
			expect(savedIds(view)).toEqual(
				Array.from({ length: 200 }, (_, index) => `paged-${String(index).padStart(3, "0")}`),
			);
			invoke("setSearchQuery", view, "oldestonlyneedle");
			catalog.emit(saved[0]!);
			catalog.resolve(saved);
			await expect(refresh).resolves.toBe(true);
			expect(savedIds(view)).toEqual(["paged-599"]);
		} finally {
			catalog.resolve(fixtures());
			await refresh;
			vi.useRealTimers();
			stopThemeWatcher();
		}
	});
});

describe("AgentsViewMode negotiated saved paging", () => {
	type PageCommand = Extract<DaemonCommand, { type: "list_saved_sessions_page" }>;
	function setup(
		handle: (command: PageCommand) => Promise<DaemonSavedSessionPage>,
		persistent: AgentsViewPersistentState = {},
	) {
		const request = vi.fn(async (command: PageCommand) => {
			const page = await handle(command);
			return {
				success: true,
				data: {
					...page,
					sessions: page.sessions.map((session) => ({
						...session,
						created: session.created.toISOString(),
						modified: session.modified.toISOString(),
					})),
				},
			};
		});
		const view = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistent);
		Reflect.set(view, "client", {
			supportsServerCapability: (capability: string) => capability === "saved_session_pages",
			request,
		});
		const refresh = vi.spyOn(
			view as unknown as { refreshSavedSessionPage: () => Promise<boolean> },
			"refreshSavedSessionPage",
		);
		return {
			view,
			request,
			persistent,
			settled: async () => {
				await refresh.mock.results.at(-1)!.value;
			},
		};
	}
	function rows(view: AgentsViewMode): AgentsViewRow[] {
		return Reflect.get(view, "rows") as AgentsViewRow[];
	}
	function ids(view: AgentsViewMode): string[] {
		return rows(view)
			.filter((row) => row.kind === "agent")
			.map((row) => row.summary.sessionId);
	}
	function end(view: AgentsViewMode): void {
		const remaining = rows(view).length - 1 - (Reflect.get(view, "selectedIndex") as number);
		for (let index = 0; index < remaining; index++) view.handleInput("\x1b[B");
	}

	it("PAPI-31: requests only one bounded wire page until navigation crosses its end, with stable anchors", async () => {
		const saved = Array.from({ length: 601 }, (_, index) => ({
			...savedSession(`wire-${String(index).padStart(3, "0")}`),
			modified: new Date(10000 - index),
		}));
		let fail = false;
		const h = setup(async (command) => {
			if (fail) throw new Error("page unavailable");
			const offset = command.offset ?? 0;
			return {
				sessions: saved.slice(offset, offset + 200),
				total: saved.length,
				nextOffset: offset + 200 < saved.length ? offset + 200 : undefined,
			};
		});
		try {
			await invoke("refreshSavedSessions", h.view);
			expect(ids(h.view)).toEqual(saved.slice(0, 200).map((session) => session.id));
			expect(h.request).toHaveBeenCalledTimes(1);
			expect(h.request.mock.calls[0]![0]).toMatchObject({ type: "list_saved_sessions_page", offset: 0, limit: 200 });
			end(h.view);
			expect(h.request).toHaveBeenCalledTimes(1);
			h.view.handleInput("\x1b[B");
			await h.settled();
			expect(ids(h.view)).toEqual(saved.slice(0, 400).map((session) => session.id));
			expect(rows(h.view)[Reflect.get(h.view, "selectedIndex") as number]?.summary.sessionId).toBe("wire-200");
			expect(h.request.mock.calls[1]![0]).toMatchObject({
				offset: 200,
				anchors: h.request.mock.calls[0]![0].anchors,
			});
			end(h.view);
			fail = true;
			h.view.handleInput("\x1b[B");
			await h.settled();
			expect(ids(h.view)).toHaveLength(400);
			expect(rows(h.view)[Reflect.get(h.view, "selectedIndex") as number]?.summary.sessionId).toBe("wire-399");
			h.view.handleInput("\x1b[A");
			expect(rows(h.view)[Reflect.get(h.view, "selectedIndex") as number]?.summary.sessionId).toBe("wire-398");
			h.view.handleInput("\x1b[B");
			fail = false;
			h.view.handleInput("\x1b[B");
			await h.settled();
			expect(ids(h.view)).toHaveLength(600);
			expect(h.request.mock.calls[3]![0].offset).toBe(400);
			expect(new Set(ids(h.view)).size).toBe(600);
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-31: searches the remote corpus and fences late query and refresh responses while preserving live and selected rows", async () => {
		const oldest = { ...savedSession("oldest"), allMessagesText: "remoteonlyneedle" };
		let resolveOld!: (value: { sessions: AgentConnectionSavedSessionInfo[]; total: number }) => void;
		const oldRequest = new Promise<{ sessions: AgentConnectionSavedSessionInfo[]; total: number }>((resolve) => {
			resolveOld = resolve;
		});
		const live = summary({ sessionId: "live", sessionFile: undefined });
		const overlap = summary({
			id: "overlap",
			activeSessionId: "overlap",
			sessionId: "recent",
			sessionFile: "/tmp/recent.jsonl",
		});
		const h = setup(
			async (command) => {
				if (command.query === "obsolete") return oldRequest;
				if (command.query === "remoteonlyneedle") return { sessions: [oldest], total: 1 };
				return {
					sessions: [savedSession("recent"), ...(command.anchors?.includes("oldest") ? [oldest] : [])],
					total: 2,
				};
			},
			{ lastSuccessfulLiveSummaries: [live, overlap] },
		);
		try {
			await invoke("refreshSavedSessions", h.view);
			invoke("setSearchQuery", h.view, "obsolete");
			const obsoleteRefresh = h.settled();
			invoke("setSearchQuery", h.view, "remoteonlyneedle");
			await h.settled();
			expect(ids(h.view)).toEqual(["oldest"]);
			expect(h.persistent.selectedSessionKey?.sessionId).toBe("oldest");
			invoke("setSearchQuery", h.view, "");
			await h.settled();
			resolveOld({ sessions: [savedSession("stale")], total: 1 });
			await obsoleteRefresh;
			expect(ids(h.view).sort()).toEqual(["live", "oldest", "recent"]);
			expect(rows(h.view)[Reflect.get(h.view, "selectedIndex") as number]?.summary.sessionId).toBe("oldest");
			expect(h.request.mock.calls.at(-1)![0].anchors).toContain("oldest");
			expect(ids(h.view)).not.toContain("stale");
		} finally {
			resolveOld({ sessions: [], total: 0 });
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it.each([
		{ relation: "RLM", descendantCount: 1, cost: 7, kind: "subagent" },
		{ relation: "same-depth fork", descendantCount: 0, cost: 1, kind: "agent" },
	] as const)(
		"PAPI-31: discovers an old unloaded $relation child and fetches a bounded subtree on expand",
		async ({ relation, descendantCount, cost, kind }) => {
			const parent = {
				...savedSession("newest-parent"),
				modified: new Date(10000),
				usage: { inputTokens: 0, outputTokens: 0, cost: 1 },
			};
			const child = {
				...savedSession("old-child"),
				...(relation === "RLM"
					? { parentSessionPath: parent.path, rlmDepth: 1 }
					: { rosterParentSessionPath: parent.path }),
				usage: { inputTokens: 0, outputTokens: 0, cost: 6 },
			};
			const firstPage = [parent, ...Array.from({ length: 199 }, (_, index) => savedSession(`unrelated-${index}`))];
			const rollups = { [`file:${parent.path}`]: { descendantCount, cost, hasChildren: true } };
			const h = setup(async (command) =>
				command.scopeSessionId === parent.id
					? { sessions: [parent, child], total: 2, rollups }
					: { sessions: firstPage, total: 201, nextOffset: 200, rollups },
			);
			const subtree = vi.spyOn(
				h.view as unknown as { loadSavedSessionSubtree: (sessionId: string) => Promise<void> },
				"loadSavedSessionSubtree",
			);
			const finish = vi
				.spyOn(h.view as unknown as { finish: (result: unknown) => void }, "finish")
				.mockImplementation(() => undefined);
			try {
				await invoke("refreshSavedSessions", h.view);
				const cursor = h.persistent.savedSessionPage;
				expect(rows(h.view)[0]).toMatchObject({
					summary: { sessionId: parent.id },
					descendantCount,
					recursiveCost: cost,
				});
				h.view.handleInput("\r");
				expect(finish).toHaveBeenCalledWith(
					expect.objectContaining({
						type: "open",
						summary: expect.objectContaining({ sessionId: parent.id }),
						hasChildren: true,
					}),
				);
				h.view.handleInput("\x1b[1;3C");
				await subtree.mock.results[0]!.value;
				expect(h.request).toHaveBeenCalledTimes(2);
				expect(h.request.mock.calls[1]![0]).toMatchObject({
					type: "list_saved_sessions_page",
					scopeSessionId: parent.id,
					offset: 0,
					limit: 200,
				});
				expect(h.persistent.savedSessionPage).toBe(cursor);
				expect(rows(h.view).find((row) => row.summary.sessionId === child.id)).toMatchObject({
					kind,
					...(relation === "RLM" ? { parentIdentity: `file:${parent.path}` } : {}),
				});
				expect(rows(h.view)[Reflect.get(h.view, "selectedIndex") as number]?.summary.sessionId).toBe(parent.id);
				expect(rows(h.view)[0]).toMatchObject({ descendantCount, recursiveCost: cost });
			} finally {
				finish.mockRestore();
				invoke("finish", h.view, { type: "exit" });
			}
		},
	);

	it.each([
		{ label: "live parent", parentLive: true, liveCost: 2, expected: 8 },
		{ label: "archived parent with live child", parentLive: false, liveCost: 20, expected: 26 },
	])("PAPI-31: renders additive hidden saved cost for $label", async ({ parentLive, liveCost, expected }) => {
		const usage = (cost: number) => ({ inputTokens: 0, outputTokens: 0, cost });
		const parent = { ...savedSession("cost-parent"), usage: usage(parentLive ? 1 : 0) };
		const hidden = {
			...savedSession("hidden-cost-child"),
			parentSessionPath: parent.path,
			rlmDepth: 1,
			usage: usage(6),
		};
		const snapshot = {
			...savedSession("cost-live-child"),
			parentSessionPath: parent.path,
			rlmDepth: 1,
			usage: usage(1),
		};
		const live = summary({
			id: "cost-runtime",
			activeSessionId: "cost-runtime",
			sessionId: parentLive ? parent.id : snapshot.id,
			sessionFile: parentLive ? "/tmp/./cost-parent.jsonl" : "/tmp/./cost-live-child.jsonl",
			sessionName: parentLive ? "cost-parent" : "cost-live-child",
			runtimeKind: "subagent",
			rlmChildId: "cost-child-runtime",
			...(parentLive ? {} : { parentSessionPath: parent.path, rlmDepth: 1 }),
			usage: usage(liveCost),
		});
		const saved = parentLive ? [parent, hidden] : [parent, snapshot, hidden];
		const rollups = {
			[`file:${parent.path}`]: {
				descendantCount: parentLive ? 1 : 2,
				cost: 7,
				hasChildren: true,
			},
		};
		const h = setup(
			async (command) => ({
				sessions: command.scopeSessionId ? saved : parentLive ? [parent] : [parent, snapshot],
				total: saved.length,
				rollups,
			}),
			{ lastSuccessfulLiveSummaries: [live] },
		);
		const subtree = vi.spyOn(
			h.view as unknown as { loadSavedSessionSubtree: (sessionId: string) => Promise<void> },
			"loadSavedSessionSubtree",
		);
		const renderedParent = () =>
			stripAnsi(h.view.render(200).join("\n"))
				.split("\n")
				.find((line) => line.includes("cost-parent"));
		try {
			await invoke("refreshSavedSessions", h.view);
			expect(renderedParent()).toContain(`$${expected.toFixed(2)}`);
			expect(stripAnsi(h.view.render(200).join("\n"))).not.toContain("hidden-cost-child");
			h.view.handleInput("\x1b[1;3C");
			await subtree.mock.results[0]!.value;
			expect(stripAnsi(h.view.render(200).join("\n"))).toContain("hidden-cost-child");
			expect(renderedParent()).toContain(`$${expected.toFixed(2)}`);
			expect(
				rows(h.view).filter(
					(row) => (row.kind === "agent" || row.kind === "subagent") && row.summary.sessionId === live.sessionId,
				),
			).toHaveLength(1);
			invoke("applySessionList", h.view, [{ ...live, usage: usage(liveCost + 3) }], true);
			expect(renderedParent()).toContain(`$${(expected + 3).toFixed(2)}`);
			expect(h.request).toHaveBeenCalledTimes(2);
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-76: combines paged hidden and retained spend once through expansion and live usage", async () => {
		const usage = (cost: number) => ({ inputTokens: 0, outputTokens: 0, cost });
		const parent = {
			...savedSession("retained-page-parent"),
			rlmDepth: 0,
			modified: new Date(3000),
			usage: usage(0.1),
			retainedDeletedChildCost: 0.2,
		};
		const child = {
			...savedSession("retained-page-child"),
			parentSessionPath: parent.path,
			rlmDepth: 1,
			modified: new Date(2000),
			usage: usage(0.3),
			retainedDeletedChildCost: 0.4,
		};
		const hidden = {
			...savedSession("unloaded-page-child"),
			parentSessionPath: parent.path,
			rlmDepth: 1,
			modified: new Date(1000),
			usage: usage(0.6),
		};
		const saved = [parent, child, hidden];
		const liveParent = summary({
			id: "retained-page-parent-runtime",
			activeSessionId: "retained-page-parent-runtime",
			sessionId: parent.id,
			sessionFile: parent.path,
			sessionName: parent.id,
			rlmDepth: 0,
			usage: usage(0.5),
		});
		const liveChild = summary({
			id: "retained-page-child-runtime",
			activeSessionId: "retained-page-child-runtime",
			sessionId: child.id,
			sessionFile: child.path,
			sessionName: child.id,
			parentSessionPath: parent.path,
			runtimeKind: "subagent",
			rlmChildId: "retained-page-child-runtime",
			rlmDepth: 1,
			usage: usage(0.8),
		});
		const h = setup(async (command) => {
			const page = savedSessionPage(saved, { ...command, limit: command.scopeSessionId ? 200 : 2 });
			return { ...page, sessions: page.sessions.map(deserializeSavedSessionInfo) };
		});
		Reflect.set(h.view, "client", {
			supportsServerCapability: (capability: string) =>
				capability === "saved_session_pages" || capability === "saved_deleted_child_cost",
			request: h.request,
		});
		const subtree = vi.spyOn(
			h.view as unknown as { loadSavedSessionSubtree: (sessionId: string) => Promise<void> },
			"loadSavedSessionSubtree",
		);
		const totals: Array<{ live: SessionSummary[]; cost: string }> = [
			{ live: [], cost: "$1.60" },
			{ live: [liveParent], cost: "$2.00" },
			{ live: [liveChild], cost: "$2.10" },
			{ live: [liveParent, liveChild], cost: "$2.50" },
		];
		const checkTotals = () => {
			for (const { live, cost } of totals) {
				invoke("applySessionList", h.view, live, true);
				const parentLine = stripAnsi(h.view.render(200).join("\n"))
					.split("\n")
					.find((line) => line.includes(parent.id));
				expect(parentLine).toContain(cost);
			}
		};
		try {
			await invoke("refreshSavedSessions", h.view);
			checkTotals();
			expect(stripAnsi(h.view.render(200).join("\n"))).not.toContain(hidden.id);
			h.view.handleInput("\x1b[1;3C");
			await subtree.mock.results[0]!.value;
			expect(stripAnsi(h.view.render(200).join("\n"))).toContain(hidden.id);
			checkTotals();
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-31: refetches the resolved global view once when an exhausted scope has truly vanished", async () => {
		const vanished = savedSession("vanished-scope");
		const other = savedSession("usable-saved-row");
		const frames = [{ scope: { sessionId: vanished.id } }];
		let resolveLate!: (page: DaemonSavedSessionPage) => void;
		const late = new Promise<DaemonSavedSessionPage>((resolve) => {
			resolveLate = resolve;
		});
		let calls = 0;
		const h = setup(
			async (command) => {
				if (++calls === 1) return late;
				if (command.scopeSessionId === vanished.id) {
					return command.offset === 200
						? { sessions: [], total: 200 }
						: { sessions: [savedSession("unrelated-context")], total: 201, nextOffset: 200 };
				}
				return { sessions: [other], total: 1 };
			},
			{ scopeFrames: frames, query: "usable" },
		);
		const obsolete = invoke("refreshSavedSessions", h.view) as Promise<boolean>;
		try {
			await invoke("refreshSavedSessions", h.view);
			expect(h.persistent.scopeFrames).toEqual(frames);
			expect(stripAnsi(h.view.render(200).join("\n"))).not.toContain("usable-saved-row");
			h.view.handleInput("\x1b[B");
			await h.settled();
			expect(h.request).toHaveBeenCalledTimes(4);
			expect(h.request.mock.calls[3]![0]).toMatchObject({ offset: 0, query: "usable" });
			expect(h.request.mock.calls[3]![0].scopeSessionId).toBeUndefined();
			await h.settled();
			resolveLate({ sessions: [vanished, savedSession("late-obsolete-row")], total: 2 });
			await expect(obsolete).resolves.toBe(false);
			const rendered = stripAnsi(h.view.render(200).join("\n"));
			expect(rendered).toContain("usable-saved-row");
			expect(rendered).not.toContain("late-obsolete-row");
			expect(h.persistent.scopeFrames).toHaveLength(0);
			h.view.handleInput("\x1b[B");
			h.view.handleInput("\x1b[A");
			expect(rows(h.view)[Reflect.get(h.view, "selectedIndex") as number]?.summary.sessionId).toBe(other.id);
			expect(h.request).toHaveBeenCalledTimes(4);
		} finally {
			resolveLate({ sessions: [], total: 0 });
			await obsolete;
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it.each([
		{ destination: "global", destinationCount: 205, hasParent: false },
		{ destination: "saved-only parent", destinationCount: 205, hasParent: true },
		{ destination: "saved-only parent", destinationCount: 1, hasParent: true },
	])(
		"PAPI-31: paginated fallback destination recovers $destination ($destinationCount rows) and continues keyboard paging",
		async ({ destinationCount, hasParent }) => {
			setKeybindings(new KeybindingsManager());
			const dir = await mkdtemp(join(tmpdir(), "agents-saved-parent-"));
			const paths = Object.fromEntries(
				[
					"saved-parent-A",
					"vanishing-B",
					"usable-B-child",
					...Array.from(
						{ length: destinationCount },
						(_, index) => `usable-destination-${String(index).padStart(3, "0")}`,
					),
				].map((id) => [id, join(dir, `${id}.jsonl`)]),
			);
			const writeSession = async (id: string, parent?: string) => {
				const timestamp = id === "vanishing-B" ? "2026-01-02T00:00:00.000Z" : "2026-01-01T00:00:00.000Z";
				await writeFile(
					paths[id]!,
					`${[
						{
							type: "session",
							version: 3,
							id,
							timestamp,
							cwd: dir,
							...(parent ? { rosterParentSession: paths[parent] } : {}),
						},
						{ type: "session_info", id: `${id}-name`, parentId: null, timestamp, name: id },
						{
							type: "message",
							id: `${id}-message`,
							parentId: `${id}-name`,
							timestamp,
							message: { role: "user", content: [{ type: "text", text: id }], timestamp: 0 },
						},
					]
						.map((entry) => JSON.stringify(entry))
						.join("\n")}\n`,
				);
			};
			const b = summary({
				id: "B-active",
				activeSessionId: "B-active",
				sessionId: "vanishing-B",
				sessionFile: paths["vanishing-B"],
				sessionName: "vanishing-B",
				cwd: dir,
			});
			const request = vi.fn(async (command: PageCommand) => ({
				success: true,
				data: savedSessionPage(await SessionManager.list(dir, dir), command),
			}));
			let mounts = 0;
			const views: AgentsViewMode[] = [];
			try {
				if (hasParent) await writeSession("saved-parent-A");
				await writeSession("vanishing-B", hasParent ? "saved-parent-A" : undefined);
				await Promise.all(
					Object.keys(paths)
						.filter((id) => id.startsWith("usable-destination-"))
						.map((id) => writeSession(id, hasParent ? "saved-parent-A" : undefined)),
				);
				await writeSession("usable-B-child", "vanishing-B");
				modeMocks.clientRequest.mockResolvedValue({ success: true, data: b });
				modeMocks.interactiveRun.mockResolvedValue({ type: "scoped_agents_view", source: b } as never);
				vi.spyOn(AgentsViewMode.prototype, "run").mockImplementation(async function (this: AgentsViewMode) {
					views.push(this);
					mounts += 1;
					Reflect.set(this, "client", { supportsServerCapability: () => true, request });
					const refresh = vi.spyOn(
						this as unknown as { refreshSavedSessionPage: () => Promise<boolean> },
						"refreshSavedSessionPage",
					);
					await invoke("refreshSavedSessions", this);
					invoke("applySessionList", this, [], true);
					const persistent = Reflect.get(this, "persistentState") as AgentsViewPersistentState;
					if (mounts === 1) {
						if (hasParent) expect(stripAnsi(this.render(200).join("\n"))).toContain("saved-parent-A › subagents");
						const index = rows(this).findIndex((row) => row.summary.sessionId === b.sessionId);
						expect(index).toBeGreaterThanOrEqual(0);
						for (let i = 0; i < index; i++) this.handleInput("\x1b[B");
						const opened = new Promise<Awaited<ReturnType<AgentsViewMode["run"]>>>((resolve) =>
							Reflect.set(this, "resolveRun", resolve),
						);
						this.handleInput("\r");
						return opened;
					}
					expect(mounts).toBe(2);
					expect(persistent.scopeFrames?.map((frame) => frame.scope.sessionId)).toEqual(
						hasParent ? ["saved-parent-A", "vanishing-B"] : ["vanishing-B"],
					);
					this.handleInput("usable");
					await refresh.mock.results.at(-1)!.value;
					expect(stripAnsi(this.render(200).join("\n"))).toContain("vanishing-B › subagents");
					expect(stripAnsi(this.render(200).join("\n"))).toContain("usable-B-child");
					await rm(paths["vanishing-B"]!);
					await rm(paths["usable-B-child"]!);
					await invoke("refreshSavedSessions", this);
					await refresh.mock.results.at(-1)!.value;
					const rendered = stripAnsi(this.render(200).join("\n"));
					if (hasParent) expect(rendered).toContain("saved-parent-A › subagents");
					expect(rendered).toContain("usable-destination-000");
					expect(rendered).not.toContain("vanishing-B › subagents");
					expect(rendered).not.toContain("usable-B-child");
					const destinationScope = hasParent ? "saved-parent-A" : undefined;
					const firstDestinationRequest = request.mock.calls.at(-1)![0];
					expect(firstDestinationRequest).toMatchObject({ offset: 0, limit: 200, query: "usable" });
					expect(firstDestinationRequest.scopeSessionId).toBe(destinationScope);
					expect(persistent.savedSessionPage?.nextOffset).toBe(destinationCount > 200 ? 200 : undefined);
					expect(persistent.scopeFrames?.map((frame) => frame.scope.sessionId)).toEqual(
						hasParent ? ["saved-parent-A"] : [],
					);
					expect(persistent.query).toBe("usable");
					const firstIds = ids(this);
					expect(firstIds.filter((id) => id.startsWith("usable-destination-"))).toHaveLength(
						Math.min(destinationCount, hasParent ? 199 : 200),
					);
					expect(new Set(firstIds).size).toBe(firstIds.length);
					const callsBeforeNavigation = request.mock.calls.length;
					end(this);
					expect(request).toHaveBeenCalledTimes(callsBeforeNavigation);
					if (destinationCount > 200) {
						this.handleInput("\x1b[B");
						await refresh.mock.results.at(-1)!.value;
						expect(request).toHaveBeenCalledTimes(callsBeforeNavigation + 1);
						expect(request.mock.calls.at(-1)![0]).toMatchObject({ offset: 200, query: "usable" });
						expect(request.mock.calls.at(-1)![0].scopeSessionId).toBe(destinationScope);
						expect(persistent.query).toBe("usable");
					} else {
						this.handleInput("\x1b[B");
						expect(request).toHaveBeenCalledTimes(callsBeforeNavigation);
					}
					expect(persistent.query).toBe("usable");
					expect(
						ids(this)
							.filter((id) => id.startsWith("usable-destination-"))
							.sort(),
					).toEqual(
						Object.keys(paths)
							.filter((id) => id.startsWith("usable-destination-"))
							.sort(),
					);
					expect(new Set(ids(this)).size).toBe(ids(this).length);
					expect(ids(this)).not.toContain("vanishing-B");
					expect(ids(this)).not.toContain("usable-B-child");
					const callsBeforeTerminalNavigation = request.mock.calls.length;
					end(this);
					expect(request).toHaveBeenCalledTimes(callsBeforeTerminalNavigation);
					expect(stripAnsi(this.render(200).join("\n"))).toContain(
						`usable-destination-${String(destinationCount - 1).padStart(3, "0")}`,
					);
					return { type: "exit" };
				});
				await runAgentsViewMode({
					config: { cwd: dir, sessionDir: dir },
					socketPath: join(dir, "daemon.sock"),
					initialScopeKey: hasParent ? { sessionId: "saved-parent-A" } : undefined,
					uiServices: createUiServices(),
				});
				expect(mounts).toBe(2);
			} finally {
				for (const view of views) invoke("finish", view, { type: "exit" });
				await rm(dir, { recursive: true, force: true });
				stopThemeWatcher();
			}
		},
	);
	it("PAPI-31: uses canonical-file rollup aliases for live subagent child discovery without overriding live cost", async () => {
		const saved = { ...savedSession("live-parent"), usage: { inputTokens: 0, outputTokens: 0, cost: 0 } };
		const live = summary({
			sessionId: saved.id,
			sessionFile: saved.path,
			runtimeKind: "subagent",
			rlmChildId: "parent-child",
			usage: { inputTokens: 0, outputTokens: 0, cost: 20 },
		});
		const child = {
			...savedSession("old-live-child"),
			parentSessionPath: saved.path,
			rlmDepth: 1,
			usage: { inputTokens: 0, outputTokens: 0, cost: 7 },
		};
		const h = setup(
			async (command) => ({
				sessions: command.scopeSessionId ? [saved, child] : [saved],
				total: 2,
				rollups: { [`file:${saved.path}`]: { descendantCount: 1, cost: 7, hasChildren: true } },
			}),
			{ lastSuccessfulLiveSummaries: [live] },
		);
		const subtree = vi.spyOn(
			h.view as unknown as { loadSavedSessionSubtree: (sessionId: string) => Promise<void> },
			"loadSavedSessionSubtree",
		);
		const finish = vi
			.spyOn(h.view as unknown as { finish: (result: unknown) => void }, "finish")
			.mockImplementation(() => undefined);
		try {
			await invoke("refreshSavedSessions", h.view);
			expect(rows(h.view)[0]?.record?.identity).toMatch(/^agent:/);
			expect(rows(h.view)[0]?.recursiveCost).toBe(27);
			h.view.handleInput("\r");
			expect(finish).toHaveBeenCalledWith(expect.objectContaining({ hasChildren: true }));
			h.view.handleInput("\x1b[1;3C");
			await subtree.mock.results[0]!.value;
			expect(rows(h.view).some((row) => row.summary.sessionId === child.id)).toBe(true);
			expect(h.request.mock.calls[1]![0].scopeSessionId).toBe(saved.id);
		} finally {
			finish.mockRestore();
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-31: expands partially loaded same-depth forks with one bounded subtree request", async () => {
		const parent = { ...savedSession("fork-parent"), modified: new Date(10000) };
		const loaded = { ...savedSession("loaded-fork"), rosterParentSessionPath: parent.path };
		const unloaded = { ...savedSession("old-fork"), rosterParentSessionPath: parent.path };
		const rollups = { [`file:${parent.path}`]: { descendantCount: 0, cost: 1, hasChildren: true } };
		const h = setup(async (command) => ({
			sessions: command.scopeSessionId ? [parent, loaded, unloaded] : [parent, loaded],
			total: 3,
			rollups,
		}));
		const subtree = vi.spyOn(
			h.view as unknown as { loadSavedSessionSubtree: (sessionId: string) => Promise<void> },
			"loadSavedSessionSubtree",
		);
		try {
			await invoke("refreshSavedSessions", h.view);
			expect(rows(h.view)[0]).toMatchObject({ descendantCount: 0 });
			h.view.handleInput("\x1b[1;3C");
			await subtree.mock.results[0]!.value;
			expect(h.request).toHaveBeenCalledTimes(2);
			expect(rows(h.view).some((row) => row.summary.sessionId === unloaded.id)).toBe(true);
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-31: adds hidden saved-only cost to an inactive parent with a live-only child", async () => {
		const parent = { ...savedSession("inactive-parent"), usage: { inputTokens: 0, outputTokens: 0, cost: 0 } };
		const live = summary({
			sessionId: "live-child",
			sessionFile: "/tmp/live-child.jsonl",
			parentSessionPath: parent.path,
			runtimeKind: "subagent",
			rlmDepth: 1,
			usage: { inputTokens: 0, outputTokens: 0, cost: 20 },
		});
		const h = setup(
			async () => ({
				sessions: [parent],
				total: 1,
				rollups: { [`file:${parent.path}`]: { descendantCount: 1, cost: 7, hasChildren: true } },
			}),
			{ lastSuccessfulLiveSummaries: [live] },
		);
		try {
			await invoke("refreshSavedSessions", h.view);
			expect(rows(h.view)[0]).toMatchObject({ summary: { sessionId: parent.id }, recursiveCost: 27 });
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-31: fences a late subtree and resets its rollups after a new query page", async () => {
		const parent = savedSession("parent");
		const child = { ...savedSession("child"), parentSessionPath: parent.path, rlmDepth: 1 };
		const fresh = savedSession("fresh-query");
		let resolve!: (page: DaemonSavedSessionPage) => void;
		const pending = new Promise<DaemonSavedSessionPage>((res) => {
			resolve = res;
		});
		const h = setup(async (command) =>
			command.scopeSessionId
				? pending
				: command.query === "fresh-query"
					? {
							sessions: [fresh],
							total: 1,
							rollups: { [`file:${fresh.path}`]: { descendantCount: 0, cost: 2, hasChildren: false } },
						}
					: {
							sessions: [parent],
							total: 2,
							nextOffset: 1,
							rollups: { [`file:${parent.path}`]: { descendantCount: 1, cost: 7, hasChildren: true } },
						},
		);
		const subtree = vi.spyOn(
			h.view as unknown as { loadSavedSessionSubtree: (sessionId: string) => Promise<void> },
			"loadSavedSessionSubtree",
		);
		try {
			await invoke("refreshSavedSessions", h.view);
			h.view.handleInput("\x1b[1;3C");
			const old = subtree.mock.results[0]!.value;
			invoke("setSearchQuery", h.view, "fresh-query");
			await h.settled();
			resolve({
				sessions: [parent, child],
				total: 2,
				rollups: { [`file:${parent.path}`]: { descendantCount: 1, cost: 999, hasChildren: true } },
			});
			await old;
			expect(ids(h.view)).toEqual([fresh.id]);
			expect(h.persistent.savedSessionRollups).toEqual({
				[`file:${fresh.path}`]: { descendantCount: 0, cost: 2, hasChildren: false },
			});
		} finally {
			resolve({ sessions: [], total: 0 });
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-31: fetches the legacy catalog when a paged cache meets an unsupported daemon", async () => {
		const cached = savedSession("cached");
		const request = vi.fn(async () => ({
			success: true,
			data: {
				sessions: [cached, savedSession("legacy-only")].map((session) => ({
					...session,
					created: session.created.toISOString(),
					modified: session.modified.toISOString(),
				})),
			},
		}));
		const persistent: AgentsViewPersistentState = {
			savedSessions: [cached],
			savedCatalogLoaded: true,
			savedSessionPage: { query: "", total: 2, nextOffset: 1, anchors: [] },
		};
		const view = new AgentsViewMode({ config: {}, uiServices: createUiServices() }, persistent);
		Reflect.set(view, "client", { supportsServerCapability: () => false, request });
		const refresh = vi.spyOn(
			view as unknown as { refreshSavedSessions: () => Promise<boolean> },
			"refreshSavedSessions",
		);
		try {
			invoke("armSavedSearchFetch", view);
			await refresh.mock.results[0]!.value;
			expect(request).toHaveBeenCalledWith(
				expect.objectContaining({ type: "list_saved_sessions" }),
				30000,
				expect.anything(),
			);
			expect(persistent.savedSessionPage).toBeUndefined();
			expect(ids(view).sort()).toEqual(["cached", "legacy-only"]);
		} finally {
			invoke("finish", view, { type: "exit" });
		}
	});

	it.each(["success", "failure"] as const)("PAPI-31: fences a superseded page refresh's late %s", async (outcome) => {
		let resolve!: (page: { sessions: AgentConnectionSavedSessionInfo[]; total: number }) => void;
		let reject!: (error: Error) => void;
		const pending = new Promise<{ sessions: AgentConnectionSavedSessionInfo[]; total: number }>((res, rej) => {
			resolve = res;
			reject = rej;
		});
		let calls = 0;
		const h = setup(async () => (++calls === 1 ? pending : { sessions: [savedSession("fresh")], total: 1 }));
		const oldRefresh = invoke("refreshSavedSessions", h.view) as Promise<boolean>;
		try {
			await invoke("refreshSavedSessions", h.view);
			if (outcome === "success") resolve({ sessions: [savedSession("stale")], total: 1 });
			else reject(new Error("stale failure"));
			await expect(oldRefresh).resolves.toBe(false);
			expect(ids(h.view)).toEqual(["fresh"]);
			expect(Reflect.get(h.view, "savedCatalogRefreshPending")).toBe(false);
			expect(Reflect.get(h.view, "statusMessage")).toBeUndefined();
		} finally {
			resolve({ sessions: [], total: 0 });
			await oldRefresh;
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-31: defers missing-scope fallback while bounded context pages remain", async () => {
		const root = savedSession("old-root");
		const h = setup(
			async (command) =>
				command.offset === 200
					? { sessions: [root], total: 201 }
					: {
							sessions: Array.from({ length: 200 }, (_, index) => savedSession(`context-${index}`)),
							total: 201,
							nextOffset: 200,
						},
			{ scopeFrames: [{ scope: { sessionId: root.id } }] },
		);
		try {
			await invoke("refreshSavedSessions", h.view);
			expect(h.persistent.scopeFrames).toHaveLength(1);
			expect(ids(h.view)).toEqual([]);
			h.view.handleInput("\x1b[B");
			await h.settled();
			expect(h.persistent.scopeRootSummary?.sessionId).toBe(root.id);
			expect(h.persistent.scopeFrames).toHaveLength(1);
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-31: requests scoped pages with old roots, live-child ancestry and heartbeat anchors", async () => {
		const root = savedSession("old-root");
		const child = summary({
			sessionId: "live-child",
			runtimeKind: "subagent",
			parentSessionPath: root.path,
			rlmDepth: 1,
		});
		const h = setup(async () => ({ sessions: [root], total: 1 }), {
			scopeFrames: [{ scope: { sessionId: root.id } }],
			lastSuccessfulLiveSummaries: [child],
			heartbeats: [
				{
					job: {
						id: "armed-job",
						status: "active",
						activeSessionId: "heartbeat-runtime",
						sessionId: "heartbeat-session",
						sessionFile: "/tmp/heartbeat-session.jsonl",
						cwd: "/tmp",
						prompt: "work",
						schedule: { kind: "interval", expression: "1m", intervalMs: 60000 },
						createdAt: new Date(0).toISOString(),
						updatedAt: new Date(0).toISOString(),
						runCount: 0,
					},
				},
			],
		});
		try {
			await invoke("refreshSavedSessions", h.view);
			expect(h.request.mock.calls[0]![0]).toMatchObject({
				scopeSessionId: root.id,
				anchors: expect.arrayContaining([root.id, child.sessionId, root.path, "heartbeat-session"]),
			});
			expect(h.persistent.scopeFrames).toHaveLength(1);
			expect(h.persistent.scopeRootSummary?.sessionId).toBe(root.id);
			expect(ids(h.view)).toEqual([child.sessionId]);
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});
});

describe("AgentsViewMode catalog performance", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it("coalesces bursts without copying snapshots per item and flushes during a continuous stream", async () => {
		const previous = [savedSession("previous")];
		const self = catalogHarness(previous);
		const catalog = deferredSavedCatalog();
		const refresh = invoke("refreshSavedSessions", self) as Promise<boolean>;
		const first = savedSession("first");
		const updatedFirst = { ...first, path: "/tmp/./first.jsonl", name: "updated first" };
		const second = savedSession("second");
		const third = savedSession("third");
		catalog.emit(first);
		const firstTimer = self.savedCatalogReconcileTimer;
		await vi.advanceTimersByTimeAsync(25);
		catalog.emit(updatedFirst);
		catalog.emit(second);
		await vi.advanceTimersByTimeAsync(25);
		catalog.emit(third);
		await vi.advanceTimersByTimeAsync(24);

		expect(self.savedSessions).toBe(previous);
		expect(self.persistentState.savedSessions).toBe(previous);
		expect(self.savedCatalogReconcileTimer).toBe(firstTimer);
		expect(self.reconcileCatalogs).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(1);

		await vi.advanceTimersByTimeAsync(1);
		expect(self.reconcileCatalogs).toHaveBeenCalledOnce();
		expect(self.savedSessions).toEqual([previous[0], updatedFirst, second, third]);
		expect(self.persistentState.savedSessions).toBe(self.savedSessions);
		expect(self.rows.map((row) => row.summary.sessionId).sort()).toEqual(["first", "previous", "second", "third"]);
		expect(self.rows.find((row) => row.summary.sessionId === "first")?.title).toBe("updated first");
		expect(self.savedCatalogReady).toBe(false);
		expect(self.savedCatalogRefreshPending).toBe(true);
		expect(self.lastSuccessfulSavedSessions).toBe(previous);
		expect(self.persistentState.lastSuccessfulSavedSessions).toBe(previous);
		expect(self.savedCatalogReconcileTimer).toBeUndefined();

		const firstSnapshot = self.savedSessions;
		const fourth = savedSession("fourth");
		const fifth = savedSession("fifth");
		catalog.emit(fourth);
		await vi.advanceTimersByTimeAsync(50);
		catalog.emit(fifth);
		await vi.advanceTimersByTimeAsync(24);
		expect(self.savedSessions).toBe(firstSnapshot);
		expect(self.persistentState.savedSessions).toBe(firstSnapshot);
		expect(self.reconcileCatalogs).toHaveBeenCalledOnce();
		await vi.advanceTimersByTimeAsync(1);
		expect(self.reconcileCatalogs).toHaveBeenCalledTimes(2);
		expect(self.savedSessions).toEqual([...firstSnapshot, fourth, fifth]);
		expect(self.rows).toHaveLength(6);
		expect(self.savedCatalogRefreshPending).toBe(true);

		catalog.resolve([updatedFirst, second, third, fourth, fifth]);
		await expect(refresh).resolves.toBe(true);
	});

	it("publishes the final canonical catalog immediately and cancels its pending batch", async () => {
		const self = catalogHarness([savedSession("previous")]);
		const catalog = deferredSavedCatalog();
		const refresh = invoke("refreshSavedSessions", self) as Promise<boolean>;
		catalog.emit(savedSession("partial"));
		const final = [savedSession("canonical")];
		catalog.resolve(final);
		await expect(refresh).resolves.toBe(true);

		expect(self.savedSessions).toBe(final);
		expect(self.lastSuccessfulSavedSessions).toBe(final);
		expect(self.persistentState.savedSessions).toBe(final);
		expect(self.persistentState.lastSuccessfulSavedSessions).toBe(final);
		expect(self.persistentState.savedCatalogLoaded).toBe(true);
		expect(self.savedCatalogReady).toBe(true);
		expect(self.savedCatalogRefreshPending).toBe(false);
		expect(self.rows.map((row) => row.summary.sessionId)).toEqual(["canonical"]);
		expect(self.resolveMissingSelectionAnchor).toHaveBeenCalledOnce();
		expect(self.savedCatalogReconcileTimer).toBeUndefined();
		expect(vi.getTimerCount()).toBe(0);
		await vi.advanceTimersByTimeAsync(150);
		expect(self.savedSessions).toBe(final);
		expect(self.reconcileCatalogs).toHaveBeenCalledOnce();
	});

	it.each([false, true])("restores the last successful catalog after failure (batch flushed: %s)", async (flushed) => {
		const previous = [savedSession("previous")];
		const self = catalogHarness(previous);
		const catalog = deferredSavedCatalog();
		const refresh = invoke("refreshSavedSessions", self) as Promise<boolean>;
		catalog.emit(savedSession("partial"));
		if (flushed) {
			await vi.advanceTimersByTimeAsync(75);
			expect(self.rows.map((row) => row.summary.sessionId).sort()).toEqual(["partial", "previous"]);
			catalog.emit(savedSession("pending"));
		}
		catalog.reject(new Error("scan failed"));
		await expect(refresh).resolves.toBe(false);

		expect(self.savedSessions).toBe(previous);
		expect(self.persistentState.savedSessions).toBe(previous);
		expect(self.lastSuccessfulSavedSessions).toBe(previous);
		expect(self.persistentState.lastSuccessfulSavedSessions).toBe(previous);
		expect(self.rows.map((row) => row.summary.sessionId)).toEqual(["previous"]);
		expect(self.savedCatalogReady).toBe(true);
		expect(self.savedCatalogRefreshPending).toBe(false);
		expect(self.setStatusMessage).toHaveBeenCalledWith("Failed to load saved sessions: scan failed");
		expect(self.savedCatalogReconcileTimer).toBeUndefined();
		expect(vi.getTimerCount()).toBe(0);
		await vi.advanceTimersByTimeAsync(150);
		expect(self.savedSessions).toBe(previous);
		expect(self.reconcileCatalogs).toHaveBeenCalledTimes(flushed ? 2 : 1);
	});

	it.each(["success", "failure"])("fences a superseded scan's timer, callback, and terminal %s", async (outcome) => {
		const previous = [savedSession("previous")];
		const self = catalogHarness(previous);
		const older = deferredSavedCatalog();
		const newer = deferredSavedCatalog();
		const oldRefresh = invoke("refreshSavedSessions", self) as Promise<boolean>;
		older.emit(savedSession("old-partial"));
		await vi.advanceTimersByTimeAsync(25);
		const newRefresh = invoke("refreshSavedSessions", self) as Promise<boolean>;
		expect(self.savedCatalogGeneration).toBe(2);
		expect(self.persistentState.savedCatalogGeneration).toBe(2);
		expect(self.savedCatalogReconcileTimer).toBeUndefined();
		expect(vi.getTimerCount()).toBe(0);
		older.emit(savedSession("old-late"));
		expect(vi.getTimerCount()).toBe(0);
		const replacement = savedSession("new-partial");
		newer.emit(replacement);
		const newTimer = self.savedCatalogReconcileTimer;
		if (outcome === "success") older.resolve([savedSession("old-final")]);
		else older.reject(new Error("old scan failed"));
		await expect(oldRefresh).resolves.toBe(false);
		expect(self.savedCatalogReconcileTimer).toBe(newTimer);
		expect(self.savedCatalogRefreshPending).toBe(true);
		expect(self.savedCatalogReady).toBe(false);
		expect(self.resolveMissingSelectionAnchor).not.toHaveBeenCalled();
		expect(self.setStatusMessage).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync(50);
		expect(self.savedSessions).toBe(previous);
		expect(self.reconcileCatalogs).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(25);
		expect(self.savedSessions).toEqual([...previous, replacement]);
		expect(self.rows.map((row) => row.summary.sessionId).sort()).toEqual(["new-partial", "previous"]);
		expect(self.reconcileCatalogs).toHaveBeenCalledOnce();
		const final = [savedSession("new-final")];
		newer.resolve(final);
		await expect(newRefresh).resolves.toBe(true);
		await vi.advanceTimersByTimeAsync(150);
		expect(self.savedSessions).toBe(final);
		expect(self.persistentState.savedSessions).toBe(final);
		expect(self.reconcileCatalogs).toHaveBeenCalledTimes(2);
	});

	it.each(["success", "failure"])("finish cancels pending batches and ignores late catalog %s", async (outcome) => {
		const previous = [savedSession("previous")];
		const self = catalogHarness(previous);
		const catalog = deferredSavedCatalog();
		const refresh = invoke("refreshSavedSessions", self) as Promise<boolean>;
		catalog.emit(savedSession("partial"));
		expect(vi.getTimerCount()).toBe(1);
		invoke("finish", self, { type: "exit" });
		expect(self.stopped).toBe(true);
		expect(self.savedCatalogReconcileTimer).toBeUndefined();
		expect(vi.getTimerCount()).toBe(0);
		catalog.emit(savedSession("late"));
		if (outcome === "success") catalog.resolve([savedSession("final")]);
		else catalog.reject(new Error("late failure"));
		await expect(refresh).resolves.toBe(false);
		await vi.advanceTimersByTimeAsync(150);

		expect(self.savedSessions).toBe(previous);
		expect(self.persistentState.savedSessions).toBe(previous);
		expect(self.lastSuccessfulSavedSessions).toBe(previous);
		expect(self.reconcileCatalogs).not.toHaveBeenCalled();
		expect(self.ui.requestRender).not.toHaveBeenCalled();
		expect(self.resolveMissingSelectionAnchor).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("ticks stale ages and working icons without rebuilding rows or rendering an unchanged idle list", async () => {
		initTheme("dark");
		vi.setSystemTime(new Date("2026-01-01T00:00:10Z"));
		const rows = buildAgentsViewRows([summary({ lastHeardFromAt: "2026-01-01T00:00:00Z" })]);
		const self = {
			rows,
			selectedIndex: -1,
			workingIconFrame: 0,
			savedCatalogGeneration: 0,
			heartbeatCatalogGeneration: 0,
			persistentState: {
				rosterClient: { isConnected: true, onMessage: vi.fn(() => vi.fn()) },
				rosterStore: {
					attach: vi.fn(async () => true),
					onUpdate: vi.fn(() => vi.fn()),
					summaries: () => [],
				},
			},
			ui: {
				addChild: vi.fn(),
				setFocus: vi.fn(),
				start: vi.fn(),
				enterFullscreen: vi.fn(),
				requestRender: vi.fn(),
				invalidate: vi.fn(),
				stop: vi.fn(),
			},
			subscribeToClientClose: vi.fn(),
			applySessionList: vi.fn(),
			armSavedSearchFetch: vi.fn(),
			resolveMissingSelectionAnchor: vi.fn(),
			refreshHeartbeats: vi.fn(async () => true),
			refreshPersistentShells: vi.fn(async () => undefined),
			loadStartupNotices: vi.fn(),
			refreshIncidentNotices: vi.fn(),
			rebuildRows: vi.fn(),
			clearCtrlCExitHint: vi.fn(),
			clearDeleteConfirmation: vi.fn(),
			setStatusMessage: vi.fn(),
			isPendingDeleteRow: () => false,
			isPendingKillSubagentRow: () => false,
			getRowIcon(section: AgentsViewRow["section"]): string {
				return invoke("getRowIcon", self, section) as string;
			},
			formatRowIcon(section: AgentsViewRow["section"], icon: string): string {
				return invoke("formatRowIcon", self, section, icon) as string;
			},
		};
		const render = (row = self.rows[0]!) => stripAnsi(invoke("renderRow", self, row, 160) as string);
		const run = invoke("run", self) as Promise<unknown>;
		try {
			await vi.advanceTimersByTimeAsync(0);
			expect(self.ui.start).toHaveBeenCalledOnce();
			expect(render()).toContain("last heard 10s ago");
			self.ui.requestRender.mockClear();
			await vi.advanceTimersByTimeAsync(1000);
			expect(self.ui.requestRender).toHaveBeenCalledTimes(1000 / WORKING_ICON_INTERVAL_MS);
			expect(self.rebuildRows).not.toHaveBeenCalled();
			expect(self.rows).toBe(rows);
			expect(rows[0]?.statusLabel).toBe("last heard 10s ago");
			expect(render()).toContain("last heard 11s ago");
			expect(self.workingIconFrame).toBe(0);

			self.rows = buildAgentsViewRows([summary({ activity: "working", isStreaming: true })]);
			self.ui.requestRender.mockClear();
			await vi.advanceTimersByTimeAsync(WORKING_ICON_INTERVAL_MS);
			expect(self.workingIconFrame).toBe(1);
			expect(self.ui.requestRender).toHaveBeenCalledOnce();
			expect(render()).toContain("◈");
			expect(render()).not.toContain("thinking");

			self.rows = buildAgentsViewRows([summary()]);
			self.ui.requestRender.mockClear();
			await vi.advanceTimersByTimeAsync(WORKING_ICON_INTERVAL_MS);
			expect(self.workingIconFrame).toBe(1);
			expect(self.ui.requestRender).not.toHaveBeenCalled();
			expect(self.rebuildRows).not.toHaveBeenCalled();

			const recovering = buildAgentsViewRows([
				summary({ statusLabel: "recovering", lastHeardFromAt: "2026-01-01T00:00:00Z" }),
			])[0]!;
			recovering.heartbeat = { activeCount: 1 };
			const failed = buildAgentsViewRows([summary({ statusLabel: "failed" })])[0]!;
			const statusLabel = vi.spyOn(agentsViewState, "getSessionStatusLabel");
			expect(render(recovering)).toContain("recovering");
			expect(render(recovering)).not.toContain("last heard");
			expect(render(failed)).toContain("failed");
			expect(render()).not.toContain("needs input");
			expect(statusLabel).toHaveBeenCalledTimes(2);
			expect(statusLabel).toHaveBeenCalledWith(recovering.summary, recovering.heartbeat);
		} finally {
			invoke("finish", self, { type: "exit" });
			await run;
		}
		expect(vi.getTimerCount()).toBe(0);
	});

	it("reuses the catalog index and recursive totals across searches until reconciliation", () => {
		const parent = summary({ sessionName: "parent", usage: { inputTokens: 0, outputTokens: 0, cost: 1 } });
		const child = summary({
			id: "child",
			activeSessionId: "child",
			sessionId: "child",
			sessionFile: "/tmp/child.jsonl",
			sessionName: "child",
			runtimeKind: "subagent",
			parentActiveSessionId: parent.activeSessionId,
			usage: { inputTokens: 0, outputTokens: 0, cost: 2 },
		});
		const grandchild = summary({
			id: "grandchild",
			activeSessionId: "grandchild",
			sessionId: "grandchild",
			sessionFile: "/tmp/grandchild.jsonl",
			sessionName: "grandchild",
			runtimeKind: "subagent",
			parentActiveSessionId: child.activeSessionId,
			usage: { inputTokens: 0, outputTokens: 0, cost: 4 },
		});
		const self = catalogHarness([], [parent, child, grandchild]);
		const computeRollups = vi.spyOn(agentsViewState, "computeRecursiveRollups");
		const buildIndex = vi.spyOn(agentsViewState, "buildUnifiedSessionIndex");
		const filterEmpty = vi.spyOn(agentsViewState, "filterEmptyAgentsViewSessions");
		const filterSearch = vi.spyOn(agentsViewState, "filterUnifiedSessions");
		const buildRows = vi.spyOn(agentsViewState, "buildAgentsViewRows");
		self.reconcileCatalogs();
		const index = Reflect.get(self, "unifiedIndex");
		const rollups = Reflect.get(self, "recursiveRollups");
		expect(rollups).toBeInstanceOf(Map);
		const parentRow = () => self.rows.find((row) => row.summary.sessionId === parent.sessionId);
		expect(parentRow()).toMatchObject({ recursiveCost: 7, descendantCount: 2 });

		for (const query of ["parent", "grandchild", "no match", ""]) {
			self.editor.getText.mockReturnValue(query);
			invoke("queryChanged", self);
			expect(Reflect.get(self, "unifiedIndex")).toBe(index);
			expect(Reflect.get(self, "recursiveRollups")).toBe(rollups);
			if (query === "no match") expect(self.rows).toEqual([]);
			else expect(parentRow()).toMatchObject({ recursiveCost: 7, descendantCount: 2 });
		}
		expect(computeRollups).toHaveBeenCalledOnce();
		expect(buildIndex).toHaveBeenCalledOnce();
		expect(filterEmpty).toHaveBeenCalledTimes(5);
		expect(filterSearch).toHaveBeenCalledTimes(3);
		for (const call of [...filterEmpty.mock.calls, ...filterSearch.mock.calls]) expect(call[2]).toBe(index);
		for (const call of buildRows.mock.calls) expect(call[4]).toBe(rollups);

		self.lastListedSummaries = [
			parent,
			child,
			{ ...grandchild, usage: { inputTokens: 0, outputTokens: 0, cost: 10 } },
			{ ...child, id: "new", activeSessionId: "new", sessionId: "new", sessionFile: "/tmp/new.jsonl" },
		];
		self.reconcileCatalogs();
		expect(Reflect.get(self, "unifiedIndex")).not.toBe(index);
		expect(Reflect.get(self, "recursiveRollups")).not.toBe(rollups);
		expect(computeRollups).toHaveBeenCalledTimes(2);
		expect(buildIndex).toHaveBeenCalledTimes(2);
		expect(parentRow()).toMatchObject({ recursiveCost: 15, descendantCount: 3 });
		self.editor.getText.mockReturnValue("parent");
		invoke("queryChanged", self);
		expect(parentRow()).toMatchObject({ recursiveCost: 15, descendantCount: 3 });
		expect(computeRollups).toHaveBeenCalledTimes(2);
	});
});

describe("agents view reply delivery on inactive sessions", () => {
	function replySummary(overrides: Partial<SessionSummary>): SessionSummary {
		return {
			id: "saved-1",
			lifecycle: "archived",
			activity: "idle",
			sessionId: "saved-1",
			cwd: process.cwd(),
			isStreaming: false,
			isCompacting: false,
			attachedClients: 0,
			messageCount: 3,
			sessionActions: { queuedCount: 0, steering: [], followUps: [] },
			...overrides,
			isSessionActive: overrides.isSessionActive ?? false,
		};
	}

	function editorWithText(initial: string) {
		let text = initial;
		return {
			getText: () => text,
			setText: vi.fn((next: string) => {
				text = next;
			}),
		};
	}

	const savedSummary = replySummary({
		sessionFile: "/tmp/sessions/saved-1.jsonl",
		cwd: process.cwd(),
		summary: "Persisted recap text",
		firstMessage: "opener",
	});

	it("arms a saved reply from its persisted recap and lets ctrl+c disarm it", async () => {
		const requestRender = vi.fn();
		const handleCtrlC = vi.fn();
		const self: Record<string, unknown> = {
			rows: [
				{ kind: "agent", selectable: true, identity: "file:/tmp/sessions/saved-1.jsonl", summary: savedSummary },
			],
			selectedIndex: 0,
			pendingDeleteAgent: undefined,
			replyTarget: undefined,
			renameTarget: undefined,
			setReplyTarget: vi.fn((target: unknown) => {
				self.replyTarget = target;
			}),
			ui: { requestRender },
			clearStickyStatusMessage: vi.fn(),
			keybindings: { matches: (_data: string, action: string) => action === "app.clear" },
			handleCtrlC,
		};

		await invoke("toggleReplyTarget", self);
		expect(self.replyTarget).toEqual({ key: "saved-1", summary: savedSummary });
		expect(self.replyLastAssistantText).toBe("Persisted recap text");
		expect(requestRender).toHaveBeenCalledOnce();

		invoke("handleInput", self, "\x03");
		expect(self.replyTarget).toBeUndefined();
		expect(handleCtrlC).not.toHaveBeenCalled();
	});

	it("keeps the cwd-fallback notice visible after the reply is sent", async () => {
		const savedWithMissingCwd = { ...savedSummary, cwd: "/definitely/not/a/real/dir/for/this/test" };
		const request = vi.fn(async () => ({
			success: true,
			data: { ...savedWithMissingCwd, lifecycle: "live", activeSessionId: "active-9" },
		}));
		const setStatusMessage = vi.fn();
		const self: Record<string, unknown> = {
			options: { config: { cwd: process.cwd() } },
			requireClient: () => ({ request }),
			findSummaryByActiveSessionId: () => undefined,
			inactiveAgentIdentities: new Set(["file:/tmp/sessions/saved-1.jsonl"]),
			setStatusMessage,
			selectSummary: vi.fn(),
			sendPrompt: vi.fn(async () => {}),
		};

		await invoke("sendReply", self, { key: "saved-1", summary: savedWithMissingCwd }, "wake up");

		expect(setStatusMessage).toHaveBeenLastCalledWith(expect.stringContaining("Original directory is missing"), {
			sticky: true,
		});
	});

	it("submits alt+enter as a follow-up only for an armed non-empty reply", () => {
		const submit = vi.fn(async () => {});
		invoke("handleReplyFollowUp", { replyTarget: undefined, editor: { getExpandedText: () => "text" }, submit });
		invoke("handleReplyFollowUp", {
			replyTarget: { key: "active-1", summary: savedSummary },
			editor: { getExpandedText: () => "   " },
			submit,
		});
		expect(submit).not.toHaveBeenCalled();

		invoke("handleReplyFollowUp", {
			replyTarget: { key: "active-1", summary: savedSummary },
			editor: { getExpandedText: () => "expanded paste body" },
			submit,
		});
		expect(submit).toHaveBeenCalledWith("expanded paste body", "followUp");
	});

	it.each([
		["saved scope", "/tmp/scope.jsonl", "/tmp/scope.jsonl"],
		["scope without a file", null, undefined],
		["unscoped", undefined, undefined],
	] as const)("PAPI-29: New uses the resolved %s, not the selected row", async (_case, scopeFile, parent) => {
		const config = { cwd: "/tmp/launch" };
		const request = vi.fn(async (_command: object) => ({ success: true, data: summary() }));
		const self = {
			options: { config },
			scopeRootSummary: scopeFile === undefined ? undefined : summary({ sessionFile: scopeFile ?? undefined }),
			persistentState: { query: "prior search" },
			rows: [{ summary: summary({ sessionFile: "/tmp/highlighted.jsonl" }) }],
			selectedIndex: 0,
			connectDedicatedClient: async () => ({ close: vi.fn(), request }),
			setStatusMessage: vi.fn(),
			selectSummary: vi.fn(),
			finish: vi.fn(),
		};
		expect(await invoke("createNewSession", self)).toBe(true);
		const command = request.mock.calls[0]?.[0];
		expect(command).toMatchObject({ type: "create", config });
		if (parent) expect(command).toHaveProperty("rosterParentSession", parent);
		else expect(command).not.toHaveProperty("rosterParentSession");
		expect(self.persistentState.query).toBe(parent ? "" : "prior search");
	});

	// [the view finishes mid-create, the requests the dedicated connection carries]
	it.each([
		["opens it", false, ["create"]],
		["kills a session created after the view already finished", true, ["create", "kill"]],
	] as const)(
		"creates a new daemon session over a dedicated connection and %s",
		async (_name, stopsDuringCreate, requestTypes) => {
			const created = replySummary({ id: "active-new", activeSessionId: "active-new", lifecycle: "live" });
			const requests: { type: string }[] = [];
			const close = vi.fn();
			const self: Record<string, unknown> = {
				creatingNewSession: false,
				stopped: false,
				persistentState: {},
				options: { config: {} },
				connectDedicatedClient: vi.fn(async () => ({
					close,
					request: vi.fn(async (command: { type: string }) => {
						requests.push(command);
						// The view finishes while create is in flight.
						if (stopsDuringCreate) self.stopped = true;
						return { success: true, data: created };
					}),
				})),
				setStatusMessage: vi.fn(),
				selectSummary: vi.fn(),
				finish: vi.fn(),
			};

			const result = await invoke("createNewSession", self);

			expect(requests.map((r) => r.type)).toEqual(requestTypes);
			if (stopsDuringCreate) {
				expect(self.finish).not.toHaveBeenCalled();
				expect(self.selectSummary).not.toHaveBeenCalled();
			} else {
				expect(result).toBe(true);
				expect(self.selectSummary).toHaveBeenCalledWith(created);
				expect(self.finish).toHaveBeenCalledWith({
					type: "open",
					summary: created,
					ordinaryRootReturn: {
						selectedRowIdentity: undefined,
						selectedSessionKey: undefined,
						backSession: undefined,
						pendingExpandedAncestorSessionIds: undefined,
					},
				});
				expect(close).toHaveBeenCalledOnce();
				expect(self.creatingNewSession).toBe(false);
			}
		},
	);

	it("resumes a saved session before delivering the reply", async () => {
		const request = vi.fn(async (command: { type: string }) => {
			if (command.type === "create") {
				return {
					success: true,
					data: { ...savedSummary, lifecycle: "live", activeSessionId: "active-9", isStreaming: true },
				};
			}
			return { success: true, data: {} };
		});
		const target = { key: "saved-1", summary: savedSummary };
		const self: Record<string, unknown> = {
			options: { config: { cwd: process.cwd() } },
			requireClient: () => ({ request }),
			replyTarget: target,
			// Stale pre-resume rows do not know the resumed session; scheduling must
			// come from the resume response instead.
			findSummaryByActiveSessionId: () => undefined,
			inactiveAgentIdentities: new Set(["file:/tmp/sessions/saved-1.jsonl"]),
			setStatusMessage: vi.fn(),
			setReplyTarget: vi.fn(),
			refreshSessions: vi.fn(async () => true),
			selectSummary: vi.fn(),
			sendPrompt: vi.fn(async () => {}),
		};

		await invoke("sendReply", self, target, "wake up");

		expect(request).toHaveBeenCalledWith(
			expect.objectContaining({ type: "create", sessionPath: savedSummary.sessionFile }),
		);
		expect(self.sendPrompt).toHaveBeenCalledWith("active-9", "wake up", "steer");
		expect(self.selectSummary).toHaveBeenCalledWith(expect.objectContaining({ activeSessionId: "active-9" }));
		expect(self.inactiveAgentIdentities).not.toContain("file:/tmp/sessions/saved-1.jsonl");
		expect(self.setReplyTarget).not.toHaveBeenCalled();
	});

	it("does not select a resumed session after its reply target is cancelled", async () => {
		let finishResume: ((result: { success: true; data: SessionSummary }) => void) | undefined;
		let signalResumeStarted!: () => void;
		const resumeStarted = new Promise<void>((resolve) => {
			signalResumeStarted = resolve;
		});
		const request = vi.fn(
			() =>
				new Promise<{ success: true; data: SessionSummary }>((resolve) => {
					finishResume = resolve;
					signalResumeStarted();
				}),
		);
		const target = { key: "saved-1", summary: savedSummary };
		const selection = { activeSessionId: "active-2" };
		const selectSummary = vi.fn((next: SessionSummary) => {
			selection.activeSessionId = next.activeSessionId ?? next.id;
		});
		const sendPrompt = vi.fn(async () => {});
		const self: Record<string, unknown> = {
			options: { config: { cwd: process.cwd() } },
			requireClient: () => ({ request }),
			findSummaryByActiveSessionId: () => undefined,
			inactiveAgentIdentities: new Set(["file:/tmp/sessions/saved-1.jsonl"]),
			replyTarget: target,
			setStatusMessage: vi.fn(),
			selectSummary,
			sendPrompt,
		};

		const reply = invoke("sendReply", self, target, "wake up") as Promise<boolean>;
		await resumeStarted;
		expect(request).toHaveBeenCalledOnce();
		self.replyTarget = undefined;
		finishResume?.({
			success: true,
			data: { ...savedSummary, lifecycle: "live", activeSessionId: "active-9" },
		});

		await expect(reply).resolves.toBe(true);
		expect(selectSummary).not.toHaveBeenCalled();
		expect(selection.activeSessionId).toBe("active-2");
		expect(sendPrompt).toHaveBeenCalledWith("active-9", "wake up", undefined);
		expect(self.inactiveAgentIdentities).not.toContain("file:/tmp/sessions/saved-1.jsonl");
	});

	// [re-armed target survives, text entered mid-send survives]
	it.each([
		["preserves a replacement composer when an older reply succeeds", true],
		["preserves new text entered while the same reply succeeds", false],
	] as const)("%s", async (_name, rearmed) => {
		const editor = editorWithText("old reply");
		const oldTarget = { key: "saved-1", summary: savedSummary };
		const newTarget = {
			key: "active-2",
			summary: replySummary({ id: "active-2", activeSessionId: "active-2", lifecycle: "live" }),
		};
		const self: Record<string, unknown> = {
			replyTarget: oldTarget,
			options: {},
			editor,
			setReplyTarget: vi.fn(),
			refreshSessions: vi.fn(async () => true),
			sendReply: vi.fn(async () => {
				if (rearmed) self.replyTarget = newTarget;
				editor.setText("next reply");
				return true;
			}),
		};

		await invoke("submit", self, "old reply");

		expect(self.replyTarget).toBe(rearmed ? newTarget : oldTarget);
		expect(editor.getText()).toBe("next reply");
		expect(self.setReplyTarget).not.toHaveBeenCalled();
		if (rearmed) expect(self.refreshSessions).toHaveBeenCalledWith();
	});

	it.each([
		{ name: "resume failure", failure: "resume", remainsInactive: true },
		{ name: "send failure", failure: "send", remainsInactive: false },
		{
			name: "replacement text entered during send failure",
			failure: "send",
			replacement: "replacement",
			remainsInactive: false,
		},
	] as const)("handles $name", async ({ failure, replacement, remainsInactive }) => {
		const editor = editorWithText("wake up");
		const target = { key: "saved-1", summary: savedSummary };
		const inactiveAgentIdentities = new Set(["file:/tmp/sessions/saved-1.jsonl"]);
		const request = vi.fn(async () => {
			if (failure === "resume") throw new Error("resume failed");
			return {
				success: true,
				data: { ...savedSummary, lifecycle: "live", activeSessionId: "active-9" },
			};
		});
		const sendPrompt = vi.fn(async () => {
			if (replacement) editor.setText(replacement);
			throw new Error("send failed");
		});
		const self: Record<string, unknown> = {
			options: { config: { cwd: process.cwd() } },
			requireClient: () => ({ request }),
			findSummaryByActiveSessionId: () => undefined,
			inactiveAgentIdentities,
			replyTarget: target,
			editor,
			setStatusMessage: vi.fn(),
			setReplyTarget: vi.fn(),
			refreshSessions: vi.fn(async () => true),
			selectSummary: vi.fn(),
			sendPrompt,
			sendReply: (replyTarget: unknown, text: string) => invoke("sendReply", self, replyTarget, text),
		};

		await invoke("submit", self, "wake up");

		expect(request).toHaveBeenCalledOnce();
		expect(request).toHaveBeenCalledWith(
			expect.objectContaining({ type: "create", sessionPath: savedSummary.sessionFile }),
		);
		expect(sendPrompt).toHaveBeenCalledTimes(failure === "resume" ? 0 : 1);
		expect(self.selectSummary).toHaveBeenCalledTimes(failure === "resume" ? 0 : 1);
		expect(self.setStatusMessage).toHaveBeenLastCalledWith(`Failed to send reply: ${failure} failed`);
		expect(self.replyTarget).toBe(target);
		expect(self.setReplyTarget).not.toHaveBeenCalled();
		expect(editor.setText).toHaveBeenNthCalledWith(1, "");
		expect(editor.getText()).toBe(replacement ?? "wake up");
		expect(inactiveAgentIdentities.has("file:/tmp/sessions/saved-1.jsonl")).toBe(remainsInactive);
		expect(self.refreshSessions).toHaveBeenCalledTimes(remainsInactive ? 0 : 1);
		if (!remainsInactive) {
			expect(self.refreshSessions).toHaveBeenCalledWith();
		}
	});

	it("resumes the current saved row when an armed live target becomes inactive", async () => {
		const capturedLive = replySummary({
			activeSessionId: "active-dead",
			lifecycle: "live",
			sessionFile: savedSummary.sessionFile,
		});
		const currentSaved = { ...savedSummary, activeSessionId: undefined };
		const request = vi.fn(async () => ({
			success: true,
			data: { ...currentSaved, lifecycle: "live", activeSessionId: "active-new" },
		}));
		const self: Record<string, unknown> = {
			options: { config: { cwd: process.cwd() } },
			requireClient: () => ({ request }),
			unifiedRecords: [
				{
					daemon: currentSaved,
					identity: "file:/tmp/sessions/saved-1.jsonl",
					identityAliases: ["file:/tmp/sessions/saved-1.jsonl"],
					section: "inactive",
					searchableText: "",
				},
			],
			findSummaryByActiveSessionId: () => undefined,
			inactiveAgentIdentities: new Set<string>(),
			replyTarget: undefined,
			setStatusMessage: vi.fn(),
			selectSummary: vi.fn(),
			sendPrompt: vi.fn(async () => {}),
		};

		await invoke("sendReply", self, { key: "active-dead", summary: capturedLive }, "wake up");

		expect(request).toHaveBeenCalledWith(
			expect.objectContaining({ type: "create", sessionPath: savedSummary.sessionFile }),
		);
		expect(self.sendPrompt).toHaveBeenCalledWith("active-new", "wake up", undefined);
		expect(self.sendPrompt).not.toHaveBeenCalledWith("active-dead", expect.anything(), expect.anything());
	});

	it("replies to live sessions without resuming, steering or queueing per delivery", async () => {
		let liveSummary = replySummary({ activeSessionId: "active-1", lifecycle: "live" });
		const request = vi.fn();
		const self: Record<string, unknown> = {
			options: { config: {} },
			requireClient: () => ({ request }),
			findSummaryByActiveSessionId: () => liveSummary,
			setStatusMessage: vi.fn(),
			selectSummary: vi.fn(),
			sendPrompt: vi.fn(async () => {}),
		};
		const target = () => ({ key: "active-1", summary: liveSummary });

		await invoke("sendReply", self, target(), "hello");
		expect(self.sendPrompt).toHaveBeenCalledWith("active-1", "hello", undefined);

		liveSummary = replySummary({ activeSessionId: "active-1", lifecycle: "live", isStreaming: true });
		await invoke("sendReply", self, target(), "change course");
		expect(self.sendPrompt).toHaveBeenCalledWith("active-1", "change course", "steer");

		await invoke("sendReply", self, target(), "later please", "followUp");
		expect(self.sendPrompt).toHaveBeenCalledWith("active-1", "later please", "followUp");

		expect(request).not.toHaveBeenCalled();
		expect(self.selectSummary).not.toHaveBeenCalled();
	});

	it("does not disarm a composer that was re-armed during the command", async () => {
		const live = replySummary({ activeSessionId: "active-1", lifecycle: "live" });
		const originalTarget = { key: "active-1", summary: live };
		const newTarget = { key: "active-2", summary: replySummary({ activeSessionId: "active-2" }) };
		const setReplyTarget = vi.fn();
		const self: Record<string, unknown> = {
			requireClient: () => ({
				request: vi.fn(async () => {
					// The user re-arms against a different agent mid-RPC.
					self.replyTarget = newTarget;
					return { success: true, data: {} };
				}),
			}),
			editor: editorWithText(""),
			setStatusMessage: vi.fn(),
			setReplyTarget,
			replyTarget: originalTarget,
			refreshSessions: vi.fn(async () => true),
		};

		await invoke("runAgentsViewCommand", self, { name: "kill", args: "" }, live);

		expect(setReplyTarget).not.toHaveBeenCalled();
	});

	it("re-resolves the armed target before dispatching a view command", async () => {
		const stale = replySummary({ sessionFile: "/tmp/sessions/saved-1.jsonl" });
		const liveNow = replySummary({
			sessionFile: "/tmp/sessions/saved-1.jsonl",
			activeSessionId: "active-9",
			lifecycle: "live",
		});
		const runAgentsViewCommand = vi.fn(async () => true);
		const self: Record<string, unknown> = {
			replyTarget: { key: "saved-1", summary: stale },
			options: {},
			unifiedRecords: [
				{
					daemon: liveNow,
					identity: "file:/tmp/sessions/saved-1.jsonl",
					identityAliases: ["file:/tmp/sessions/saved-1.jsonl"],
					section: "idle",
					searchableText: "",
				},
			],
			findSummaryByActiveSessionId: () => undefined,
			editor: editorWithText(""),
			runAgentsViewCommand,
		};

		await invoke("submit", self, "/kill");

		expect(runAgentsViewCommand).toHaveBeenCalledWith(
			{ name: "kill", args: "" },
			expect.objectContaining({ activeSessionId: "active-9" }),
		);
	});
});

describe("agents view open during a daemon update restart", () => {
	beforeEach(() => vi.clearAllMocks());

	it.each([
		[
			"waits through the update restart and surfaces the wait notice",
			true,
			"Waited for the Prime Agent daemon update restart to finish",
		],
		[
			"surfaces a permanent create failure unmasked by the wait",
			false,
			"Failed to open agent: File not found: /tmp/scope.jsonl",
		],
	] as const)("%s", async (_name, reachesSession, expectedMessage) => {
		const saved = summary({ activeSessionId: undefined, lifecycle: "archived" });
		let runs = 0;
		vi.spyOn(AgentsViewMode.prototype, "run").mockImplementation(async function (this: AgentsViewMode) {
			runs += 1;
			if (runs === 1) return { type: "open", summary: saved, hasChildren: false };
			expect(String(Reflect.get(this, "persistentState").statusMessage)).toContain(expectedMessage);
			return { type: "exit" };
		});
		modeMocks.clientRequest
			.mockResolvedValueOnce({
				success: false,
				error: "Daemon is preparing an update restart",
			})
			.mockResolvedValueOnce(
				reachesSession
					? { success: true, data: { ...saved, activeSessionId: "resumed-after-update", lifecycle: "live" } }
					: { success: false, error: "File not found: /tmp/scope.jsonl" },
			);
		modeMocks.interactiveRun.mockResolvedValue({
			type: "agents_view",
			source: { activeSessionId: "resumed-after-update", sessionId: saved.sessionId, cwd: saved.cwd },
		} as never);

		await runAgentsViewMode({
			config: { cwd: process.cwd() },
			socketPath: "/tmp/agents-view-test.sock",
			uiServices: createUiServices(),
		});

		expect(modeMocks.clientRequest).toHaveBeenCalledTimes(2);
		expect(modeMocks.interactiveRun).toHaveBeenCalledTimes(reachesSession ? 1 : 0);
		expect(runs).toBe(2);
	});
});

describe("waitThroughDaemonUpdateRestart", () => {
	const updateRestartDeadline =
		/The Prime Agent daemon did not finish its update restart within \d+ seconds\. Try opening this agent again once the update finishes\. Last error: Daemon is preparing an update restart/;

	// Post-arm transient shapes only; arming is pinned at the loop/deadline layers.
	it("retries every restart-transient failure and reports that it waited", async () => {
		const transientFailures = [
			() => new Error("Failed to connect to the Prime Agent daemon: connect ENOENT"),
			() => Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }),
			() => new Error("Connection to the Prime Agent daemon closed."),
			() => new Error('Timed out after 30000ms waiting for the Prime Agent daemon response to "create".'),
			() => new DaemonControlPlaneTransportError(new Error("Connection to the Prime Agent daemon closed.")),
			() => new Error("Unknown active session: update-restart-session"),
			() => new DaemonSessionRecoveringError("update-restart-session"),
		];
		let attempts = 0;
		const outcome = await waitThroughDaemonUpdateRestart(
			async () => {
				attempts += 1;
				if (attempts === 1) throw new DaemonUpdateRestartingError();
				const failure = transientFailures[attempts - 2];
				if (failure) throw failure();
				return "opened";
			},
			{ waitMs: 5_000, retryMs: 1 },
		);
		expect(outcome).toEqual({ result: "opened", waitedForUpdateRestart: true });
	});

	it("propagates a non-update failure before any update-restart signal", async () => {
		let attempts = 0;
		await expect(
			waitThroughDaemonUpdateRestart(async () => {
				attempts += 1;
				throw new Error("spawn EMFILE");
			}),
		).rejects.toThrow("spawn EMFILE");
		expect(attempts).toBe(1);
	});

	// The deadline races every attempt so an in-flight create cannot hold the open past the budget.
	it("fails at the deadline even when an in-flight attempt would block past it", async () => {
		vi.useFakeTimers();
		const inFlight = new Promise<string>(() => {});
		let attempts = 0;
		try {
			const opening = waitThroughDaemonUpdateRestart(
				async () => {
					attempts += 1;
					if (attempts === 1) throw new DaemonUpdateRestartingError();
					return inFlight;
				},
				{ waitMs: 60, retryMs: 5 },
			).then(
				() => "unexpectedly opened",
				(error: Error) => error.message,
			);
			await vi.advanceTimersByTimeAsync(60);
			expect(await opening).toMatch(updateRestartDeadline);
			expect(attempts).toBe(2);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("PAPI-26 agents view persistent shells", () => {
	function shell(
		sessionId: string,
		shellId: string,
		overrides: Partial<DaemonPersistentShell> = {},
	): DaemonPersistentShell {
		return { sessionId, shellId, ownership: "owned", ownerSessionId: sessionId, state: "running", ...overrides };
	}
	function fixture(initial: DaemonPersistentShell[], saved = [savedSession("saved-owner")], coverage = false) {
		let incomplete = coverage;
		let closeListener: ((error: Error) => void) | undefined;
		let inventory = initial;
		let failed = false;
		const request = vi.fn(async (command: DaemonCommand): Promise<DaemonResponse> => {
			if (failed)
				return {
					type: "response",
					id: "fixture",
					success: false,
					command: command.type,
					error: "offline fixture failed",
				};
			const data =
				command.type === "list_saved_sessions" || command.type === "list_saved_sessions_page"
					? { sessions: [], shellCatalogId: "fixture-catalog" }
					: command.type === "list_persistent_shells"
						? { shells: inventory, incomplete }
						: command.type === "get_persistent_shell_output"
							? {
									sessionId: command.sessionId,
									shellId: command.shellId,
									output: `output-${command.sessionId}-${command.shellId}`,
								}
							: command.type === "stop_persistent_shell"
								? { sessionId: command.sessionId, shellId: command.shellId, stopped: true }
								: {};
			return { type: "response", id: "fixture", command: command.type, success: true, data };
		});
		const view = new AgentsViewMode(
			{ config: {}, uiServices: createUiServices() },
			{
				savedSessions: saved,
				lastSuccessfulSavedSessions: saved,
				savedCatalogLoaded: true,
			},
		);
		const client = {
			isConnected: true,
			onClose: (listener: (error: Error) => void) => {
				closeListener = listener;
				return () => {
					closeListener = undefined;
				};
			},
			hello: {
				type: "daemon_hello",
				protocol: { name: "prime-agent.daemon", version: DAEMON_PROTOCOL_VERSION },
				schemaRevision: DAEMON_SCHEMA_REVISION,
				serverCapabilities: [
					"persistent_shells",
					"persistent_shell_stop",
					"persistent_shell_catalog",
					...(coverage ? ["persistent_shell_coverage"] : []),
					"saved_session_pages",
				],
			},
			supportsServerCapability: () => false,
			request,
		};
		Reflect.set(view, "client", client);
		Object.defineProperty(Reflect.get(view, "ui").terminal, "rows", { get: () => 32 });
		invoke("reconcileCatalogs", view);
		const store = Reflect.get(view, "shellStore") as PersistentShellStore;
		const refresh = vi.spyOn(store, "refresh");
		const read = vi.spyOn(store, "readSelected");
		const stop = vi.spyOn(store, "stopSelected");
		const owner = vi.spyOn(view as unknown as { followShellOwner(): Promise<void> }, "followShellOwner");
		return {
			view,
			client,
			request,
			store,
			disconnect: (error: Error) => {
				if (!closeListener) throw new Error("Close listener was not registered");
				client.isConnected = false;
				closeListener(error);
			},
			read,
			coverage: (value: boolean) => {
				incomplete = value;
			},
			inventory: (rows: DaemonPersistentShell[]) => {
				inventory = rows;
			},
			fail: (value: boolean) => {
				failed = value;
			},
			refresh: () => invoke("refreshPersistentShells", view) as Promise<void>,
			key: async (key: string, action?: "refresh" | "read" | "stop" | "owner") => {
				view.handleInput(key);
				if (action) await { refresh, read, stop, owner }[action].mock.results.at(-1)!.value;
			},
			render: (width = 180) => stripAnsi(view.render(width).join("\n")),
			dock: () => stripAnsi((invoke("renderDock", view, 240) as string[]).join("\n")),
		};
	}

	it.each([
		{ reason: "shutdown", populated: false },
		{ reason: "shutdown", populated: true },
		{ reason: "reconnect", populated: false },
		{ reason: "reconnect", populated: true },
	] as const)(
		"PAPI-26 marks browser and dock noncurrent on $reason (populated=$populated)",
		async ({ reason, populated }) => {
			const h = fixture(populated ? [shell("saved-owner", "old-job")] : []);
			let finishReconnect!: () => void;
			const reconnectGate = new Promise<void>((resolve) => {
				finishReconnect = resolve;
			});
			Reflect.set(h.client, "reconnect", () => reconnectGate);
			Reflect.set(h.view, "rosterStore", { attach: async () => true, summaries: () => [] });
			Reflect.set(h.view, "refreshHeartbeats", async () => true);
			let reconnect: Promise<void> | undefined;
			let refresh: Promise<void> | undefined;
			let finishRead!: (response: DaemonResponse) => void;
			const readGate = new Promise<DaemonResponse>((resolve) => {
				finishRead = resolve;
			});
			let readStarted!: () => void;
			const started = new Promise<void>((resolve) => {
				readStarted = resolve;
			});
			const noncurrent = () => {
				expect(h.render()).toMatch(/\b(?:unavailable|disconnected|stale)\b/);
				expect(h.render()).not.toMatch(/No persistent shells\./);
				expect(h.render()).not.toContain("old-job");
				expect(h.dock()).toMatch(/\b(?:unavailable|disconnected|stale)\b/);
				expect(h.dock()).not.toMatch(/\b\d+ (?:verified )?(?:running|orphan|unverified)\b/);
			};
			try {
				await h.key("\x1bb", "refresh");
				expect(h.store.snapshot().status).toBe("ready");
				expect(h.dock()).toMatch(new RegExp(`\\b${populated ? 1 : 0} running\\b`));
				invoke("subscribeToClientClose", h.view, h.client);
				h.disconnect(
					new DaemonSocketClosedError("/offline-fixture.sock", reason === "shutdown" ? "shutdown" : undefined),
				);
				reconnect = Reflect.get(h.view, "reconnectPromise") as Promise<void> | undefined;
				noncurrent();
				const count = h.request.mock.calls.length;
				await h.refresh();
				await h.key("\r", "read");
				await h.key("\x18", "stop");
				expect(h.request.mock.calls).toHaveLength(count);
				noncurrent();
				if (reason === "shutdown") {
					expect(reconnect).toBeUndefined();
					return;
				}
				expect(reconnect).toBeInstanceOf(Promise);
				h.client.isConnected = true;
				finishReconnect();
				await reconnect;
				noncurrent();
				const fixtureRequest = h.request.getMockImplementation()!;
				h.request.mockImplementation(async (command) => {
					if (command.type !== "list_persistent_shells") return fixtureRequest(command);
					readStarted();
					return readGate;
				});
				refresh = h.refresh();
				await started;
				expect(h.store.snapshot().status).toBe("loading");
				expect(h.dock()).not.toMatch(/\b\d+ (?:verified )?(?:running|orphan|unverified)\b/);
				finishRead({
					type: "response",
					command: "list_persistent_shells",
					success: true,
					data: { shells: populated ? [shell("saved-owner", "fresh-job")] : [] },
				});
				await refresh;
				expect(h.store.snapshot().status).toBe("ready");
				expect(h.dock()).toMatch(new RegExp(`\\b${populated ? 1 : 0} running\\b`));
				if (populated) expect(h.render()).toContain("fresh-job");
				else expect(h.store.snapshot().projection.shells).toEqual([]);
			} finally {
				invoke("finish", h.view, { type: "exit" });
				finishReconnect();
				finishRead({
					type: "response",
					command: "list_persistent_shells",
					success: false,
					error: "fixture closed",
				});
				await Promise.all([reconnect, refresh]);
			}
		},
	);

	it.each(["catalog", "inventory", "output", "stop"] as const)(
		"PAPI-26 rejects an old connection's deferred %s after its registered close callback",
		async (operation) => {
			const h = fixture([shell("saved-owner", "old-job")]);
			let finish!: (response: DaemonResponse) => void;
			const gate = new Promise<DaemonResponse>((resolve) => {
				finish = resolve;
			});
			let signalStarted!: () => void;
			const started = new Promise<void>((resolve) => {
				signalStarted = resolve;
			});
			let pending: Promise<void> | undefined;
			try {
				await h.refresh();
				await h.key("\x1bb", "refresh");
				await h.key("\r", "read");
				expect(h.render()).toContain("output-saved-owner-old-job");
				const commandType =
					operation === "catalog"
						? "list_saved_sessions_page"
						: operation === "inventory"
							? "list_persistent_shells"
							: operation === "output"
								? "get_persistent_shell_output"
								: "stop_persistent_shell";
				const fixtureRequest = h.request.getMockImplementation()!;
				h.request.mockImplementation(async (command) => {
					if (command.type !== commandType) return fixtureRequest(command);
					signalStarted();
					return gate;
				});
				pending =
					operation === "catalog" || operation === "inventory"
						? h.refresh()
						: h.key(operation === "output" ? "\r" : "\x18", operation === "output" ? "read" : "stop");
				await started;
				invoke("subscribeToClientClose", h.view, h.client);
				h.disconnect(new DaemonSocketClosedError("/offline-fixture.sock", "shutdown"));
				const count = h.request.mock.calls.length;
				finish({
					type: "response",
					command: commandType,
					success: true,
					data:
						operation === "catalog"
							? { sessions: [], shellCatalogId: "fixture-catalog" }
							: operation === "inventory"
								? { shells: [shell("saved-owner", "late-job")] }
								: operation === "output"
									? { sessionId: "saved-owner", shellId: "old-job", output: "late output" }
									: { sessionId: "saved-owner", shellId: "old-job", stopped: true },
				});
				await pending;
				expect(h.store.snapshot()).toMatchObject({
					status: "unavailable",
					output: undefined,
					selected: undefined,
					stopStatus: "idle",
				});
				expect(h.request.mock.calls).toHaveLength(count);
				expect(h.render()).toMatch(/\b(?:unavailable|disconnected|stale)\b/);
				expect(h.render()).not.toMatch(/old-job|late-job|late output|No persistent shells\./);
				expect(h.dock()).not.toMatch(/\b\d+ (?:verified )?(?:running|orphan|unverified)\b/);
			} finally {
				invoke("finish", h.view, { type: "exit" });
				finish({ type: "response", command: "list_persistent_shells", success: false, error: "fixture closed" });
				await pending;
			}
		},
	);

	it.each(["capability", "catalog", "read"] as const)(
		"PAPI-26 omits dock totals when the first inventory has unavailable %s",
		async (missing) => {
			const h = fixture([]);
			const fixtureRequest = h.request.getMockImplementation()!;
			if (missing === "capability") h.client.hello.serverCapabilities = [];
			else
				h.request.mockImplementation(async (command) => {
					if (missing === "catalog" && command.type === "list_saved_sessions_page")
						return { type: "response", command: command.type, success: true, data: { sessions: [] } };
					if (missing === "read" && command.type === "list_persistent_shells")
						return { type: "response", command: command.type, success: false, error: "offline read failed" };
					return fixtureRequest(command);
				});
			try {
				await h.key("\x1bb", "refresh");
				const status = missing === "read" ? "error" : "unavailable";
				expect(h.dock()).toContain(status);
				expect(h.dock()).not.toMatch(/\b\d+ (?:verified )?(?:running|orphan|unverified)\b/);
				expect(h.render()).toContain(status);
				expect(h.render()).not.toContain("No persistent shells.");
			} finally {
				invoke("finish", h.view, { type: "exit" });
			}
		},
	);

	it.each(["initial", "unknown-only", "complete-empty", "complete-known", "partial-known"] as const)(
		"PAPI-26 omits dock totals during a deferred %s refresh and after failure or unavailability",
		async (prior) => {
			const hasRows = prior === "complete-known" || prior === "partial-known";
			const partial = prior === "unknown-only" || prior === "partial-known";
			const h = fixture(
				hasRows
					? [
							shell("saved-owner", "verified"),
							shell("lost", "orphan", { ownership: "orphan", ownerSessionId: undefined }),
						]
					: [],
				[savedSession("saved-owner")],
				partial,
			);
			let signalStarted!: () => void;
			const started = new Promise<void>((resolve) => {
				signalStarted = resolve;
			});
			let resolveInventory!: (response: DaemonResponse) => void;
			const pending = new Promise<DaemonResponse>((resolve) => {
				resolveInventory = resolve;
			});
			let refresh: Promise<void> | undefined;
			try {
				if (prior !== "initial") await h.refresh();
				const fixtureRequest = h.request.getMockImplementation()!;
				h.request.mockImplementation(async (command) => {
					if (command.type !== "list_persistent_shells") return fixtureRequest(command);
					signalStarted();
					return pending;
				});
				refresh = h.refresh();
				await started;
				expect(h.dock()).toContain("loading");
				expect(h.dock()).not.toMatch(/\b\d+ (?:verified )?(?:running|orphan|unverified)\b/);
				await h.key("\x1bb");
				expect(h.render()).toContain("loading");
				expect(h.render()).not.toContain("No persistent shells.");
				resolveInventory({
					type: "response",
					command: "list_persistent_shells",
					success: false,
					error: "offline read failed",
				});
				await refresh;
				expect(h.dock()).toContain("error");
				expect(h.dock()).not.toMatch(/\b\d+ (?:verified )?(?:running|orphan|unverified)\b/);
				expect(h.store.snapshot().projection.totalRunning).toBe(hasRows ? 2 : 0);
				h.client.hello.serverCapabilities = [];
				await h.refresh();
				expect(h.dock()).toContain("unavailable");
				expect(h.dock()).not.toMatch(/\b\d+ (?:verified )?(?:running|orphan|unverified)\b/);
			} finally {
				resolveInventory({
					type: "response",
					command: "list_persistent_shells",
					success: false,
					error: "fixture closed",
				});
				await refresh;
				invoke("finish", h.view, { type: "exit" });
			}
		},
	);

	it.each([true, false])(
		"PAPI-26 renders incomplete coverage without losing verified rows or claiming empty (rows=%s)",
		async (hasRows) => {
			const h = fixture(hasRows ? [shell("saved-owner", "verified")] : [], [savedSession("saved-owner")], true);
			try {
				await h.refresh();
				expect(h.store.snapshot().status).toBe("incomplete");
				expect(h.dock()).toContain("incomplete");
				expect(h.dock()).not.toContain("0 running");
				await h.key("\x1bb", "refresh");
				if (hasRows) {
					expect(h.dock()).toContain("1 verified running");
					expect(h.render()).toContain("verified");
					await h.key("\r", "read");
					expect(h.render()).toContain("output-saved-owner-verified");
					await h.key("\x18", "stop");
					expect(h.store.snapshot().stopStatus).toBe("stopped");
				} else {
					expect(h.dock()).not.toMatch(/\b\d+ (?:running|orphan|unverified)\b/);
					expect(h.render()).toContain("not a confirmed empty inventory");
					expect(h.render()).not.toContain("No persistent shells.");
				}
				h.coverage(false);
				h.inventory([]);
				await h.refresh();
				expect(h.store.snapshot().status).toBe("ready");
				expect(h.dock()).not.toContain("incomplete");
				expect(h.dock()).toContain("0 running · 0 orphan · 0 unverified");
			} finally {
				invoke("finish", h.view, { type: "exit" });
			}
		},
	);

	it("PAPI-66 shows saved-only factory definitions without inventing live or paused runs", () => {
		const h = fixture(
			[],
			[{ ...savedSession("saved-defined"), storedFactorySpecs: 2 }, savedSession("saved-missing")],
		);
		try {
			const rows = h.render(160).split("\n");
			const defined = rows.find((line) => line.includes("saved-defined"));
			const missing = rows.find((line) => line.includes("saved-missing"));
			expect(defined).toMatch(/2 factories/);
			expect(defined).not.toMatch(/\d+ (?:running|paused)/);
			expect(missing).toBeDefined();
			expect(missing).not.toMatch(/factor(?:y|ies)/i);
			expect(h.request).not.toHaveBeenCalled();
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-66 shows the resident session's stored, running and paused factory counts without inventing saved-only counts", async () => {
		const h = fixture([]);
		const fixtureRequest = h.request.getMockImplementation()!;
		h.client.hello.serverCapabilities.push("factory_counts");
		h.request.mockImplementation(async (command) => {
			if (command.type !== "read_factory_counts") return fixtureRequest(command);
			return {
				type: "response",
				command: command.type,
				success: true,
				data: { storedSpecs: 2, running: 1, paused: 3 },
			};
		});
		try {
			invoke("applySessionList", h.view, [summary({ sessionName: "live-factory", isSessionActive: true })], true);
			h.render(160);
			await Reflect.get(h.view, "factoryActivity").refresh();
			const requests = h.request.mock.calls
				.map(([command]) => command)
				.filter((command) => command.type === "read_factory_counts");
			expect(requests).toEqual([{ type: "read_factory_counts", activeSessionId: "scope-active" }]);
			const rows = h.render(160).split("\n");
			expect(rows.find((line) => line.includes("live-factory"))).toMatch(/2 factories.*1 running.*3 paused/);
			expect(rows.find((line) => line.includes("saved-owner"))).not.toMatch(/factor(?:y|ies)/i);
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("counts durable saved and idle owners once, browses exact output, stops only the selected verified shell and follows its owner", async () => {
		const owned = shell("saved-owner", "one");
		const rows = [
			owned,
			owned,
			shell("saved-owner", "done", { state: "completed", exitCode: 0, duration: 2 }),
			shell("idle-owner", "two"),
			shell("lost", "three", { ownership: "orphan", ownerSessionId: undefined }),
			shell("unknown", "four", { ownership: "unverified", ownerSessionId: undefined }),
		];
		const h = fixture(rows);
		try {
			invoke(
				"applySessionList",
				h.view,
				[summary({ sessionId: "idle-owner", sessionName: "idle-owner", isSessionActive: true })],
				true,
			);
			await h.refresh();
			expect(h.dock()).toContain("4 running · 1 orphan · 1 unverified");
			expect(
				h
					.render()
					.split("\n")
					.find((line) => line.includes("saved-owner")),
			).toContain("1 shells");
			expect(
				h
					.render()
					.split("\n")
					.find((line) => line.includes("idle-owner")),
			).toContain("1 shells");
			await h.key("\x1bb", "refresh");
			expect(h.render()).toContain("three · running · orphan · lost");
			expect(h.render()).toContain("four · running · unverified · unknown");
			await h.key("\r", "read");
			expect(h.render()).toContain("output-saved-owner-one");
			await h.key("\x18", "stop");
			expect(h.request).toHaveBeenCalledWith({
				type: "stop_persistent_shell",
				catalogId: "fixture-catalog",
				sessionId: "saved-owner",
				shellId: "one",
			});
			expect(h.render()).toContain("one · running · owner saved-owner");
			expect(h.render()).toContain("Stop: stopped");
			await h.key("\x1b[B");
			expect(h.render()).not.toContain("output-saved-owner-one");
			const stops = h.request.mock.calls.filter(([command]) => command.type === "stop_persistent_shell").length;
			await h.key("\x18", "stop");
			expect(h.request.mock.calls.filter(([command]) => command.type === "stop_persistent_shell")).toHaveLength(
				stops,
			);
			await h.key("\x1b[C");
			expect(h.render()).not.toContain("Persistent shells");
			await h.key("\x02", "refresh");
			expect(h.render()).toContain("one · running · owner saved-owner");
			expect(h.render()).not.toContain("two · running · owner idle-owner");
			await h.key("\x1b");
			const viewRows = Reflect.get(h.view, "rows") as AgentsViewRow[];
			expect(viewRows[Reflect.get(h.view, "selectedIndex") as number]?.summary.sessionId).toBe("saved-owner");
			await h.key("\x1bb", "refresh");
			for (let i = 0; i < 3; i++) await h.key("\x1b[B");
			await h.key("\x18", "stop");
			expect(h.request).toHaveBeenCalledWith({
				type: "stop_persistent_shell",
				sessionId: "lost",
				shellId: "three",
				catalogId: "fixture-catalog",
			});
			await h.key("\x1b[B");
			const verifiedStops = h.request.mock.calls.filter(
				([command]) => command.type === "stop_persistent_shell",
			).length;
			await h.key("\x18", "stop");
			expect(h.request.mock.calls.filter(([command]) => command.type === "stop_persistent_shell")).toHaveLength(
				verifiedStops,
			);
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("PAPI-26 distinguishes unknown dock totals from confirmed empty while retaining stored rows", async () => {
		const h = fixture([shell("saved-owner", "one")]);
		try {
			await h.refresh();
			await h.key("\x02", "refresh");
			h.fail(true);
			await h.key("\x12", "refresh");
			expect(h.render()).toContain("· error");
			expect(h.dock()).not.toMatch(/\b\d+ (?:running|orphan|unverified)\b/);
			expect(h.store.snapshot().projection.totalRunning).toBe(1);
			expect(h.render()).not.toContain("No persistent shells.");
			await h.key("\x18", "stop");
			expect(h.request.mock.calls.some(([command]) => command.type === "stop_persistent_shell")).toBe(false);
			h.fail(false);
			h.inventory([]);
			await h.key("\x12", "refresh");
			expect(h.render()).toContain("No persistent shells.");
			expect(h.dock()).toContain("0 running");
			h.client.hello.serverCapabilities = [];
			await h.key("\x12", "refresh");
			expect(h.render()).toContain("unavailable");
			expect(h.render()).not.toContain("No persistent shells.");
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it("ignores late selected output after key navigation and honors remapped shell keys without intercepting search edits", async () => {
		const h = fixture([shell("saved-owner", "one"), shell("saved-owner", "two")]);
		let resolve!: (response: DaemonResponse) => void;
		const late = new Promise<DaemonResponse>((res) => {
			resolve = res;
		});
		try {
			await h.refresh();
			Reflect.set(h.view, "keybindings", new KeybindingsManager({ "app.shells.open": "ctrl+y" }));
			await h.key("\x02");
			expect(h.render()).not.toContain("Persistent shells");
			await h.key("\x19", "refresh");
			h.request.mockImplementationOnce(async () => late);
			h.view.handleInput("\r");
			await h.key("\x1b[B");
			resolve({
				type: "response",
				id: "late",
				command: "get_persistent_shell_output",
				success: true,
				data: { sessionId: "saved-owner", shellId: "one", output: "obsolete output" },
			});
			await h.read.mock.results.at(-1)!.value;
			expect(h.render()).not.toContain("obsolete output");
			await h.store.readSelected(h.client as unknown as DaemonTransportClient);
			expect(h.render()).toContain("output-saved-owner-two");
			expect(h.render()).not.toContain("obsolete output");
			await h.key("\x1b");
			h.view.handleInput("search text");
			await h.key("\x19");
			expect(h.render()).not.toContain("Persistent shells");
			invoke("finish", h.view, { type: "exit" });
			await h.refresh();
			expect(h.store.snapshot().output).toBeUndefined();
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});
	it("coalesces slow automatic inventories across view timer ticks and immediately reveals an empty saved owner", async () => {
		vi.useFakeTimers();
		const owner = {
			...savedSession("empty-saved"),
			messageCount: 0,
			firstMessage: "(no messages)",
			allMessagesText: "",
		};
		const h = fixture([], [owner]);
		let resolveInventory!: (response: DaemonResponse) => void;
		let signalStarted!: () => void;
		const started = new Promise<void>((resolve) => {
			signalStarted = resolve;
		});
		const pending = new Promise<DaemonResponse>((resolve) => {
			resolveInventory = resolve;
		});
		const refresh = vi.spyOn(
			h.view as unknown as { refreshPersistentShells(): Promise<void> },
			"refreshPersistentShells",
		);
		const ui = Reflect.get(h.view, "ui") as {
			start(): void;
			stop(): void;
			requestRender(): void;
			enterFullscreen(): void;
		};
		vi.spyOn(ui, "start").mockImplementation(() => undefined);
		vi.spyOn(ui, "stop").mockImplementation(() => undefined);
		vi.spyOn(ui, "requestRender").mockImplementation(() => undefined);
		vi.spyOn(ui, "enterFullscreen").mockImplementation(() => undefined);
		Reflect.set(h.view, "refreshHeartbeats", async () => true);
		Reflect.set(h.view, "loadStartupNotices", () => undefined);
		Reflect.set(h.view, "refreshIncidentNotices", () => undefined);
		Reflect.set(h.view, "subscribeToClientClose", () => undefined);
		const persistent = Reflect.get(h.view, "persistentState") as AgentsViewPersistentState;
		persistent.rosterClient = {
			...h.client,
			isConnected: true,
			onMessage: () => () => undefined,
		} as unknown as NonNullable<AgentsViewPersistentState["rosterClient"]>;
		persistent.rosterStore = {
			attach: async () => true,
			summaries: () => [],
			onUpdate: () => () => undefined,
		} as unknown as NonNullable<AgentsViewPersistentState["rosterStore"]>;
		const fixtureRequest = h.request.getMockImplementation()!;
		h.request.mockImplementation(async (command) => {
			if (command.type !== "list_persistent_shells") return fixtureRequest(command);
			signalStarted();
			return pending;
		});
		const run = h.view.run();
		try {
			await started;
			expect(h.render()).not.toContain("(no messages)");
			await vi.advanceTimersByTimeAsync(45000);
			expect(h.request.mock.calls.filter(([command]) => command.type === "list_persistent_shells")).toHaveLength(1);
			resolveInventory({
				type: "response",
				command: "list_persistent_shells",
				success: true,
				data: { shells: [shell("empty-saved", "one")] },
			});
			await refresh.mock.results[0]!.value;
			expect(h.render()).toContain("(no messages)");
			expect(h.render()).toContain("1 shells");
			await vi.advanceTimersByTimeAsync(15000);
			expect(h.request.mock.calls.filter(([command]) => command.type === "list_persistent_shells")).toHaveLength(2);
		} finally {
			invoke("finish", h.view, { type: "exit" });
			resolveInventory({ type: "response", command: "list_persistent_shells", success: true, data: { shells: [] } });
			await run;
			expect(vi.getTimerCount()).toBe(0);
			vi.useRealTimers();
		}
	});

	it("invalidates a pending output and inventory when the view closes", async () => {
		const h = fixture([shell("saved-owner", "one")]);
		let resolveOutput!: (response: DaemonResponse) => void;
		let resolveInventory!: (response: DaemonResponse) => void;
		try {
			await h.refresh();
			await h.key("\x1bb", "refresh");
			h.request.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						resolveOutput = resolve;
					}),
			);
			h.view.handleInput("\r");
			const output = h.read.mock.results.at(-1)!.value;
			h.request.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						resolveInventory = resolve;
					}),
			);
			const inventory = h.refresh();
			invoke("finish", h.view, { type: "exit" });
			resolveOutput({
				type: "response",
				command: "get_persistent_shell_output",
				success: true,
				data: { sessionId: "saved-owner", shellId: "one", output: "closed output" },
			});
			resolveInventory({
				type: "response",
				command: "list_persistent_shells",
				success: true,
				data: { shells: [shell("late-owner", "two")] },
			});
			await Promise.all([output, inventory]);
			expect(h.render()).not.toContain("closed output");
			expect(h.render()).not.toContain("late-owner");
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});
	it("PAPI-26 keeps two job identities and their states readable at 80 columns with exact selected output", async () => {
		const ownerId = "11111111-2222-3333-4444-555555555555";
		const firstId = "aaaaaaaa-bbbb-cccc-dddd-111111111111";
		const secondId = "aaaaaaaa-bbbb-cccc-dddd-222222222222";
		const h = fixture([
			shell(ownerId, firstId),
			shell(ownerId, secondId, { state: "completed", exitCode: 0, duration: 2 }),
		]);
		try {
			await h.refresh();
			await h.key("\x1bb", "refresh");
			const rendered = h.render(80).split("\n");
			expect(rendered.find((line) => line.includes(firstId))).toContain("running");
			expect(rendered.find((line) => line.includes(secondId))).toContain("completed");
			await h.key("\r", "read");
			expect(h.render(80)).toContain(`output-${ownerId}-${firstId}`);
			await h.key("\x1b[B");
			await h.key("\r", "read");
			expect(h.render(80)).toContain(`output-${ownerId}-${secondId}`);
			expect(
				h.request.mock.calls
					.filter(([command]) => command.type === "get_persistent_shell_output")
					.map(([command]) => command),
			).toEqual([
				{ type: "get_persistent_shell_output", sessionId: ownerId, shellId: firstId, catalogId: "fixture-catalog" },
				{
					type: "get_persistent_shell_output",
					sessionId: ownerId,
					shellId: secondId,
					catalogId: "fixture-catalog",
				},
			]);
		} finally {
			invoke("finish", h.view, { type: "exit" });
		}
	});

	it.each(["idle", "saved"] as const)(
		"PAPI-26 follows the exact out-of-scope %s owner into the global roster without opening chat",
		async (kind) => {
			const root = summary({ sessionId: "scope-root", sessionName: "scope root" });
			const child = summary({
				id: "scope-child",
				activeSessionId: "scope-child",
				sessionId: "scope-child",
				sessionName: "scope child",
				parentActiveSessionId: root.activeSessionId,
				runtimeKind: "subagent",
			});
			const context = summary({
				id: "global-context",
				activeSessionId: "global-context",
				sessionId: "global-context",
				sessionName: "global context",
				sessionFile: "/tmp/global-context.jsonl",
			});
			const targetId = `${kind}-durable-owner`;
			const target = summary({
				id: "target-runtime",
				activeSessionId: "target-runtime",
				sessionId: targetId,
				sessionName: "exact target owner",
				sessionFile: `/tmp/${targetId}.jsonl`,
				activity: "idle",
			});
			const savedTarget = { ...savedSession(targetId), name: "exact target owner" };
			const h = fixture([shell(targetId, "target-job")], []);
			const transitions: unknown[] = [];
			Reflect.set(h.view, "resolveRun", (result: unknown) => transitions.push(result));
			const persistent = Reflect.get(h.view, "persistentState") as AgentsViewPersistentState;
			persistent.scopeFrames = [{ scope: { sessionId: root.sessionId, activeSessionId: root.activeSessionId } }];
			Reflect.set(h.view, "scopeKey", persistent.scopeFrames[0]!.scope);
			try {
				invoke("applySessionList", h.view, [root, child, context, ...(kind === "idle" ? [target] : [])], true);
				expect(h.render(80)).toContain("scope child");
				await h.refresh();
				await h.key("\x1bb", "refresh");
				if (kind === "saved") {
					Reflect.set(
						h.client,
						"supportsServerCapability",
						(capability: string) => capability === "saved_session_pages",
					);
					h.request.mockImplementation(async (command) => ({
						type: "response",
						command: command.type,
						success: true,
						data:
							command.type === "list_saved_sessions"
								? { sessions: [], shellCatalogId: "fixture-catalog" }
								: command.type === "list_saved_sessions_page"
									? {
											shellCatalogId: "fixture-catalog",
											sessions: [
												{
													...savedTarget,
													created: savedTarget.created.toISOString(),
													modified: savedTarget.modified.toISOString(),
												},
											],
											total: 1,
										}
									: { shells: [shell(targetId, "target-job")] },
					}));
				}
				await h.key("\x1b[C", "owner");
				const global = h.render(80);
				expect(global).toContain("global context");
				expect(global).toContain("exact target owner");
				expect(transitions).toEqual([]);
				if (kind === "saved") {
					const pages = h.request.mock.calls
						.map(([command]) => command)
						.filter(
							(command): command is Extract<DaemonCommand, { type: "list_saved_sessions_page" }> =>
								command.type === "list_saved_sessions_page" && command.limit !== 1,
						);
					expect(pages).toHaveLength(1);
					expect(pages[0]).toMatchObject({
						type: "list_saved_sessions_page",
						anchors: expect.arrayContaining([targetId]),
						offset: 0,
					});
					expect(pages[0]?.scopeSessionId).toBeUndefined();
				}
				await h.key("\x02", "refresh");
				expect(h.render(80)).toContain(`Persistent shells · ${targetId}`);
				expect(h.render(80)).toContain("target-job · running");
				expect(
					h.request.mock.calls
						.filter(([command]) => command.type !== "list_saved_sessions_page" || command.limit !== 1)
						.map(([command]) => command.type)
						.filter((type) => type !== "list_saved_sessions"),
				).toEqual(
					kind === "saved"
						? [
								"list_persistent_shells",
								"list_persistent_shells",
								"list_saved_sessions_page",
								"list_persistent_shells",
							]
						: ["list_persistent_shells", "list_persistent_shells", "list_persistent_shells"],
				);
			} finally {
				invoke("finish", h.view, { type: "exit" });
			}
		},
	);
});
