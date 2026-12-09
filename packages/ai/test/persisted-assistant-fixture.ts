import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "vitest";
import { SessionManager } from "../../coding-agent/src/core/session-manager.js";
import type { AssistantMessage, UserMessage } from "../src/types.js";

export const firstPrompt: UserMessage = { role: "user", content: "First turn", timestamp: 1 };

export function reloadAssistantTurn(assistant: AssistantMessage) {
	const dir = mkdtempSync(join(tmpdir(), "pi-reasoning-replay-"));
	try {
		const session = SessionManager.create(dir, dir);
		session.appendMessage(firstPrompt);
		const id = session.appendMessage(assistant);
		const path = session.getSessionFile();
		if (!path) throw new Error("Expected an on-disk session");
		const stored = readFileSync(path, "utf8")
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line))
			.find((entry) => entry.id === id);
		const replay = SessionManager.open(path).buildSessionContext().messages;
		const [user, prior] = replay;
		if (replay.length !== 2 || user?.role !== "user" || prior?.role !== "assistant") {
			throw new Error("Expected the original user and assistant turns on reload");
		}
		expect(prior).toEqual(stored.message);
		return {
			stored: stored.message as AssistantMessage,
			messages: [user, prior, { role: "user" as const, content: "Next turn", timestamp: 2 }],
		};
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
