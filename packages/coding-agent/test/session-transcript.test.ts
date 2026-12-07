import { describe, expect, it } from "vitest";
import { SessionManager } from "../src/core/session-manager.js";
import { parseSessionMessagesInput, readSessionTranscript } from "../src/core/session-transcript.js";

describe("PAPI-22 durable transcript paging", () => {
	it("pages the active branch through compaction with stable IDs and filtered indexes", () => {
		const manager = SessionManager.inMemory();
		const first = manager.appendMessage({ role: "user", content: "before compaction", timestamp: 1 });
		const fork = manager.appendMessage({ role: "user", content: "fork point", timestamp: 2 });
		manager.appendMessage({ role: "user", content: "excluded branch", timestamp: 3 });
		manager.branch(fork);
		const summary = manager.appendCompaction("summary", fork, 20);
		const custom = manager.appendCustomMessageEntry("notice", "visible notice", true);
		manager.appendCustomEntry("housekeeping", { secret: "not a message" });
		const last = manager.appendMessage({ role: "user", content: "after compaction", timestamp: 4 });
		const entries = manager.getBranch();
		const pages = [0, 2, 4].flatMap(
			(start) => readSessionTranscript(entries, { start, limit: 2, role: "*" }).messages,
		);
		expect(pages.map((row) => row.id)).toEqual([first, fork, summary, custom, last]);
		expect(pages.map((row) => row.index)).toEqual([0, 1, 2, 3, 4]);
		expect(pages.map((row) => row.text)).toEqual([
			"before compaction",
			"fork point",
			"summary",
			"visible notice",
			"after compaction",
		]);
		expect(pages[0]).toMatchObject({
			role: "user",
			timestamp: 1,
			message: { role: "user", content: "before compaction", timestamp: 1 },
		});
		const users = readSessionTranscript(entries, { start: -2, limit: 9, role: "us*" });
		expect(users.count).toBe(3);
		expect(users.messages.map((row) => [row.id, row.index])).toEqual([
			[fork, 1],
			[last, 2],
		]);
		expect(readSessionTranscript(entries, { start: 0, limit: 0, role: "us*" })).toEqual({ count: 3, messages: [] });
		expect(
			readSessionTranscript(entries, { start: -99, limit: 1, role: ["custom", "*Summary"] }).messages.map(
				(row) => row.id,
			),
		).toEqual([summary]);
		expect(readSessionTranscript(entries, { start: 99, limit: 1, role: "*" })).toEqual({ count: 5, messages: [] });
		expect(readSessionTranscript(entries, { start: 0, limit: 10, role: "tool*" })).toEqual({
			count: 0,
			messages: [],
		});
	});
	it.each([{ start: 0.5 }, { limit: -1 }, { limit: Infinity }, { role: [4] }, { target: " " }])(
		"rejects malformed input %j",
		(payload) => {
			expect(() => parseSessionMessagesInput(payload)).toThrow();
		},
	);
});
