import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSyncHidden, execSyncHidden } from "../src/utils/child-process.js";
import { copyToClipboard } from "../src/utils/clipboard.js";

vi.mock("os", () => ({ platform: () => "linux" }));
vi.mock("../src/utils/clipboard-native.js", () => ({ clipboard: undefined }));
vi.mock("../src/utils/child-process.js", () => ({ execFileSyncHidden: vi.fn(), execSyncHidden: vi.fn() }));

describe("copyToClipboard", () => {
	const text = "PAPI-30: λ\nsecond line";
	const recipients = new Map<string, string>();
	let policy: string;
	let clients: string;
	let terminal: string;

	beforeEach(() => {
		vi.stubEnv("TMUX", "/fixture/tmux.sock,42,0");
		vi.stubEnv("TMUX_PANE", "%5");
		vi.stubEnv("SSH_CONNECTION", undefined);
		vi.stubEnv("SSH_CLIENT", undefined);
		vi.stubEnv("MOSH_CONNECTION", undefined);
		vi.stubEnv("TERMUX_VERSION", "fixture");
		policy = "external";
		clients = "9 @2 /dev/first\n20 @7 /dev/other-window\n12 @2 /dev/mirror\n";
		terminal = "193: Ms: (string) \\033]52;%p1%s;%p2%s\\a\n";
		vi.mocked(execFileSyncHidden).mockImplementation((file, args, options) => {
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
					output = clients;
					break;
				case "show-messages":
					output = terminal;
					break;
				case "load-buffer": {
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
			if (reason === "no eligible client") clients = "20 @7 /dev/other-window\n";
			if (reason === "no clipboard capability") terminal = "193: Ms: [missing]\n";
			if (reason === "no pane") vi.stubEnv("TMUX_PANE", undefined);
			const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
			await expect(copyToClipboard(text)).rejects.toThrow(/tmux cannot forward/);
			expect([...recipients]).toEqual([]);
			expect(stdout).not.toHaveBeenCalled();
			expect(execSyncHidden).not.toHaveBeenCalled();
		},
	);

	it.each(["outside tmux", "over the tmux size cap"])("PAPI-30: keeps the native path %s", async (scenario) => {
		if (scenario === "outside tmux") vi.stubEnv("TMUX", undefined);
		const payload = scenario === "outside tmux" ? text : "λ".repeat(37_501);
		await copyToClipboard(payload);
		expect(execSyncHidden).toHaveBeenCalledWith("termux-clipboard-set", expect.objectContaining({ input: payload }));
		expect([...recipients]).toEqual([]);
	});
});
