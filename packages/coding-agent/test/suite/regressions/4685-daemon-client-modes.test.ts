import { type ChildProcess, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readlinkSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { createConnection } from "node:net";
import { constants, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fauxAssistantMessage, getApiProvider, type Message } from "@earendil-works/pi-ai";
import { ProcessTerminal } from "@earendil-works/pi-tui";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createCliSubprocessEnv, createCliSubprocessLaunchSpec } from "../../../src/cli/subprocess-launch.js";
import { ENV_AGENT_DIR } from "../../../src/config.js";
import { AuthStorage } from "../../../src/core/auth-storage.js";
import type { AutonomousRuntimeState } from "../../../src/core/autonomous.js";
import { ModelRegistry } from "../../../src/core/model-registry.js";
import { getProcessStartId } from "../../../src/core/session-lease.js";
import { readSessionInfo, SessionManager } from "../../../src/core/session-manager.js";
import { SettingsManager } from "../../../src/core/settings-manager.js";
import { DaemonAgentConnection } from "../../../src/modes/agent-connection/daemon-agent-connection.js";
import type { AgentConnectionState } from "../../../src/modes/agent-connection/types.js";
import { AgentsViewMode, runAgentsViewMode } from "../../../src/modes/agents-view/agents-view-mode.js";
import * as agentsViewState from "../../../src/modes/agents-view/agents-view-state.js";
import { AgentsViewRosterStore } from "../../../src/modes/agents-view/roster-store.js";
import type { DaemonSocketClient } from "../../../src/modes/daemon/active-session-state.js";
import { DaemonClient } from "../../../src/modes/daemon/daemon-client.js";
import { DAEMON_PROTOCOL_VERSION, isSessionSummary } from "../../../src/modes/daemon/daemon-protocol.js";
import { type SessionSummary, summaryForInactiveSession } from "../../../src/modes/daemon/daemon-session-list.js";
import { normalizeSocketPath } from "../../../src/modes/daemon/daemon-socket.js";
import { DaemonSupervisor } from "../../../src/modes/daemon/daemon-supervisor.js";
import { waitForHeadlessCompletion } from "../../../src/modes/headless-completion.js";
import { InteractiveMode } from "../../../src/modes/interactive/interactive-mode.js";
import { RpcClient } from "../../../src/modes/rpc/rpc-client.js";
import { createRpcExtensionUiBridge } from "../../../src/modes/rpc/rpc-extension-ui-context.js";
import { createHarness, getAssistantTexts, getUserTexts, type Harness } from "../harness.js";
import { createDeferred } from "../scheduling.js";

const fixturePath = resolve(__dirname, "../../fixtures/rpc-connection-mode-fixture.ts");
const fauxExtensionPath = resolve(__dirname, "../../fixtures/eng-4600-faux-extension.ts");
const rpcEofFauxExtensionPath = resolve(__dirname, "../../fixtures/rpc-eof-faux-extension.ts");
const cliPath = resolve(__dirname, "../../../src/cli.ts");
const tsxPath = resolve(__dirname, "../../../../../node_modules/tsx/dist/cli.mjs");
const repoTsconfigPath = resolve(__dirname, "../../../../../tsconfig.json");
const children = new Set<ChildProcess>();
const harnesses: Harness[] = [];
const daemonSockets = new Set<string>();
const tempRoots = new Set<string>();

// This declares the outer owner's settlement obligation, not proof that it already happened.
const fixtureBoundary = (() => {
	const marker = "/run/prime-agent-test-boundary.json";
	if (!existsSync(marker)) throw new Error("Run this native process suite in its owned disposable CI/test container");
	const info = lstatSync(marker);
	if (!info.isFile() || info.uid !== 0 || info.size > 4096 || (info.mode & 0o222) !== 0 || !existsSync("/.dockerenv"))
		throw new Error("Invalid owned-container test boundary declaration");
	const value: unknown = JSON.parse(readFileSync(marker, "utf8"));
	if (!value || typeof value !== "object") throw new Error("Invalid test boundary shape");
	const boundary = value as Record<string, unknown>;
	if (
		boundary.version !== 1 ||
		boundary.kind !== "disposable-container" ||
		boundary.containerHostname !== readFileSync("/etc/hostname", "utf8").trim() ||
		typeof boundary.pidNamespace !== "string" ||
		!/^pid:\[\d+\]$/.test(boundary.pidNamespace) ||
		boundary.pidNamespace !== readlinkSync("/proc/self/ns/pid") ||
		boundary.deletionPolicy !== "after-owner-proves-namespace-termination-and-resource-settlement" ||
		typeof boundary.home !== "string" ||
		typeof boundary.tmpRoot !== "string" ||
		boundary.home !== realpathSync(process.env.HOME ?? "") ||
		boundary.tmpRoot !== realpathSync(tmpdir())
	)
		throw new Error("Test boundary disagrees with the actual owned container");
	for (const directory of [boundary.home, boundary.tmpRoot]) {
		const entry = lstatSync(directory);
		if (
			!entry.isDirectory() ||
			entry.uid !== process.getuid?.() ||
			(entry.mode & 0o777) !== 0o700 ||
			entry.dev !== statSync("/").dev ||
			realpathSync(directory) !== directory
		)
			throw new Error("Test HOME/TMP must be private owned directories in the disposable root filesystem");
	}
	return { tmpRoot: boundary.tmpRoot };
})();

function requireOwnedTempRoot(root: string): void {
	const canonical = existsSync(root) ? realpathSync(root) : resolve(root);
	if (!canonical.startsWith(`${fixtureBoundary.tmpRoot}/`))
		throw new Error("Temporary root escaped the disposable test boundary");
}

type NativeIdentity = { pid: number; start: string };
type BirthDomain = { run: string; births: string; statuses: string; preload: string };
type NativeRoot = {
	identity: NativeIdentity;
	domain: BirthDomain;
	closed: Promise<void>;
	expected?: Pick<BirthRecord, "role" | "socket" | "instance">;
};
type BirthRecord = {
	version: number;
	run: string;
	seq: number;
	kind: string;
	parent: NativeIdentity;
	child: NativeIdentity;
	launcher: string;
	inherited: boolean;
	role: string;
	socket: string | null;
	instance: string | null;
};
const nativeRoots: NativeRoot[] = [];
const nativeDiscoveryErrors: unknown[] = [];
const birthDomains = new Map<string, BirthDomain>();
const socketDomains = new Map<string, BirthDomain>();
const birthPreloadPath = resolve(__dirname, "../../fixtures/papi41-birth-preload.cjs");
function readNativeStart(pid: number): string {
	const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
	const ticks = stat
		.slice(stat.lastIndexOf(")") + 2)
		.trim()
		.split(/\s+/)[19];
	if (!/^\d+$/.test(ticks || "")) throw new Error("Unbound native start identity");
	return `proc:${ticks}`;
}
function nativeKey(id: NativeIdentity): string {
	if (!Number.isInteger(id.pid) || id.pid <= 0 || !/^proc:\d+$/.test(id.start))
		throw new Error("Invalid native birth identity");
	return `${id.pid}-${id.start.slice(5)}`;
}
function birthDomain(agentDir: string): BirthDomain {
	let domain = birthDomains.get(agentDir);
	if (!domain) {
		const root = join(agentDir, "papi41-native-proof");
		domain = {
			run: randomUUID(),
			births: join(root, "births"),
			statuses: join(root, "status"),
			preload: birthPreloadPath,
		};
		// Kept outside the birth sink: a broken ledger must not erase its failure latch.
		mkdirSync(domain.births, { recursive: true, mode: 0o700 });
		mkdirSync(domain.statuses, { recursive: true, mode: 0o700 });
		if (/\s/.test(domain.preload)) throw new Error("Unsupported spaced preload path");
		birthDomains.set(agentDir, domain);
	}
	return domain;
}
function birthEnvironment(domain: BirthDomain): NodeJS.ProcessEnv {
	return {
		NODE_OPTIONS: `--require=${domain.preload}`,
		PAPI41_BIRTH_RUN: domain.run,
		PAPI41_BIRTH_DIR: domain.births,
		PAPI41_STATUS_DIR: domain.statuses,
		PAPI41_PRELOAD: domain.preload,
	};
}
function readParentBirths(
	identity: NativeIdentity,
	domain: BirthDomain,
	expected?: Pick<BirthRecord, "role" | "socket" | "instance">,
): BirthRecord[] {
	const key = nativeKey(identity);
	const ack = JSON.parse(readFileSync(join(domain.statuses, `${key}.ack.json`), "utf8"));
	if (
		ack.version !== 1 ||
		ack.run !== domain.run ||
		ack.installed !== true ||
		ack.identity?.pid !== identity.pid ||
		ack.identity?.start !== identity.start ||
		!["node", "worker", "catalog", "owned-worker"].includes(ack.role) ||
		!(ack.socket === null || typeof ack.socket === "string") ||
		!(ack.instance === null || typeof ack.instance === "string")
	)
		throw new Error("Missing/mismatched native preload ACK");
	if (expected && (ack.role !== expected.role || ack.socket !== expected.socket || ack.instance !== expected.instance))
		throw new Error("Child preload ACK disagrees with parent birth attribution");
	const latch = readFileSync(join(domain.statuses, `${key}.status`), "utf8");
	if (!/^0\d{10}$/.test(latch)) throw new Error("Native recorder dirty/failed latch; retain HOME");
	const count = Number(latch.slice(1));
	const text = readFileSync(join(domain.births, `${key}.jsonl`), "utf8");
	if (text && !text.endsWith("\n")) throw new Error("Truncated native birth ledger");
	if (readFileSync(join(domain.statuses, `${key}.status`), "utf8") !== latch)
		throw new Error("Native birth prefix changed during discovery; retain HOME");
	const rows: BirthRecord[] = text
		? text
				.slice(0, -1)
				.split("\n")
				.map((line) => JSON.parse(line))
		: [];
	if (rows.length !== count || count > 128) throw new Error("Missing/unbounded native birth records");
	for (const [index, row] of rows.entries()) {
		if (
			row.version !== 1 ||
			row.run !== domain.run ||
			row.seq !== index + 1 ||
			row.kind !== "birth" ||
			row.parent?.pid !== identity.pid ||
			row.parent?.start !== identity.start ||
			row.launcher !== "node" ||
			row.inherited !== true ||
			!["node", "worker", "catalog", "owned-worker"].includes(row.role) ||
			!(row.socket === null || typeof row.socket === "string") ||
			!(row.instance === null || typeof row.instance === "string")
		)
			throw new Error("Malformed/unknown native birth; retain HOME");
		nativeKey(row.child);
		if (
			row.role === "worker" &&
			(typeof row.socket !== "string" ||
				typeof row.instance !== "string" ||
				!row.instance ||
				socketDomains.get(normalizeSocketPath(row.socket)) !== domain)
		)
			throw new Error("Unattributed native worker birth");
	}
	return rows;
}
// The caller must hold positive exit proof before treating this as the sealed ledger.
function readClosedParent(
	identity: NativeIdentity,
	domain: BirthDomain,
	expected?: Pick<BirthRecord, "role" | "socket" | "instance">,
): BirthRecord[] {
	return readParentBirths(identity, domain, expected);
}
function birthSignature(row: BirthRecord): string {
	return JSON.stringify([
		row.version,
		row.run,
		row.seq,
		row.kind,
		row.parent.pid,
		row.parent.start,
		row.child.pid,
		row.child.start,
		row.launcher,
		row.inherited,
		row.role,
		row.socket,
		row.instance,
	]);
}
function hasOriginalChildExit(row: BirthRecord, domain: BirthDomain): boolean {
	const file = join(domain.statuses, `${nativeKey(row.child)}.exit.json`);
	if (!existsSync(file)) return false;
	const receipt = JSON.parse(readFileSync(file, "utf8"));
	if (
		receipt.version !== 1 ||
		receipt.run !== domain.run ||
		receipt.kind !== "exit" ||
		receipt.seq !== row.seq ||
		receipt.parent?.pid !== row.parent.pid ||
		receipt.parent?.start !== row.parent.start ||
		receipt.child?.pid !== row.child.pid ||
		receipt.child?.start !== row.child.start ||
		receipt.role !== row.role ||
		receipt.socket !== row.socket ||
		receipt.instance !== row.instance ||
		!(
			(Number.isInteger(receipt.code) && receipt.code >= 0 && receipt.code <= 255 && receipt.signal === null) ||
			(receipt.code === null &&
				typeof receipt.signal === "string" &&
				Object.hasOwn(constants.signals, receipt.signal))
		)
	)
		throw new Error("Malformed/mismatched original child exit witness; retain HOME");
	return true;
}
function reportNativeCleanupDiagnostic(errors: unknown[], context: unknown): void {
	try {
		let remaining = 32;
		const seen = new Set<Error>();
		const render = (error: unknown, depth = 0): unknown => {
			if (remaining-- <= 0 || depth >= 8) return "[diagnostic error limit]";
			if (!(error instanceof Error))
				return typeof error === "string" ? error.slice(0, 8192) : `[non-Error ${typeof error}]`;
			if (seen.has(error)) return "[repeated error]";
			seen.add(error);
			return {
				name: error.name.slice(0, 128),
				message: error.message.slice(0, 8192),
				stack: error.stack?.slice(0, 8192),
				errors:
					error instanceof AggregateError
						? error.errors.slice(0, 16).map((cause: unknown) => render(cause, depth + 1))
						: undefined,
				cause: error.cause === undefined ? undefined : render(error.cause, depth + 1),
			};
		};
		const text = JSON.stringify({ context, errors: errors.slice(0, 16).map((error) => render(error)) });
		console.error(
			"PAPI-41 CLEANUP DIAGNOSTIC",
			text.length > 131072 ? `${text.slice(0, 131072)}[diagnostic output truncated]` : text,
		);
	} catch {
		// Diagnostic output must not replace the original cleanup failure.
	}
}
type NativeTarget = { identity: NativeIdentity; domain: BirthDomain; socket: string };
async function closeNativeLineage(targets: NativeTarget[], shutdown: () => Promise<void>): Promise<void> {
	type Parent = NativeRoot & { walked: boolean; target: boolean; preview?: string[]; births: Map<number, string> };
	const errors: unknown[] = [];
	const observations: ExitObservation[] = [];
	const queue: Parent[] = [];
	const identities = new Set<string>();
	const reached = new Set<string>();
	let lastEncounteredBirth: { run: string; seq: number; parent: NativeIdentity; child: NativeIdentity } | undefined;
	const targetKey = (target: NativeTarget) => `${target.domain.run}:${target.socket}:${nativeKey(target.identity)}`;
	for (const target of targets) {
		if (socketDomains.get(target.socket) !== target.domain)
			throw new Error("Hello socket has no exact run-domain binding");
	}
	function enqueue(root: NativeRoot): void {
		const key = `${root.domain.run}:${nativeKey(root.identity)}`;
		if (identities.has(key) || identities.size >= 128) throw new Error("Duplicate/cyclic/unbounded native lineage");
		identities.add(key);
		const matches = targets.filter(
			(target) => target.domain === root.domain && nativeKey(target.identity) === nativeKey(root.identity),
		);
		if (matches.length > 1) throw new Error("Ambiguous supervisor hello ownership");
		for (const target of matches) reached.add(targetKey(target));
		queue.push({ ...root, walked: false, target: matches.length === 1, births: new Map() });
	}
	async function observeBirths(parent: Parent, rows: BirthRecord[]): Promise<void> {
		for (const row of rows) {
			lastEncounteredBirth = { run: parent.domain.run, seq: row.seq, parent: row.parent, child: row.child };
			const signature = birthSignature(row);
			const previous = parent.births.get(row.seq);
			if (previous !== undefined) {
				if (previous !== signature) throw new Error("Native birth attribution changed; retain HOME");
				continue;
			}
			const observation = hasOriginalChildExit(row, parent.domain)
				? { closed: Promise.resolve(), cancel: () => {}, stop: () => {} }
				: await observeProcessExit(row.child.pid, row.child.start);
			observations.push(observation);
			enqueue({
				identity: row.child,
				domain: parent.domain,
				closed: observation.closed,
				expected: { role: row.role, socket: row.socket, instance: row.instance },
			});
			parent.births.set(row.seq, signature);
		}
	}
	async function armLiveBirthPrefixes(): Promise<void> {
		for (let index = 0; index < queue.length; index++) {
			const parent = queue[index]!;
			if (parent.walked) continue;
			const rows = readParentBirths(parent.identity, parent.domain, parent.expected);
			parent.preview = rows.map(birthSignature);
			await observeBirths(parent, rows);
		}
	}
	async function walk(parent: Parent): Promise<void> {
		// Only positive exit proof seals the ledger; a discovery prefix never does.
		await bounded(parent.closed, "exact native ancestor exit", () => {});
		const rows = readClosedParent(parent.identity, parent.domain, parent.expected);
		if (
			parent.preview &&
			(rows.length < parent.preview.length ||
				parent.preview.some((signature, index) => birthSignature(rows[index]!) !== signature))
		)
			throw new Error("Sealed native ledger disagrees with discovery prefix; retain HOME");
		parent.walked = true;
		await observeBirths(parent, rows);
	}
	try {
		for (const root of nativeRoots) enqueue(root);
		// Keep original node->tsx CLI->inner app route. Walk ONLY positively exited ancestors
		// until every connected socket's exact hello tuple is armed in its own run domain.
		for (let step = 0; reached.size < targets.length && step < 128; step++) {
			const eligible = queue.filter((parent) => !parent.walked && !parent.target);
			if (eligible.length === 0) throw new Error("No closed-ancestor route to missing supervisor hello");
			// Actual native exit events compete. A live sibling does not block a closed TSX/app ancestor.
			// The timer only rejects uncertainty; it never makes a parent eligible for a ledger read.
			const exited = await bounded(
				Promise.race(eligible.map((parent) => parent.closed.then(() => parent))),
				"an eligible native ancestor exit",
				() => {},
			);
			await walk(exited);
		}
		if (reached.size !== targets.length) throw new Error("Supervisor hello absent from declared native lineage");
		await armLiveBirthPrefixes();
		await shutdown();
		// Supervisor/catalog/replacement late births are now discovered from each closed parent once.
		for (let index = 0; index < queue.length; index++) {
			const parent = queue[index]!;
			if (!parent.walked) await walk(parent);
		}
	} catch (error) {
		errors.push(error);
	} finally {
		for (const observation of observations) {
			try {
				observation.cancel();
			} catch (error) {
				errors.push(error);
			}
		}
		try {
			const settled = await bounded(
				Promise.allSettled(observations.map((entry) => entry.closed)),
				"native observers to close",
				() => {
					const failures: unknown[] = [];
					for (const entry of observations) {
						try {
							entry.stop();
						} catch (error) {
							failures.push(error);
						}
					}
					if (failures.length) throw new AggregateError(failures, "Observer cancellation failed");
				},
			);
			for (const result of settled) if (result.status === "rejected") errors.push(result.reason);
		} catch (error) {
			errors.push(error);
			// No indefinite post-timeout await. A failed bounded close is uncertainty, not exit proof.
			for (const observation of observations) {
				try {
					observation.stop();
				} catch (stopError) {
					errors.push(stopError);
				}
			}
		}
	}
	if (errors.length)
		reportNativeCleanupDiagnostic(errors, {
			phase: "lineage-failure",
			lastEncounteredBirth,
			targets: targets
				.slice(0, 128)
				.map((target) => ({ run: target.domain.run, socket: target.socket, identity: target.identity })),
			knownParents: queue.slice(0, 128).map((parent) => ({
				run: parent.domain.run,
				identity: parent.identity,
				walked: parent.walked,
				target: parent.target,
			})),
		});
	if (errors.length) throw new AggregateError(errors, "Native lineage proof/cancellation failed; retain HOME");
}

