import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getHarnessStatePath, getLocalHarnessStateDir } from "../src/core/refinement/refinement.js";
import { getSessionArtifactPathForFile, type SessionInfo } from "../src/core/session-manager.js";
import { projectSavedFactorySpecs, savedSessionPage } from "../src/modes/daemon/saved-session-page.js";

function session(id: string, modified: number, overrides: Partial<SessionInfo> = {}): SessionInfo {
	return {
		id,
		path: resolve("/sessions", `${id}.jsonl`),
		cwd: "/project",
		created: new Date(0),
		modified: new Date(modified),
		rlmDepth: 0,
		messageCount: 1,
		firstMessage: "first",
		allMessagesText: "body",
		...overrides,
	};
}

describe("saved-session page selection", () => {
	it("PAPI-66 projects only stored counts for selected rows, omitting disabled, missing and redirected stores", async () => {
		const root = await realpath(await mkdtemp(resolve(tmpdir(), "saved-factory-page-")));
		const rows = ["defined", "missing", "empty", "redirected", "off-page"].map((id, i) =>
			session(id, 5 - i, { path: resolve(root, "sessions", `${id}.jsonl`) }),
		);
		const statePath = (row: SessionInfo) =>
			getHarnessStatePath(getLocalHarnessStateDir(getSessionArtifactPathForFile(row.path, row.id))!);
		const writeState = async (row: SessionInfo, state: unknown) => {
			const path = statePath(row);
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, JSON.stringify(state));
		};
		try {
			await mkdir(resolve(root, "sessions"));
			await writeState(rows[0]!, {
				factoryDefinitions: { one: "definition", two: "other definition", damaged: 42 },
			});
			await writeState(rows[2]!, {});
			await writeState(rows[4]!, { factoryDefinitions: { other: "should never appear on this page" } });
			await mkdir(dirname(statePath(rows[3]!)), { recursive: true });
			await symlink(statePath(rows[4]!), statePath(rows[3]!));
			const page = savedSessionPage(rows, { limit: 4 });
			expect((await projectSavedFactorySpecs(page, false)).sessions).toEqual(page.sessions);
			const enriched = await projectSavedFactorySpecs(page, true);
			expect(enriched.sessions).toEqual(
				page.sessions.map((row) =>
					row.id === "defined"
						? { ...row, storedFactorySpecs: 2 }
						: row.id === "empty"
							? { ...row, storedFactorySpecs: 0 }
							: row,
				),
			);
			expect(enriched.nextOffset).toBe(4);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	});

	it("PAPI-31 counts anchor ancestors inside the hard page budget and traverses without duplicates", () => {
		const root = session("root", 0);
		const child = session("child", 1, { rosterParentSessionPath: root.path });
		const rows = [root, child, ...Array.from({ length: 205 }, (_, i) => session(`row-${i}`, i + 2))];
		const first = savedSessionPage(rows, { anchors: ["session:child"], limit: 1000 });
		expect(first.sessions).toHaveLength(200);
		expect(first.sessions.slice(0, 2).map((row) => row.id)).toEqual(["root", "child"]);
		const last = savedSessionPage(rows, { anchors: ["session:child"], offset: first.nextOffset });
		expect(last.nextOffset).toBeUndefined();
		expect(new Set([...first.sessions, ...last.sessions].map((row) => row.path)).size).toBe(207);
	});

	it("PAPI-31 searches full persisted content with the view query language and retains ancestors", () => {
		const root = session("root", 0);
		const child = session("child", 1, {
			parentSessionPath: root.path,
			allMessagesText: "hidden unique phrase",
			rlmDepth: 1,
		});
		const unrelated = session("other", 2);
		for (const query of ['"hidden unique phrase"', "re:hidden.*phrase", "hidden phrase"]) {
			expect(savedSessionPage([unrelated, child, root], { query }).sessions.map((row) => row.id)).toEqual([
				"root",
				"child",
			]);
		}
		expect(savedSessionPage([child, root], { query: "re:[" }).sessions).toEqual([]);
	});

	it("PAPI-31 applies subtree scope before search while retaining its root", () => {
		const root = session("root", 0);
		const child = session("child", 1, { rosterParentSessionPath: root.path, allMessagesText: "target" });
		const unrelated = session("other", 2, { allMessagesText: "target" });
		expect(
			savedSessionPage([unrelated, child, root], { scopeSessionId: root.id, query: '"target"' }).sessions.map(
				(row) => row.id,
			),
		).toEqual(["root", "child"]);
		expect(
			savedSessionPage([unrelated, child, root], { scopeSessionId: root.id, query: '"absent"' }).sessions.map(
				(row) => row.id,
			),
		).toEqual(["root"]);
	});

	it("PAPI-31 publishes bounded full-lineage totals for returned parents with descendants beyond the page", () => {
		const root = session("root", 1000, { usage: { inputTokens: 1, outputTokens: 1, cost: 2 } });
		const child = session("child", 0, {
			parentSessionPath: root.path,
			rlmDepth: 1,
			usage: { inputTokens: 1, outputTokens: 1, cost: 3 },
		});
		const rows = [root, child, ...Array.from({ length: 205 }, (_, i) => session(`row-${i}`, i + 1))];
		const page = savedSessionPage(rows, {});
		expect(page.sessions).toHaveLength(200);
		expect(page.sessions.some((row) => row.id === "child")).toBe(false);
		expect(page.rollups?.[`file:${root.path}`]).toEqual({ descendantCount: 1, cost: 5, hasChildren: true });
		expect(Object.keys(page.rollups!)).toHaveLength(200);
		const subtree = savedSessionPage(rows, { scopeSessionId: root.id });
		expect(subtree.sessions.map((row) => row.id)).toEqual(["root", "child"]);
	});

	it("PAPI-31 exposes unloaded top-level roster children without changing lineage cost/count semantics", () => {
		const root = session("root", 1000, { usage: { inputTokens: 1, outputTokens: 1, cost: 2 } });
		const child = session("child", 0, {
			rosterParentSessionPath: root.path,
			usage: { inputTokens: 1, outputTokens: 1, cost: 3 },
		});
		const rows = [root, child, ...Array.from({ length: 205 }, (_, i) => session(`row-${i}`, i + 1))];
		const page = savedSessionPage(rows, {});
		expect(page.sessions.some((row) => row.id === "child")).toBe(false);
		expect(page.rollups?.[`file:${root.path}`]).toEqual({ descendantCount: 0, cost: 2, hasChildren: true });
	});

	it("PAPI-31 removes abandoned empty rows before paging while retaining anchored empties", () => {
		const meaningful = session("meaningful", 0);
		const empty = Array.from({ length: 205 }, (_, i) =>
			session(`empty-${i}`, i + 1, {
				messageCount: 0,
				firstMessage: "",
				allMessagesText: "",
			}),
		);
		const page = savedSessionPage([meaningful, ...empty], {});
		expect(page.sessions.map((row) => row.id)).toEqual(["meaningful"]);
		expect(page.total).toBe(1);
		const anchored = savedSessionPage([meaningful, ...empty], { anchors: [empty[0]!.id] });
		expect(anchored.sessions.map((row) => row.id)).toEqual([empty[0]!.id, "meaningful"]);
	});

	it("PAPI-31 deduplicates canonical file identities and uses them to break modification ties", () => {
		const second = session("z", 0);
		const first = session("a", 0);
		const alias = { ...first, path: "/sessions/dir/../a.jsonl" };
		const result = savedSessionPage([second, first, alias], {});
		expect(result.sessions.map((row) => row.id)).toEqual(["a", "z"]);
		expect(result.total).toBe(2);
	});

	it.each([{ offset: -1 }, { offset: 0.5 }, { limit: 0 }, { limit: Infinity }])(
		"PAPI-31 rejects invalid page options %j",
		(options) => {
			expect(() => savedSessionPage([], options)).toThrow(/integer/);
		},
	);
});
