import { platform, userInfo } from "os";
import { execFileSyncHidden, execSyncHidden, spawnHidden } from "./child-process.js";
import { isWaylandSession } from "./clipboard-image.js";
import { clipboard } from "./clipboard-native.js";

type NativeClipboardExecOptions = {
	input: string;
	timeout: number;
	stdio: ["pipe", "ignore", "ignore"];
};

function copyToX11Clipboard(options: NativeClipboardExecOptions): void {
	try {
		execSyncHidden("xclip -selection clipboard", options);
	} catch {
		execSyncHidden("xsel --clipboard --input", options);
	}
}

const MAX_OSC52_ENCODED_LENGTH = 100_000;

function isRemoteSession(env: NodeJS.ProcessEnv = process.env): boolean {
	return Boolean(env.SSH_CONNECTION || env.SSH_CLIENT || env.MOSH_CONNECTION);
}

export type ClipboardCopyOutcome = "native" | "forwarded" | "remote-only";

export function clipboardCopyStatus(outcome: ClipboardCopyOutcome, subject: string): string {
	switch (outcome) {
		case "native":
			return `${subject} copied to clipboard`;
		case "forwarded":
			return `${subject}: copy request forwarded to terminal; paste to verify`;
		case "remote-only":
			return `${subject}: clipboard helper succeeded on the remote host; no terminal copy request sent`;
	}
}

function canForwardToTerminal(): boolean {
	return process.stdout.isTTY === true && process.env.TERM !== "dumb";
}

function emitOsc52(text: string): void {
	const encoded = Buffer.from(text).toString("base64");
	process.stdout.write(`\x1b]52;c;${encoded}\x07`);
}

const CLIPBOARD_COMMAND_TIMEOUT = 5000;
const APPLE_TERMINAL = "/System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal";

type TmuxClient = { name: string; pid: string; activity: number };

function query(file: string, args: string[]): string {
	return execFileSyncHidden(file, args, {
		timeout: CLIPBOARD_COMMAND_TIMEOUT,
		stdio: ["ignore", "pipe", "ignore"],
	}).toString("utf8");
}

function clientsViewingPane(pane: string): TmuxClient[] {
	const window = query("tmux", ["display-message", "-p", "-t", pane, "#{window_id}"]).trim();
	const clients: TmuxClient[] = [];
	for (const line of query("tmux", [
		"list-clients",
		"-F",
		"#{client_activity} #{window_id} #{client_pid} #{client_name}",
	]).split("\n")) {
		const [, activity, clientWindow, pid, name] = /^(\d+) (@\d+) (\d*) (.+)$/.exec(line) ?? [];
		if (name && clientWindow === window) clients.push({ name, pid, activity: Number(activity) });
	}
	return clients.sort((a, b) => b.activity - a.activity);
}

function canUseMacPasteboard(client: TmuxClient): boolean {
	const uid = String(userInfo().uid);
	const tty = /^\/dev\/(ttys\d+)$/.exec(client.name)?.[1];
	if (!tty || !/^[1-9]\d*$/.test(client.pid)) return false;

	// A live Terminal login must own this PTY. A different PTY in the chain
	// (e.g. another multiplexer or an SSH login) is not the same destination.
	let pid = client.pid;
	for (let depth = 0; depth < 16 && pid !== "1"; depth++) {
		const proc = query("/bin/ps", ["-p", pid, "-o", "ppid=", "-o", "uid=", "-o", "tty=", "-o", "comm="]).trim();
		const [, parent, user, device, executable] = /^(\d+)\s+(\d+)\s+(\S+)\s+(.+)$/.exec(proc) ?? [];
		if (!parent) return false;
		if (executable === "/usr/bin/login" && device === tty) {
			const terminal = query("/bin/ps", ["-p", parent, "-o", "uid=", "-o", "comm="]).trim();
			const [, terminalUid, terminalPath] = /^(\d+)\s+(.+)$/.exec(terminal) ?? [];
			if (terminalUid !== uid || terminalPath !== APPLE_TERMINAL) return false;

			// Look up Terminal in our own GUI login's LaunchServices registry.
			// The bundle alone isn't enough: it must be this PTY's Terminal PID.
			if (query("/bin/launchctl", ["managername"]).trim() !== "Aqua") return false;
			const registered = query("/usr/bin/lsappinfo", [
				"info",
				"-only",
				"pid",
				"-only",
				"bundleID",
				"com.apple.Terminal",
			]);
			return (
				/^"CFBundleIdentifier"="com\.apple\.Terminal"$/m.test(registered) &&
				/^"pid"=(\d+)$/m.exec(registered)?.[1] === parent
			);
		}
		if (device !== tty || user !== uid) return false;
		pid = parent;
	}
	return false;
}

