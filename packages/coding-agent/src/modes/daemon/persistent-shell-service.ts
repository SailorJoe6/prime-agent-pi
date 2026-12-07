import { lstat, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { getSessionsDir } from "../../config.js";
import { getKernelVenvDir, kernelVenvPython } from "../../core/kernel/bootstrap.js";
import { getSessionArtifactsRoot } from "../../core/session-manager.js";
import { execFileHidden } from "../../utils/child-process.js";
import type {
	DaemonPersistentShell,
	DaemonPersistentShellOutput,
	DaemonPersistentShellStop,
} from "./daemon-protocol.js";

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

// Follow only app-managed artifact roots and the fixed RLM child-directory layout.
async function shellRoots(sessionDir: string): Promise<Map<string, string>> {
	const artifacts = resolve(getSessionArtifactsRoot(sessionDir));
	const roots = new Map<string, string>();
	const pending = [{ path: artifacts, artifactRoot: true }];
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
				if (await directory(root)) {
					const owner = join(root, entry.name);
					if (await directory(owner)) {
						if (roots.has(entry.name)) throw new Error(UNAVAILABLE);
						roots.set(entry.name, root);
					}
				}
			}
			pending.push({ path: next, artifactRoot: nested });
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
): Promise<DaemonPersistentShell[]> {
	try {
		const shells: DaemonPersistentShell[] = [];
		for (const [sessionId, root] of await shellRoots(sessionDir)) {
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
): Promise<DaemonPersistentShellOutput> {
	try {
		component(sessionId);
		component(shellId);
		const root = (await shellRoots(sessionDir)).get(sessionId);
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
): Promise<DaemonPersistentShellStop> {
	try {
		component(sessionId);
		component(shellId);
		const root = (await shellRoots(sessionDir)).get(sessionId);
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
