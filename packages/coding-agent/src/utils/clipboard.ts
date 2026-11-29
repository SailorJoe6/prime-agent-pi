import { platform } from "os";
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

function copyViaTmux(text: string, pane: string): boolean {
	if (!/^%\d+$/.test(pane)) return false;
	const query = (args: string[]) =>
		execFileSyncHidden("tmux", args, { timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).toString("utf8");
	try {
		const policy = query(["show-options", "-sv", "set-clipboard"]).trim();
		if (policy !== "on" && policy !== "external") return false;

		const window = query(["display-message", "-p", "-t", pane, "#{window_id}"]).trim();
		let target: { name: string; activity: number } | undefined;
		for (const line of query(["list-clients", "-F", "#{client_activity} #{window_id} #{client_name}"]).split("\n")) {
			const [, lastActive, clientWindow, name] = /^(\d+) (@\d+) (.+)$/.exec(line) ?? [];
			if (!name || clientWindow !== window) continue;
			const activity = Number(lastActive);
			if (!target || activity > target.activity) target = { name, activity };
		}
		if (!target || !/^\s*\d+: Ms: \(string\) \S/m.test(query(["show-messages", "-T", "-t", target.name])))
			return false;

		execFileSyncHidden("tmux", ["load-buffer", "-w", "-t", target.name, "-"], {
			input: text,
			timeout: 5000,
			stdio: ["pipe", "ignore", "ignore"],
		});
		return true;
	} catch {
		// A tmux command may fail if the client detaches or its server exits.
		return false;
	}
}

export async function copyToClipboard(text: string): Promise<void> {
	if (process.env.TMUX && 4 * Math.ceil(Buffer.byteLength(text) / 3) <= MAX_OSC52_ENCODED_LENGTH) {
		if (copyViaTmux(text, process.env.TMUX_PANE ?? "")) return;
		// An untargeted terminal write can reach a different client.
		throw new Error(
			"tmux cannot forward this copy to the attached terminal. Check set-clipboard and the client's Ms capability.",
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
