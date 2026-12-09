import type { SessionInfo } from "../../core/session-manager.js";
import type { AgentConnectionSavedSessionInfo } from "../agent-connection/types.js";
import type { DaemonSavedSessionInfo } from "./daemon-protocol.js";

export function serializeSavedSessionInfo(
	session: SessionInfo & { retainedDeletedChildCost?: number },
): DaemonSavedSessionInfo {
	return {
		path: session.path,
		id: session.id,
		cwd: session.cwd,
		name: session.name,
		state: session.state,
		parentSessionPath: session.parentSessionPath,
		rosterParentSessionPath: session.rosterParentSessionPath,
		rlmDepth: session.rlmDepth,
		created: session.created.toISOString(),
		modified: session.modified.toISOString(),
		messageCount: session.messageCount,
		firstMessage: session.firstMessage,
		allMessagesText: session.allMessagesText,
		agentStatus: session.agentStatus,
		usage: session.usage,
		retainedDeletedChildCost: session.retainedDeletedChildCost,
		model: session.model,
	};
}

export function deserializeSavedSessionInfo(session: DaemonSavedSessionInfo): AgentConnectionSavedSessionInfo {
	return {
		path: session.path,
		id: session.id,
		cwd: session.cwd,
		name: session.name,
		state: session.state,
		parentSessionPath: session.parentSessionPath,
		rosterParentSessionPath: session.rosterParentSessionPath,
		rlmDepth: session.rlmDepth,
		...(typeof session.storedFactorySpecs === "number" &&
		Number.isSafeInteger(session.storedFactorySpecs) &&
		session.storedFactorySpecs >= 0
			? { storedFactorySpecs: session.storedFactorySpecs }
			: {}),
		created: new Date(session.created),
		modified: new Date(session.modified),
		messageCount: session.messageCount,
		firstMessage: session.firstMessage,
		allMessagesText: session.allMessagesText,
		agentStatus: session.agentStatus,
		usage: session.usage,
		retainedDeletedChildCost: session.retainedDeletedChildCost,
		model: session.model,
	};
}
