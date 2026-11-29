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

function emitOsc52(text: string): boolean {
	const encoded = Buffer.from(text).toString("base64");
	if (encoded.length > MAX_OSC52_ENCODED_LENGTH) {
		return false;
	}
	process.stdout.write(`\x1b]52;c;${encoded}\x07`);
	return true;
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

function copyViaTmux(text: string, pane: string, fitsOsc52: boolean): boolean {
	if (!/^%\d+$/.test(pane)) return false;
	try {
		const policy = query("tmux", ["show-options", "-sv", "set-clipboard"]).trim();
		if (policy !== "on" && policy !== "external") return false;

		const clients = clientsViewingPane(pane);
		const target = clients[0];
		if (!target) return false;
		if (fitsOsc52 && /^\s*\d+: Ms: \(string\) \S/m.test(query("tmux", ["show-messages", "-T", "-t", target.name]))) {
			execFileSyncHidden("tmux", ["load-buffer", "-w", "-t", target.name, "-"], {
				input: text,
				timeout: CLIPBOARD_COMMAND_TIMEOUT,
				stdio: ["pipe", "ignore", "ignore"],
			});
			return true;
		}

		// Without a targeted OSC route, only use the host pasteboard for a
		// single verified viewer. Do not fall back after an uncertain send.
		if (clients.length !== 1 || platform() !== "darwin" || isRemoteSession() || !canUseMacPasteboard(target)) {
			return false;
		}
		const current = clientsViewingPane(pane);
		if (current.length !== 1 || current[0].name !== target.name || current[0].pid !== target.pid) return false;
		execFileSyncHidden("/usr/bin/pbcopy", [], {
			input: text,
			timeout: CLIPBOARD_COMMAND_TIMEOUT,
			stdio: ["pipe", "ignore", "ignore"],
		});
		return true;
	} catch {
		// The client may detach, or the OS may not expose the login session.
		return false;
	}
}

export async function copyToClipboard(text: string): Promise<void> {
	if (process.env.TMUX) {
		const fitsOsc52 = 4 * Math.ceil(Buffer.byteLength(text) / 3) <= MAX_OSC52_ENCODED_LENGTH;
		if (copyViaTmux(text, process.env.TMUX_PANE ?? "", fitsOsc52)) return;
		throw new Error(
			"tmux cannot forward this copy to the attached terminal, and no safe local clipboard route is available. Check set-clipboard, the client's Ms capability, and the copy size.",
		);
	}

	let copied = false;

	const p = platform();

	// Prefer direct clipboard writes. Emitting OSC 52 first can make terminals
	// write the same native clipboard concurrently with the addon, and very large
	// OSC 52 payloads can desynchronize terminal rendering.
	//
	// On Linux, skip the native addon. The underlying `clipboard-rs` crate is
	// X11-only and does not retain selection ownership after `set_text`
	// resolves, so on Wayland-only compositors (Hyprland, Niri, ...) and even
	// some X11 sessions the call resolves successfully without populating the
	// clipboard. The platform tools below (wl-copy, xclip, xsel) properly
	// daemonize and keep ownership.
	try {
		if (clipboard && p !== "linux") {
			await clipboard.setText(text);
			copied = true;
		}
	} catch {
		// Fall through to platform-specific clipboard tools.
	}

	const remote = isRemoteSession();
	if (copied && !remote) {
		return;
	}

	const options: NativeClipboardExecOptions = { input: text, timeout: 5000, stdio: ["pipe", "ignore", "ignore"] };

	if (!copied) {
		try {
			if (p === "darwin") {
				execSyncHidden("pbcopy", options);
				copied = true;
			} else if (p === "win32") {
				execSyncHidden("clip", options);
				copied = true;
			} else {
				// Linux. Try Termux, Wayland, or X11 clipboard tools.
				if (process.env.TERMUX_VERSION) {
					try {
						execSyncHidden("termux-clipboard-set", options);
						copied = true;
					} catch {
						// Fall back to Wayland or X11 tools.
					}
				}

				if (!copied) {
					const hasWaylandDisplay = Boolean(process.env.WAYLAND_DISPLAY);
					const hasX11Display = Boolean(process.env.DISPLAY);
					const isWayland = isWaylandSession();
					if (isWayland && hasWaylandDisplay) {
						try {
							// Verify wl-copy exists (spawn errors are async and won't be caught)
							execSyncHidden("which wl-copy", { stdio: "ignore" });
							// wl-copy with execSync hangs due to fork behavior; use spawn instead
							const proc = spawnHidden("wl-copy", [], { stdio: ["pipe", "ignore", "ignore"] });
							proc.stdin?.on("error", () => {
								// Ignore EPIPE errors if wl-copy exits early
							});
							proc.stdin?.write(text);
							proc.stdin?.end();
							proc.unref();
							copied = true;
						} catch {
							if (hasX11Display) {
								copyToX11Clipboard(options);
								copied = true;
							}
						}
					} else if (hasX11Display) {
						copyToX11Clipboard(options);
						copied = true;
					}
				}
			}
		} catch {
			// Fall through to OSC 52 fallback.
		}
	}

	if (remote || !copied) {
		const osc52Copied = emitOsc52(text);
		copied = copied || osc52Copied;
	}

	if (!copied) {
		throw new Error("Failed to copy to clipboard");
	}
}
