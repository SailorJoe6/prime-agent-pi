import { isAbsolute } from "node:path";
import { readSessionInfo } from "../../core/session-manager.js";
import type { DaemonCreateCommand } from "./daemon-worker-protocol.js";

export async function resolveRosterCreateScope(command: DaemonCreateCommand) {
	const path = command.rosterParentSession;
	if (path === undefined) return undefined;
	if (
		typeof path !== "string" ||
		!isAbsolute(path) ||
		command.sessionPath ||
		command.noSession ||
		command.continueRecent
	) {
		throw new Error("Roster scope requires a fresh saved session and an absolute parent path");
	}
	const parent = await readSessionInfo(path);
	if (!parent || !isAbsolute(parent.cwd)) throw new Error("Roster scope parent is not a readable saved session");
	return { path, cwd: parent.cwd };
}
