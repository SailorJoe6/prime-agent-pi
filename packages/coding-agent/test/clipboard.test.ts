import { platform } from "os";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSyncHidden, execSyncHidden } from "../src/utils/child-process.js";
import { copyToClipboard } from "../src/utils/clipboard.js";

vi.mock("os", () => ({ platform: vi.fn(), userInfo: () => ({ uid: 501 }) }));
vi.mock("../src/utils/clipboard-native.js", () => ({ clipboard: undefined }));
vi.mock("../src/utils/child-process.js", () => ({ execFileSyncHidden: vi.fn(), execSyncHidden: vi.fn() }));

describe("copyToClipboard", () => {
	const text = "PAPI-30: λ\nsecond line";
	const recipients = new Map<string, string>();
	let policy: string;
	let clients: string;
	let terminal: string;
	let native: string[];
	let system: Record<string, string>;
	let reattached = false;
	let sendFails = false;

	beforeEach(() => {
		vi.stubEnv("TMUX", "/fixture/tmux.sock,42,0");
		vi.stubEnv("TMUX_PANE", "%5");
		vi.stubEnv("SSH_CONNECTION", undefined);
		vi.stubEnv("SSH_CLIENT", undefined);
		vi.stubEnv("MOSH_CONNECTION", undefined);
		vi.stubEnv("TERMUX_VERSION", "fixture");
		vi.mocked(platform).mockReturnValue("linux");
		native = [];
		system = {};
		reattached = false;
		sendFails = false;
		policy = "external";
		clients = "9 @2 3 /dev/first\n20 @7 4 /dev/other-window\n12 @2 5 /dev/mirror\n";
		terminal = "193: Ms: (string) \\033]52;%p1%s;%p2%s\\a\n";
		let nativeQueries = 0;
		vi.mocked(execFileSyncHidden).mockImplementation((file, args, options) => {
			if (file === "/usr/bin/pbcopy" && typeof options?.input === "string") {
				native.push(options.input);
				return Buffer.alloc(0);
			}
			if (["/bin/ps", "/bin/launchctl", "/usr/bin/lsappinfo"].includes(file)) {
				return Buffer.from(system[`${file} ${file === "/bin/ps" ? args?.[1] : args?.[0]}`] ?? "");
			}
			if (file !== "tmux") throw new Error(`Unexpected executable: ${file}`);
			const [command] = args ?? [];
			const target = args?.[args.indexOf("-t") + 1];
			let output: string;
			switch (command) {
				case "show-options":
					output = `${policy}\n`;
					break;
				case "display-message":
					output = target === "%5" ? "@2\n" : "@7\n";
					break;
				case "list-clients":
					output = reattached && nativeQueries > 0 ? clients.replace("@2 20", "@2 30") : clients;
					nativeQueries++;
					break;
				case "show-messages":
					output = terminal;
					break;
				case "load-buffer": {
					if (sendFails) throw new Error("tmux send result uncertain");
					if (!args?.includes("-w") || args.at(-1) !== "-" || typeof options?.input !== "string") {
						throw new Error("Invalid clipboard request");
					}
					recipients.set(target ?? "default", options.input);
					output = "";
					break;
				}
				default:
					throw new Error(`Unexpected tmux command: ${command}`);
			}
			return Buffer.from(output);
		});
	});

	afterEach(() => {
		recipients.clear();
		vi.restoreAllMocks();
		vi.resetAllMocks();
		vi.unstubAllEnvs();
	});

	it("PAPI-30: sends the exact text only to the newest client viewing the copy pane", async () => {
		const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
		await copyToClipboard(text);
		expect([...recipients]).toEqual([["/dev/mirror", text]]);
		expect(stdout).not.toHaveBeenCalled();
		expect(execSyncHidden).not.toHaveBeenCalled();
	});

	it.each(["policy off", "no eligible client", "no clipboard capability", "no pane"])(
		"PAPI-30: fails without a clipboard write for %s",
		async (reason) => {
			if (reason === "policy off") policy = "off";
			if (reason === "no eligible client") clients = "20 @7 4 /dev/other-window\n";
			if (reason === "no clipboard capability") terminal = "193: Ms: [missing]\n";
			if (reason === "no pane") vi.stubEnv("TMUX_PANE", undefined);
			const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
			await expect(copyToClipboard(text)).rejects.toThrow(/tmux cannot forward/);
			expect([...recipients]).toEqual([]);
			expect(stdout).not.toHaveBeenCalled();
			expect(execSyncHidden).not.toHaveBeenCalled();
		},
	);

	function directMacLogin() {
		vi.mocked(platform).mockReturnValue("darwin");
		terminal = "193: Ms: [missing]\n";
		clients = "9 @2 20 /dev/ttys005\n20 @7 4 /dev/other-window\n";
		system = {
			"/bin/ps 20": "21 501 ttys005 /opt/homebrew/bin/tmux\n",
			"/bin/ps 21": "22 0 ttys005 /usr/bin/login\n",
			"/bin/ps 22": "501 /System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal\n",
			"/bin/launchctl managername": "Aqua\n",
			"/usr/bin/lsappinfo info": '"CFBundleIdentifier"="com.apple.Terminal"\n"pid"=22\n',
		};
	}

	it.each(["missing Ms", "over the OSC cap"])(
		"PAPI-30: writes only to the proven local pasteboard for %s",
		async (reason) => {
			directMacLogin();
			const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
			const payload = reason === "over the OSC cap" ? "λ".repeat(37_501) : text;
			await copyToClipboard(payload);
			expect(native).toEqual([payload]);
			expect([...recipients]).toEqual([]);
			expect(stdout).not.toHaveBeenCalled();
		},
	);

	it.each([
		"different login session",
		"unknown PTY ancestry",
		"mirrored window",
		"changed client",
		"SSH",
		"send failure",
		"policy off",
	])("PAPI-30: does not write to a host pasteboard with %s", async (reason) => {
		directMacLogin();
		if (reason === "different login session")
			system["/usr/bin/lsappinfo info"] = system["/usr/bin/lsappinfo info"].replace("=22", "=23");
		if (reason === "unknown PTY ancestry") system["/bin/ps 21"] = "22 0 ttys007 /usr/bin/login\n";
		if (reason === "mirrored window") clients += "13 @2 31 /dev/ttys006\n";
		if (reason === "changed client") reattached = true;
		if (reason === "SSH") vi.stubEnv("SSH_CONNECTION", "fixture");
		if (reason === "policy off") policy = "off";
		if (reason === "send failure") {
			terminal = "193: Ms: (string) \\033]52;%p1%s;%p2%s\\a\n";
			sendFails = true;
		}
		const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
		await expect(copyToClipboard(text)).rejects.toThrow(/no safe local clipboard route/);
		expect(native).toEqual([]);
		expect([...recipients]).toEqual([]);
		expect(stdout).not.toHaveBeenCalled();
		expect(execSyncHidden).not.toHaveBeenCalled();
	});

	it("PAPI-30: keeps the Termux text path outside tmux", async () => {
		vi.stubEnv("TMUX", undefined);
		await copyToClipboard(text);
		expect(execSyncHidden).toHaveBeenCalledWith("termux-clipboard-set", expect.objectContaining({ input: text }));
		expect([...recipients]).toEqual([]);
	});

	it("PAPI-30: does not send oversized text to an unproven tmux client or host", async () => {
		const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
		await expect(copyToClipboard("λ".repeat(37_501))).rejects.toThrow(/no safe local clipboard route/);
		expect([...recipients]).toEqual([]);
		expect(execSyncHidden).not.toHaveBeenCalled();
		expect(stdout).not.toHaveBeenCalled();
	});
});
