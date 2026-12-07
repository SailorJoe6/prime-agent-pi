import { lstat, readdir, readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { getSessionsDir } from "../../config.js";
import { getKernelVenvDir, kernelVenvPython } from "../../core/kernel/bootstrap.js";
import { canonicalSessionPath } from "../../core/session-lease.js";
import {
	getSessionArtifactPathForFile,
	getSessionArtifactsRoot,
	type SessionInfo,
} from "../../core/session-manager.js";
import { execFileHidden } from "../../utils/child-process.js";
import type {
	DaemonPersistentShell,
	DaemonPersistentShellInventory,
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

/** Candidate paths only; membership is decided from each exact private request. */
export async function persistentShellCatalogRoots(
	sessionDir: string,
	saved: readonly SessionInfo[],
	_edges: readonly RlmLedgerEdge[],
): Promise<ReadonlyMap<string, string | null>> {
	const selected = canonicalSessionPath(sessionDir);
	return new Map(
		saved
			.filter((s) => COMPONENT.test(s.id) && canonicalSessionPath(dirname(s.path)) === selected)
			.map((s) => [s.id, join(getSessionArtifactPathForFile(s.path, s.id), "persistent-shells")]),
	);
}

// Walk only the existing artifact layout, never sibling catalogs or transcripts.
async function shellRoots(
	sessionDir: string,
	catalog?: ReadonlyMap<string, string | null>,
): Promise<Array<[string, string]>> {
	if (!catalog) throw new Error(UNAVAILABLE);
	const roots: Array<[string, string]> = [];
	const pending = [{ path: resolve(getSessionArtifactsRoot(sessionDir)), artifactRoot: true }];
	while (pending.length > 0) {
		const { path, artifactRoot } = pending.pop()!;
		if (!(await directory(path))) continue;
		for (const entry of await readdir(path, { withFileTypes: true })) {
			const artifact = artifactRoot && COMPONENT.test(entry.name);
			const child = !artifactRoot && /^sub-[0-9a-f]{8}$/.test(entry.name);
			const nested = !artifactRoot && entry.name === "session-artifacts";
			if (!artifact && !child && !nested) continue;
			if (entry.isSymbolicLink()) throw new Error(UNAVAILABLE);
			if (!entry.isDirectory()) continue;
			const next = join(path, entry.name);
			if (artifact) {
				const root = join(next, "persistent-shells");
				if ((await directory(root)) && (await directory(join(root, entry.name)))) roots.push([entry.name, root]);
			}
			pending.push({ path: next, artifactRoot: nested });
		}
	}
	return roots;
}

async function recordMember(
	root: string,
	sessionId: string,
	shellId: string,
	sessionDir: string,
): Promise<boolean | undefined> {
	await validateRecord(root, sessionId, shellId);
	const path = join(root, sessionId, shellId, "request.json");
	const info = await lstat(path);
	if (!info.isFile() || info.isSymbolicLink()) throw new Error(UNAVAILABLE);
	const request = JSON.parse(await readFile(path, "utf8")) as Record<string, unknown>;
	if (request.schemaVersion !== 1 || request.sessionId !== sessionId || request.shellId !== shellId)
		throw new Error(UNAVAILABLE);
	if (!("creatingCatalog" in request)) return undefined;
	if (typeof request.creatingCatalog !== "string" || !isAbsolute(request.creatingCatalog))
		throw new Error(UNAVAILABLE);
	return request.creatingCatalog === canonicalSessionPath(sessionDir);
}

async function selectedRoot(
	sessionId: string,
	shellId: string,
	sessionDir: string,
	catalog?: ReadonlyMap<string, string | null>,
): Promise<string> {
	let selected: string | undefined;
	for (const [id, root] of await shellRoots(sessionDir, catalog)) {
		if (id !== sessionId || !(await directory(join(root, id, shellId)))) continue;
		if (!(await recordMember(root, id, shellId, sessionDir))) continue;
		if (selected) throw new Error(UNAVAILABLE);
		selected = root;
	}
	if (!selected) throw new Error(UNAVAILABLE);
	return selected;
}

async function validateRecord(root: string, sessionId: string, shellId: string): Promise<void> {
	const record = join(root, sessionId, shellId);
	if (!(await directory(record))) throw new Error(UNAVAILABLE);
	for (const file of await readdir(record, { withFileTypes: true })) {
		if (file.isSymbolicLink()) throw new Error(UNAVAILABLE);
	}
}

function bridge(root: string, sessionId: string, shellId: string, stop = false, inspect = false): Promise<unknown> {
	const python = process.env.PRIME_AGENT_KERNEL_PYTHON || kernelVenvPython(getKernelVenvDir());
	const args = [
		"-I",
		"-m",
		"rlm._persistent_shell",
		stop ? "--stop" : inspect ? "--inspect" : "--output",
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

export async function readPersistentShellInventory(
	knownSessionIds: ReadonlySet<string>,
	sessionDir = getSessionsDir(),
	catalog?: ReadonlyMap<string, string | null>,
): Promise<DaemonPersistentShellInventory> {
	try {
		let incomplete = false;
		const shells: DaemonPersistentShell[] = [];
		const seen = new Set<string>();
		for (const [sessionId, root] of await shellRoots(sessionDir, catalog)) {
			for (const entry of await readdir(join(root, sessionId), { withFileTypes: true })) {
				if (!COMPONENT.test(entry.name)) continue;
				if (entry.isSymbolicLink()) throw new Error(UNAVAILABLE);
				if (!entry.isDirectory()) continue;
				const member = await recordMember(root, sessionId, entry.name, sessionDir);
				if (member === undefined) incomplete = true;
				if (member !== true) continue;
				const key = `${sessionId}/${entry.name}`;
				if (seen.has(key)) throw new Error(UNAVAILABLE);
				seen.add(key);
				const shell = row(await bridge(root, sessionId, entry.name, false, true), sessionId);
				const owned = knownSessionIds.has(sessionId);
				shells.push({
					...shell,
					ownership: owned ? "owned" : shell.state === "unavailable" ? "unverified" : "orphan",
					...(owned ? { ownerSessionId: sessionId } : {}),
				});
			}
		}
		return {
			shells: shells.sort((a, b) => a.sessionId.localeCompare(b.sessionId) || a.shellId.localeCompare(b.shellId)),
			incomplete,
		};
	} catch {
		throw new Error(UNAVAILABLE);
	}
}

/** Legacy callers cannot represent partial coverage. */
export async function listPersistentShells(
	knownSessionIds: ReadonlySet<string>,
	sessionDir = getSessionsDir(),
	catalog?: ReadonlyMap<string, string | null>,
): Promise<DaemonPersistentShell[]> {
	const inventory = await readPersistentShellInventory(knownSessionIds, sessionDir, catalog);
	if (inventory.incomplete) throw new Error(UNAVAILABLE);
	return inventory.shells;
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
		const root = await selectedRoot(sessionId, shellId, sessionDir, catalog);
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
		const root = await selectedRoot(sessionId, shellId, sessionDir, catalog);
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
