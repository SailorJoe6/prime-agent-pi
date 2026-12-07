import {
	appendFileSync,
	chmodSync,
	closeSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	openSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync,
	symlinkSync,
	utimesSync,
	writeFileSync,
	writeSync,
} from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fullReadCounter = vi.hoisted(() => ({ suffix: undefined as string | undefined, count: 0 }));
vi.mock("node:fs", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs")>();
	return {
		...actual,
		readFileSync: ((path: Parameters<typeof actual.readFileSync>[0], options?: never) => {
			// Suffix match: repair resolves the realpath (/private/var vs /var on macOS).
			if (fullReadCounter.suffix !== undefined && String(path).endsWith(fullReadCounter.suffix)) {
				fullReadCounter.count++;
			}
			return actual.readFileSync(path, options);
		}) as typeof actual.readFileSync,
	};
});

import { computeOwnAndTotalUsage } from "../../src/core/context-tree.js";
import { readSemanticEdgeLedger, SemanticEdgeRecorder, semanticEdgeLedgerPath } from "../../src/core/semantic-edges.js";
import {
	type FileEntry,
	getSessionArtifactPath,
	loadEntriesFromBuffer,
	loadEntriesFromFile,
	loadEntriesFromFileAsync,
	migrateSessionEntries,
	readSessionInfo,
	resolveSessionRlmDepth,
	SessionManager,
} from "../../src/core/session-manager.js";
import { readSessionTranscript } from "../../src/core/session-transcript.js";
import { sessionUsageSummaryFrom } from "../../src/core/usage.js";