const processExitObserver = String.raw`
import os, select, signal, sys
pid = int(sys.argv[1])
expected = sys.argv[2]
try:
    fd = os.pidfd_open(pid)
except ProcessLookupError:
    raise RuntimeError("No positive original child exit witness for unbound process")
try:
    try:
        with open(f"/proc/{pid}/stat") as stat:
            start = stat.read().rsplit(")", 1)[1].split()[19]
    except FileNotFoundError:
        raise RuntimeError("Cannot bind original native process identity")
    if f"proc:{start}" != expected:
        raise RuntimeError(f"Process identity changed: {pid}")
    print("armed", flush=True)
    while True:
        ready, _, _ = select.select([fd, sys.stdin], [], [])
        if fd in ready:
            break
        command = sys.stdin.readline()
        if command != "kill\n":
            raise RuntimeError("Exit observer lost its owner")
        try:
            signal.pidfd_send_signal(fd, signal.SIGKILL)
        except ProcessLookupError:
            pass
        select.select([fd], [], [])
        break
finally:
    os.close(fd)
`;

type ExitObservation = { closed: Promise<void>; cancel(): void; stop(): void };
const childClosures = new Map<ChildProcess, Promise<void>>();

function trackChild(child: ChildProcess): Promise<void> {
	const closed = new Promise<void>((resolveClose) => child.once("close", () => resolveClose()));
	childClosures.set(child, closed);
	return closed;
}

function bounded<T>(promise: Promise<T>, label: string, cancel: () => void): Promise<T> {
	return new Promise<T>((resolveResult, reject) => {
		const timer = setTimeout(() => {
			const timeout = new Error(`Timed out waiting for ${label}`);
			try {
				cancel();
			} catch (error) {
				reject(new AggregateError([timeout, error], `Timeout/cancellation failed for ${label}`));
				return;
			}
			reject(timeout);
		}, 5000);
		promise.then(resolveResult, reject).finally(() => clearTimeout(timer));
	});
}

async function observeProcessExit(pid: number, expected: string): Promise<ExitObservation> {
	if (process.platform !== "linux") throw new Error("This daemon regression fixture requires Linux pidfd support");
	const python = process.env.PRIME_AGENT_KERNEL_PYTHON ?? "python3";
	const observer = spawn(python, ["-c", processExitObserver, String(pid), expected], {
		stdio: ["pipe", "pipe", "pipe"],
	});
	let stderr = "";
	let closed = false;
	observer.stderr.on("data", (chunk: Buffer) => {
		stderr += chunk.toString();
	});
	const lines = createInterface({ input: observer.stdout });
	let spawnError: Error | undefined;
	let inputError: Error | undefined;
	observer.once("error", (error) => {
		spawnError = error;
	});
	observer.stdin.on("error", (error) => {
		inputError = error;
	});
	const exit = new Promise<void>((resolveClose, reject) => {
		observer.once("close", (code) => {
			closed = true;
			lines.close();
			if (spawnError) reject(spawnError);
			// Exit code 0 is accepted only after identity binding and pidfd termination.
			else if (code === 0) resolveClose();
			else
				reject(
					new Error(
						`Exit observer for ${pid} failed (${code}): ${stderr}${inputError ? `; input: ${inputError.message}` : ""}`,
					),
				);
		});
	});
	void exit.catch(() => undefined);
	const armed = new Promise<void>((resolveArmed, reject) => {
		lines.once("line", (line) => {
			if (line === "armed") resolveArmed();
			else reject(new Error(`Invalid exit-observer acknowledgement for ${pid}`));
		});
		exit.then(() => reject(new Error(`Exit observer ${pid} closed before acknowledgement`)), reject);
	});
	const cancel = () => {
		if (!closed && observer.stdin.writable) observer.stdin.end("kill\n");
	};
	try {
		await bounded(armed, `exit observer ${pid} to arm`, () => observer.kill("SIGKILL"));
	} catch (error) {
		const failures: unknown[] = [error];
		const stopObserver = () => {
			try {
				observer.kill("SIGKILL");
			} catch (stopError) {
				failures.push(stopError);
			}
		};
		stopObserver();
		try {
			await bounded(exit, "failed exit observer to close", stopObserver);
		} catch (cleanupError) {
			failures.push(cleanupError);
		}
		throw new AggregateError(failures, "Exit observer arm/close failed");
	}
	return {
		closed: exit,
		cancel,
		stop: () => {
			if (!closed) observer.kill("SIGKILL");
		},
	};
}

async function removeRootsAfterExit(observations: ExitObservation[], roots: Iterable<string>): Promise<void> {
	await bounded(Promise.all(observations.map((entry) => entry.closed)), "fixture processes to exit", () => {
		const failures: unknown[] = [];
		for (const entry of observations) {
			try {
				entry.cancel();
			} catch (error) {
				failures.push(error);
			}
		}
		if (failures.length) throw new AggregateError(failures, "Process cancellation failed");
	});
	for (const root of roots) rmSync(root, { recursive: true, force: true });
}

afterEach(async () => {
	const roots = [...tempRoots];
	tempRoots.clear();
	const errors: unknown[] = [...nativeDiscoveryErrors];
	const strictRoots = roots.filter((root) => nativeRoots.some((entry) => entry.domain.births.startsWith(`${root}/`)));
	for (const root of roots) requireOwnedTempRoot(root);
	for (const child of children) {
		if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
	}
	try {
		await bounded(Promise.all(childClosures.values()), "CLI children to close", () => {
			const failures: unknown[] = [];
			for (const child of children) {
				try {
					child.kill("SIGKILL");
				} catch (error) {
					failures.push(error);
				}
			}
			if (failures.length) throw new AggregateError(failures, "CLI cancellation failed");
		});
	} catch (error) {
		errors.push(error);
	} finally {
		for (const child of children) {
			if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
		}
		try {
			await bounded(Promise.all(childClosures.values()), "killed CLI children to close", () => {
				const failures: unknown[] = [];
				for (const child of children) {
					try {
						child.kill("SIGKILL");
					} catch (error) {
						failures.push(error);
					}
				}
				if (failures.length) throw new AggregateError(failures, "Post-kill CLI cancellation failed");
			});
		} catch (error) {
			errors.push(error);
		}
		children.clear();
		childClosures.clear();
	}
	while (harnesses.length > 0) {
		const harness = harnesses.pop()!;
		requireOwnedTempRoot(harness.tempDir);
		harness.cleanup({ removeTempDir: false });
	}
	const clients: DaemonClient[] = [];
	const observations: ExitObservation[] = [];
	try {
		for (const socketPath of daemonSockets) {
			const socket = normalizeSocketPath(socketPath);
			const client = new DaemonClient(socket);
			clients.push(client);
			await client.connect();
			const hello = await client.waitForHello();
			if (!hello.supervisorPid || !hello.supervisorProcessStartId) throw new Error("Missing daemon identity");
			observations.push(await observeProcessExit(hello.supervisorPid, hello.supervisorProcessStartId));
		}
		// Ordinary disposal owns direct resources, not a complete descendant ledger.
		// Only the explicit native controls below enroll roots in the strict collector.
		await closeNativeLineage([], async () => {
			for (const client of clients) {
				const result = await client.request({ type: "shutdown" }, 5000);
				if (!result.success) throw new Error(result.error);
			}
			await removeRootsAfterExit(observations, []);
		});
	} catch (error) {
		errors.push(error);
	} finally {
		for (const observation of observations) {
			try {
				observation.cancel();
			} catch (error) {
				errors.push(error);
			}
		}
		try {
			const settled = await bounded(
				Promise.allSettled(observations.map((entry) => entry.closed)),
				"direct observers to close",
				() => {
					const failures: unknown[] = [];
					for (const observation of observations) {
						try {
							observation.stop();
						} catch (error) {
							failures.push(error);
						}
					}
					if (failures.length) throw new AggregateError(failures, "Direct observer cancellation failed");
				},
			);
			for (const result of settled) if (result.status === "rejected") errors.push(result.reason);
		} catch (error) {
			errors.push(error);
		}
		for (const client of clients) {
			try {
				client.close();
			} catch (error) {
				errors.push(error);
			}
		}
		reportNativeCleanupDiagnostic(errors, {
			phase: "fixture-cleanup-boundary",
			roots: roots.slice(0, 128),
			domains: [...birthDomains].slice(0, 128).map(([agentDir, domain]) => ({
				agentDir,
				run: domain.run,
				births: domain.births,
				statuses: domain.statuses,
			})),
			sockets: [...socketDomains].slice(0, 128).map(([socket, domain]) => ({ socket, run: domain.run })),
			nativeRoots: nativeRoots.slice(0, 128).map((entry) => ({ run: entry.domain.run, identity: entry.identity })),
		});
		daemonSockets.clear();
		nativeRoots.length = 0;
		nativeDiscoveryErrors.length = 0;
		birthDomains.clear();
		socketDomains.clear();
	}
	// Strict controls keep their positive-removal contract. Ordinary HOME is retained
	// until the owning container's namespace, wait, streams and resources have settled.
	if (errors.length === 0) {
		try {
			for (const root of strictRoots) rmSync(root, { recursive: true, force: true });
		} catch (error) {
			errors.push(error);
		}
	}
	if (errors.length > 0)
		throw new AggregateError(
			errors,
			`Fixture cleanup failed; HOME removal withheld or incomplete: ${roots.join(", ")}`,
		);
});

