import { constants } from "node:fs";
import { open, realpath } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { getHarnessStatePath, getLocalHarnessStateDir } from "../../core/refinement/refinement.js";
import { getSessionArtifactPathForFile, type SessionInfo } from "../../core/session-manager.js";
import {
	buildUnifiedSessionIndex,
	computeRecursiveRollups,
	filterEmptyAgentsViewSessions,
	filterUnifiedSessions,
	reconcileUnifiedSessions,
	scopeToSessionSubtree,
	type UnifiedSessionRecord,
} from "../agents-view/agents-view-state.js";
import { matchesSearchText } from "../agents-view/session-view-search.js";
import type { DaemonSavedSessionPage, DaemonSavedSessionPageOptions } from "./daemon-protocol.js";
import { serializeSavedSessionInfo } from "./saved-session-info.js";

const MAX_HARNESS_BYTES = 8 * 1024 * 1024;
const SAVED_FACTORY_READ_CONCURRENCY = 4;

/** Enrich only rows selected by the authorized page, never a requested artifact path. */
export async function projectSavedFactorySpecs(
	page: DaemonSavedSessionPage,
	enabled: boolean,
): Promise<DaemonSavedSessionPage> {
	if (!enabled) return page;
	const sessions: DaemonSavedSessionPage["sessions"] = [];
	for (let i = 0; i < page.sessions.length; i += SAVED_FACTORY_READ_CONCURRENCY) {
		const batch = page.sessions.slice(i, i + SAVED_FACTORY_READ_CONCURRENCY);
		sessions.push(
			...(await Promise.all(
				batch.map(async (row) => {
					const storedFactorySpecs = await readStoredFactorySpecs(row.path, row.id);
					return storedFactorySpecs === undefined ? row : { ...row, storedFactorySpecs };
				}),
			)),
		);
	}
	return { ...page, sessions };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readStoredFactorySpecs(sessionFile: string, sessionId: string): Promise<number | undefined> {
	try {
		const sessionDir = await realpath(dirname(sessionFile));
		const artifactDir = getSessionArtifactPathForFile(join(sessionDir, basename(sessionFile)), sessionId);
		const path = getHarnessStatePath(getLocalHarnessStateDir(artifactDir)!);
		// Do not follow redirects out of the catalog row's derived artifact location.
		if ((await realpath(path)) !== path) return undefined;
		const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
		try {
			const info = await file.stat();
			if (!info.isFile() || info.size > MAX_HARNESS_BYTES) return undefined;
			const bytes = Buffer.alloc(info.size + 1);
			let offset = 0;
			while (offset < bytes.length) {
				const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
				if (bytesRead === 0) break;
				offset += bytesRead;
			}
			if (offset !== info.size) return undefined;
			const state: unknown = JSON.parse(bytes.toString("utf8", 0, offset));
			if (!isRecord(state)) return undefined;
			const defs = state.factoryDefinitions;
			return isRecord(defs) ? Object.values(defs).filter((value) => typeof value === "string").length : 0;
		} finally {
			await file.close();
		}
	} catch {
		return undefined;
	}
}

export function savedSessionPage(
	sessions: SessionInfo[],
	options: DaemonSavedSessionPageOptions,
): DaemonSavedSessionPage {
	const offset = options.offset ?? 0;
	const requestedLimit = options.limit ?? 200;
	if (!Number.isSafeInteger(offset) || offset < 0)
		throw new Error("Saved-session offset must be a nonnegative integer");
	if (!Number.isSafeInteger(requestedLimit) || requestedLimit < 1) {
		throw new Error("Saved-session limit must be a positive integer");
	}
	const limit = Math.min(requestedLimit, 200);
	const ordered = reconcileUnifiedSessions([], sessions).sort(
		(a, b) => b.saved!.modified.getTime() - a.saved!.modified.getTime() || a.identity.localeCompare(b.identity),
	);
	const identities = new Set<string>();
	const all = ordered.filter((record) => {
		if (identities.has(record.identity)) return false;
		identities.add(record.identity);
		return true;
	});
	const allIndex = buildUnifiedSessionIndex(all);
	const fullRollups = computeRecursiveRollups(all, allIndex);
	const scoped = options.scopeSessionId
		? scopeToSessionSubtree(all, { sessionId: options.scopeSessionId }, allIndex)
		: all;
	const anchors = new Set(options.anchors ?? []);
	const anchored = scoped.filter(
		(record) =>
			record.identityAliases.some((alias) => anchors.has(alias)) ||
			(record.saved !== undefined && (anchors.has(record.saved.id) || anchors.has(record.saved.path))) ||
			record.saved?.id === options.scopeSessionId,
	);
	const records = filterEmptyAgentsViewSessions(
		scoped,
		new Set(anchored.map((record) => record.saved!.id)),
		buildUnifiedSessionIndex(scoped),
	);
	const index = buildUnifiedSessionIndex(records);
	// Reuse the view's matching corpus and ancestry rules rather than a second search language.
	const query = options.query?.trim();
	const matching = query ? filterUnifiedSessions(records, (text) => matchesSearchText(text, query), index) : records;
	const parentByChild = new Map<UnifiedSessionRecord, UnifiedSessionRecord>();
	for (const [parent, children] of index.childrenByParent) {
		for (const child of children) parentByChild.set(child, parent);
	}
	const retained: UnifiedSessionRecord[] = [];
	const visited = new Set<UnifiedSessionRecord>();
	const append = (record: UnifiedSessionRecord): void => {
		const chain: UnifiedSessionRecord[] = [];
		let current: UnifiedSessionRecord | undefined = record;
		while (current && !visited.has(current)) {
			visited.add(current);
			chain.push(current);
			current = parentByChild.get(current);
		}
		retained.push(...chain.reverse());
	};
	for (const record of anchored) append(record);
	for (const record of matching) append(record);
	const byPath = new Map(sessions.map((session) => [session.path, session]));
	const pageRecords = retained.slice(offset, offset + limit);
	const page = pageRecords.map((record) => serializeSavedSessionInfo(byPath.get(record.saved!.path)!));
	const rollups = Object.fromEntries(
		pageRecords.map((record) => [
			record.identity,
			{
				...(fullRollups.get(record) ?? { cost: 0, descendantCount: 0 }),
				hasChildren: (allIndex.childrenByParent.get(record)?.length ?? 0) > 0,
			},
		]),
	);
	const nextOffset = offset + page.length;
	return { sessions: page, rollups, total: retained.length, ...(nextOffset < retained.length ? { nextOffset } : {}) };
}
