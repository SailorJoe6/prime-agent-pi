import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type { DaemonEventCursor } from "../daemon/daemon-protocol.js";

// Connection-local metadata: never attach it to public or persisted messages.
export const userRowCorrelation = new WeakMap<AgentMessage, string>();

export function userRowCursorKey(activeSessionId: string, cursor: DaemonEventCursor | undefined): string | undefined {
	if (!cursor || typeof cursor.generation !== "string" || !Number.isSafeInteger(cursor.sequence)) return undefined;
	return JSON.stringify([activeSessionId, cursor.generation, cursor.sequence]);
}