interface CliResult {
	code: number | null;
	signal: NodeJS.Signals | null;
	stdout: string;
	stderr: string;
}

async function runCli(
	args: string[],
	options: {
		agentDir: string;
		cwd?: string;
		stdin?: string;
		baseEnvironment?: NodeJS.ProcessEnv;
		environment?: NodeJS.ProcessEnv;
		entrypoint?: string;
		nativeProof?: boolean;
	},
): Promise<CliResult> {
	const domain = options.nativeProof ? birthDomain(options.agentDir) : undefined;
	const socketIndex = args.indexOf("--daemon-socket");
	if (domain && socketIndex !== -1 && args[socketIndex + 1]) {
		const socket = normalizeSocketPath(args[socketIndex + 1]!);
		const prior = socketDomains.get(socket);
		if (prior && prior !== domain) throw new Error("Socket reused across native proof run domains");
		socketDomains.set(socket, domain);
	}
	const child = spawn(process.execPath, [tsxPath, options.entrypoint ?? cliPath, ...args], {
		cwd: options.cwd,
		env: {
			...(options.baseEnvironment ?? process.env),
			TSX_TSCONFIG_PATH: repoTsconfigPath,
			[ENV_AGENT_DIR]: options.agentDir,
			PI_SKIP_VERSION_CHECK: "1",
			PRIME_AGENT_INTERNAL_LEGACY_OWNED_WORKER_FRONTEND: "0",
			PRIME_AGENT_INTERNAL_DAEMON_WORKER: undefined,
			PRIME_AGENT_INTERNAL_DAEMON_WORKER_TOKEN: undefined,
			PRIME_AGENT_INTERNAL_DAEMON_WORKER_ACTIVE_SESSION_ID: undefined,
			PRIME_AGENT_INTERNAL_DAEMON_SUPERVISOR_SOCKET: undefined,
			PRIME_AGENT_INTERNAL_DAEMON_WORKER_RECOVERY_JOURNAL: undefined,
			RLM_DEPTH: undefined,
			RLM_MAX_DEPTH: undefined,
			...options.environment,
			...(domain ? birthEnvironment(domain) : {}),
		},
		stdio: ["pipe", "pipe", "pipe"],
	});
	children.add(child);
	const nativeClosed = trackChild(child);
	try {
		if (domain) {
			if (!child.pid) throw new Error("Missing initial CLI PID");
			nativeRoots.push({
				identity: { pid: child.pid, start: readNativeStart(child.pid) },
				domain,
				closed: nativeClosed,
			});
		}
	} catch {
		nativeDiscoveryErrors.push(new Error("Unbound initial CLI native identity"));
	}
	let stdout = "";
	let stderr = "";
	child.stdout?.on("data", (chunk: Buffer) => {
		stdout += chunk.toString("utf8");
	});
	child.stderr?.on("data", (chunk: Buffer) => {
		stderr += chunk.toString("utf8");
	});
	child.stdin?.end(options.stdin ?? "");
	const exit = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolveExit, reject) => {
		const timeout = setTimeout(() => {
			child.kill("SIGKILL");
			reject(new Error(`CLI timed out\n${stderr}`));
		}, 20_000);
		child.once("close", (code, signal) => {
			clearTimeout(timeout);
			resolveExit({ code, signal: signal as NodeJS.Signals | null });
		});
	});
	children.delete(child);
	return { ...exit, stdout, stderr };
}

async function startPapi29Daemon() {
	const root = realpathSync(mkdtempSync(join(tmpdir(), "prime-papi29-")));
	tempRoots.add(root);
	const agentDir = join(root, "agent");
	const socketPath = join(root, "daemon.sock");
	daemonSockets.add(socketPath);
	const bootstrap = join(root, "supervisor-bootstrap.mts");
	writeFileSync(
		bootstrap,
		`import { ensureInteractiveDaemonRunning } from ${JSON.stringify(resolve(__dirname, "../../../src/cli/daemon-launch.ts"))};
		import { DaemonClient } from ${JSON.stringify(resolve(__dirname, "../../../src/modes/daemon/daemon-client.ts"))};
		process.argv[1] = ${JSON.stringify(cliPath)};
		await ensureInteractiveDaemonRunning(${JSON.stringify(socketPath)}, ${JSON.stringify(root)});
		const client = new DaemonClient(${JSON.stringify(socketPath)});
		try {
			await client.connect();
			const hello = await client.waitForHello();
			if (typeof hello.supervisorPid !== "number" || hello.supervisorPid <= 0) throw new Error("Missing native supervisor identity");
			console.log(JSON.stringify(hello));
		} finally { client.close(); }
		`,
	);
	const boot = await runCli([], { agentDir, entrypoint: bootstrap });
	expect(boot, boot.stderr).toMatchObject({ code: 0 });
	const hello: unknown = JSON.parse(boot.stdout);
	expect(hello).toMatchObject({ protocol: { version: DAEMON_PROTOCOL_VERSION } });

	const config = {
		agentDir,
		cwd: root,
		provider: "faux",
		model: "faux",
		extensions: [fauxExtensionPath],
		noTools: true,
		noSkills: true,
		noContextFiles: true,
		telemetryDisabled: true as const,
	};
	return { root, agentDir, socketPath, config };
}

async function expectFreshRoot(summary: SessionSummary, cwd: string) {
	expect(summary).toMatchObject({ cwd, runtimeKind: "top-level", rlmDepth: 0, messageCount: 0 });
	expect(summary.rosterParentSessionPath).toBeUndefined();
	expect(summary.parentSessionPath).toBeUndefined();
	expect(summary.rlmChildId).toBeUndefined();
	const saved = await readSessionInfo(summary.sessionFile!);
	expect(saved).toMatchObject({ id: summary.sessionId, cwd, messageCount: 0 });
	expect(saved?.rosterParentSessionPath).toBeUndefined();
}

async function runRpc(
	commands: unknown[],
	options: { trailingNewline?: boolean } = {},
): Promise<{ stdout: object[]; stderr: string }> {
	const child = spawn(process.execPath, [tsxPath, fixturePath], {
		env: { ...process.env, TSX_TSCONFIG_PATH: repoTsconfigPath },
		stdio: ["pipe", "pipe", "pipe"],
	});
	children.add(child);
	trackChild(child);
	let stdout = "";
	let stderr = "";
	child.stdout?.on("data", (chunk: Buffer) => {
		stdout += chunk.toString("utf8");
	});
	child.stderr?.on("data", (chunk: Buffer) => {
		stderr += chunk.toString("utf8");
	});
	const input = commands.map((command) => JSON.stringify(command)).join("\n");
	child.stdin?.end(options.trailingNewline === false ? input : `${input}\n`);
	const exit = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolveExit, reject) => {
		const timeout = setTimeout(() => reject(new Error(`RPC fixture timed out\n${stderr}`)), 10_000);
		child.once("close", (code, signal) => {
			clearTimeout(timeout);
			resolveExit({ code, signal: signal as NodeJS.Signals | null });
		});
	});
	children.delete(child);
	expect(exit).toEqual({ code: 0, signal: null });
	return {
		stdout: stdout
			.trim()
			.split("\n")
			.filter(Boolean)
			.map((line) => JSON.parse(line) as object),
		stderr,
	};
}

