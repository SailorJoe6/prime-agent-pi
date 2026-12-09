import type { DeleteSessionFileResult } from "../../core/session-file-actions.js";
import type {
	AgentConnectionSavedSessionInfo,
	AgentConnectionSavedSessionScope,
	AgentConnectionSessionListCallbacks,
} from "../agent-connection/types.js";
import type { DaemonTransportClient } from "./daemon-client.js";
import { deserializeDaemonError } from "./daemon-errors.js";
import type {
	DaemonCommand,
	DaemonDeleteSavedSessionResult,
	DaemonSavedSessionInfo,
	DaemonSavedSessionListCommand,
	DaemonSavedSessionPageOptions,
	DaemonSavedSessionPage as DaemonSavedSessionWirePage,
} from "./daemon-protocol.js";
import { DAEMON_MESSAGE_FIELD_COMPATIBILITY, meetsDaemonCommandCompatibility } from "./daemon-protocol.js";
import { deserializeSavedSessionInfo } from "./saved-session-info.js";

export { deserializeSavedSessionInfo } from "./saved-session-info.js";

export type DaemonSavedSessionCatalogContext = { activeSessionId: string } | { cwd: string; sessionDir?: string };

export async function listDaemonSavedSessions(
	client: DaemonTransportClient,
	context: DaemonSavedSessionCatalogContext,
	scope: AgentConnectionSavedSessionScope,
	callbacks?: AgentConnectionSessionListCallbacks,
): Promise<AgentConnectionSavedSessionInfo[]> {
	const command: DaemonSavedSessionListCommand =
		"activeSessionId" in context
			? { type: "list_saved_sessions", activeSessionId: context.activeSessionId, scope }
			: { type: "list_saved_sessions", cwd: context.cwd, sessionDir: context.sessionDir, scope };
	const deserialize = (session: DaemonSavedSessionInfo): AgentConnectionSavedSessionInfo =>
		deserializeSavedSessionInfo({
			...session,
			storedFactorySpecs: undefined,
			retainedDeletedChildCost: client.supportsServerCapability?.("saved_deleted_child_cost")
				? session.retainedDeletedChildCost
				: undefined,
		});
	const response = await client.request(command, 30000, {
		onProgress: (update) => {
			if (update.type === "session_list_progress") {
				callbacks?.onProgress?.(update.loaded, update.total);
			} else {
				callbacks?.onSession?.(deserialize(update.session));
			}
		},
	});
	if (!response.success) {
		throw deserializeDaemonError(response);
	}
	const data = response.data as { sessions: DaemonSavedSessionInfo[] };
	return data.sessions.map(deserialize);
}

export type { DaemonSavedSessionPageOptions } from "./daemon-protocol.js";

export interface DaemonSavedSessionPage {
	sessions: AgentConnectionSavedSessionInfo[];
	nextOffset?: number;
	total: number;
	rollups?: DaemonSavedSessionWirePage["rollups"];
}

/** The optional page path never changes the existing unpaged catalog contract. */
export async function listDaemonSavedSessionsPage(
	client: DaemonTransportClient,
	context: DaemonSavedSessionCatalogContext,
	scope: AgentConnectionSavedSessionScope,
	options: DaemonSavedSessionPageOptions = {},
): Promise<DaemonSavedSessionPage> {
	if (!client.supportsServerCapability("saved_session_pages")) {
		throw new Error("The daemon does not support saved-session pages.");
	}
	const { includeFactorySpecs, ...pageOptions } = options;
	const hello = client.hello;
	const readFactorySpecs =
		includeFactorySpecs === true &&
		hello !== undefined &&
		meetsDaemonCommandCompatibility(hello, DAEMON_MESSAGE_FIELD_COMPATIBILITY["savedSessionInfo.storedFactorySpecs"]);
	const command: Extract<DaemonCommand, { type: "list_saved_sessions_page" }> = {
		type: "list_saved_sessions_page",
		...context,
		scope,
		...pageOptions,
		...(readFactorySpecs ? { includeFactorySpecs: true } : {}),
	};
	const response = await client.request(command, 30000);
	if (!response.success) throw deserializeDaemonError(response);
	const data = response.data as DaemonSavedSessionWirePage;
	return {
		...data,
		sessions: data.sessions.map((session) =>
			deserializeSavedSessionInfo({
				...session,
				storedFactorySpecs: readFactorySpecs ? session.storedFactorySpecs : undefined,
				retainedDeletedChildCost: client.supportsServerCapability?.("saved_deleted_child_cost")
					? session.retainedDeletedChildCost
					: undefined,
			}),
		),
	};
}

export async function renameDaemonSavedSession(
	client: DaemonTransportClient,
	context: DaemonSavedSessionCatalogContext,
	sessionPath: string,
	name: string,
): Promise<void> {
	const command: Extract<DaemonCommand, { type: "rename_saved_session" }> =
		"activeSessionId" in context
			? { type: "rename_saved_session", activeSessionId: context.activeSessionId, sessionPath, name }
			: { type: "rename_saved_session", sessionPath, name };
	const response = await client.request(command);
	if (!response.success) {
		throw deserializeDaemonError(response);
	}
}

export async function deleteDaemonSavedSession(
	client: DaemonTransportClient,
	context: DaemonSavedSessionCatalogContext,
	sessionPath: string,
): Promise<DeleteSessionFileResult> {
	const command: Extract<DaemonCommand, { type: "delete_saved_session" }> =
		"activeSessionId" in context
			? { type: "delete_saved_session", activeSessionId: context.activeSessionId, sessionPath }
			: { type: "delete_saved_session", sessionPath };
	const response = await client.request(command);
	if (!response.success) {
		throw deserializeDaemonError(response);
	}
	return response.data as DaemonDeleteSavedSessionResult;
}
