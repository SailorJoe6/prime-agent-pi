import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { minimatch } from "minimatch";
import { messageText } from "./agent-observe.js";
import { createBranchSummaryMessage, createCompactionSummaryMessage, createCustomMessage } from "./messages.js";
import type { SessionEntry } from "./session-manager.js";

export interface SessionMessagesInput {
	target?: string;
	start: number;
	limit: number;
	role: string | string[];
}

export interface SessionTranscriptMessage {
	id: string;
	index: number;
	role: string;
	text: string;
	timestamp: number;
	message: AgentMessage;
}

export interface SessionMessagesResult {
	messages: SessionTranscriptMessage[];
	count: number;
}

export function parseSessionMessagesInput(payload: Record<string, unknown>): SessionMessagesInput {
	const { target, start = -10, limit = 10, role = "*" } = payload;
	if (target !== undefined && (typeof target !== "string" || !target.trim())) {
		throw new Error("rlm.session.messages target must be a non-empty string");
	}
	if (typeof start !== "number" || !Number.isSafeInteger(start)) throw new Error("start must be an integer");
	if (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 0) {
		throw new Error("limit must be a nonnegative integer");
	}
	if (typeof role !== "string" && !(Array.isArray(role) && role.every((value) => typeof value === "string"))) {
		throw new Error("role must be a glob string or array of glob strings");
	}
	return { ...(target === undefined ? {} : { target: target.trim() }), start, limit, role };
}

function transcriptMessage(entry: SessionEntry): AgentMessage | undefined {
	switch (entry.type) {
		case "message":
			return entry.message;
		case "custom_message":
			return createCustomMessage(entry.customType, entry.content, entry.display, entry.details, entry.timestamp);
		case "compaction":
			return createCompactionSummaryMessage(
				entry.summary,
				entry.tokensBefore,
				entry.timestamp,
				entry.customInstructions,
			);
		case "branch_summary":
			return createBranchSummaryMessage(entry.summary, entry.fromId, entry.timestamp);
		default:
			return undefined;
	}
}

/** Project the entire durable branch, not the compacted model context. */
export function readSessionTranscript(
	entries: readonly SessionEntry[],
	input: SessionMessagesInput,
): SessionMessagesResult {
	const patterns = typeof input.role === "string" ? [input.role] : input.role;
	const filtered: { entry: SessionEntry; message: AgentMessage }[] = [];
	for (const entry of entries) {
		const message = transcriptMessage(entry);
		if (
			message &&
			patterns.some((pattern) => minimatch(message.role, pattern, { nonegate: true, nocomment: true }))
		) {
			filtered.push({ entry, message });
		}
	}
	const count = filtered.length;
	const start = Math.min(count, Math.max(0, input.start < 0 ? count + input.start : input.start));
	return {
		count,
		messages: filtered.slice(start, start + input.limit).map(({ entry, message }, offset) => ({
			id: entry.id,
			index: start + offset,
			role: message.role,
			text: messageText(message),
			timestamp: message.timestamp,
			message,
		})),
	};
}