describe("PAPI-74 saved-session artifact boundary", () => {
	it("keeps the active transcript after a rejected session switch and subsequent real append", () => {
		const root = mkdtempSync(join(tmpdir(), "papi74-switch-"));
		try {
			const manager = SessionManager.create(root, join(root, "sessions"));
			manager.flushNow();
			const originalFile = manager.getSessionFile();
			if (!originalFile) throw new Error("Missing original file");
			const originalId = manager.getSessionId();
			const rejected = join(root, "rejected.jsonl");
			const content = `${JSON.stringify({ type: "session", version: 3, id: "../outside", cwd: root })}\n`;
			writeFileSync(rejected, content);
			expect(() => manager.setSessionFile(rejected)).toThrow(/Invalid session ID/);
			manager.appendSessionInfo("still original");
			expect(manager.getSessionFile()).toBe(originalFile);
			expect(manager.getSessionId()).toBe(originalId);
			expect(SessionManager.open(originalFile).getSessionName()).toBe("still original");
			expect(readFileSync(rejected, "utf8")).toBe(content);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
	it.each(["", ".", "/abs/outside", "nested/session", "..\\outside", "nul\0id", null, 7, undefined])(
		"rejects malformed ID %j without replacing its transcript",
		async (id) => {
			const root = mkdtempSync(join(tmpdir(), "papi74-malformed-"));
			try {
				const file = join(root, "saved.jsonl");
				const content = `${JSON.stringify({ type: "session", version: 3, id, cwd: root })}\n`;
				writeFileSync(file, content);
				expect(() => loadEntriesFromFile(file)).toThrow(/Invalid session ID/);
				expect(() => SessionManager.open(file)).toThrow(/Invalid session ID/);
				await expect(SessionManager.openAsync(file)).rejects.toThrow(/Invalid session ID/);
				expect(await readSessionInfo(file)).toBeNull();
				expect(readFileSync(file, "utf8")).toBe(content);
			} finally {
				rmSync(root, { recursive: true, force: true });
			}
		},
	);
	it.each(["../outside", ".."])(
		"rejects %s before a real recorder can write outside the artifact root",
		async (id) => {
			const root = mkdtempSync(join(tmpdir(), "papi74-"));
			try {
				const sessions = join(root, "sessions");
				mkdirSync(sessions);
				const file = join(sessions, "saved.jsonl");
				const content = `${JSON.stringify({ type: "session", version: 3, id, cwd: root, timestamp: "2026-01-01T00:00:00Z" })}\n`;
				writeFileSync(file, content);
				const write = () => {
					const manager = SessionManager.open(file);
					new SemanticEdgeRecorder({
						sessionId: manager.getSessionId(),
						ledgerPath: semanticEdgeLedgerPath({ sessionArtifactDir: manager.getSessionArtifactDir() }),
					});
				};
				let failure: unknown;
				try {
					write();
				} catch (error) {
					failure = error;
				}
				const escaped = join(root, id === ".." ? "semantic-edges.jsonl" : "outside/semantic-edges.jsonl");
				expect(existsSync(escaped)).toBe(false);
				expect(failure).toBeInstanceOf(Error);
				expect(write).toThrow(/Invalid session ID/);
				expect(() => loadEntriesFromFile(file)).toThrow(/Invalid session ID/);
				expect(() => loadEntriesFromBuffer(Buffer.from(content))).toThrow(/Invalid session ID/);
				await expect(loadEntriesFromFileAsync(file)).rejects.toThrow(/Invalid session ID/);
				await expect(loadEntriesFromFileAsync(file, { streamThresholdBytes: 0 })).rejects.toThrow(
					/Invalid session ID/,
				);
				await expect(SessionManager.openAsync(file)).rejects.toThrow(/Invalid session ID/);
				expect(await readSessionInfo(file)).toBeNull();
				expect(await SessionManager.list(root, sessions)).toEqual([]);
				expect(await SessionManager.listAll(undefined, sessions)).toEqual([]);
				expect(() => getSessionArtifactPath(sessions, id)).toThrow(/Invalid session ID/);
				expect(readFileSync(file, "utf8")).toBe(content);
			} finally {
				rmSync(root, { recursive: true, force: true });
			}
		},
	);

	it.each(["019b93a4-fb85-7000-8000-000000000001", "historic session_1.é"])(
		"preserves %s through loaders, listing and real recorder writes",
		async (id) => {
			const root = mkdtempSync(join(tmpdir(), "papi74-valid-"));
			try {
				const sessions = join(root, "sessions");
				mkdirSync(sessions);
				const file = join(sessions, "saved.jsonl");
				const content = `${JSON.stringify({ type: "session", version: 3, id, cwd: root, timestamp: "2026-01-01T00:00:00Z" })}\n`;
				writeFileSync(file, content);
				const expected = loadEntriesFromFile(file);
				expect(loadEntriesFromBuffer(Buffer.from(content))).toEqual(expected);
				expect(await loadEntriesFromFileAsync(file)).toEqual(expected);
				expect(await loadEntriesFromFileAsync(file, { streamThresholdBytes: 0 })).toEqual(expected);
				expect(await SessionManager.list(root, sessions)).toMatchObject([{ id }]);
				expect(await SessionManager.listAll(undefined, sessions)).toMatchObject([{ id }]);
				for (const manager of [SessionManager.open(file), await SessionManager.openAsync(file)]) {
					expect(manager.getSessionId()).toBe(id);
					expect(manager.getSessionArtifactDir()).toBe(join(root, "session-artifacts", id));
					const ledgerPath = semanticEdgeLedgerPath({ sessionArtifactDir: manager.getSessionArtifactDir() });
					if (!ledgerPath) throw new Error("Missing ledger path");
					new SemanticEdgeRecorder({ sessionId: id, ledgerPath });
					expect(readSemanticEdgeLedger(ledgerPath)).toEqual([{ type: "session_registered", session_id: id }]);
				}
				expect(readFileSync(file, "utf8")).toBe(content);
			} finally {
				rmSync(root, { recursive: true, force: true });
			}
		},
	);
});

it("PAPI-22 opens legacy saved history without repairing or rewriting bytes", () => {
	const root = mkdtempSync(join(tmpdir(), "papi22-read-only-"));
	try {
		const file = join(root, "legacy.jsonl");
		const content = [
			JSON.stringify({
				type: "session",
				version: 2,
				id: "legacy-session",
				cwd: root,
				parentSession: join(root, "missing-parent.jsonl"),
			}),
			JSON.stringify({
				type: "message",
				id: "original-id",
				parentId: null,
				timestamp: "2025-01-01T00:00:00Z",
				message: { role: "user", content: "saved", timestamp: 1 },
			}),
			'{"type":"message","id":"torn',
		].join("\n");
		writeFileSync(file, content);
		const manager = SessionManager.openReadOnly(file);
		expect(manager.getSessionId()).toBe("legacy-session");
		expect(manager.getBranch()).toMatchObject([{ id: "original-id", message: { content: "saved" } }]);
		expect(readFileSync(file, "utf8")).toBe(content);
		const missing = join(root, "missing.jsonl");
		expect(() => SessionManager.openReadOnly(missing)).toThrow();
		expect(existsSync(missing)).toBe(false);
		writeFileSync(file, "");
		expect(() => SessionManager.openReadOnly(file)).toThrow();
		expect(readFileSync(file, "utf8")).toBe("");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

it.each([1, undefined])(
	"PAPI-22 keeps read-only v%s transcript identities stable across saved-history pages",
	(version) => {
		const root = mkdtempSync(join(tmpdir(), "papi22-legacy-pages-"));
		try {
			const file = join(root, "saved.jsonl");
			const message = {
				type: "message",
				timestamp: "2025-01-01T00:00:00Z",
				message: { role: "user", content: "same", timestamp: 1 },
			};
			const content = [
				{ type: "session", version, id: "legacy-session", cwd: root },
				{ ...message, id: "legacy-2" },
				message,
				message,
				{
					type: "compaction",
					timestamp: "2025-01-01T00:00:01Z",
					summary: "summary",
					firstKeptEntryIndex: 2,
					tokensBefore: 100,
				},
				{ ...message, message: { ...message.message, content: "after" } },
			]
				.map((entry) => JSON.stringify(entry))
				.join("\n");
			writeFileSync(file, content);
			const page = (start: number, limit: number, role = "*") =>
				readSessionTranscript(SessionManager.openReadOnly(file).getBranch(), { start, limit, role });
			const whole = page(0, 100);
			expect(whole.count).toBe(5);
			expect(page(0, 0)).toEqual({ messages: [], count: 5 });
			expect([...page(0, 2).messages, ...page(2, 2).messages, ...page(4, 2).messages]).toEqual(whole.messages);
			expect(page(-2, 2).messages).toEqual(whole.messages.slice(-2));
			expect(whole.messages.map((row) => row.index)).toEqual([0, 1, 2, 3, 4]);
			expect(whole.messages.map((row) => row.text)).toEqual(["same", "same", "same", "summary", "after"]);
			expect(whole.messages[0].id).toBe("legacy-2");
			expect(new Set(whole.messages.map((row) => row.id)).size).toBe(5);
			expect(page(0, 0, "user").count).toBe(4);
			expect(page(0, 100, "user").messages).toEqual(
				whole.messages.filter((row) => row.role === "user").map((row, index) => ({ ...row, index })),
			);
			const compaction = SessionManager.openReadOnly(file).getBranch()[3];
			expect(compaction).toMatchObject({ type: "compaction", firstKeptEntryId: whole.messages[1].id });
			expect(readFileSync(file, "utf8")).toBe(content);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	},
);

describe("loadEntriesFromFile", () => {
	let tempDir: string;

	beforeEach(() => {
		tempDir = join(tmpdir(), `session-test-${Date.now()}`);
		mkdirSync(tempDir, { recursive: true });
	});

	afterEach(() => {
		rmSync(tempDir, { recursive: true, force: true });
	});

	const HEADER = '{"type":"session","id":"abc","timestamp":"2025-01-01T00:00:00Z","cwd":"/tmp"}';
	const MESSAGE =
		'{"type":"message","id":"1","parentId":null,"timestamp":"2025-01-01T00:00:01Z","message":{"role":"user","content":"hi","timestamp":1}}';

	it.each<[string, string | undefined, string[]]>([
		["a missing file", undefined, []],
		["a file without a session header", `${MESSAGE}\n`, []],
		["a valid session file", `${HEADER}\n${MESSAGE}\n`, ["session", "message"]],
		[
			"a file with a malformed line between valid ones",
			`${HEADER}\nnot valid json\n${MESSAGE}\n`,
			["session", "message"],
		],
	])("loads %s", (_label, content, expectedTypes) => {
		const file = join(tempDir, "session.jsonl");
		if (content !== undefined) writeFileSync(file, content);

		expect(loadEntriesFromFile(file).map((entry) => entry.type)).toEqual(expectedTypes);
	});

	it("yields while parsing a multi-megabyte session below the streaming threshold", async () => {
		const file = join(tempDir, "buffered.jsonl");
		writeFileSync(
			file,
			[
				'{"type":"session","id":"abc","timestamp":"2025-01-01T00:00:00Z","cwd":"/tmp"}',
				JSON.stringify({
					type: "message",
					id: "1",
					parentId: null,
					timestamp: "2025-01-01T00:00:01Z",
					message: { role: "user", content: "x".repeat(5 * 1024 * 1024), timestamp: 1 },
				}),
			].join("\n"),
		);
		const setImmediateSpy = vi.spyOn(globalThis, "setImmediate");
		try {
			const entries = await loadEntriesFromFileAsync(file, { streamThresholdBytes: Number.MAX_SAFE_INTEGER });
			expect(entries).toHaveLength(2);
			expect(setImmediateSpy).toHaveBeenCalled();
		} finally {
			setImmediateSpy.mockRestore();
		}
	});

	it("streams large sessions with the same parsing semantics as the Buffer loader", async () => {
		const file = join(tempDir, "streamed.jsonl");
		writeFileSync(
			file,
			'{"type":"session","id":"abc","timestamp":"2025-01-01T00:00:00Z","cwd":"/tmp"}\r\n' +
				"\r\n" +
				"not valid json\n" +
				'{"type":"message","id":"1","parentId":null,"timestamp":"2025-01-01T00:00:01Z","message":{"role":"user","content":"héllo 世界","timestamp":1}}',
		);

		const streamed = await loadEntriesFromFileAsync(file, { streamThresholdBytes: 0 });
		expect(streamed).toEqual(loadEntriesFromFile(file));
	});

	it("only treats LF bytes as JSONL record boundaries", async () => {
		const file = join(tempDir, "unicode-separators.jsonl");
		const content = "before\u2028middle\u2029after";
		writeFileSync(
			file,
			[
				'{"type":"session","id":"abc","timestamp":"2025-01-01T00:00:00Z","cwd":"/tmp"}',
				JSON.stringify({
					type: "message",
					id: "1",
					parentId: null,
					timestamp: "2025-01-01T00:00:01Z",
					message: { role: "user", content, timestamp: 1 },
				}),
			].join("\n"),
		);

		const streamed = await loadEntriesFromFileAsync(file, { streamThresholdBytes: 0 });
		expect(streamed).toEqual(loadEntriesFromFile(file));
		expect(streamed[1]).toMatchObject({ type: "message", message: { content } });
		expect((await readSessionInfo(file))?.firstMessage).toBe(content);
	});

	it("streams a multi-megabyte JSONL record without losing following entries", async () => {
		const file = join(tempDir, "large-record.jsonl");
		const largeContent = "x".repeat(2 * 1024 * 1024);
		writeFileSync(
			file,
			[
				'{"type":"session","id":"abc","timestamp":"2025-01-01T00:00:00Z","cwd":"/tmp"}',
				JSON.stringify({
					type: "message",
					id: "1",
					parentId: null,
					timestamp: "2025-01-01T00:00:01Z",
					message: { role: "user", content: largeContent, timestamp: 1 },
				}),
				'{"type":"message","id":"2","parentId":"1","timestamp":"2025-01-01T00:00:02Z","message":{"role":"user","content":"after","timestamp":2}}',
			].join("\n"),
		);

		const entries = await loadEntriesFromFileAsync(file, { streamThresholdBytes: 0 });
		expect(entries).toHaveLength(3);
		expect(entries[2]).toMatchObject({ type: "message", id: "2" });
	});
});

describe("session tree metadata", () => {
	let tempDir: string;

	beforeEach(() => {
		tempDir = join(tmpdir(), `session-tree-test-${Date.now()}-${Math.random()}`);
		mkdirSync(tempDir, { recursive: true });
	});

	afterEach(() => {
		vi.unstubAllEnvs();
		rmSync(tempDir, { recursive: true, force: true });
	});

	/** Writes a legacy JSONL header (no rlmDepth unless supplied) and returns the file path. */
	function writeLegacySession(relativePath: string, header: Record<string, unknown>): string {
		const file = join(tempDir, relativePath);
		mkdirSync(join(file, ".."), { recursive: true });
		writeFileSync(
			file,
			`${JSON.stringify({ type: "session", timestamp: "2025-01-01T00:00:00Z", cwd: tempDir, ...header })}\n`,
		);
		return file;
	}

	function headerOf(file: string): Record<string, unknown> {
		return JSON.parse(readFileSync(file, "utf8").split("\n")[0] ?? "{}");
	}

	it("PAPI-29 persists a roster scope parent without inheriting RLM depth or the parent's conversation", async () => {
		vi.stubEnv("RLM_DEPTH", "0");
		const scopeCwd = join(tempDir, "scope");
		mkdirSync(scopeCwd);
		const parent = SessionManager.create(scopeCwd, tempDir);
		parent.newSession({ rlmDepth: 2 });
		parent.appendMessage({ role: "user", content: "parent only", timestamp: 1 });
		parent.flushNow();
		const parentFile = parent.getSessionFile();
		if (!parentFile) throw new Error("Missing parent session file");

		const scoped = SessionManager.create(scopeCwd, tempDir);
		scoped.newSession({ rosterParentSession: parentFile });
		scoped.flushNow();
		const scopedFile = scoped.getSessionFile();
		if (!scopedFile) throw new Error("Missing scoped session file");

		expect(scopedFile).not.toBe(parentFile);
		expect(headerOf(scopedFile)).not.toHaveProperty("parentSession");
		expect(await readSessionInfo(scopedFile)).toMatchObject({
			cwd: scopeCwd,
			rosterParentSessionPath: parentFile,
			parentSessionPath: undefined,
			rlmDepth: 0,
			messageCount: 0,
		});

		const unscoped = SessionManager.create(tempDir, tempDir);
		unscoped.flushNow();
		const unscopedFile = unscoped.getSessionFile();
		if (!unscopedFile) throw new Error("Missing unscoped session file");
		expect(headerOf(unscopedFile)).not.toHaveProperty("rosterParentSession");
	});

	it.each(["2.5", "2oops", "9007199254740993"])("rejects invalid RLM_DEPTH value %s", (value) => {
		vi.stubEnv("RLM_DEPTH", value);
		expect(() => SessionManager.create(tempDir, tempDir)).toThrow("RLM_DEPTH must be a non-negative integer");
	});

	// An unsafe parent depth must not be persisted as a derived child depth.
	it.each<[number, number | undefined]>([
		[2, 3],
		[Number.MAX_SAFE_INTEGER, undefined],
	])("derives a child depth from parent depth %s", async (parentDepth, expected) => {
		const parent = SessionManager.create(tempDir, tempDir);
		parent.newSession({ rlmDepth: parentDepth });
		parent.flushNow();
		const parentFile = parent.getSessionFile();
		if (!parentFile) throw new Error("Missing parent session file");

		const child = SessionManager.create(tempDir, tempDir);
		child.newSession({ parentSession: parentFile });
		child.flushNow();
		const childFile = child.getSessionFile();
		if (!childFile) throw new Error("Missing child session file");

		expect(child.getHeader()?.rlmDepth).toBe(expected);
		expect(headerOf(childFile)).toMatchObject({ parentSession: parentFile });
		expect(headerOf(childFile).rlmDepth).toBe(expected);
		expect(await readSessionInfo(childFile)).toMatchObject({ parentSessionPath: parentFile });
	});

	// A legacy source (no rlmDepth) resolves to root depth on both reference edges.
	it.each([0, 2, undefined])("copies source depth %s across branch and fork reference edges", (depth) => {
		const source = SessionManager.create(tempDir, tempDir);
		source.newSession({ rlmDepth: depth });
		const leafId = source.appendMessage({ role: "user", content: "fork here", timestamp: 1 });
		source.flushNow();
		const sourceFile = source.getSessionFile();
		if (!sourceFile) throw new Error("Missing source session file");
		const expected = depth ?? 0;

		expect(SessionManager.forkFrom(sourceFile, tempDir, tempDir).getHeader()?.rlmDepth).toBe(expected);

		const branched = SessionManager.open(sourceFile, tempDir);
		branched.createBranchedSession(leafId);
		expect(branched.getHeader()?.rlmDepth).toBe(expected);
	});

	it("leaves derived child depth unknown when a legacy parent has no depth", () => {
		const parentFile = writeLegacySession("legacy-parent.jsonl", { id: "parent" });
		const child = SessionManager.create(tempDir, tempDir);
		child.newSession({ parentSession: parentFile });

		expect(child.getHeader()).toMatchObject({ parentSession: parentFile });
		expect(child.getHeader()?.rlmDepth).toBeUndefined();
	});

	it("infers root depth when materializing a legacy fork", () => {
		const session = SessionManager.inMemory(tempDir);
		session.newSession({ parentSession: join(tempDir, "legacy-parent.jsonl"), rlmDepth: undefined });

		const header = headerOf(session.materializeSessionFile(tempDir));

		expect(header).toMatchObject({ parentSession: join(tempDir, "legacy-parent.jsonl"), rlmDepth: 0 });
	});

	/**
	 * Legacy depth inference: nested `sub-*` directories under the session root
	 * count as depth, a readable parent header wins over path inference, and a
	 * persisted depth wins over both.
	 */
	it.each<[string, () => { header: Record<string, unknown>; file: string; expected: number }]>([
		[
			"counts nested subagent directories",
			() => ({
				header: { parentSession: join(tempDir, "missing-parent.jsonl") },
				file: join(tempDir, "session-artifacts", "root", "sub-1234abcd", "sub-deadbeef", "child.jsonl"),
				expected: 2,
			}),
		],
		[
			"ignores a matching segment outside the trailing subagent path",
			() => ({
				header: { parentSession: join(tempDir, "missing-parent.jsonl") },
				file: join(tempDir, "sub-deadbeef", "sessions", "child.jsonl"),
				expected: 0,
			}),
		],
		[
			"prefers the parent header depth over path inference",
			() => ({
				header: { parentSession: writeLegacySession("parent.jsonl", { id: "parent", rlmDepth: 4 }) },
				file: join(tempDir, "sub-1234abcd", "sub-deadbeef", "child.jsonl"),
				expected: 5,
			}),
		],
		[
			"resolves relative parent paths from each legacy session directory",
			() => {
				writeLegacySession("grandparent.jsonl", { id: "grandparent", rlmDepth: 4 });
				writeLegacySession("parent.jsonl", { id: "parent", parentSession: "grandparent.jsonl" });
				return {
					header: { parentSession: "../parent.jsonl" },
					file: join(tempDir, "sub-1234abcd", "child.jsonl"),
					expected: 5,
				};
			},
		],
		[
			"prefers a valid persisted depth over path inference",
			() => ({
				header: { parentSession: join(tempDir, "parent.jsonl"), rlmDepth: 7 },
				file: join(tempDir, "sub-1234abcd", "sub-deadbeef", "session.jsonl"),
				expected: 7,
			}),
		],
	])("resolveSessionRlmDepth %s", (_label, build) => {
		const { header, file, expected } = build();

		expect(resolveSessionRlmDepth(header, file)).toBe(expected);
	});

	/** Reading or opening a legacy session infers its depth; only open() backfills it on disk. */
	it.each<[string, { setup: () => string; expected: number }]>([
		[
			"a nested subagent child",
			{
				// The parent file is missing, so only the nested path carries the depth.
				setup: () =>
					writeLegacySession(join("session-artifacts", "root", "sub-1234abcd", "sub-deadbeef", "child.jsonl"), {
						id: "child",
						parentSession: join(tempDir, "missing-parent.jsonl"),
					}),
				expected: 2,
			},
		],
		[
			"a legacy fork with a readable source depth",
			{
				setup: () => {
					const sourceFile = writeLegacySession("source.jsonl", { id: "source", rlmDepth: 2 });
					return writeLegacySession("fork.jsonl", { id: "fork", parentSession: sourceFile });
				},
				expected: 2,
			},
		],
		[
			"a legacy fork whose source is missing",
			{
				setup: () => writeLegacySession("fork.jsonl", { id: "fork", parentSession: join(tempDir, "source.jsonl") }),
				expected: 0,
			},
		],
	])("infers and backfills the depth of %s on open", async (_label, { setup, expected }) => {
		const file = setup();

		expect(resolveSessionRlmDepth(headerOf(file), file)).toBe(expected);
		expect((await readSessionInfo(file))?.rlmDepth).toBe(expected);
		// readSessionInfo must not rewrite the file.
		expect(headerOf(file).rlmDepth).toBeUndefined();

		expect(SessionManager.open(file).getHeader()?.rlmDepth).toBe(expected);
		expect(headerOf(file).rlmDepth).toBe(expected);
	});
});

describe("SessionManager.setSessionFile with corrupted files", () => {
	let tempDir: string;

	beforeEach(() => {
		tempDir = join(tmpdir(), `session-test-${Date.now()}`);
		mkdirSync(tempDir, { recursive: true });
	});

	afterEach(() => {
		rmSync(tempDir, { recursive: true, force: true });
	});

	// The suspicion gate must keep clean opens at ONE full read (the loader's own).
	it.each([
		[
			"a clean large session",
			(): string[] => {
				const filler = "x".repeat(2048);
				const lines: string[] = [];
				for (let index = 0; index < 2000; index++) {
					lines.push(
						JSON.stringify({
							type: "message",
							id: `m${index}`,
							parentId: index === 0 ? null : `m${index - 1}`,
							message: { role: "user", content: filler, timestamp: index },
						}),
					);
				}
				return lines;
			},
		],
		[
			"a benign trailing blank line",
			(): string[] => [
				JSON.stringify({
					type: "message",
					id: "m1",
					parentId: null,
					message: { role: "user", content: "hi", timestamp: 1 },
				}),
				"",
			],
		],
	])("opens %s with exactly one full read", (_name, buildLines) => {
		const file = join(tempDir, "gate.jsonl");
		const header = {
			type: "session",
			version: 3,
			id: "gate-session",
			timestamp: "2026-01-01T00:00:00Z",
			cwd: "/tmp",
		};
		writeFileSync(file, `${[JSON.stringify(header), ...buildLines()].join("\n")}\n`);
		fullReadCounter.suffix = "gate.jsonl";
		fullReadCounter.count = 0;

		try {
			SessionManager.open(file, tempDir);
			expect(fullReadCounter.count).toBe(1);
		} finally {
			fullReadCounter.suffix = undefined;
		}
	});

	it("repairs crash damage at open: torn tail truncated, zero-filled record recovered, appends stay separate lines", () => {
		const file = join(tempDir, "crashed.jsonl");
		const header = {
			type: "session",
			version: 3,
			id: "crashed-session",
			timestamp: "2026-01-01T00:00:00Z",
			cwd: "/tmp",
		};
		const kept = {
			type: "message",
			id: "m1",
			parentId: null,
			message: { role: "user", content: "kept", timestamp: 1 },
		};
		const zeroFilled = {
			type: "message",
			id: "m2",
			parentId: "m1",
			message: { role: "user", content: "recovered", timestamp: 2 },
		};
		const damaged = `${JSON.stringify(header)}\n${JSON.stringify(kept)}\n\u0000\u0000\u0000\u0000${JSON.stringify(zeroFilled)}\n{"type":"message","id":"torn`;
		writeFileSync(file, damaged);
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			const sm = SessionManager.open(file, tempDir);
			expect(sm.getHeader()?.id).toBe("crashed-session");
			expect(sm.getEntries().map((entry) => entry.id)).toEqual(["m1", "m2"]);
			sm.appendMessage({ role: "user", content: "after crash", timestamp: 3 });
			sm.flushNow();

			const lines = readFileSync(file, "utf-8").split("\n").filter(Boolean);
			const parsed = lines.map((line) => JSON.parse(line));
			expect(parsed.map((entry) => entry.id ?? entry.type)).toEqual([
				"crashed-session",
				"m1",
				"m2",
				expect.any(String),
			]);
			expect(parsed.at(-1)?.message?.content).toBe("after crash");
			expect(errorSpy).toHaveBeenCalledTimes(1);
		} finally {
			errorSpy.mockRestore();
		}
	});

	it("repairs a damaged transcript through its symlink alias at the real file", () => {
		const realFile = join(tempDir, "real.jsonl");
		const alias = join(tempDir, "alias.jsonl");
		const header = { type: "session", version: 3, id: "sym-session", timestamp: "2026-01-01T00:00:00Z", cwd: "/tmp" };
		writeFileSync(realFile, `${JSON.stringify(header)}\n{"type":"message","id":"torn`);
		chmodSync(realFile, 0o600);
		symlinkSync(realFile, alias);
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			SessionManager.open(alias, tempDir);
			expect(lstatSync(alias).isSymbolicLink()).toBe(true);
			const repaired = readFileSync(realFile, "utf-8");
			expect(repaired.endsWith("\n")).toBe(true);
			expect(repaired).not.toContain("torn");
			expect(statSync(realFile).mode & 0o777).toBe(0o600);
		} finally {
			errorSpy.mockRestore();
		}
	});

	it.each<[string, string]>([
		["an empty file", ""],
		[
			"a file without a valid header",
			'{"type":"message","id":"abc","parentId":"orphaned","timestamp":"2025-01-01T00:00:00Z","message":{"role":"assistant","content":"test"}}\n',
		],
		["garbage content", "garbage content\n"],
	])("truncates and rewrites %s at the explicit path", (_label, content) => {
		const file = join(tempDir, "recovered.jsonl");
		writeFileSync(file, content);

		const sm = SessionManager.open(file, tempDir);

		expect(sm.getSessionFile()).toBe(file);
		expect(sm.getSessionId()).toBeTruthy();
		expect(sm.getHeader()?.type).toBe("session");
		const persisted = readFileSync(file, "utf-8").trim().split("\n").filter(Boolean);
		expect(persisted).toHaveLength(1);
		expect(JSON.parse(persisted[0])).toMatchObject({ type: "session", id: sm.getSessionId() });
		// Reopening the recovered file resumes the same session.
		expect(SessionManager.open(file, tempDir).getSessionId()).toBe(sm.getSessionId());
	});
});

describe("session info usage totals", () => {
	it("scan and resident computation agree on whole-file own spend, forks and attributions included", async () => {
		const tempDir = join(tmpdir(), `session-usage-test-${Date.now()}`);
		mkdirSync(tempDir, { recursive: true });
		try {
			const usage = (input: number, output: number, cost: number, cacheRead = 10, cacheWrite = 5) => ({
				input,
				output,
				cacheRead,
				cacheWrite,
				totalTokens: input + output,
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: cost },
			});
			const msg = (id: string, parentId: string | null, role: string, u?: unknown) =>
				({ type: "message", id, parentId, message: { role, content: "x", timestamp: 1, usage: u } }) as const;
			const file = join(tempDir, "usage.jsonl");
			const lines = [
				{ type: "session", version: 3, id: "s1", timestamp: "2026-01-01T00:00:00Z", cwd: "/tmp" },
				msg("m1", null, "user"),
				msg("m2", "m1", "assistant", usage(1000, 200, 0.5)),
				// On-disk original usage; the loader folds the aggregate below onto it in memory.
				msg("m3", "m1", "assistant", usage(2000, 300, 1.0)),
				{
					type: "child_usage_attributed",
					id: "a1",
					parentId: "m3",
					targetId: "m3",
					childUsage: usage(500, 100, 0.4),
					aggregateUsage: usage(2500, 400, 1.4, 20, 10),
				},
				{
					type: "compaction",
					id: "c1",
					parentId: "m3",
					summary: "compacted",
					firstKeptEntryId: "m3",
					tokensBefore: 5000,
					usage: usage(100, 20, 0.05),
				},
				{
					type: "branch_summary",
					id: "b1",
					parentId: "c1",
					fromId: "m1",
					summary: "left",
					usage: usage(60, 8, 0.02),
				},
			];
			writeFileSync(file, `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`);

			const entries = SessionManager.open(file).getEntries();
			const resident = sessionUsageSummaryFrom(computeOwnAndTotalUsage(entries, entries).ownUsage);

			const scanned = (await readSessionInfo(file))?.usage;
			expect(scanned).toMatchObject({ inputTokens: 3220, outputTokens: 528 });
			expect(scanned?.cost).toBeCloseTo(1.57);
			expect(resident).toEqual(scanned);
		} finally {
			rmSync(tempDir, { recursive: true, force: true });
		}
	});
});

describe("readSessionInfo incremental scans", () => {
	let tempDir: string;

	beforeEach(() => {
		tempDir = join(tmpdir(), `session-scan-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		mkdirSync(tempDir, { recursive: true });
	});

	afterEach(() => {
		rmSync(tempDir, { recursive: true, force: true });
	});

	const header = { type: "session", version: 3, id: "scan1", timestamp: "2026-01-01T00:00:00Z", cwd: "/tmp" };
	const msg = (id: string, parentId: string | null, role: string, text: string) => ({
		type: "message",
		id,
		parentId,
		timestamp: "2026-01-01T00:00:01Z",
		message: { role, content: text, timestamp: 1 },
	});
	const line = (entry: unknown) => `${JSON.stringify(entry)}\n`;

	it("scans the last recorded model from model_change entries and assistant messages", async () => {
		const file = join(tempDir, "model.jsonl");
		writeFileSync(
			file,
			[
				line(header),
				line({ type: "model_change", id: "mc1", parentId: null, provider: "openai", modelId: "gpt-4o" }),
				line(msg("m1", "mc1", "user", "hi")),
				line({
					type: "message",
					id: "m2",
					parentId: "m1",
					message: {
						role: "assistant",
						content: "x",
						timestamp: 1,
						provider: "prime-inference",
						model: "glm-4.7",
					},
				}),
			].join(""),
		);
		expect((await readSessionInfo(file))?.model).toEqual({ provider: "prime-inference", modelId: "glm-4.7" });

		const bare = join(tempDir, "bare.jsonl");
		writeFileSync(bare, line(header));
		expect((await readSessionInfo(bare))?.model).toBeUndefined();
	});

	it("coalesces concurrent unchanged readers and gives post-append readers the fresh snapshot", async () => {
		const file = join(tempDir, "serialized.jsonl");
		let content = line(header);
		for (let i = 0; i < 20000; i++) {
			content += line(msg(`m${i}`, i === 0 ? null : `m${i - 1}`, "user", `filler message ${i} ${"x".repeat(120)}`));
		}
		writeFileSync(file, content);

		const [first, second] = await Promise.all([readSessionInfo(file), readSessionInfo(file)]);
		expect(first?.messageCount).toBe(20000);
		expect(second).toBe(first);

		const early = readSessionInfo(file);
		// Let the scan stat the file and start streaming before the append.
		await new Promise((resolveTick) => setImmediate(resolveTick));
		appendFileSync(file, line(msg("late", "m19999", "assistant", "post-append entry")));
		const late = await readSessionInfo(file);
		expect(late?.messageCount).toBe(20001);
		expect((await early)?.messageCount).toBeLessThanOrEqual(20001);
	});

	it("resumes from the scanned offset: prefix never re-read, torn tail folded exactly once", async () => {
		const file = join(tempDir, "incremental.jsonl");
		const torn = line(msg("m2", "m1", "assistant", "answer"));
		writeFileSync(file, line(header) + line(msg("m1", null, "user", "original question")) + torn.slice(0, 20));
		expect((await readSessionInfo(file))?.messageCount).toBe(1);

		// Same-length positional write into the scanned prefix, keeping the inode:
		// outside the writer model, so consumed bytes are never re-read.
		const position = readFileSync(file, "utf8").indexOf("original question");
		const fd = openSync(file, "r+");
		try {
			writeSync(fd, Buffer.from("modified question"), 0, 17, position);
		} finally {
			closeSync(fd);
		}
		appendFileSync(file, torn.slice(20));

		const info = await readSessionInfo(file);
		expect(info?.messageCount).toBe(2);
		expect(info?.firstMessage).toBe("original question");
	});

	// The rename row preserves the 16 bytes before the old offset, so only the
	// replaced inode identifies it; the truncate row keeps the inode, so only
	// the changed prefix tail does.
	it.each([
		{ mode: "rename", first: "name variant AAAA", rewrittenFirst: "name variant BBBB" },
		{ mode: "truncate", first: "first draft AAAAAA", rewrittenFirst: "rewritten opening line" },
	])("rescans from byte 0 after a grown $mode rewrite", async ({ mode, first, rewrittenFirst }) => {
		const file = join(tempDir, `${mode}-rewrite.jsonl`);
		writeFileSync(
			file,
			line(header) + line(msg("m1", null, "user", first)) + line(msg("m2", "m1", "assistant", "stable reply")),
		);
		expect((await readSessionInfo(file))?.firstMessage).toBe(first);

		const rewritten =
			line(header) +
			line(msg("m1", null, "user", rewrittenFirst)) +
			line(msg("m2", "m1", "assistant", "stable reply")) +
			line(msg("m3", "m2", "assistant", "appended"));
		if (mode === "rename") {
			const tempPath = join(tempDir, "rewrite.tmp");
			writeFileSync(tempPath, rewritten);
			renameSync(tempPath, file);
		} else {
			writeFileSync(file, rewritten);
		}

		const info = await readSessionInfo(file);
		expect(info?.messageCount).toBe(3);
		expect(info?.firstMessage).toBe(rewrittenFirst);
	});

	it("invalidates scanned bytes after crash repair and resumes later appends", async () => {
		const file = join(tempDir, "repaired-scan.jsonl");
		writeFileSync(
			file,
			line(header) +
				line(msg("m1", null, "user", "kept")) +
				"\0\0" +
				line(msg("m2", "m1", "user", "recovered")) +
				'{"type":"message","id":"torn',
		);
		expect((await readSessionInfo(file))?.messageCount).toBe(1);
		const manager = SessionManager.open(file, tempDir);
		expect((await readSessionInfo(file))?.messageCount).toBe(2);
		manager.appendMessage({ role: "user", content: "after repair", timestamp: 3 });
		manager.flushNow();
		const scanned = await readSessionInfo(file);
		expect(scanned?.messageCount).toBe(3);
		expect(scanned?.allMessagesText).toContain("recovered");
		expect(scanned?.allMessagesText).toContain("after repair");
	});

	it("evicts scan state when the file disappears so a recreated file rescans", async () => {
		const file = join(tempDir, "recreated.jsonl");
		writeFileSync(file, line(header) + line(msg("m1", null, "user", "before delete")));
		const fixedTime = new Date("2026-01-02T00:00:00Z");
		utimesSync(file, fixedTime, fixedTime);
		expect((await readSessionInfo(file))?.firstMessage).toBe("before delete");

		rmSync(file);
		expect(await readSessionInfo(file)).toBeNull();

		writeFileSync(file, line(header) + line(msg("m1", null, "user", "after recreate")));
		utimesSync(file, fixedTime, fixedTime);
		expect((await readSessionInfo(file))?.firstMessage).toBe("after recreate");
	});
	describe("tool-result entries counted from their headers", () => {
		const prompt = line(header) + line(msg("u", null, "user", "hello")) + line(msg("a", "u", "assistant", "reply"));
		const tool = (idFirst = false, tear = false, payload = "x") =>
			`${idFirst ? `{"id":"t1","parentId":"a1","timestamp":"${header.timestamp}","type":"message",` : `{"type":"message","id":"t1","parentId":"a1","timestamp":"${header.timestamp}",`}"message":{"role":"toolResult","content":"${payload}"${tear ? "" : "}\n"}`;
		const scan = (body: string) => {
			const file = join(tempDir, "counted.jsonl");
			writeFileSync(file, body);
			return readSessionInfo(file);
		};
		const shadowed = `{"type":"message","meta":{"message":{"role":"toolResult"}},"message":{"role":"user","content":"kept","timestamp":1}}`;
		const boundary = (length: number) =>
			`{"type":"message","id":"${"x".repeat(length)}","parentId":null,"timestamp":"${header.timestamp}","message":{"role":"user","content":"kept","timestamp":1}}`;
		const boundaryId = 512 - 19 - boundary(0).indexOf('"message":{"role":"');
		it.each([
			["an unparsed tool result", prompt + tool(false, true), 3, "hello reply"],
			["an oversized tool result", prompt + tool(false, false, "y".repeat(1024 * 1024)), 3, "hello reply"],
			["id-first tool results", prompt + tool(true) + tool(true, true), 4, "hello reply"],
			["a container before the role marker", `${line(header)}${shadowed}\n`, 1, "kept"],
			["the role at the prefix boundary", `${line(header)}${boundary(boundaryId)}\n`, 1, "kept"],
		])("counts %s from its header", async (_case, body, messageCount, allMessagesText) => {
			expect(await scan(body)).toMatchObject({ messageCount, allMessagesText });
		});
		it("drops a damaged session whose first entry is a tool result, even when a header follows", async () => {
			expect(await scan(line(msg("t1", null, "toolResult", "x")) + line(header))).toBeNull();
			expect(await SessionManager.listAll(undefined, tempDir)).toEqual([]);
		});
	});
});
describe("migrateSessionEntries", () => {
	const assistant = {
		role: "assistant",
		content: [{ type: "text", text: "hello" }],
		api: "test",
		provider: "test",
		model: "test",
		usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 },
		stopReason: "stop",
		timestamp: 2,
	};

	it("stamps the current version and links v1 entries into a parent chain", () => {
		const entries = [
			{ type: "session", id: "sess-1", timestamp: "2025-01-01T00:00:00Z", cwd: "/tmp" },
			{ type: "message", timestamp: "2025-01-01T00:00:01Z", message: { role: "user", content: "hi", timestamp: 1 } },
			{ type: "message", timestamp: "2025-01-01T00:00:02Z", message: assistant },
		] as unknown as FileEntry[];

		migrateSessionEntries(entries);

		const [header, first, second] = entries as unknown as Array<Record<string, unknown>>;
		// v3 is current after the hookMessage->custom migration.
		expect(header!.version).toBe(3);
		expect(String(first!.id)).toHaveLength(8);
		expect(first!.parentId).toBeNull();
		expect(String(second!.id)).toHaveLength(8);
		expect(second!.parentId).toBe(first!.id);
	});

	it("is idempotent for entries that already carry ids", () => {
		const entries = [
			{ type: "session", id: "sess-1", version: 2, timestamp: "2025-01-01T00:00:00Z", cwd: "/tmp" },
			{
				type: "message",
				id: "abc12345",
				parentId: null,
				timestamp: "2025-01-01T00:00:01Z",
				message: { role: "user", content: "hi", timestamp: 1 },
			},
			{
				type: "message",
				id: "def67890",
				parentId: "abc12345",
				timestamp: "2025-01-01T00:00:02Z",
				message: assistant,
			},
		] as unknown as FileEntry[];

		migrateSessionEntries(entries);

		const [, first, second] = entries as unknown as Array<Record<string, unknown>>;
		expect(first!.id).toBe("abc12345");
		expect(second!.id).toBe("def67890");
		expect(second!.parentId).toBe("abc12345");
	});
});