function copyViaTmux(text: string, pane: string, fitsOsc52: boolean): ClipboardCopyOutcome | undefined {
	if (!/^%\d+$/.test(pane)) return undefined;
	try {
		const policy = query("tmux", ["show-options", "-sv", "set-clipboard"]).trim();
		if (policy !== "on" && policy !== "external") return undefined;

		const clients = clientsViewingPane(pane);
		const target = clients[0];
		if (!target) return undefined;
		if (fitsOsc52 && /^\s*\d+: Ms: \(string\) \S/m.test(query("tmux", ["show-messages", "-T", "-t", target.name]))) {
			execFileSyncHidden("tmux", ["load-buffer", "-w", "-t", target.name, "-"], {
				input: text,
				timeout: CLIPBOARD_COMMAND_TIMEOUT,
				stdio: ["pipe", "ignore", "ignore"],
			});
			return "forwarded";
		}

		// Without a targeted OSC route, only use the host pasteboard for a
		// single verified viewer. Do not fall back after an uncertain send.
		if (clients.length !== 1 || platform() !== "darwin" || isRemoteSession() || !canUseMacPasteboard(target)) {
			return undefined;
		}
		const current = clientsViewingPane(pane);
		if (current.length !== 1 || current[0].name !== target.name || current[0].pid !== target.pid) return undefined;
		execFileSyncHidden("/usr/bin/pbcopy", [], {
			input: text,
			timeout: CLIPBOARD_COMMAND_TIMEOUT,
			stdio: ["pipe", "ignore", "ignore"],
		});
		return "native";
	} catch {
		// The client may detach, or the OS may not expose the login session.
		return undefined;
	}
}

function copyToWaylandClipboard(text: string): Promise<void> {
	return new Promise((resolve, reject) => {
		// wl-copy forks; use an async child and wait for the foreground process's result.
		const proc = spawnHidden("wl-copy", [], {
			stdio: ["pipe", "ignore", "ignore"],
			timeout: CLIPBOARD_COMMAND_TIMEOUT,
		});
		proc.once("error", reject);
		proc.once("close", (code) => (code === 0 ? resolve() : reject(new Error("wl-copy failed"))));
		proc.stdin?.once("error", reject);
		proc.stdin?.end(text);
	});
}

async function copyNatively(text: string): Promise<void> {
	const p = platform();
	// On Linux the addon is X11-only and can resolve without retaining selection ownership.
	if (clipboard && p !== "linux") {
		try {
			await clipboard.setText(text);
			return;
		} catch {
			// Fall through to platform-specific clipboard tools.
		}
	}

	const options: NativeClipboardExecOptions = {
		input: text,
		timeout: CLIPBOARD_COMMAND_TIMEOUT,
		stdio: ["pipe", "ignore", "ignore"],
	};
	if (p === "darwin") {
		execSyncHidden("pbcopy", options);
		return;
	}
	if (p === "win32") {
		execSyncHidden("clip", options);
		return;
	}
	if (process.env.TERMUX_VERSION) {
		try {
			execSyncHidden("termux-clipboard-set", options);
			return;
		} catch {
			// Fall through to Wayland or X11.
		}
	}
	if (isWaylandSession() && process.env.WAYLAND_DISPLAY) {
		try {
			await copyToWaylandClipboard(text);
			return;
		} catch {
			// Fall through to X11.
		}
	}
	if (process.env.DISPLAY) {
		copyToX11Clipboard(options);
		return;
	}
	throw new Error("No native clipboard available");
}

/** Internal TUI entry point: a terminal request does not acknowledge delivery. */
export async function copyToClipboardWithOutcome(text: string): Promise<ClipboardCopyOutcome> {
	const fitsOsc52 = 4 * Math.ceil(Buffer.byteLength(text) / 3) <= MAX_OSC52_ENCODED_LENGTH;
	if (process.env.TMUX) {
		const outcome = copyViaTmux(text, process.env.TMUX_PANE ?? "", fitsOsc52);
		if (outcome) return outcome;
		throw new Error(
			"tmux cannot forward this copy to the attached terminal, and no safe local clipboard route is available. Check set-clipboard, the client's Ms capability, and the copy size.",
		);
	}

	const remote = isRemoteSession();
	const canForward = fitsOsc52 && canForwardToTerminal();
	if (remote && canForward) {
		emitOsc52(text);
		return "forwarded";
	}
	try {
		await copyNatively(text);
		return remote ? "remote-only" : "native";
	} catch {
		if (canForward) {
			emitOsc52(text);
			return "forwarded";
		}
		throw new Error("Failed to copy to clipboard");
	}
}

export async function copyToClipboard(text: string): Promise<void> {
	await copyToClipboardWithOutcome(text);
}