describe("ENG-4685 daemon-backed client modes", () => {
	it("PAPI-41 harness disposal retains files only when explicitly deferred", async () => {
		const retained = await createHarness();
		harnesses.push(retained);
		tempRoots.add(retained.tempDir);
		const marker = join(retained.tempDir, "retained.json");
		writeFileSync(marker, '{"retained":true}');
		try {
			retained.cleanup({ removeTempDir: false });
			expect(JSON.parse(readFileSync(marker, "utf8"))).toEqual({ retained: true });
			expect(getApiProvider(retained.faux.api)).toBeUndefined();
		} finally {
			retained.session.dispose();
		}
		const removed = await createHarness();
		harnesses.push(removed);
		tempRoots.add(removed.tempDir);
		try {
			removed.cleanup();
			expect(existsSync(removed.tempDir)).toBe(false);
			expect(getApiProvider(removed.faux.api)).toBeUndefined();
		} finally {
			removed.session.dispose();
		}
	});

	it("PAPI-41 native TSX wrapper carries child birth and ACK through actual exit", async () => {
		const root = realpathSync(mkdtempSync(join(tmpdir(), "prime-papi41-tsx-")));
		tempRoots.add(root);
		const agentDir = join(root, "agent");
		const result = await runCli(["--version"], { agentDir, nativeProof: true });
		expect(result.code, result.stderr).toBe(0);
		const entry = nativeRoots.find((candidate) => candidate.domain === birthDomains.get(agentDir));
		if (!entry) throw new Error("Missing exact TSX native root");
		await entry.closed;
		expect(readClosedParent(entry.identity, entry.domain).length).toBeGreaterThan(0);
		await closeNativeLineage([], async () => {});
	});

	const nativeControlMutations = {
		"native-return-witness": {
			before: "const originalSpawn = cp.spawn;",
			after: 'const nativeSpawn = cp.spawn;\nconst originalSpawn = function(...args) {\n  const child = Reflect.apply(nativeSpawn, this, args);\n  globalThis[Symbol.for("papi41-control-native-return")] = child;\n  return child;\n};',
		},
		"missing-original-exit": {
			before: '    child.once("exit", (code, signal) => {',
			after: '    (function omitOriginalExitWitness() {})("exit", (code, signal) => {',
		},
		"malformed-original-exit": {
			before: 'JSON.stringify({ version: 1, run, kind: "exit", seq: birthSeq, parent: me,',
			after: 'JSON.stringify({ version: 0, run, kind: "exit", seq: birthSeq, parent: me,',
		},
		"mismatched-original-exit": {
			before: 'JSON.stringify({ version: 1, run, kind: "exit", seq: birthSeq, parent: me,',
			after: 'JSON.stringify({ version: 1, run, kind: "exit", seq: birthSeq + 1, parent: me,',
		},
		"uncertain-original-exit": {
			before: "child: identity, code, signal, ...attribution })",
			after: "child: identity, code: null, signal: null, ...attribution })",
		},
		"broken-open-ledger": {
			before: "function emit(record) {\n  const bytes =",
			after: 'function emit(record) {\n  if (record.kind === "birth") fs.closeSync(ledgerFd);\n  const bytes =',
		},
		"omitted-final-record": {
			before: "function emit(record) {\n  const bytes =",
			after: 'function emit(record) {\n  if (record.kind === "birth") return;\n  const bytes =',
		},
		"missing-self-ack": {
			before: '  fs.writeFileSync(path.join(statuses, key + ".ack.json"), JSON.stringify({',
			after: '  (process.argv[1] ? fs.writeFileSync : function omitChildAck() {})(path.join(statuses, key + ".ack.json"), JSON.stringify({',
		},
		"mismatched-self-ack": {
			before: "    version: 1, run, identity: me, installed: true, ...fields(process.env),",
			after: '    version: 1, run, identity: me, installed: true, ...fields(process.env), instance: process.argv[1] ? fields(process.env).instance : "control-mismatched-instance",',
		},
	};
	it.each([
		{ name: "healthy", change: null, rejection: null },
		{
			name: "missing original child exit witness",
			change: "missing-original-exit",
			rejection: /No positive original child exit witness/,
		},
		{
			name: "malformed original child exit witness",
			change: "malformed-original-exit",
			rejection: /Malformed\/mismatched original child exit witness/,
		},
		{
			name: "mismatched original child exit witness",
			change: "mismatched-original-exit",
			rejection: /Malformed\/mismatched original child exit witness/,
		},
		{
			name: "uncertain original child exit witness",
			change: "uncertain-original-exit",
			rejection: /Malformed\/mismatched original child exit witness/,
		},

		{ name: "missing child ACK", change: "missing-self-ack", rejection: /ENOENT.*ack\.json/ },
		{ name: "mismatched child attribution", change: "mismatched-self-ack", rejection: /Child preload ACK disagrees/ },
		{ name: "broken OPEN ledger FD", change: "broken-open-ledger", rejection: /Native recorder dirty\/failed latch/ },
		{
			name: "omitted final birth",
			change: "omitted-final-record",
			rejection: /Missing\/unbounded native birth records/,
		},
	] as const)("PAPI-41 native recorder control: $name", async ({ name, change, rejection }) => {
		const root = realpathSync(mkdtempSync(join(tmpdir(), "prime-papi41-native-")));
		tempRoots.add(root);
		const agentDir = join(root, "agent");
		const domain = birthDomain(agentDir);
		let preload = readFileSync(birthPreloadPath, "utf8");
		for (const key of [
			"native-return-witness",
			...(change ? [change] : []),
		] as (keyof typeof nativeControlMutations)[]) {
			const mutation = nativeControlMutations[key];
			if (preload.split(mutation.before).length !== 2) throw new Error("Non-unique native control mutation");
			preload = preload.replace(mutation.before, mutation.after);
		}
		domain.preload = join(root, "control-preload.cjs");
		writeFileSync(domain.preload, preload);
		const app = join(root, "control-parent.cjs");
		writeFileSync(
			app,
			String.raw`"use strict";
const assert = require("node:assert/strict");
const { spawn, ChildProcess } = require("node:child_process");
// Run under the real (or one private-mutant) preload; this app itself stays unchanged.
const child = spawn(process.execPath, ["-e", 'process.stdout.write("native-work:"+process.pid)'],
  { env: process.env, stdio: ["ignore", "pipe", "pipe"] });
assert(child instanceof ChildProcess);
assert(child.pid > 0);
if (globalThis[Symbol.for("papi41-control-native-return")])
  assert.equal(child, globalThis[Symbol.for("papi41-control-native-return")]);
let output = "", stderr = "";
child.stdout.on("data", chunk => { output += chunk; });
child.stderr.on("data", chunk => { stderr += chunk; });
child.once("error", error => { throw error; });
child.once("close", (code, signal) => {
  assert.equal(code, 0);
  assert.equal(signal, null);
  assert.equal(stderr, "");
  assert.equal(output, "native-work:" + child.pid);
  process.stdout.write(JSON.stringify({ childPid: child.pid, code,
    originalHandle: !globalThis[Symbol.for("papi41-control-native-return")] ||
      child === globalThis[Symbol.for("papi41-control-native-return")], observed: "actual-child-close" }) + "\n");
});
`,
		);
		const child = spawn(process.execPath, [app], {
			env: { ...process.env, ...birthEnvironment(domain) },
			stdio: ["ignore", "pipe", "pipe"],
		});
		children.add(child);
		const closed = trackChild(child);
		if (!child.pid) throw new Error("Missing native control PID");
		const entry: NativeRoot = { identity: { pid: child.pid, start: readNativeStart(child.pid) }, domain, closed };
		nativeRoots.push(entry);
		let stdout = "";
		let stderr = "";
		child.stdout.on("data", (chunk: Buffer) => {
			stdout += chunk.toString();
		});
		child.stderr.on("data", (chunk: Buffer) => {
			stderr += chunk.toString();
		});
		await bounded(closed, "native control root CLOSE", () => child.kill("SIGKILL"));
		expect(child.exitCode, stderr).toBe(0);
		expect(child.signalCode).toBeNull();
		expect(stderr).toBe("");
		const receipt = JSON.parse(stdout);
		expect(receipt).toMatchObject({ code: 0, originalHandle: true, observed: "actual-child-close" });
		expect(Number.isInteger(receipt.childPid) && receipt.childPid > 0).toBe(true);
		const key = nativeKey(entry.identity);
		const latch = readFileSync(join(domain.statuses, `${key}.status`), "utf8");
		if (change === "broken-open-ledger") expect(latch).toBe("20000000001");
		if (change === "omitted-final-record") {
			expect(latch).toBe("00000000001");
			expect(readFileSync(join(domain.births, `${key}.jsonl`), "utf8")).toBe("");
		}
		if (change?.includes("original-exit")) {
			const births = readClosedParent(entry.identity, domain);
			expect(births).toHaveLength(1);
			expect(births[0]!.child.pid).toBe(receipt.childPid);
			expect(readClosedParent(births[0]!.child, domain, births[0])).toHaveLength(0);
		}
		if (rejection) {
			const failure: unknown = await closeNativeLineage([], async () => {}).then(
				() => null,
				(error: unknown) => error,
			);
			if (!(failure instanceof AggregateError)) throw new Error("Expected actual native proof rejection");
			expect(
				failure.errors
					.flatMap((error: unknown) =>
						error instanceof AggregateError
							? error.errors.map((cause: unknown) => String(cause))
							: [String(error)],
					)
					.join("\n"),
			).toMatch(rejection);
			expect(existsSync(root)).toBe(true);
			// Only this reviewed two-process app completed. Keep the failed proof's HOME intact.
			const index = nativeRoots.indexOf(entry);
			if (index < 0 || birthDomains.get(agentDir) !== domain) throw new Error("Native control ownership changed");
			nativeRoots.splice(index, 1);
			birthDomains.delete(agentDir);
			tempRoots.delete(root);
		} else {
			await closeNativeLineage([], async () => {});
		}
		console.error(
			"PAPI-41 NATIVE CONTROL",
			JSON.stringify({
				name,
				root,
				identity: entry.identity,
				child: receipt.childPid,
				latch,
				retained: Boolean(rejection),
				preloadHash: createHash("sha256").update(preload).digest("hex"),
			}),
		);
	});

	it.each([
		{ name: "prearmed catalog survives exact receipt loss after native exit", late: false },
		{ name: "late catalog birth retains HOME after native exit and exact receipt loss", late: true },
	])("PAPI-41 native catalog control: $name", async ({ name, late }) => {
		const root = realpathSync(mkdtempSync(join(tmpdir(), "prime-papi41-catalog-")));
		tempRoots.add(root);
		const agentDir = join(root, "agent");
		const domain = birthDomain(agentDir);
		const app = join(root, "catalog-parent.ts");
		const catalogSource = resolve(__dirname, "../../../src/modes/daemon/daemon-catalog-process.ts");
		writeFileSync(
			app,
			`import { ChildProcess } from "node:child_process";
import { DaemonCatalogClient } from ${JSON.stringify(catalogSource)};
type Birth = { version: number; run: string; seq: number; kind: string;
  parent: { pid: number; start: string }; child: { pid: number; start: string };
  launcher: string; inherited: boolean; role: string; socket: string | null; instance: string | null };
const catalog = new DaemonCatalogClient((message) => process.stderr.write(message + "\\n"));
let original: ChildProcess | undefined;
let originalExit: Promise<{ code: number | null; signal: NodeJS.Signals | null }> | undefined;
let reaped = false;
let diagnosticCount = 0;
function catalogStage(stage: string, code?: number | null, signal?: NodeJS.Signals | null): void {
  try {
    if (diagnosticCount >= 32) return;
    diagnosticCount++;
    console.error("PAPI-41 CATALOG APP STAGE", JSON.stringify({
      stage: stage.slice(0, 1024), run: process.env.PAPI41_BIRTH_RUN?.slice(0, 1024),
      parentPid: process.pid, childPid: original?.pid, code,
      signal: signal?.slice(0, 1024),
    }));
  } catch {}
}
async function command(value: unknown): Promise<void> {
  if (value === "start-catalog") {
    if (original) throw new Error("Catalog already started");
    await catalog.start();
    const handle: unknown = Reflect.get(catalog, "child");
    if (!(handle instanceof ChildProcess) || !handle.pid || handle.exitCode !== null || handle.signalCode !== null)
      throw new Error("Missing live original catalog ChildProcess");
    original = handle;
    originalExit = new Promise((resolveExit) => handle.once("exit", (code, signal) => {
      catalogStage("original-native-exit-callback", code, signal);
      resolveExit({ code, signal });
    }));
    process.send?.({ type: "catalog-ready", parentPid: process.pid, childPid: handle.pid });
  } else if (typeof value === "object" && value !== null && "type" in value && value.type === "stop-catalog") {
    const birth = (value as { birth?: Birth }).birth;
    if (!original || !originalExit || reaped || !birth || birth.version !== 1 || birth.kind !== "birth" ||
        birth.run !== process.env.PAPI41_BIRTH_RUN || birth.parent?.pid !== process.pid ||
        typeof birth.parent?.start !== "string" || !/^proc:\\d+$/.test(birth.parent.start) ||
        birth.child?.pid !== original.pid || typeof birth.child?.start !== "string" || !/^proc:\\d+$/.test(birth.child.start) ||
        !Number.isInteger(birth.seq) || birth.seq < 1 || birth.seq > 128 || birth.launcher !== "node" ||
        birth.inherited !== true || birth.role !== "catalog" ||
        !(birth.socket === null || typeof birth.socket === "string") ||
        !(birth.instance === null || typeof birth.instance === "string"))
      throw new Error("Original catalog exit binding mismatch");
    catalogStage("stop-binding-validated");
    catalogStage("catalog-stop-await-enter");
    await catalog.stop();
    catalogStage("catalog-stop-await-return");
    const result = await originalExit;
    catalogStage("original-exit-await-return", result.code, result.signal);
    reaped = true;
    catalogStage("catalog-exited-send-attempt", result.code, result.signal);
    process.send?.({ type: "catalog-exited", birth, childPid: original.pid, ...result });
  } else if (value === "cancel-control") {
    if (original && originalExit) {
      if (original.exitCode === null && original.signalCode === null) original.kill("SIGKILL");
      await originalExit;
    }
    process.exit(0);
  } else if (value === "exit-parent" && reaped) {
    process.exit(0);
  } else {
    throw new Error("Unexpected catalog control command");
  }
}
process.on("message", (value: unknown) => { void command(value).catch((error: unknown) => {
  catalogStage("command-catch");
  process.send?.({ type: "control-error", message: error instanceof Error ? error.message : "Unknown control error" });
}); });
process.send?.("parent-ready");
`,
		);
		const child = spawn(process.execPath, [tsxPath, app], {
			env: {
				...process.env,
				TSX_TSCONFIG_PATH: repoTsconfigPath,
				[ENV_AGENT_DIR]: agentDir,
				...birthEnvironment(domain),
			},
			stdio: ["ignore", "pipe", "pipe", "ipc"],
		});
		children.add(child);
		const closed = trackChild(child);
		const parentReady = createDeferred<void>();
		const catalogReady = createDeferred<{ parentPid: number; childPid: number }>();
		const catalogExited = createDeferred<unknown>();
		void parentReady.promise.catch(() => undefined);
		void catalogReady.promise.catch(() => undefined);
		void catalogExited.promise.catch(() => undefined);
		const rejectControl = (error: Error) => {
			parentReady.reject(error);
			catalogReady.reject(error);
			catalogExited.reject(error);
		};
		const diagnosticStages: Array<{ stage: string; childPid: number | null; error?: string }> = [];
		const receiveStage = (stage: string, childPid: unknown, error?: string) => {
			try {
				if (diagnosticStages.length >= 32) return;
				const record = {
					stage: stage.slice(0, 1024),
					childPid: typeof childPid === "number" ? childPid : null,
					error: error?.slice(0, 1024),
				};
				diagnosticStages.push(record);
				console.error(
					"PAPI-41 CATALOG FIXTURE STAGE",
					JSON.stringify({ run: domain.run.slice(0, 1024), rootPid: child.pid, ...record }),
				);
			} catch {}
		};
		child.on("message", (message: unknown) => {
			if (message === "parent-ready") {
				parentReady.resolve();
				return;
			}
			if (typeof message === "object" && message !== null) {
				const value = message as Record<string, unknown>;
				if (
					value.type === "catalog-ready" &&
					typeof value.parentPid === "number" &&
					typeof value.childPid === "number"
				) {
					catalogReady.resolve({ parentPid: value.parentPid, childPid: value.childPid });
					return;
				}
				if (value.type === "catalog-exited") {
					receiveStage("catalog-exited-received", value.childPid);
					catalogExited.resolve(value);
					return;
				}
				if (value.type === "control-error" && typeof value.message === "string") {
					receiveStage("control-error-received", value.childPid, value.message);
					rejectControl(new Error(`Catalog control setup failed: ${value.message}`));
					return;
				}
			}
			rejectControl(new Error("Unexpected catalog control IPC message"));
		});
		child.once("error", rejectControl);
		let stderr = "";
		child.stdout?.resume();
		child.stderr?.on("data", (chunk: Buffer) => {
			stderr += chunk.toString();
		});
		let entry: NativeRoot | undefined;
		let inner: BirthRecord | undefined;
		let catalog: BirthRecord | undefined;
		const eventOrder: string[] = [];
		const errors: unknown[] = [];
		const startCatalog = async () => {
			if (!entry) throw new Error("Missing catalog control native root");
			child.send("start-catalog");
			const ready = await bounded(catalogReady.promise, "real catalog ready", () => child.kill("SIGKILL"));
			const roots = readParentBirths(entry.identity, domain);
			expect(roots).toHaveLength(1);
			inner = roots[0]!;
			expect(inner.role).toBe("node");
			const births = readParentBirths(inner.child, domain, inner);
			expect(births).toHaveLength(1);
			catalog = births[0]!;
			expect(catalog.role).toBe("catalog");
			if (ready.parentPid !== catalog.parent.pid || ready.childPid !== catalog.child.pid)
				throw new Error("Original catalog handle disagrees with exact birth");
			readParentBirths(catalog.child, domain, catalog);
			eventOrder.push("real-catalog-ready/original-exit-registered");
		};
		try {
			if (!child.pid || !child.stdout || !child.stderr) throw new Error("Missing catalog control process/stdio");
			entry = { identity: { pid: child.pid, start: readNativeStart(child.pid) }, domain, closed };
			nativeRoots.push(entry);
			await bounded(parentReady.promise, "catalog control parent ready", () => child.kill("SIGKILL"));
			eventOrder.push("parent-ready");
			if (!late) await startCatalog();
			const failure: unknown = await closeNativeLineage([], async () => {
				eventOrder.push("shutdown-callback-entered");
				if (late) await startCatalog();
				if (!catalog) throw new Error("Missing catalog native exit attribution");
				child.send({ type: "stop-catalog", birth: catalog });
				const message = await bounded(catalogExited.promise, "original catalog native exit", () =>
					child.kill("SIGKILL"),
				);
				if (typeof message !== "object" || message === null) throw new Error("Missing original catalog exit event");
				const actual = message as { birth?: BirthRecord; childPid?: unknown; code?: unknown; signal?: unknown };
				if (
					!actual.birth ||
					birthSignature(actual.birth) !== birthSignature(catalog) ||
					actual.childPid !== catalog.child.pid
				)
					throw new Error("Original catalog exit identity mismatch");
				eventOrder.push("original-catalog-native-exit/reaped");
				if (!hasOriginalChildExit(catalog, domain))
					throw new Error("Setup missing legitimate catalog receipt before fault");
				const receiptFile = join(domain.statuses, `${nativeKey(catalog.child)}.exit.json`);
				const receipt = JSON.parse(readFileSync(receiptFile, "utf8")) as { code: unknown; signal: unknown };
				if (receipt.code !== actual.code || receipt.signal !== actual.signal)
					throw new Error("Legitimate catalog receipt disagrees with original native exit");
				eventOrder.push("exact-legitimate-original-receipt-validated");
				rmSync(receiptFile);
				if (existsSync(receiptFile)) throw new Error("Exact catalog receipt fault did not remove receipt");
				eventOrder.push("exact-own-catalog-receipt-removed");
				console.error(
					"PAPI-41 CATALOG RECEIPT FAULT",
					JSON.stringify({
						run: domain.run,
						root,
						birth: catalog,
						code: actual.code,
						signal: actual.signal,
						receiptFile,
						eventOrder: [...eventOrder],
					}),
				);
				child.send("exit-parent");
				await bounded(closed, "catalog control original parent close", () => child.kill("SIGKILL"));
				eventOrder.push("original-root/parent-closed");
			}).then(
				() => null,
				(error: unknown) => error,
			);
			if (failure && eventOrder.at(-1) !== "original-root/parent-closed") throw failure;
			if (!inner || !catalog) throw new Error("Missing real catalog control attribution");
			expect(child.exitCode, stderr).toBe(0);
			expect(child.signalCode).toBeNull();
			expect(hasOriginalChildExit(inner, domain)).toBe(true);
			expect(readClosedParent(inner.child, domain, inner)).toHaveLength(1);
			expect(readClosedParent(catalog.child, domain, catalog)).toHaveLength(0);
			expect(eventOrder.at(-1)).toBe("original-root/parent-closed");
			expect(existsSync(join(domain.statuses, `${nativeKey(catalog.child)}.exit.json`))).toBe(false);
			if (late) {
				if (!(failure instanceof AggregateError) || failure.errors.length !== 1)
					throw new Error("Expected only late catalog original-incarnation refusal");
				const primary: unknown = failure.errors[0];
				if (!(primary instanceof AggregateError) || primary.message !== "Exit observer arm/close failed")
					throw new Error("Late catalog failed outside original native observer");
				const native: unknown = primary.errors[0];
				if (
					!(native instanceof Error) ||
					!native.message.startsWith(`Exit observer for ${catalog.child.pid} failed (`) ||
					!(
						native.message.includes(
							"RuntimeError: No positive original child exit witness for unbound process",
						) || native.message.includes(`RuntimeError: Process identity changed: ${catalog.child.pid}\n`)
					) ||
					primary.errors.length !== 2 ||
					primary.errors.some((error: unknown) => error !== native)
				)
					throw new Error("Late catalog did not fail at the exact original-incarnation boundary");
				expect(existsSync(root)).toBe(true);
			} else if (failure) {
				throw failure;
			}
		} catch (error) {
			errors.push(error);
		} finally {
			try {
				if (child.exitCode === null && child.signalCode === null) {
					if (child.connected) child.send("cancel-control");
					else child.kill("SIGKILL");
				}
			} catch (error) {
				errors.push(error);
			}
			try {
				await bounded(closed, "catalog control root to close", () => child.kill("SIGKILL"));
			} catch (error) {
				errors.push(error);
			}
		}
		if (errors.length) {
			try {
				const prefix = "PAPI-41 CATALOG STAGE FAILURE ";
				const truncated = "[diagnostic truncated]";
				const budget = 16384 - prefix.length - 1;
				const text = JSON.stringify({
					run: domain.run.slice(0, 1024),
					rootPid: child.pid,
					stages: diagnosticStages,
					eventOrder: eventOrder.slice(0, 32).map((stage) => stage.slice(0, 1024)),
					stderrTail: stderr.slice(-8192),
					errors: errors
						.slice(0, 32)
						.map((error: unknown) => (error instanceof Error ? error.message.slice(0, 1024) : "[non-Error]")),
				});
				console.error(
					prefix + (text.length > budget ? text.slice(0, budget - truncated.length) + truncated : text),
				);
			} catch {}
			nativeDiscoveryErrors.push(...errors);
			if (errors.length === 1) throw errors[0];
			throw new AggregateError(errors, "Catalog control failed; retain HOME");
		}
		try {
			if (!entry || !inner || !catalog) throw new Error("Missing proven catalog control ownership");
			const index = nativeRoots.indexOf(entry);
			if (
				index < 0 ||
				birthDomains.get(agentDir) !== domain ||
				nativeRoots.some((candidate) => candidate !== entry && candidate.domain === domain)
			)
				throw new Error("Catalog control ownership changed");
			if (!late) await removeRootsAfterExit([], [root]);
			expect(existsSync(root)).toBe(late);
			// Native root/app closure and catalog reaping are proved; auxiliary IPC never enters collector proof.
			nativeRoots.splice(index, 1);
			birthDomains.delete(agentDir);
			tempRoots.delete(root);
			console.error(
				"PAPI-41 CATALOG CONTROL",
				JSON.stringify({
					name,
					root,
					run: domain.run,
					rootIdentity: entry.identity,
					parent: inner.child,
					catalog: catalog.child,
					retained: late,
					eventOrder,
				}),
			);
		} catch (error) {
			nativeDiscoveryErrors.push(error);
			throw error;
		}
	});

	it("PAPI-41 bounded cancellation retains HOME and both cancellation failures", async () => {
		const root = realpathSync(mkdtempSync(join(tmpdir(), "prime-papi41-cancel-")));
		tempRoots.add(root);
		const pending = createDeferred<void>();
		const first = new Error("first cancellation failed");
		const second = new Error("second cancellation failed");
		const cancelled: string[] = [];
		vi.useFakeTimers();
		try {
			const result = removeRootsAfterExit(
				[
					{
						closed: pending.promise,
						cancel: () => {
							cancelled.push("first");
							throw first;
						},
						stop: () => {},
					},
					{
						closed: pending.promise,
						cancel: () => {
							cancelled.push("second");
							throw second;
						},
						stop: () => {},
					},
				],
				[root],
			).then(
				() => null,
				(error: unknown) => error,
			);
			await vi.advanceTimersByTimeAsync(5000);
			const failure = await result;
			if (!(failure instanceof AggregateError)) throw new Error("Expected bounded cancellation rejection");
			expect(failure.errors[0]).toBeInstanceOf(Error);
			expect(String(failure.errors[0])).toContain("Timed out waiting for fixture processes to exit");
			const cancellation: unknown = failure.errors[1];
			if (!(cancellation instanceof AggregateError)) throw new Error("Expected all cancellation failures");
			expect(cancellation.errors).toEqual([first, second]);
			expect(cancelled).toEqual(["first", "second"]);
			expect(existsSync(root)).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});

	it("PAPI-80 waits for process exit after socket unlink before removing HOME", async () => {
		const root = realpathSync(mkdtempSync(join(tmpdir(), "prime-papi80-exit-")));
		tempRoots.add(root);
		const child = spawn(
			process.execPath,
			[
				"-e",
				`
const fs = require("node:fs");
const server = require("node:net").createServer();
const root = process.argv[1];
const socket = root + "/held.sock";
server.listen(socket, () => process.send("listening"));
process.on("message", (command) => {
  if (command === "unlink") {
    fs.unlinkSync(socket);
    fs.mkdirSync(root + "/post-socket-writer");
    process.send("held");
  } else if (command === "probe") {
    fs.mkdirSync(root + "/post-socket-writer", { recursive: true });
    process.send("held");
  } else if (command === "exit") {
    server.close(() => process.exit(0));
  }
});
`,
				root,
			],
			{ stdio: ["ignore", "ignore", "ignore", "ipc"] },
		);
		children.add(child);
		const closed = trackChild(child);
		const message = () =>
			bounded(
				new Promise<unknown>((resolveMessage) => child.once("message", resolveMessage)),
				"held process message",
				() => child.kill("SIGKILL"),
			);
		let observation: ExitObservation | undefined;
		const errors: unknown[] = [];
		try {
			expect(await message()).toBe("listening");
			if (!child.pid) throw new Error("Missing held process PID");
			observation = await observeProcessExit(child.pid, getProcessStartId(child.pid) ?? "");
			const unlinked = message();
			child.send("unlink");
			expect(await unlinked).toBe("held");
			expect(existsSync(join(root, "held.sock"))).toBe(false);
			let removed = false;
			const cleanup = removeRootsAfterExit([observation], [root]).then(() => {
				removed = true;
			});
			const held = message();
			child.send("probe");
			expect(await held).toBe("held");
			expect(removed).toBe(false);
			expect(existsSync(join(root, "post-socket-writer"))).toBe(true);
			child.send("exit");
			await cleanup;
			expect(existsSync(root)).toBe(false);
		} catch (error) {
			errors.push(error);
		} finally {
			try {
				observation?.cancel();
				if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
				await bounded(closed, "held process to close", () => child.kill("SIGKILL"));
				await observation?.closed;
				rmSync(root, { recursive: true, force: true });
			} catch (error) {
				errors.push(error);
			}
		}
		if (errors.length === 1) throw errors[0];
		if (errors.length > 1) throw new AggregateError(errors, "Held-process assertion and cleanup failed");
	});

	it("commits owned-worker promotion once", async () => {
		const client = { id: "client-1" } as DaemonSocketClient;
		const worker = {
			descriptor: { ownerClientId: "protocol-client" },
			launchEnv: { TEST: "value" },
		};
		const persistWorker = vi.fn();
		const supervisor = Object.assign(Object.create(DaemonSupervisor.prototype), {
			protocolClientId: () => "protocol-client",
			persistWorker,
		}) as {
			promoteOwnedWorker(client: DaemonSocketClient, resident: typeof worker): Promise<void>;
		};

		await supervisor.promoteOwnedWorker(client, worker);
		await supervisor.promoteOwnedWorker(client, worker);

		expect(worker.descriptor.ownerClientId).toBeUndefined();
		expect(worker.launchEnv).toBeUndefined();
		expect(persistWorker).toHaveBeenCalledOnce();
	});

	it("rolls back owned-worker promotion when persistence fails", async () => {
		const client = { id: "client-1" } as DaemonSocketClient;
		const descriptor = { ownerClientId: "protocol-client" };
		const timer = setTimeout(() => {}, 60_000);
		const worker = {
			descriptor,
			launchEnv: { TEST: "value" },
			ownerCleanupTimer: timer,
		};
		const supervisor = Object.assign(Object.create(DaemonSupervisor.prototype), {
			protocolClientId: () => "protocol-client",
			persistWorker: () => {
				throw new Error("disk full");
			},
		}) as {
			promoteOwnedWorker(client: DaemonSocketClient, resident: typeof worker): Promise<void>;
		};

		await expect(supervisor.promoteOwnedWorker(client, worker)).rejects.toThrow("disk full");

		expect(worker.descriptor).toBe(descriptor);
		expect(worker.launchEnv).toEqual({ TEST: "value" });
		expect(worker.ownerCleanupTimer).toBe(timer);
		clearTimeout(timer);
	});

	it("runs host-owned autonomous gate retries through the shared completion loop", async () => {
		const gate = `${process.execPath} -e "process.exit(0)"`;
		const harness = await createHarness({
			autonomous: {
				enabled: true,
				maxContinuations: 2,
				gates: { commands: [gate], maxRetries: 2 },
			},
		});
		harnesses.push(harness);
		const state = (
			harness.session as unknown as {
				_autonomousState: AutonomousRuntimeState;
			}
		)._autonomousState;
		state.gateAttempts[gate] = 1;
		state.lastGateFailure = {
			command: gate,
			attempt: 1,
			exitText: "exited 1",
			output: "gate failed",
		};
		harness.setResponses([fauxAssistantMessage("I fixed the gate failure.")]);

		const status = await waitForHeadlessCompletion(harness.session);

		expect(getUserTexts(harness)).toHaveLength(1);
		expect(getUserTexts(harness)[0]).toContain("Autonomous quality gate failed");
		expect(getAssistantTexts(harness)).toEqual(["I fixed the gate failure."]);
		expect(status).toMatchObject({
			continuationsUsed: 1,
			lastGateFailure: undefined,
		});
	});

	it("resolves source subprocesses independently of a spaced runtime cwd", () => {
		const entrypoint = resolve(__dirname, "../../../src/cli.ts");
		const launch = createCliSubprocessLaunchSpec([], process.execPath, [], "packages/coding-agent/src/cli.ts");
		const environment = createCliSubprocessEnv({}, entrypoint, ["--import", "tsx"]);

		expect(launch.args[0]).toBe(resolve("packages/coding-agent/src/cli.ts"));
		expect(environment.TSX_TSCONFIG_PATH).toBe(repoTsconfigPath);
	});

	it("launches real daemon workers for every migrated client surface", async () => {
		const root = mkdtempSync(join(tmpdir(), "prime-agent-4685-clients-"));
		tempRoots.add(root);
		const agentDir = join(root, "agent dir");
		const socketPath = join(root, "daemon.sock");
		daemonSockets.add(socketPath);
		const baseArgs = [
			"--daemon-socket",
			socketPath,
			"--model",
			"faux/faux",
			"--extension",
			fauxExtensionPath,
			"--no-tools",
			"--no-skills",
			"--no-prompt-templates",
			"--no-themes",
			"--no-context-files",
		];
		const cases = [
			{ name: "print", args: ["--print"], stdin: "" },
			{ name: "json", args: ["--mode", "json"], stdin: "" },
			{ name: "rpc", args: ["--mode", "rpc"], stdin: '{"id":"state","type":"get_state"}\n' },
			{ name: "piped stdin", args: [], stdin: "   \n" },
			{ name: "no-session", args: ["--print", "--no-session"], stdin: "" },
		];

		for (const testCase of cases) {
			const result = await runCli([...baseArgs, ...testCase.args], { agentDir, stdin: testCase.stdin });
			expect(result, testCase.name).toMatchObject({ code: 0, signal: null });
			expect(result.stderr, testCase.name).not.toContain("Timed out waiting for daemon worker");
			if (testCase.name === "rpc") {
				expect(result.stdout).toContain('"command":"get_state","success":true');
			}
		}
		expect(existsSync(socketPath)).toBe(true);
	}, 90_000);

	it("PAPI-41 keeps fresh headless JSON inside --models and reports fallback on stderr", async () => {
		const root = realpathSync(mkdtempSync(join(tmpdir(), "prime-papi41-")));
		tempRoots.add(root);
		const agentDir = join(root, "agent");
		const socketPath = join(root, "daemon.sock");
		daemonSockets.add(socketPath);
		mkdirSync(agentDir);
		const modelId = "internal/papi-41-unavailable";
		const unavailable = `prime-inference/${modelId}`;
		writeFileSync(
			join(agentDir, "settings.json"),
			JSON.stringify({ defaultProvider: "prime-inference", defaultModel: modelId }),
		);
		const args = [
			"--offline",
			"--mode",
			"json",
			"--no-session",
			"--daemon-socket",
			socketPath,
			"--no-extensions",
			"--extension",
			fauxExtensionPath,
			"--no-tools",
			"--no-skills",
			"--no-prompt-templates",
			"--no-themes",
			"--no-context-files",
		];
		const options = {
			agentDir,
			cwd: root,
			baseEnvironment: {
				PATH: process.env.PATH,
				SystemRoot: process.env.SystemRoot,
				HOME: root,
				USERPROFILE: root,
				PI_OFFLINE: "1",
			},
		};

		// No prompt here: even if the scope is dropped, no real provider can receive a request.
		const empty = await runCli([...args, "--models", unavailable], options);
		expect(empty, empty.stderr).toMatchObject({ code: 1, signal: null, stdout: "" });
		expect(empty.stderr).toContain(`Configured model ${unavailable}`);

		const success = await runCli([...args, "--models", `${unavailable},faux/faux`, "scoped prompt"], options);
		expect(success, success.stderr).toMatchObject({ code: 0, signal: null });
		expect(success.stderr).toContain(`Configured model ${unavailable}`);
		expect(success.stderr).toContain("Using faux/faux");
		const events = success.stdout
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line) as object);
		expect(events).toContainEqual(
			expect.objectContaining({
				type: "message_end",
				message: expect.objectContaining({
					role: "assistant",
					provider: "faux",
					model: "faux",
					content: [{ type: "text", text: "upgrade response 1" }],
				}),
			}),
		);
		expect(events.at(-1)).toMatchObject({ type: "agent_end" });
	});

	const keyedModel = "papi41-duplicate";
	const keyedScope = `faux-keyed/${keyedModel}`;
	const mixedKeyScope = `${keyedScope},faux-other/${keyedModel}`;
	it.each([
		{ name: "bootstraps a single qualified provider", scope: keyedScope, provider: "faux-keyed" },
		{ name: "rejects a duplicate unqualified ID", scope: keyedModel },
		{ name: "rejects a mixed scope without preexisting auth", scope: mixedKeyScope },
		{ name: "keeps the authenticated provider in a mixed scope", scope: mixedKeyScope, provider: "faux-other" },
	])("PAPI-41 --api-key with fresh --models: $name", async ({ scope, provider }) => {
		const root = realpathSync(mkdtempSync(join(tmpdir(), "prime-papi41-key-")));
		tempRoots.add(root);
		const agentDir = join(root, "agent");
		const socketPath = join(root, "daemon.sock");
		daemonSockets.add(socketPath);
		const extensionPath = join(root, "providers.ts");
		const aiSource = resolve(__dirname, "../../../../ai/src/index.ts");
		const key = "papi41-test-key";
		mkdirSync(agentDir);
		writeFileSync(
			extensionPath,
			`import { fauxAssistantMessage, getApiProvider, registerFauxProvider } from ${JSON.stringify(aiSource)};
export default function(pi) {
	for (const provider of ["faux-keyed", "faux-other"]) {
		const faux = registerFauxProvider({ provider, models: [{ id: ${JSON.stringify(keyedModel)} }] });
		faux.setResponses([(_context, options) => fauxAssistantMessage(
			options?.apiKey === ${JSON.stringify(key)} ? "used CLI key" : "did not use CLI key",
		)]);
		const unavailable = () => { throw new Error("Fixture has no OAuth credentials"); };
		pi.registerProvider(provider, {
			api: faux.api,
			baseUrl: faux.getModel().baseUrl,
			models: faux.models,
			streamSimple: getApiProvider(faux.api).streamSimple,
			oauth: { name: provider, login: unavailable, refreshToken: unavailable, getApiKey: unavailable },
		});
	}
}`,
		);
		writeFileSync(
			join(agentDir, "settings.json"),
			JSON.stringify({ defaultProvider: "faux-keyed", defaultModel: keyedModel }),
		);
		const args = [
			"--offline",
			"--mode",
			"json",
			"--no-session",
			"--daemon-socket",
			socketPath,
			"--no-extensions",
			"--extension",
			extensionPath,
			"--no-tools",
			"--no-skills",
			"--no-prompt-templates",
			"--no-themes",
			"--no-context-files",
		];
		const options = {
			agentDir,
			cwd: root,
			baseEnvironment: {
				PATH: process.env.PATH,
				SystemRoot: process.env.SystemRoot,
				HOME: root,
				USERPROFILE: root,
				PI_OFFLINE: "1",
			},
		};
		if (provider === "faux-other") {
			writeFileSync(
				join(agentDir, "auth.json"),
				JSON.stringify({ "faux-other": { type: "api_key", key: "existing" } }),
			);
		}
		const result = await runCli([...args, "--models", scope, "--api-key", key, "keyed prompt"], options);
		if (!provider) {
			expect(result, result.stderr).toMatchObject({ code: 1, signal: null, stdout: "" });
			expect(result.stderr).toContain("--api-key requires a model");
			return;
		}
		expect(result, result.stderr).toMatchObject({ code: 0, signal: null });
		const events = result.stdout
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line) as object);
		expect(events).toContainEqual(
			expect.objectContaining({
				type: "message_end",
				message: expect.objectContaining({
					role: "assistant",
					provider,
					model: keyedModel,
					content: [{ type: "text", text: "used CLI key" }],
				}),
			}),
		);
		expect(events.at(-1)).toMatchObject({ type: "agent_end" });
	});

	it("PAPI-29 opens New in scope, restores Back, and keeps root New compatible", async () => {
		const { root, agentDir, socketPath, config } = await startPapi29Daemon();
		const scopeCwd = join(root, "scope");
		mkdirSync(scopeCwd);
		const client = new DaemonClient(socketPath);
		try {
			await client.connect();
			const sessionDir = join(agentDir, "sessions");
			const seed = async (label: string, rosterParentSession?: string) => {
				const manager = SessionManager.create(scopeCwd, sessionDir);
				if (rosterParentSession) manager.newSession({ rosterParentSession });
				manager.appendMessage({ role: "user", content: label, timestamp: Date.now() });
				manager.flushNow();
				const result = await client.request({
					type: "create",
					config: { ...config, cwd: scopeCwd },
					sessionPath: manager.getSessionFile()!,
				});
				if (!result.success) throw new Error(result.error);
				return result.data as SessionSummary;
			};
			const scope = await seed("Scope A");
			const other = await seed("matchonlyb", scope.sessionFile);
			expect(other.rosterParentSessionPath).toBe(scope.sessionFile);
			const services = {
				settingsManager: SettingsManager.inMemory(),
				modelRegistry: ModelRegistry.create(AuthStorage.inMemory()),
				getInitialCwd: () => root,
				getInitialSessionName: () => undefined,
				getThemes: () => [],
			};
			const opened: SessionSummary[] = [];
			const input: ((data: string) => void)[] = [];
			const terminalStarted = Array.from({ length: 11 }, () => createDeferred());
			const terminal = ProcessTerminal.prototype;
			vi.spyOn(terminal, "start").mockImplementation((onInput) => {
				input.push(onInput);
				terminalStarted[input.length - 1]?.resolve();
			});
			vi.spyOn(terminal, "stop").mockImplementation(() => {});
			for (const method of ["write", "setTitle", "hideCursor", "showCursor"] as const) {
				vi.spyOn(terminal, method).mockImplementation(() => {});
			}
			vi.stubEnv(ENV_AGENT_DIR, agentDir);
			vi.stubEnv("PI_SKIP_VERSION_CHECK", "1");
			vi.spyOn(terminal, "drainInput").mockResolvedValue();
			const view = runAgentsViewMode({
				socketPath,
				config,
				uiServices: services,
				initialSession: scope,
				initialScopeKey: { sessionId: scope.sessionId },
				createUiServicesForSession: async (session) => {
					opened.push(session);
					return services;
				},
			});
			// Await the actual terminal mounts. Sending Enter with no movement on
			// return proves which row is selected, not just which IDs are cached.
			const send = async (mount: number, data: string) => {
				await Promise.race([
					terminalStarted[mount]!.promise,
					view.then(() => {
						throw new Error("Agents view ended early");
					}),
				]);
				input[mount]!(data);
			};
			for (const key of "matchonlyb") await send(0, key);
			await send(0, "\x0e"); // Ctrl+N with a search that matches only the other session.
			await send(1, "\x1b[D"); // Back from the new chat.
			await send(2, "\r"); // Reopen the restored selection.
			await send(3, "\x1b[D");
			await send(4, "\x15"); // Clear any search before testing Left out of the scope.
			await send(4, "\x1b[D"); // Leave the restored scope; the backing chat must be A.
			await send(5, "\x1b[D");
			await send(6, "\x0e"); // Ctrl+N in the root roster.
			await send(7, "\x1b[D"); // Leave the new root empty.
			await send(8, "\r"); // The empty root must not replace a roster row.
			await send(9, "\x1b[D");
			await send(10, "\x04");
			await view;
			expect(opened).toHaveLength(5);
			expect(opened[2]!.sessionId).toBe(scope.sessionId);
			const created = opened[0]!;
			expect(created.sessionId).not.toBe(scope.sessionId);
			expect(created.sessionId).not.toBe(other.sessionId);
			expect(
				opened[1]!.sessionId,
				`Back + Enter must reopen the new session, not the search match ${other.sessionId}`,
			).toBe(created.sessionId);
			expect(created).toMatchObject({
				cwd: scopeCwd,
				runtimeKind: "top-level",
				rosterParentSessionPath: scope.sessionFile,
				rlmDepth: 0,
				messageCount: 0,
			});
			expect(created.rlmChildId).toBeUndefined();
			expect(created.parentSessionPath).toBeUndefined();
			expect(await readSessionInfo(created.sessionFile!)).toMatchObject({
				id: created.sessionId,
				cwd: scopeCwd,
				rosterParentSessionPath: scope.sessionFile,
				messageCount: 0,
			});

			const ordinary = opened[3]!;
			expect(opened.slice(0, 3).map((session) => session.sessionId)).not.toContain(ordinary.sessionId);
			expect([scope.sessionId, other.sessionId]).toContain(opened[4]!.sessionId);
			await expectFreshRoot(ordinary, root);
		} finally {
			vi.restoreAllMocks();
			vi.unstubAllEnvs();
			client.close();
		}
	});

	async function exerciseRootBack(
		protect: "none" | "named" | "stash" | "next-turn" | "late-next-turn" | "late-cron" | "late-heartbeat",
	) {
		const { root, agentDir, socketPath, config } = await startPapi29Daemon();
		const client = new DaemonClient(socketPath);
		const chatInputReady = createDeferred();
		const releasePage = createDeferred();
		const heldObservation = createDeferred();
		const releaseObservation = createDeferred();
		let classifying = false;
		let freshStateReads = 0;
		let cronReads = 0;
		let classification: boolean | undefined;
		let heldKind: string | undefined;
		const appliedAndRendered = createDeferred();
		const instrumentationFailure = createDeferred<never>();
		void instrumentationFailure.promise.catch(() => undefined);
		const opened: SessionSummary[] = [];
		const input: ((data: string) => void)[] = [];
		const mounts = Array.from({ length: 5 }, () => createDeferred());
		const viewIds = new WeakMap<AgentsViewMode, number>();
		let activeView: AgentsViewMode | undefined;
		let originatingView: AgentsViewMode | undefined;
		let viewCount = 0;
		let sequence = 0;
		let candidate: SessionSummary | undefined;
		let created: SessionSummary | undefined;
		let pageMember = false;
		let pageApplied = false;
		let createPending = false;
		const record = (event: string, data: Record<string, unknown> = {}) => {
			console.error(
				"PAPI-80 ROOT TRACE",
				JSON.stringify({
					sequence: sequence++,
					event,
					view: activeView ? viewIds.get(activeView) : undefined,
					mount: input.length - 1,
					...data,
				}),
			);
		};
		const metadata = (value: unknown): Record<string, unknown> => {
			if (!value || typeof value !== "object") return {};
			const data = value as Record<string, unknown>;
			return Object.fromEntries(
				[
					"id",
					"activeSessionId",
					"workerPid",
					"workerState",
					"workerInstanceId",
					"sessionId",
					"sessionFile",
					"path",
					"cwd",
					"lifecycle",
					"messageCount",
					"rosterParentSessionPath",
					"parentSessionPath",
					"rlmDepth",
				]
					.filter((key) => data[key] !== undefined)
					.map((key) => [key, data[key]]),
			);
		};
		let view: Promise<void> | undefined;
		try {
			await client.connect();
			const seed = async (label: string, live = false) => {
				const manager = SessionManager.create(root, join(agentDir, "sessions"));
				manager.appendMessage({ role: "user", content: label, timestamp: Date.now() });
				manager.flushNow();
				if (!live) {
					const saved = await readSessionInfo(manager.getSessionFile()!);
					if (!saved || saved.messageCount === 0) throw new Error("Missing meaningful saved seed");
					return summaryForInactiveSession(saved);
				}
				const response = await client.request({ type: "create", config, sessionPath: manager.getSessionFile()! });
				if (!response.success || !isSessionSummary(response.data)) throw new Error("Invalid seeded session");
				return response.data;
			};
			const scope = await seed("Scope A", protect === "none");
			const other = protect === "none" ? await seed("Other B") : scope;
			if (protect === "next-turn" || protect === "late-next-turn") {
				const extensionPath = join(root, "pending-next-turn.ts");
				writeFileSync(
					extensionPath,
					`import { writeFileSync } from "node:fs";
					import { fauxAssistantMessage, getApiProvider, registerFauxProvider } from ${JSON.stringify(resolve(__dirname, "../../../../ai/src/index.ts"))};
					import type { ExtensionAPI } from ${JSON.stringify(resolve(__dirname, "../../../src/index.ts"))};
					export default function (pi: ExtensionAPI) {
					const faux = registerFauxProvider({ provider: "faux", models: [{ id: "faux", reasoning: false }] });
					faux.setResponses([
						(context) => {
							writeFileSync(${JSON.stringify(join(root, "next-turn-provider-input.json"))}, JSON.stringify(context.messages));
							return fauxAssistantMessage("upgrade response 1");
						},
						...Array.from({ length: 15 }, (_, index) => fauxAssistantMessage(\`upgrade response \${index + 2}\`)),
					]);
					const api = getApiProvider(faux.api);
					if (!api) throw new Error("Faux API provider was not registered");
					pi.registerProvider("faux", {
						api: faux.api, apiKey: "faux-key", baseUrl: faux.getModel().baseUrl, streamSimple: api.streamSimple,
						models: faux.models.map((model) => ({ api: model.api, baseUrl: model.baseUrl, contextWindow: model.contextWindow,
							cost: model.cost, id: model.id, input: model.input, maxTokens: model.maxTokens, name: model.name, reasoning: model.reasoning })),
					});
					pi.registerCommand("papi80-next-turn", {
						description: "Queue context without a turn",
						handler: async () => { pi.sendMessage({ customType: "papi80-next-turn", content: "retained next-turn context", display: true }, { deliverAs: "nextTurn" }); },
					});
				}`,
				);
				config.extensions = [extensionPath];
			}
			const classify = DaemonAgentConnection.prototype.isUntouchedEmptyDraft;
			vi.spyOn(DaemonAgentConnection.prototype, "isUntouchedEmptyDraft").mockImplementation(async function (
				this: DaemonAgentConnection,
				expected,
			) {
				classifying = true;
				try {
					classification = await classify.call(this, expected);
					record("native-classification", { classification, freshStateReads, cronReads });
					return classification;
				} finally {
					classifying = false;
				}
			});
			const terminal = ProcessTerminal.prototype;
			vi.spyOn(terminal, "start").mockImplementation((onInput) => {
				input.push(onInput);
				record("terminal-start");
				mounts[input.length - 1]?.resolve();
			});
			vi.spyOn(terminal, "stop").mockImplementation(() => {});
			for (const method of ["write", "setTitle", "hideCursor", "showCursor"] as const) {
				vi.spyOn(terminal, method).mockImplementation(() => {});
			}
			vi.spyOn(terminal, "drainInput").mockResolvedValue();
			vi.stubEnv(ENV_AGENT_DIR, agentDir);
			vi.stubEnv("PI_SKIP_VERSION_CHECK", "1");
			const getInput = InteractiveMode.prototype.getUserInput;
			vi.spyOn(InteractiveMode.prototype, "getUserInput").mockImplementation(function (this: InteractiveMode) {
				const pending = getInput.call(this);
				record("chat-input-ready");
				chatInputReady.resolve();
				return pending;
			});
			const runView = AgentsViewMode.prototype.run;
			vi.spyOn(AgentsViewMode.prototype, "run").mockImplementation(function (this: AgentsViewMode) {
				activeView = this;
				viewIds.set(this, ++viewCount);
				originatingView ??= this;
				record("view-run");
				return runView.call(this).then((result) => {
					record("view-result", {
						type: result.type,
						...("summary" in result ? { summary: metadata(result.summary) } : {}),
						...("selection" in result ? { selection: metadata(result.selection) } : {}),
					});
					return result;
				});
			});
			const summaries = AgentsViewRosterStore.prototype.summaries;
			vi.spyOn(AgentsViewRosterStore.prototype, "summaries").mockImplementation(function (
				this: AgentsViewRosterStore,
			) {
				const values = summaries.call(this);
				const candidates = values.filter(
					(session) =>
						createPending &&
						session.cwd === root &&
						session.messageCount === 0 &&
						!session.rosterParentSessionPath &&
						!session.parentSessionPath,
				);
				if (candidates.length === 1) candidate = candidates[0];
				if (candidates.length > 1)
					instrumentationFailure.reject(new Error("Ambiguous native ordinary-root candidate"));
				record("roster-read", { sessions: values.map(metadata) });
				return values;
			});
			const reconcile = agentsViewState.reconcileUnifiedSessions;
			vi.spyOn(agentsViewState, "reconcileUnifiedSessions").mockImplementation((...args) => {
				const result = reconcile(...args);
				const includesRoot = created && args[1].some((session) => session.id === created?.sessionId);
				record("reconcile-returned", { saved: args[1].map(metadata), includesRoot: Boolean(includesRoot) });
				if (activeView === originatingView && created && pageMember && includesRoot) {
					pageApplied = true;
					record("native-root-applied", { root: created.sessionId });
				}
				return result;
			});
			const renderView = AgentsViewMode.prototype.render;
			vi.spyOn(AgentsViewMode.prototype, "render").mockImplementation(function (this: AgentsViewMode, width) {
				const lines = renderView.call(this, width);
				record("view-rendered", { renderedView: viewIds.get(this), pageApplied });
				if (this === originatingView && pageApplied) appliedAndRendered.resolve();
				return lines;
			});
			const request = DaemonClient.prototype.request;
			vi.spyOn(DaemonClient.prototype, "request").mockImplementation(async function (this: DaemonClient, ...args) {
				const command = args[0];
				const requestView = activeView;
				const key = sequence;
				const isNewRoot = command.type === "create" && !command.sessionPath && !command.rosterParentSession;
				if (isNewRoot) createPending = true;
				record("request", {
					key,
					type: command.type,
					negotiated: this.hello?.serverCapabilities,
					...("activeSessionId" in command ? { activeSessionId: command.activeSessionId } : {}),
					...(command.type === "create" ? { sessionPath: command.sessionPath } : {}),
					...(command.type === "list_saved_sessions_page"
						? { anchors: command.anchors, scopeSessionId: command.scopeSessionId }
						: {}),
				});
				try {
					if (
						command.type === "list_saved_sessions_page" &&
						candidate &&
						!command.scopeSessionId &&
						command.anchors?.includes(candidate.sessionId)
					) {
						record("natural-page-held", { key, candidate: metadata(candidate) });
						await releasePage.promise;
					}
				} catch (error) {
					record("instrumentation-error", { key, type: command.type, error: String(error) });
					instrumentationFailure.reject(error instanceof Error ? error : new Error(String(error)));
					throw error;
				}
				let response: Awaited<ReturnType<typeof request>>;
				try {
					response = await request.call(this, ...args);
				} catch (error) {
					record("native-request-error", { key, type: command.type, error: String(error) });
					throw error;
				}
				try {
					if (
						classifying &&
						this !== client &&
						"activeSessionId" in command &&
						command.activeSessionId === (opened[0]?.activeSessionId ?? opened[0]?.id)
					) {
						if (command.type === "get_connection_state") freshStateReads++;
						if (command.type === "cron_list") cronReads++;
						const hold =
							(protect === "late-next-turn" &&
								command.type === "get_connection_state" &&
								freshStateReads === 1) ||
							(protect === "late-cron" && command.type === "cron_list" && cronReads === 1) ||
							(protect === "late-heartbeat" && command.type === "cron_list" && cronReads === 2);
						if (hold && !heldKind) {
							if (!response.success) throw new Error(response.error);
							expect(response.data).toMatchObject(
								command.type === "cron_list" ? { jobs: [] } : { pendingNextTurnMessageCount: 0 },
							);
							heldKind = command.type;
							record("native-observation-held", {
								type: command.type,
								freshStateReads,
								cronReads,
								data: response.data,
							});
							heldObservation.resolve();
							await releaseObservation.promise;
						}
					}
					const data =
						response.success && response.data && typeof response.data === "object"
							? (response.data as Record<string, unknown>)
							: {};
					record("response", {
						key,
						type: command.type,
						success: response.success,
						result: metadata(data),
						pendingNextTurnMessageCount: data.pendingNextTurnMessageCount,
						heartbeat: data.heartbeat,
						jobs: data.jobs,
						sessions: Array.isArray(data.sessions) ? data.sessions.map(metadata) : undefined,
					});
					if (
						command.type === "list_saved_sessions_page" &&
						created &&
						requestView === originatingView &&
						Array.isArray(data.sessions) &&
						data.sessions.some((session: unknown) => metadata(session).id === created?.sessionId)
					) {
						pageMember = true;
						record("native-page-root-member", { key, root: created.sessionId });
					}
					if (isNewRoot) {
						if (
							requestView !== originatingView ||
							!response.success ||
							!isSessionSummary(response.data) ||
							response.data.cwd !== root ||
							response.data.messageCount !== 0 ||
							response.data.rosterParentSessionPath ||
							response.data.parentSessionPath ||
							response.data.rlmDepth !== 0
						)
							throw new Error("Invalid native ordinary-root response");
						created = response.data;
						if (candidate && candidate.sessionId !== created.sessionId)
							throw new Error("Native root candidate mismatch");
						record("native-create-complete", { root: metadata(created) });
						releasePage.resolve();
						await bounded(
							appliedAndRendered.promise,
							"the originating view to apply and render the native root page",
							releasePage.resolve,
						);
						record("create-result-delivered-to-ui", { root: created.sessionId });
					}
					return response;
				} catch (error) {
					record("instrumentation-error", { key, type: command.type, error: String(error) });
					instrumentationFailure.reject(error instanceof Error ? error : new Error(String(error)));
					throw error;
				}
			});
			view = runAgentsViewMode({
				socketPath,
				config,
				initialSession: scope,
				uiServices: {
					settingsManager: SettingsManager.inMemory(),
					modelRegistry: ModelRegistry.create(AuthStorage.inMemory()),
					getInitialCwd: () => root,
					getInitialSessionName: () => undefined,
					getThemes: () => [],
				},
				createUiServicesForSession: async (session) => {
					opened.push(session);
					record("chat-opened", { session: metadata(session) });
					if (protect === "named" && opened.length === 1) {
						const named = await client.request({
							type: "set_session_name",
							activeSessionId: session.activeSessionId ?? session.id,
							name: "Protected ordinary root",
						});
						if (!named.success) throw new Error(named.error);
					}
					return {
						settingsManager: SettingsManager.inMemory({ onboardingShown: true }),
						modelRegistry: ModelRegistry.create(AuthStorage.inMemory()),
						getInitialCwd: () => root,
						getInitialSessionName: () => undefined,
						getThemes: () => [],
					};
				},
			});
			const send = async (mount: number, data: string) => {
				await Promise.race([
					mounts[mount]!.promise,
					instrumentationFailure.promise,
					view!.then(() => {
						throw new Error("Agents view ended early");
					}),
				]);
				record("input", { targetMount: mount, data });
				input[mount]!(data);
			};
			await send(0, "\x0e");
			if (protect === "stash") {
				await Promise.race([mounts[1]!.promise, instrumentationFailure.promise]);
				record("await-chat-input");
				await bounded(
					Promise.race([chatInputReady.promise, instrumentationFailure.promise]),
					"the real chat input lifecycle after fixture onboarding",
					() => {},
				);
				await send(1, "Keep this client draft");
				await send(1, "\x13");
			}
			const registerWork = async () => {
				const activeSessionId = opened[0]!.activeSessionId ?? opened[0]!.id;
				const before = await request.call(client, { type: "get_connection_state", activeSessionId });
				if (!before.success) throw new Error(before.error);
				const beforeState = before.data as AgentConnectionState;
				const registered = await request.call(
					client,
					protect === "next-turn" || protect === "late-next-turn"
						? { type: "prompt_and_wait", activeSessionId, message: "/papi80-next-turn" }
						: {
								type: protect === "late-cron" ? "cron_add" : "heartbeat_set",
								activeSessionId,
								schedule: "every 24h",
								prompt: "Retain native registered work",
							},
				);
				if (!registered.success) throw new Error(registered.error);
				const after = await request.call(client, { type: "get_connection_state", activeSessionId });
				if (!after.success) throw new Error(after.error);
				const afterState = after.data as AgentConnectionState;
				expect(beforeState.pendingNextTurnMessageCount).toBe(0);
				expect(afterState).toMatchObject({
					leafId: beforeState.leafId,
					messageCount: 0,
					isStreaming: false,
					isCompacting: false,
					sessionActions: { queuedCount: 0 },
				});
				expect(afterState.sessionActions.active).toBeFalsy();
				expect(afterState.pendingNextTurnMessageCount).toBe(
					protect === "next-turn" || protect === "late-next-turn" ? 1 : 0,
				);
				if (protect === "late-heartbeat")
					expect(afterState.heartbeat).toMatchObject({
						source: "heartbeat",
						status: "active",
						activeSessionId,
						sessionId: beforeState.sessionId,
						sessionFile: beforeState.sessionFile,
					});
				record("native-producer-registered", {
					protect,
					heldKind,
					freshStateReads,
					cronReads,
					before: beforeState,
					after: afterState,
					registered: registered.data,
				});
			};
			if (protect === "next-turn") {
				await Promise.race([mounts[1]!.promise, instrumentationFailure.promise]);
				await bounded(
					Promise.race([chatInputReady.promise, instrumentationFailure.promise]),
					"the real chat input before next-turn enqueue",
					releaseObservation.resolve,
				);
				await registerWork();
			}
			await send(1, "\x1b[D");
			if (protect === "late-next-turn" || protect === "late-cron" || protect === "late-heartbeat") {
				await bounded(
					Promise.race([heldObservation.promise, instrumentationFailure.promise]),
					"the real deferred native observation",
					releaseObservation.resolve,
				);
				await registerWork();
				releaseObservation.resolve();
			}
			await send(2, "\r");
			if (protect === "next-turn" || protect === "late-next-turn") {
				await bounded(
					Promise.race([mounts[3]!.promise, instrumentationFailure.promise]),
					"the reopened native chat before faux delivery",
					releaseObservation.resolve,
				);
				expect(opened[1]!.sessionId).toBe(opened[0]!.sessionId);
				expect(classification).toBe(false);
				const activeSessionId = opened[1]!.activeSessionId ?? opened[1]!.id;
				const originalActiveSessionId = opened[0]!.activeSessionId ?? opened[0]!.id;
				const beforeConsume = await request.call(client, { type: "get_connection_state", activeSessionId });
				record("native-next-turn-before-consume", {
					originalActiveSessionId,
					reopenedActiveSessionId: activeSessionId,
					response: beforeConsume,
				});
				try {
					expect(beforeConsume).toMatchObject({
						success: true,
						data: {
							activeSessionId,
							sessionId: opened[0]!.sessionId,
							sessionFile: opened[0]!.sessionFile,
							pendingNextTurnMessageCount: 1,
						},
					});
				} catch (failure) {
					record("native-next-turn-before-consume-failed", {
						originalActiveSessionId,
						reopenedActiveSessionId: activeSessionId,
						response: beforeConsume,
					});
					if (activeSessionId !== originalActiveSessionId) {
						try {
							const originalTarget = await request.call(
								client,
								{ type: "get_connection_state", activeSessionId: originalActiveSessionId },
								5000,
								{ recoverable: false },
							);
							record("native-next-turn-original-target", { originalActiveSessionId, response: originalTarget });
						} catch (error) {
							record("native-next-turn-original-target", {
								originalActiveSessionId,
								transportError: String(error),
							});
						}
					}
					throw failure;
				}
				const turn = await request.call(client, {
					type: "prompt_and_wait",
					activeSessionId,
					message: "Consume pending context",
				});
				if (!turn.success) throw new Error(turn.error);
				const drained = await request.call(client, { type: "get_connection_state", activeSessionId });
				expect(drained).toMatchObject({ success: true, data: { pendingNextTurnMessageCount: 0 } });
				const servedMessages: Message[] = JSON.parse(
					readFileSync(join(root, "next-turn-provider-input.json"), "utf8"),
				);
				record("native-next-turn-provider-input", { activeSessionId, messages: servedMessages });
				const servedText = servedMessages
					.filter((message) => message.role === "user")
					.map((message) =>
						typeof message.content === "string"
							? message.content
							: message.content
									.filter((part) => part.type === "text")
									.map((part) => part.text)
									.join("\n"),
					)
					.join("\n");
				expect(servedText).toContain("retained next-turn context");
				expect(servedText).toContain("Consume pending context");
				const messages = await request.call(client, { type: "get_messages", activeSessionId });
				expect(messages).toMatchObject({
					success: true,
					data: {
						messages: expect.arrayContaining([
							expect.objectContaining({
								role: "user",
								content: expect.arrayContaining([
									expect.objectContaining({ type: "text", text: "Consume pending context" }),
								]),
							}),
							expect.objectContaining({ role: "assistant", provider: "faux" }),
						]),
					},
				});
			}
			await send(3, "\x1b[D");
			await send(4, "\x04");
			await view;
			expect(opened).toHaveLength(2);
			expect(created?.sessionId).toBe(opened[0]!.sessionId);
			if (protect === "none") {
				expect([scope.sessionId, other.sessionId]).toContain(opened[1]!.sessionId);
				await expectFreshRoot(opened[0]!, root);
				expect(classification).toBe(true);
				expect(freshStateReads).toBe(2);
				expect(cronReads).toBe(2);
			} else {
				expect(opened[1]!.sessionId).toBe(opened[0]!.sessionId);
				if (
					protect === "next-turn" ||
					protect === "late-next-turn" ||
					protect === "late-cron" ||
					protect === "late-heartbeat"
				)
					expect(classification).toBe(false);
			}
		} finally {
			releaseObservation.resolve();
			releasePage.resolve();
			record("test-finally");
			vi.restoreAllMocks();
			vi.unstubAllEnvs();
			client.close();
		}
	}

	it("PAPI-80 root page Back selection", async () => exerciseRootBack("none"));
	it.each(["named", "stash"] as const)("PAPI-80 preserves an ordinary root with %s content", exerciseRootBack);

	it.each(["next-turn", "late-next-turn", "late-cron", "late-heartbeat"] as const)(
		"PAPI-80 preserves native %s work without changing the leaf or Back-Enter anchor",
		exerciseRootBack,
	);

	it("PAPI-29 accepts a schema-31 client create envelope as a fresh root", async () => {
		const { root, socketPath, config } = await startPapi29Daemon();
		// Freeze the protocol-7 / schema-31 client's create envelope. It does not
		// know about scoped_session_create or send a roster parent.
		const legacySocket = createConnection(socketPath);
		const lines = createInterface({ input: legacySocket });
		try {
			const incoming = lines[Symbol.asyncIterator]();
			const hello = JSON.parse((await incoming.next()).value!);
			expect(hello).toMatchObject({
				type: "daemon_hello",
				serverCapabilities: expect.arrayContaining(["scoped_session_create"]),
			});
			legacySocket.write(
				`${JSON.stringify({
					type: "command",
					id: "legacy-create",
					clientId: "legacy-roster-client",
					protocol: { name: "prime-agent.daemon", version: 7 },
					command: { type: "create", config },
				})}\n`,
			);
			const response = JSON.parse((await incoming.next()).value!);
			expect(response).toMatchObject({ type: "response", id: "legacy-create", command: "create", success: true });
			const legacy = response.data as SessionSummary;
			await expectFreshRoot(legacy, root);
			legacySocket.write(
				`${JSON.stringify({
					type: "command",
					id: "legacy-state",
					clientId: "legacy-roster-client",
					protocol: { name: "prime-agent.daemon", version: 7 },
					command: { type: "get_connection_state", activeSessionId: legacy.id },
				})}\n`,
			);
			const stateResponse = JSON.parse((await incoming.next()).value!);
			expect(stateResponse).toMatchObject({
				type: "response",
				id: "legacy-state",
				command: "get_connection_state",
				success: true,
				data: {
					sessionId: legacy.sessionId,
					sessionFile: legacy.sessionFile,
					messageCount: 0,
					pendingNextTurnMessageCount: 0,
				},
			});
		} finally {
			lines.close();
			legacySocket.destroy();
		}
	});

	it("keeps the rollback frontend fully off the daemon path", async () => {
		const root = mkdtempSync(join(tmpdir(), "prime-agent-4685-rollback-"));
		tempRoots.add(root);
		const agentDir = join(root, "agent");
		const socketPath = join(root, "must-not-exist.sock");
		const result = await runCli(
			[
				"--print",
				"--daemon-socket",
				socketPath,
				"--model",
				"faux/faux",
				"--extension",
				fauxExtensionPath,
				"--no-tools",
				"--no-skills",
				"--no-prompt-templates",
				"--no-themes",
				"--no-context-files",
			],
			{
				agentDir,
				environment: { PRIME_AGENT_INTERNAL_LEGACY_OWNED_WORKER_FRONTEND: "1" },
			},
		);

		expect(result).toMatchObject({ code: 0, signal: null });
		expect(existsSync(socketPath)).toBe(false);
	}, 30_000);

	it("loads headless runtime services only in the worker", async () => {
		const root = mkdtempSync(join(tmpdir(), "prime-agent-4685-services-"));
		tempRoots.add(root);
		const agentDir = join(root, "agent");
		const socketPath = join(root, "daemon.sock");
		const markerPath = join(root, "extension-loads.txt");
		const extensionPath = join(root, "load-marker.ts");
		daemonSockets.add(socketPath);
		writeFileSync(
			extensionPath,
			'import { appendFileSync } from "node:fs";\nexport default function() { appendFileSync(process.env.PRIME_AGENT_TEST_EXTENSION_LOAD_MARKER, "loaded\\n"); }\n',
		);

		const result = await runCli(
			[
				"--print",
				"--daemon-socket",
				socketPath,
				"--model",
				"faux/faux",
				"--extension",
				fauxExtensionPath,
				"--extension",
				extensionPath,
				"--no-tools",
				"--no-skills",
				"--no-prompt-templates",
				"--no-themes",
				"--no-context-files",
			],
			{
				agentDir,
				environment: { PRIME_AGENT_TEST_EXTENSION_LOAD_MARKER: markerPath },
			},
		);

		expect(result).toMatchObject({ code: 0, signal: null });
		expect(readFileSync(markerPath, "utf8").trim().split("\n")).toEqual(["loaded"]);
	}, 30_000);

	it("drains accepted RPC commands before EOF releases the connection", async () => {
		const result = await runRpc([{ id: "models", type: "get_available_models" }]);
		expect(result.stderr).toBe("");
		expect(result.stdout).toEqual([
			{
				id: "models",
				type: "response",
				command: "get_available_models",
				success: true,
				data: { models: [] },
			},
		]);
	});

	it("drains accepted RPC prompt work before EOF releases the connection", async () => {
		const result = await runRpc([{ id: "prompt", type: "prompt", message: "async-eof" }]);
		expect(result.stderr).toBe("");
		expect(result.stdout).toEqual([
			{ id: "prompt", type: "response", command: "prompt", success: true },
			{ type: "agent_start" },
			{ type: "agent_end", messages: [] },
		]);
	});

	it("drains accepted daemon RPC prompt work before EOF", async () => {
		const root = mkdtempSync(join(tmpdir(), "prime-agent-4685-rpc-eof-"));
		tempRoots.add(root);
		const socketPath = join(root, "daemon.sock");
		daemonSockets.add(socketPath);
		const result = await runCli(
			[
				"--mode",
				"rpc",
				"--no-session",
				"--daemon-socket",
				socketPath,
				"--model",
				"faux/faux",
				"--extension",
				rpcEofFauxExtensionPath,
				"--no-tools",
				"--no-skills",
				"--no-prompt-templates",
				"--no-themes",
				"--no-context-files",
			],
			{
				agentDir: join(root, "agent"),
				stdin: '{"id":"prompt","type":"prompt","message":"finish before EOF"}\n',
			},
		);

		expect(result).toMatchObject({ code: 0, signal: null, stderr: "" });
		expect(result.stdout).toContain('{"id":"prompt","type":"response","command":"prompt","success":true}');
		expect(result.stdout).toContain("rpc eof response");
		expect(result.stdout).toContain('"type":"agent_end"');
	}, 30_000);

	it("drains an unterminated final RPC command before EOF", async () => {
		const result = await runRpc([{ id: "models", type: "get_available_models" }], {
			trailingNewline: false,
		});
		expect(result.stderr).toBe("");
		expect(result.stdout).toEqual([
			{
				id: "models",
				type: "response",
				command: "get_available_models",
				success: true,
				data: { models: [] },
			},
		]);
	});

	it("returns a structured error for scalar JSON input", async () => {
		const result = await runRpc([null]);
		expect(result.stderr).toBe("");
		expect(result.stdout).toEqual([
			{
				type: "response",
				command: "parse",
				success: false,
				error: "Invalid command: expected an object with a string type",
			},
		]);
	});

	it("cancels pending extension dialogs on RPC EOF", async () => {
		const result = await runRpc([{ id: "prompt", type: "prompt", message: "extension-ui" }]);
		expect(result.stderr).toBe("");
		expect(result.stdout).toEqual([
			{
				type: "extension_ui_request",
				id: "extension-ui-1",
				method: "confirm",
				title: "Confirm",
				message: "Continue?",
			},
			{ id: "prompt", type: "response", command: "prompt", success: true },
			{ type: "agent_start" },
		]);
	});

	it("closes local RPC extension dialogs and rejects future waits", async () => {
		const bridge = createRpcExtensionUiBridge(() => {});
		const pending = bridge.uiContext.editor("Edit", "draft");

		bridge.close();

		await expect(pending).resolves.toBeUndefined();
		await expect(bridge.uiContext.editor("Edit again", "draft")).resolves.toBeUndefined();
	});

	it("isolates throwing RPC event listeners", () => {
		const client = new RpcClient();
		const observed: string[] = [];
		client.onObservedSessionEvent(() => {
			throw new Error("listener failed");
		});
		client.onObservedSessionEvent((event) => observed.push(event.type));

		(client as unknown as { handleLine(line: string): void }).handleLine(
			JSON.stringify({ type: "observed_session_closed", activeSessionId: "child" }),
		);

		expect(observed).toEqual(["observed_session_closed"]);
	});

	it("orders concurrent observation baselines before their live events", async () => {
		const result = await runRpc([
			{ id: "observe-1", type: "observe", activeSessionId: "slow-child" },
			{ id: "observe-2", type: "observe", activeSessionId: "slow-child" },
		]);
		const firstResponse = result.stdout.findIndex((record) => "id" in record && record.id === "observe-1");
		const firstEvent = result.stdout.findIndex(
			(record) => "type" in record && record.type === "observed_session_event",
		);

		expect(firstResponse).toBeGreaterThanOrEqual(0);
		expect(firstEvent).toBeGreaterThan(firstResponse);
	});

	it("preserves prompt acknowledgements before events and repeated prompts", async () => {
		const result = await runRpc([
			{ id: "prompt-1", type: "prompt", message: "one" },
			{ id: "prompt-2", type: "prompt", message: "two" },
		]);
		expect(result.stderr).toBe("");
		expect(result.stdout).toEqual([
			{ id: "prompt-1", type: "response", command: "prompt", success: true },
			{ type: "agent_start" },
			{ id: "prompt-2", type: "response", command: "prompt", success: true },
			{ type: "agent_start" },
		]);
	});

	it("preserves RPC trimming and omitted-value encoding", async () => {
		const result = await runRpc([
			{ id: "last", type: "get_last_assistant_text" },
			{ id: "name", type: "set_session_name", name: "  exact name  " },
		]);
		expect(result.stderr).toBe("");
		expect(result.stdout).toEqual([
			{ id: "last", type: "response", command: "get_last_assistant_text", success: true, data: {} },
			{ id: "name", type: "response", command: "set_session_name", success: true },
		]);
	});

	it("exposes daemon schedules, heartbeats, messaging, and observation", async () => {
		const result = await runRpc([
			{ id: "schedules", type: "list_schedules" },
			{ id: "heartbeats", type: "list_heartbeats" },
			{ id: "status", type: "agent_messages_status" },
			{ id: "message", type: "send_message", targetActiveSessionId: "child", message: "check in" },
			{ id: "observe", type: "observe", activeSessionId: "child" },
		]);

		expect(result.stderr).toBe("");
		expect(result.stdout).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					id: "schedules",
					success: true,
					data: expect.objectContaining({ jobs: expect.arrayContaining([expect.any(Object)]) }),
				}),
				expect.objectContaining({
					id: "heartbeats",
					success: true,
					data: expect.objectContaining({ heartbeats: expect.arrayContaining([expect.any(Object)]) }),
				}),
				expect.objectContaining({
					id: "status",
					success: true,
					data: expect.objectContaining({ paused: false }),
				}),
				expect.objectContaining({
					id: "message",
					success: true,
					data: expect.objectContaining({ deliveryStatus: "delivered" }),
				}),
				expect.objectContaining({
					id: "observe",
					success: true,
					data: expect.objectContaining({ messages: expect.arrayContaining([expect.any(Object)]) }),
				}),
				{
					type: "observed_session_event",
					activeSessionId: "child",
					event: { type: "agent_start" },
				},
			]),
		);
	});
});
