import { lstat, readdir, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { getSessionsDir } from "../../config.js";
import { getKernelVenvDir, kernelVenvPython } from "../../core/kernel/bootstrap.js";
import { canonicalSessionPath } from "../../core/session-lease.js";
import {
	getSessionArtifactPathForFile,
	getSessionArtifactsRoot,
	readSessionInfo,
	type SessionInfo,
} from "../../core/session-manager.js";
import { execFileHidden } from "../../utils/child-process.js";
import type {
	DaemonPersistentShell,
	DaemonPersistentShellOutput,
	DaemonPersistentShellStop,
} from "./daemon-protocol.js";
import type { RlmLedgerEdge } from "./rlm-ledger.js";

const UNAVAILABLE = "Persistent shell read unavailable";
const COMPONENT = /^[A-Za-z0-9_-]+$/;

function component(value: string): void {
	if (!COMPONENT.test(value)) throw new Error(UNAVAILABLE);
}

async function directory(path: string): Promise<boolean> {
	try {
		const info = await lstat(path);
		if (info.isSymbolicLink() || !info.isDirectory()) throw new Error(UNAVAILABLE);
		return true;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
		throw error;
	}
}

/** Exact roots attributed by saved paths and this catalog's durable spawn topology. */
export async function persistentShellCatalogRoots(
	sessionDir: string,
	saved: readonly SessionInfo[],
	edges: readonly RlmLedgerEdge[],
): Promise<ReadonlyMap<string, string | null>> {
	const selected = canonicalSessionPath(sessionDir);
	const paths = new Map(
		saved
			.filter((s) => COMPONENT.test(s.id) && canonicalSessionPath(dirname(s.path)) === selected)
			.map((s) => [canonicalSessionPath(s.path), s.id]),
	);
	const pending = [...edges];
	// Roster live edges require existing parent/child files, not a visible ancestor row.
	// Retain connected tombstones for orphan attribution; never infer IDs from filenames.
	while (pending.length) {
		let advanced = false;
		for (let i = pending.length - 1; i >= 0; i--) {
			const edge = pending[i]!;
			const parent = canonicalSessionPath(edge.parent);
			if (!paths.has(parent)) {
				if (edge.deleted) continue;
				const parentFile = await stat(parent).catch(() => undefined);
				if (!parentFile?.isFile()) continue;
			}
			const info = await readSessionInfo(edge.child);
			if (info && COMPONENT.test(info.id)) paths.set(canonicalSessionPath(edge.child), info.id);
			pending.splice(i, 1);
			advanced = true;
		}
		if (!advanced) break;
	}
	const roots = new Map<string, string | null>();
	const sourcePaths = new Map<string, string>();
	const ambiguous = new Set<string>();
	const catalogs = new Map<string, Set<string>>();
	for (const [path, id] of paths) {
		component(id);
		const root = join(getSessionArtifactPathForFile(path, id), "persistent-shells");
		if (sourcePaths.has(id) && sourcePaths.get(id) !== path) ambiguous.add(id);
		sourcePaths.set(id, path);
		roots.set(id, root);
		const parent = dirname(dirname(path));
		const dirs = catalogs.get(parent) ?? new Set<string>();
		dirs.add(dirname(path));
		catalogs.set(parent, dirs);
	}
	// Sibling catalogs can share the same physical artifact path for a duplicate ID.
	// Such a record has no unique attribution, even if one selected transcript exists.
	for (const [parent, selectedDirs] of catalogs) {
		if (!(await directory(parent))) continue;
		for (const entry of await readdir(parent, { withFileTypes: true })) {
			const dir = join(parent, entry.name);
			if (entry.name === "session-artifacts" || selectedDirs.has(dir) || !entry.isDirectory()) continue;
			for (const file of await readdir(dir, { withFileTypes: true })) {
				if (!file.isFile() || !file.name.endsWith(".jsonl")) continue;
				const info = await readSessionInfo(join(dir, file.name));
				if (
					info &&
					roots.get(info.id) === join(getSessionArtifactPathForFile(info.path, info.id), "persistent-shells")
				)
					ambiguous.add(info.id);
			}
		}
	}
	for (const id of ambiguous) roots.set(id, null);
	return roots;
}

// Follow only app-managed artifact roots and the fixed RLM child-directory layout.
async function shellRoots(
	sessionDir: string,
	catalog?: ReadonlyMap<string, string | null>,
): Promise<Map<string, string>> {
	if (!catalog) throw new Error(UNAVAILABLE);
	const artifacts = resolve(getSessionArtifactsRoot(sessionDir));
	const roots = new Map<string, string>();
	const pending = [{ path: artifacts, artifactRoot: true, attributed: false }];
	while (pending.length > 0) {
		const { path, artifactRoot, attributed } = pending.pop()!;
		if (!(await directory(path))) continue;
		for (const entry of await readdir(path, { withFileTypes: true })) {
			const artifact = artifactRoot && COMPONENT.test(entry.name);
			const child = !artifactRoot && /^sub-[0-9a-f]{8}$/.test(entry.name);
			const nested = !artifactRoot && entry.name === "session-artifacts";
			if (!artifact && !child && !nested) continue;
			if (entry.isSymbolicLink()) throw new Error(UNAVAILABLE);
			if (!entry.isDirectory()) continue;
			const next = join(path, entry.name);
			let member = attributed;
			if (artifact) {
				const root = join(next, "persistent-shells");
				const approved = catalog.get(entry.name);
				if (approved !== undefined)
					member = approved !== null && canonicalSessionPath(approved) === canonicalSessionPath(root);
				if (member && (await directory(root))) {
					const owner = join(root, entry.name);
					if (await directory(owner)) {
						if (roots.has(entry.name)) throw new Error(UNAVAILABLE);
						roots.set(entry.name, root);
					}
				}
			}
			pending.push({ path: next, artifactRoot: nested, attributed: member });
		}
	}
	return roots;
}

async function validateRecord(root: string, sessionId: string, shellId: string): Promise<void> {
	const record = join(root, sessionId, shellId);
	if (!(await directory(record))) throw new Error(UNAVAILABLE);
	for (const file of await readdir(record, { withFileTypes: true })) {
		if (file.isSymbolicLink()) throw new Error(UNAVAILABLE);
	}
}

function bridge(root: string, sessionId: string, shellId?: string, stop = false): Promise<unknown> {
	const python = process.env.PRIME_AGENT_KERNEL_PYTHON || kernelVenvPython(getKernelVenvDir());
	const args = [
		"-I",
		"-m",
		"rlm._persistent_shell",
		stop ? "--stop" : shellId === undefined ? "--inventory" : "--output",
		root,
		sessionId,
	];
	if (shellId !== undefined) args.push(shellId);
	return new Promise((resolveValue, reject) => {
		execFileHidden(
			python,
			args,
			{ encoding: "utf8", timeout: 15_000, maxBuffer: 8 * 1024 * 1024 },
			(error, stdout) => {
				if (error) return reject(new Error(UNAVAILABLE));
				try {
					const value: unknown = JSON.parse(stdout);
					if (
						!value ||
						typeof value !== "object" ||
						!("schemaVersion" in value) ||
						value.schemaVersion !== 1 ||
						"error" in value
					) {
						throw new Error(UNAVAILABLE);
					}
					resolveValue(value);
				} catch {
					reject(new Error(UNAVAILABLE));
				}
			},
		);
	});
}

function row(value: unknown, sessionId: string): Omit<DaemonPersistentShell, "ownership" | "ownerSessionId"> {
	if (!value || typeof value !== "object") throw new Error(UNAVAILABLE);
	const item = value as Record<string, unknown>;
	if (
		item.sessionId !== sessionId ||
		typeof item.shellId !== "string" ||
		!COMPONENT.test(item.shellId) ||
		(item.state !== "running" && item.state !== "completed" && item.state !== "unavailable")
	)
		throw new Error(UNAVAILABLE);
	const result: Omit<DaemonPersistentShell, "ownership" | "ownerSessionId"> = {
		sessionId,
		shellId: item.shellId,
		state: item.state,
	};
	if (item.state === "completed") {
		if (
			!Number.isSafeInteger(item.exitCode) ||
			typeof item.duration !== "number" ||
			!Number.isFinite(item.duration) ||
			item.duration < 0
		)
			throw new Error(UNAVAILABLE);
		result.exitCode = item.exitCode as number;
		result.duration = item.duration;
	}
	return result;
}

export async function listPersistentShells(
	knownSessionIds: ReadonlySet<string>,
	sessionDir = getSessionsDir(),
	catalog?: ReadonlyMap<string, string | null>,
): Promise<DaemonPersistentShell[]> {
	try {
		const shells: DaemonPersistentShell[] = [];
		for (const [sessionId, root] of await shellRoots(sessionDir, catalog)) {
			for (const shell of await readdir(join(root, sessionId), { withFileTypes: true })) {
				if (!COMPONENT.test(shell.name)) continue;
				if (shell.isSymbolicLink()) throw new Error(UNAVAILABLE);
				if (shell.isDirectory()) await validateRecord(root, sessionId, shell.name);
			}
			const value = (await bridge(root, sessionId)) as { shells?: unknown };
			if (!Array.isArray(value.shells)) throw new Error(UNAVAILABLE);
			for (const item of value.shells) {
				const shell = row(item, sessionId);
				const owned = knownSessionIds.has(sessionId);
				shells.push({
					...shell,
					ownership: owned ? "owned" : shell.state === "unavailable" ? "unverified" : "orphan",
					...(owned ? { ownerSessionId: sessionId } : {}),
				});
			}
		}
		return shells.sort((a, b) => a.sessionId.localeCompare(b.sessionId) || a.shellId.localeCompare(b.shellId));
	} catch {
		throw new Error(UNAVAILABLE);
	}
}

export async function readPersistentShellOutput(
	sessionId: string,
	shellId: string,
	sessionDir = getSessionsDir(),
	catalog?: ReadonlyMap<string, string | null>,
): Promise<DaemonPersistentShellOutput> {
	try {
		component(sessionId);
		component(shellId);
		const root = (await shellRoots(sessionDir, catalog)).get(sessionId);
		if (!root) throw new Error(UNAVAILABLE);
		await validateRecord(root, sessionId, shellId);
		const value = await bridge(root, sessionId, shellId);
		const shell = row(value, sessionId);
		if (
			shell.shellId !== shellId ||
			shell.state === "unavailable" ||
			!value ||
			typeof value !== "object" ||
			!("output" in value) ||
			typeof value.output !== "string"
		)
			throw new Error(UNAVAILABLE);
		return { sessionId, shellId, output: value.output };
	} catch {
		throw new Error(UNAVAILABLE);
	}
}

export async function stopPersistentShell(
	sessionId: string,
	shellId: string,
	sessionDir = getSessionsDir(),
	catalog?: ReadonlyMap<string, string | null>,
): Promise<DaemonPersistentShellStop> {
	try {
		component(sessionId);
		component(shellId);
		const root = (await shellRoots(sessionDir, catalog)).get(sessionId);
		if (!root) throw new Error(UNAVAILABLE);
		await validateRecord(root, sessionId, shellId);
		const value = await bridge(root, sessionId, shellId, true);
		if (
			!value ||
			typeof value !== "object" ||
			!("sessionId" in value) ||
			value.sessionId !== sessionId ||
			!("shellId" in value) ||
			value.shellId !== shellId ||
			!("stopped" in value) ||
			value.stopped !== true
		)
			throw new Error(UNAVAILABLE);
		return { sessionId, shellId, stopped: true };
	} catch {
		throw new Error("Persistent shell stop unavailable");
	}
}
