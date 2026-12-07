import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { ENV_AGENT_DIR, ENV_SESSION_DIR, SELF_UPDATE_INTERACTIVE_CHILD_ENV, VERSION } from "../src/config.js";

import { fakeFeed, listingUrl, taggedRelease } from "./fixtures/pi-release-feed.js";

const mocks = vi.hoisted(() => ({
	daemonCommands: [] as string[][],
	packageCommands: [] as string[][],
	psCalls: [] as boolean[],
	reapCalls: [] as Array<[boolean, boolean]>,
	shutdownCalls: [] as Array<[boolean, boolean]>,
	mcpCommands: [] as string[][],
	incidentCalls: [] as Array<Record<string, string | undefined>>,
	incidentWindows: [] as Array<{ sinceMs: number; untilMs: number } | undefined>,
}));

vi.mock("../src/cli/daemon-command.js", () => ({
	handleDaemonCommand: async (args: string[]) => {
		mocks.daemonCommands.push(args);
		return true;
	},
}));

vi.mock("../src/package-manager-cli.js", () => ({
	handlePackageCommand: async (args: string[]) => {
		mocks.packageCommands.push(args);
		return true;
	},
	isSelfUpdateSource: (source: string) => source === "self" || source === "pi" || source === "prime-agent",
}));

vi.mock("../src/core/mcp/mcp-command.js", () => ({
	runMcpManagementCommand: async (args: string[]) => {
		mocks.mcpCommands.push(args);
		return { action: args[0], message: "managed", changed: false };
	},
}));

vi.mock("../src/cli/incident.js", async (importOriginal) => ({
	...(await importOriginal<typeof import("../src/cli/incident.js")>()),
	runIncident: async (options: Record<string, string | undefined>, window?: { sinceMs: number; untilMs: number }) => {
		mocks.incidentCalls.push(options);
		mocks.incidentWindows.push(window);
	},
}));

vi.mock("../src/cli/daemon-ps.js", () => ({
	runPs: async (json: boolean) => {
		mocks.psCalls.push(json);
	},
	runReap: async (json: boolean, force: boolean) => {
		mocks.reapCalls.push([json, force]);
	},
	runShutdownAll: async (json: boolean, force: boolean) => {
		mocks.shutdownCalls.push([json, force]);
	},
}));

import { INTERNAL_RUNTIME_COMMAND_MARKER } from "../src/cli/args.js";
import { formatTopLevelHelp } from "../src/cli/command-registry.js";
import { DAEMON_UPDATE_RESTART_COORDINATOR_FLAG } from "../src/cli/daemon-update-restart.js";
import { handlePublicCommand } from "../src/cli/public-command.js";
import { InMemorySettingsStorage, SettingsManager } from "../src/core/settings-manager.js";

describe("public command routing", () => {
	beforeEach(() => {
		vi.spyOn(SettingsManager, "create").mockImplementation(() => SettingsManager.inMemory());
		mocks.daemonCommands.length = 0;
		mocks.packageCommands.length = 0;
		mocks.psCalls.length = 0;
		mocks.reapCalls.length = 0;
		mocks.shutdownCalls.length = 0;
		mocks.mcpCommands.length = 0;
		mocks.incidentCalls.length = 0;
		mocks.incidentWindows.length = 0;
		process.exitCode = undefined;
		vi.spyOn(console, "log").mockImplementation(() => {});
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	afterEach(() => {
		process.exitCode = undefined;
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	});

	it.each<[string[], Record<string, unknown>]>([
		[
			["attach", "worker"],
			{ handled: false, args: ["--resume", "worker"], explicitAgentsView: false, attachAgent: "worker" },
		],
		[
			["attach", "worker", "--verbose", "--provider", "anthropic"],
			{
				handled: false,
				args: ["--resume", "worker", "--verbose", "--provider", "anthropic"],
				explicitAgentsView: false,
				attachAgent: "worker",
			},
		],
		[
			["agents", "--verbose", "--provider", "anthropic"],
			{ handled: false, args: ["--verbose", "--provider", "anthropic"], explicitAgentsView: true },
		],
		[
			["model", "list", "sonnet", "--offline"],
			{
				handled: false,
				args: [INTERNAL_RUNTIME_COMMAND_MARKER, "--list-models", "sonnet", "--offline"],
				explicitAgentsView: false,
			},
		],
		[
			["session", "export", "session.jsonl", "session.html", "--verbose"],
			{
				handled: false,
				args: [INTERNAL_RUNTIME_COMMAND_MARKER, "--export", "session.jsonl", "session.html", "--verbose"],
				explicitAgentsView: false,
			},
		],
		[
			["help", "me", "fix", "this"],
			{ handled: false, args: ["help", "me", "fix", "this"], explicitAgentsView: false },
		],
		[["--help"], { handled: false, args: ["--help"], explicitAgentsView: false }],
		[["-h"], { handled: false, args: ["-h"], explicitAgentsView: false }],
	])("passes %j back to the interactive startup path", async (argv, expected) => {
		await expect(handlePublicCommand(argv)).resolves.toEqual(expected);
	});

	it.each<[string[], string[]]>([
		[
			["list", "--all", "--json"],
			["daemon", "list", "--all", "--json"],
		],
		[
			["sessions", "--all", "--json"],
			["daemon", "sessions", "--all", "--json"],
		],
		[
			["stop", "worker", "--daemon-socket", "/tmp/custom-daemon.sock"],
			["daemon", "kill", "worker", "--daemon-socket", "/tmp/custom-daemon.sock"],
		],
		[
			["rename", "worker", "reviewer", "--daemon-socket", "/tmp/custom-daemon.sock"],
			["daemon", "rename", "worker", "reviewer", "--daemon-socket", "/tmp/custom-daemon.sock"],
		],
		// Help-like message text after the separator stays literal payload.
		[
			["send", "worker", "--", "--help"],
			["daemon", "send", "worker", "--", "--help"],
		],
	])("routes %j through the internal protocol adapter", async (argv, forwarded) => {
		await expect(handlePublicCommand(argv)).resolves.toMatchObject({ handled: true });
		expect(mocks.daemonCommands).toEqual([forwarded]);
	});

	it.each<[string[]]>([
		[["attach", "worker", "extra"]],
		[["attach", "worker", "--resume", "other"]],
		[["attach", "worker", "-r", "other"]],
		[["attach", "worker", "--continue"]],
		[["attach", "worker", "--fork", "session.jsonl"]],
	])("rejects %j instead of starting a session", async (argv) => {
		await expect(handlePublicCommand(argv)).resolves.toMatchObject({ handled: true });
		expect(process.exitCode).toBe(1);
		expect(mocks.daemonCommands).toEqual([]);
	});

	it("routes MCP management without entering agent startup", async () => {
		await expect(
			handlePublicCommand(["mcp", "add", "local", "--", "node", "server file.js", "--stdio"]),
		).resolves.toMatchObject({ handled: true });
		expect(mocks.mcpCommands).toEqual([["add", "local", "--", "node", "server file.js", "--stdio"]]);
	});

	it("runs a management command written after global flags", async () => {
		await expect(handlePublicCommand(["--offline", "model", "list", "sonnet"])).resolves.toMatchObject({
			handled: false,
			args: [INTERNAL_RUNTIME_COMMAND_MARKER, "--list-models", "sonnet", "--offline"],
		});
		await expect(handlePublicCommand(["--offline", "list", "--json"])).resolves.toMatchObject({ handled: true });
		expect(mocks.daemonCommands).toEqual([["daemon", "list", "--json", "--offline"]]);
	});

	it("keeps rotated global flags ahead of a -- separator", async () => {
		await expect(
			handlePublicCommand(["--offline", "mcp", "add", "local", "--", "node", "server file.js", "--stdio"]),
		).resolves.toMatchObject({ handled: true });
		expect(mocks.mcpCommands).toEqual([["add", "local", "--offline", "--", "node", "server file.js", "--stdio"]]);

		await expect(
			handlePublicCommand([
				"--daemon-socket",
				"/tmp/prime.sock",
				"schedule",
				"add",
				"worker",
				"0 9 * * 1-5",
				"--",
				"Check open work",
			]),
		).resolves.toMatchObject({ handled: true });
		expect(mocks.daemonCommands.at(-1)).toEqual([
			"daemon",
			"cron",
			"add",
			"worker",
			"0 9 * * 1-5",
			"--daemon-socket",
			"/tmp/prime.sock",
			"--",
			"Check open work",
		]);
	});

	it("rejects a rotated global flag the command does not accept instead of chatting", async () => {
		await expect(
			handlePublicCommand(["--daemon-socket", "/tmp/prime.sock", "status", "--json"]),
		).resolves.toMatchObject({ handled: true });
		expect(mocks.psCalls).toEqual([]);
		expect(process.exitCode).toBe(1);
		expect(console.error).toHaveBeenCalledWith(expect.stringContaining("Unknown option for status: --daemon-socket"));
	});

	it("forwards a custom daemon socket written before stop", async () => {
		await expect(
			handlePublicCommand(["--daemon-socket", "/tmp/custom-daemon.sock", "stop", "worker"]),
		).resolves.toMatchObject({ handled: true });
		expect(mocks.daemonCommands).toEqual([
			["daemon", "kill", "worker", "--daemon-socket", "/tmp/custom-daemon.sock"],
		]);
	});

	it("keeps a command word after -- as message text", async () => {
		await expect(handlePublicCommand(["--", "status"])).resolves.toEqual({
			handled: false,
			args: ["--", "status"],
			explicitAgentsView: false,
		});
		expect(mocks.psCalls).toEqual([]);
	});

	it("keeps a positional after a prompt-value flag on the message path", async () => {
		for (const flag of ["--system-prompt", "--append-system-prompt"]) {
			const args = [flag, "--offline", "status"];
			await expect(handlePublicCommand(args)).resolves.toEqual({
				handled: false,
				args,
				explicitAgentsView: false,
			});
		}
	});

	it("keeps a version request ahead of command routing instead of rotating it", async () => {
		const args = ["--version", "status"];
		await expect(handlePublicCommand(args)).resolves.toEqual({
			handled: false,
			args,
			explicitAgentsView: false,
		});
		await expect(handlePublicCommand(["-v", "status"])).resolves.toEqual({
			handled: false,
			args: ["-v", "status"],
			explicitAgentsView: false,
		});
		await expect(handlePublicCommand(args)).resolves.toEqual({
			handled: false,
			args,
			explicitAgentsView: false,
		});
	});

	it("keeps an unknown long option's value out of command routing", async () => {
		await expect(handlePublicCommand(["--extension-option", "status"])).resolves.toEqual({
			handled: false,
			args: ["--extension-option", "status"],
			explicitAgentsView: false,
		});
		await expect(handlePublicCommand(["--extension-option", "statuses", "of", "my", "agents"])).resolves.toEqual({
			handled: false,
			args: ["--extension-option", "statuses", "of", "my", "agents"],
			explicitAgentsView: false,
		});
		expect(mocks.psCalls).toEqual([]);
		expect(mocks.daemonCommands).toEqual([]);
	});

	it("still rotates a command written after flags that take no value", async () => {
		await expect(handlePublicCommand(["--verbose", "model", "list"])).resolves.toMatchObject({
			handled: false,
			args: [INTERNAL_RUNTIME_COMMAND_MARKER, "--list-models", "--verbose"],
		});
		await expect(handlePublicCommand(["-x", "model", "list"])).resolves.toMatchObject({
			handled: false,
			args: [INTERNAL_RUNTIME_COMMAND_MARKER, "--list-models", "-x"],
		});
		await expect(handlePublicCommand(["--extension-option=status", "model", "list"])).resolves.toMatchObject({
			handled: false,
			args: [INTERNAL_RUNTIME_COMMAND_MARKER, "--list-models", "--extension-option=status"],
		});
	});

	it("keeps text after -- following a value flag on the message path", async () => {
		await expect(handlePublicCommand(["--cwd", "--", "status"])).resolves.toEqual({
			handled: false,
			args: ["--cwd", "--", "status"],
			explicitAgentsView: false,
		});
		expect(mocks.psCalls).toEqual([]);
	});

	it("keeps a resume @file reference free instead of consuming it as a selector", async () => {
		await expect(handlePublicCommand(["--resume", "@prompt.md", "status"])).resolves.toEqual({
			handled: false,
			args: ["--resume", "@prompt.md", "status"],
			explicitAgentsView: false,
		});
		expect(mocks.psCalls).toEqual([]);
		expect(mocks.daemonCommands).toEqual([]);
	});

	it("keeps the positional of a print run as the message", async () => {
		await expect(handlePublicCommand(["--print", "status"])).resolves.toEqual({
			handled: false,
			args: ["--print", "status"],
			explicitAgentsView: false,
		});
		await expect(handlePublicCommand(["-p", "--offline", "list"])).resolves.toEqual({
			handled: false,
			args: ["-p", "--offline", "list"],
			explicitAgentsView: false,
		});
		expect(mocks.psCalls).toEqual([]);
		expect(mocks.daemonCommands).toEqual([]);
	});

	it("leaves a prompt that only starts like a command alone", async () => {
		await expect(handlePublicCommand(["--offline", "statuses", "of", "my", "agents"])).resolves.toEqual({
			handled: false,
			args: ["--offline", "statuses", "of", "my", "agents"],
			explicitAgentsView: false,
		});
		expect(mocks.psCalls).toEqual([]);
	});

	it("rejects a removed command written after global flags", async () => {
		await expect(handlePublicCommand(["--offline", "install", "pkg"])).resolves.toMatchObject({ handled: true });
		expect(process.exitCode).toBe(1);
		expect(console.error).toHaveBeenCalledWith(expect.stringContaining("Unknown command: install"));
	});

	it("PAPI-52 routes paired archive operands to native update instead of a package target", async () => {
		const args = [
			"update",
			"--archive",
			"path with spaces.tar.gz",
			"--source",
			"https://github.com/SailorJoe6/prime-agent-pi/releases",
		];
		await expect(handlePublicCommand(args)).resolves.toMatchObject({ handled: true });
		expect(mocks.packageCommands).toEqual([args]);
	});

	it("shows sessions usage in command help", async () => {
		await expect(handlePublicCommand(["help", "sessions"])).resolves.toMatchObject({ handled: true });
		expect(console.log).toHaveBeenCalledWith(expect.stringContaining("prime-agent sessions [--all] [--json]"));
	});

	it("separates Prime Agent updates from package updates", async () => {
		await handlePublicCommand(["update", "--force"]);
		await handlePublicCommand(["update", "--preview"]);
		await handlePublicCommand(["update", "--nightly"]);
		await handlePublicCommand(["package", "update"]);
		await handlePublicCommand(["package", "update", "npm:@example/tools"]);

		expect(mocks.packageCommands).toEqual([
			["update", "--self", "--force"],
			["update", "--self", "--preview"],
			["update", "--self", "--nightly"],
			["update", "--extensions"],
			["update", "npm:@example/tools"],
		]);
	});

	it("forwards hidden update restart coordinator invocations", async () => {
		const args = ["update", DAEMON_UPDATE_RESTART_COORDINATOR_FLAG, "--daemon-socket", "custom-daemon.sock"];

		await handlePublicCommand(args);

		expect(mocks.packageCommands).toEqual([args]);
	});

	it("preserves the internal interactive self-update command", async () => {
		const previousValue = process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV];
		const args = ["update", "--self", "--force", "--daemon-socket", "custom-daemon.sock"];
		process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV] = "1";

		try {
			await handlePublicCommand(args);
		} finally {
			if (previousValue === undefined) {
				delete process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV];
			} else {
				process.env[SELF_UPDATE_INTERACTIVE_CHILD_ENV] = previousValue;
			}
		}

		expect(mocks.packageCommands).toEqual([args]);
	});

	it.each<[string[]]>([
		[["update", "self"]],
		[["update", "--self"]],
		[["update", "prime-agent"]],
		[["update", "npm:@example/tools"]],
		[["update", "--extensions"]],
		[["update", "--self", "--extensions"]],
		[["package", "update", "self"]],
		[["package", "uninstall", "npm:@example/tools"]],
		[["package", "list", "ignored-source"]],
		[["daemon", "list"]],
		[["schedule", "cancell", "job-1"]],
	])("rejects the retired form %j without executing it", async (argv) => {
		await expect(handlePublicCommand(argv)).resolves.toMatchObject({ handled: true });

		expect(process.exitCode).toBe(1);
		expect(console.error).toHaveBeenCalled();
		expect(mocks.packageCommands).toEqual([]);
		expect(mocks.daemonCommands).toEqual([]);
	});

	it("uses force only when explicitly requested for full shutdown", async () => {
		await handlePublicCommand(["shutdown", "--json"]);
		await handlePublicCommand(["shutdown", "--force"]);

		expect(mocks.shutdownCalls).toEqual([
			[true, false],
			[false, true],
		]);
	});

	it("routes doctor fixes through the safe cleanup path", async () => {
		await handlePublicCommand(["doctor", "--fix", "--json"]);

		expect(mocks.reapCalls).toEqual([[true, false]]);
	});

	it("resolves command help when options precede the help flag", async () => {
		await handlePublicCommand(["list", "--all", "--help"]);
		await handlePublicCommand(["package", "install", "--local", "--help"]);

		expect(console.log).toHaveBeenCalledTimes(2);
		expect(console.error).not.toHaveBeenCalled();
		expect(mocks.daemonCommands).toEqual([]);
		expect(mocks.packageCommands).toEqual([]);
	});

	it("keeps the help topic when an explicit help flag follows it", async () => {
		await expect(handlePublicCommand(["help", "status", "--help"])).resolves.toMatchObject({ handled: true });
		expect(console.log).toHaveBeenCalledWith(expect.stringContaining("prime-agent status [--json]"));
		await expect(handlePublicCommand(["--offline", "help", "mcp", "add", "-h"])).resolves.toMatchObject({
			handled: true,
		});
		expect(console.log).toHaveBeenCalledWith(expect.stringContaining("prime-agent mcp add <name>"));
		await expect(handlePublicCommand(["help", "--help"])).resolves.toMatchObject({ handled: true });
		expect(console.log).toHaveBeenLastCalledWith(expect.not.stringContaining("prime-agent status [--json]"));
		expect(mocks.daemonCommands).toEqual([]);
	});

	it("treats help written after global flags as a help request", async () => {
		await expect(handlePublicCommand(["--offline", "help"])).resolves.toMatchObject({ handled: true });
		expect(console.log).toHaveBeenCalledWith(expect.stringContaining("prime-agent - AI coding assistant"));
		await expect(handlePublicCommand(["--offline", "help", "status"])).resolves.toMatchObject({ handled: true });
		expect(console.log).toHaveBeenLastCalledWith(expect.stringContaining("prime-agent status [--json]"));
		expect(mocks.daemonCommands).toEqual([]);
		expect(process.exitCode).toBeUndefined();
	});

	it("excludes global flags from the help command path instead of forwarding them", async () => {
		await expect(handlePublicCommand(["--offline", "help", "mcp", "add"])).resolves.toMatchObject({
			handled: true,
		});
		expect(console.log).toHaveBeenCalledWith(expect.stringContaining("prime-agent mcp add <name>"));

		await expect(handlePublicCommand(["help", "--verbose"])).resolves.toMatchObject({ handled: true });
		expect(console.log).toHaveBeenLastCalledWith(expect.stringContaining("prime-agent - AI coding assistant"));
	});

	it("excludes parseArgs-consumed flag values from the help command path", async () => {
		await expect(handlePublicCommand(["help", "--resume", "status"])).resolves.toMatchObject({
			handled: true,
		});
		expect(console.log).toHaveBeenLastCalledWith(expect.stringContaining("prime-agent - AI coding assistant"));
		await expect(handlePublicCommand(["help", "-r", "status"])).resolves.toMatchObject({ handled: true });
		expect(console.log).toHaveBeenLastCalledWith(expect.stringContaining("prime-agent - AI coding assistant"));
		await expect(handlePublicCommand(["help", "--print", "status"])).resolves.toMatchObject({
			handled: true,
		});
		expect(console.log).toHaveBeenLastCalledWith(expect.stringContaining("prime-agent - AI coding assistant"));

		// The print flag must not swallow the help flag itself: an explicit
		// --help still defers to the per-command help block.
		await expect(handlePublicCommand(["help", "--print", "--help"])).resolves.toMatchObject({
			handled: true,
		});
		expect(console.log).toHaveBeenLastCalledWith(expect.not.stringContaining("prime-agent status [--json]"));
	});

	it("keeps a -- after the help command on the message path", async () => {
		await expect(handlePublicCommand(["--offline", "help", "--", "status"])).resolves.toEqual({
			handled: false,
			args: ["help", "--offline", "--", "status"],
			explicitAgentsView: false,
		});
	});

	it("rejects invalid paths below a known help command", async () => {
		await handlePublicCommand(["help", "schedule", "nonsense"]);

		expect(process.exitCode).toBe(1);
		expect(mocks.daemonCommands).toEqual([]);
	});

	it("routes the incident command with parsed window options", async () => {
		await expect(
			handlePublicCommand(["incident", "--since", "20:02", "--until=21:00", "--session", "abc"]),
		).resolves.toEqual({
			handled: true,
			args: [],
			explicitAgentsView: false,
		});
		expect(mocks.incidentCalls).toEqual([{ since: "20:02", until: "21:00", session: "abc" }]);
		expect(process.exitCode).toBeUndefined();
	});

	it("resolves the incident window once and passes it to runIncident", async () => {
		vi.useFakeTimers();
		// Just before UTC midnight: a second resolution later would land on the
		// next day and render a different window for relative HH:MM bounds.
		vi.setSystemTime(new Date("2026-09-16T23:59:59.900Z"));
		try {
			await handlePublicCommand(["incident", "--since", "23:00", "--until", "23:30"]);
			expect(mocks.incidentCalls).toEqual([{ since: "23:00", until: "23:30" }]);
			expect(mocks.incidentWindows).toEqual([
				{ sinceMs: Date.parse("2026-09-16T23:00:00.000Z"), untilMs: Date.parse("2026-09-16T23:30:00.000Z") },
			]);
		} finally {
			vi.useRealTimers();
		}
	});

	it("rejects unknown incident options with usage guidance", async () => {
		await expect(handlePublicCommand(["incident", "--json"])).resolves.toMatchObject({ handled: true });
		expect(process.exitCode).toBe(1);
		expect(console.error).toHaveBeenCalledWith(expect.stringContaining("Unknown option for incident: --json"));
		expect(mocks.incidentCalls).toEqual([]);
	});

	it("rejects an incident window where until precedes since with usage guidance", async () => {
		await expect(
			handlePublicCommand(["incident", "--since", "2026-09-10T20:30", "--until", "2026-09-10T20:00"]),
		).resolves.toMatchObject({ handled: true });
		expect(process.exitCode).toBe(1);
		expect(console.error).toHaveBeenCalledWith(expect.stringContaining("--until must be after --since."));
		expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Run "prime-agent help incident" for usage.'));
		expect(mocks.incidentCalls).toEqual([]);
	});

	it("rejects a bad incident time with usage guidance", async () => {
		await expect(handlePublicCommand(["incident", "--since", "yesterday"])).resolves.toMatchObject({ handled: true });
		expect(process.exitCode).toBe(1);
		expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Invalid time for --since: "yesterday"'));
		expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Run "prime-agent help incident" for usage.'));
		expect(mocks.incidentCalls).toEqual([]);
	});

	it("shows incident in the top-level command list", () => {
		expect(formatTopLevelHelp()).toContain("incident");
	});
});

describe("read-only update check", () => {
	let agentDir: string;
	beforeEach(() => {
		agentDir = mkdtempSync(join(tmpdir(), "pi-update-check-"));
		vi.stubEnv(ENV_AGENT_DIR, agentDir);
		mocks.daemonCommands.length = 0;
		mocks.packageCommands.length = 0;
		process.exitCode = undefined;
		vi.spyOn(console, "log").mockImplementation(() => {});
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	afterEach(() => {
		process.exitCode = undefined;
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
		rmSync(agentDir, { recursive: true, force: true });
	});

	it.each([
		{ saved: undefined, flags: [], selected: "stable", newer: false },
		{ saved: "stable", flags: [], selected: "stable", newer: true },
		{ saved: "nightly", flags: [], selected: "preview", newer: true },
		{ saved: "stable", flags: ["--preview"], selected: "preview", newer: true },
		{ saved: undefined, flags: ["--nightly"], selected: "preview", newer: true },
		{ saved: "nightly", flags: ["--stable"], selected: "stable", newer: false },
	])("PAPI-51 checks $selected (saved $saved; flags $flags) without installing or saving", async (testCase) => {
		const { saved, flags, selected, newer } = testCase;
		vi.stubEnv("PI_OFFLINE", undefined);
		vi.stubEnv("PI_SKIP_VERSION_CHECK", undefined);
		const settingsPath = join(agentDir, "settings.json");
		const original = saved === undefined ? undefined : JSON.stringify({ updateChannel: saved });
		if (original !== undefined) writeFileSync(settingsPath, original);
		const stable = taggedRelease(selected === "stable" && newer ? "999.0.0" : VERSION);
		const preview = taggedRelease("999.1.0-preview.1");
		const feed = fakeFeed(preview, stable);
		vi.stubGlobal("fetch", feed.fetcher);

		await expect(handlePublicCommand(["update", "--check", ...flags])).resolves.toMatchObject({ handled: true });

		const release = selected === "stable" ? stable : preview;
		expect(console.log).toHaveBeenCalledWith(expect.stringContaining(`Current: ${VERSION}`));
		expect(console.log).toHaveBeenCalledWith(
			expect.stringContaining(`channel: ${selected}; latest: ${release.listing.tag_name.slice(4)}`),
		);
		expect(console.log).toHaveBeenCalledWith(
			expect.stringContaining(newer ? "Update available" : "No update available"),
		);
		expect(feed.requests).toEqual([listingUrl, `${release.base}/pi-release-manifest.json`]);
		expect(mocks.packageCommands).toEqual([]);
		expect(mocks.daemonCommands).toEqual([]);
		expect(readdirSync(agentDir)).toEqual(saved === undefined ? [] : ["settings.json"]);
		if (original !== undefined) expect(readFileSync(settingsPath, "utf8")).toBe(original);
		expect(process.exitCode).toBeUndefined();
	});

	it.each(["missing", "invalid", "unreachable"])(
		"PAPI-51 reports %s release metadata as a failed check",
		async (failure) => {
			vi.stubEnv("PI_OFFLINE", undefined);
			vi.stubEnv("PI_SKIP_VERSION_CHECK", undefined);
			const release = taggedRelease(VERSION);
			vi.stubGlobal("fetch", async (input: string) => {
				if (failure === "unreachable") throw new Error("Fixture network failure");
				if (input === listingUrl) return Response.json(failure === "missing" ? [] : [release.listing]);
				return Response.json({ invalid: true });
			});
			await expect(handlePublicCommand(["update", "--check"])).resolves.toMatchObject({ handled: true });
			expect(process.exitCode).toBe(1);
			expect(console.error).toHaveBeenCalledWith(expect.stringContaining("stable"));
			expect(console.log).not.toHaveBeenCalled();
			expect(mocks.packageCommands).toEqual([]);
		},
	);

	it.each(
		[
			["--force"],
			["--rollback"],
			["--archive", "local.tar.gz"],
			["--source", "local"],
			["--preview", "--stable"],
			["--stable", "--nightly"],
			[DAEMON_UPDATE_RESTART_COORDINATOR_FLAG],
		].map((flags) => ({ flags })),
	)("PAPI-51 rejects incompatible check flags $flags before lookup", async ({ flags }) => {
		const fetcher = vi.fn(fakeFeed().fetcher);
		vi.stubGlobal("fetch", fetcher);
		vi.stubEnv("PI_OFFLINE", undefined);
		vi.stubEnv("PI_SKIP_VERSION_CHECK", undefined);
		await expect(handlePublicCommand(["update", "--check", ...flags])).resolves.toMatchObject({ handled: true });
		expect(process.exitCode).toBe(1);
		expect(fetcher).not.toHaveBeenCalled();
		expect(mocks.packageCommands).toEqual([]);
	});

	it("PAPI-51 documents the read-only check in update help", async () => {
		await expect(handlePublicCommand(["update", "--help"])).resolves.toMatchObject({ handled: true });
		expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/--check.*without installing/));
		expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/--archive PATH --source/));
	});
});

describe("PAPI-18 prompt preview over the public CLI", () => {
	function runCli(args: string[], configure?: (projectDir: string, agentDir: string) => void) {
		const root = mkdtempSync(join(tmpdir(), "pa-prompt-"));
		try {
			const tempDir = realpathSync(root);
			const projectDir = join(tempDir, "project");
			const agentDir = join(tempDir, "agent");
			const sessionDir = join(tempDir, "sessions");
			const runtimeDir = join(tempDir, "tmp");
			const projectConfig = join(projectDir, ".prime", "agent");
			const networkMarker = join(tempDir, "network-attempt");
			const extensionMarker = join(tempDir, "extension-executed");
			const packageMarker = join(tempDir, "package-command-executed");
			for (const dir of [agentDir, runtimeDir, join(projectConfig, "extensions")]) {
				mkdirSync(dir, { recursive: true });
			}
			writeFileSync(join(projectDir, "AGENTS.md"), "Invocation project instructions.");
			writeFileSync(
				join(projectConfig, "extensions", "preview-probe.ts"),
				`import { writeFileSync } from "node:fs";
writeFileSync(${JSON.stringify(extensionMarker)}, "loaded");
export default function () {}`,
			);
			const fakeNpm = join(tempDir, "fake-npm.cjs");
			writeFileSync(
				fakeNpm,
				`if (process.argv.slice(2).join(" ") === "root -g") {
  console.log(${JSON.stringify(join(tempDir, "global-node-modules"))});
} else {
  require("node:fs").writeFileSync(${JSON.stringify(packageMarker)}, "invoked");
}`,
			);
			writeFileSync(
				join(agentDir, "settings.json"),
				JSON.stringify({ packages: ["npm:preview-package-fixture"], npmCommand: [process.execPath, fakeNpm] }),
			);
			writeFileSync(
				join(projectConfig, "settings.json"),
				JSON.stringify({
					packages: ["npm:missing-project-preview-package"],
					npmCommand: [process.execPath, fakeNpm],
				}),
			);
			const offlineGuard = join(tempDir, "offline-guard.cjs");
			// Persist attempts even if the CLI catches the error and still exits successfully.
			writeFileSync(
				offlineGuard,
				`const { writeFileSync } = require("node:fs");
const { Socket } = require("node:net");
const childProcess = require("node:child_process");
const { ChildProcess } = childProcess;
const fs = require("node:fs");
const authPath = ${JSON.stringify(join(agentDir, "auth.json"))};
const authMarker = ${JSON.stringify(join(tempDir, "auth-storage-attempt"))};
const helperMarker = ${JSON.stringify(join(tempDir, "credential-helper-attempt"))};
const openSync = fs.openSync;
fs.openSync = function (path, flags, ...args) {
  if (String(path) === authPath && flags !== "r") writeFileSync(authMarker, "initialized");
  return openSync.call(this, path, flags, ...args);
};
const mkdirSync = fs.mkdirSync;
fs.mkdirSync = function (path, ...args) {
  if (String(path) === authPath + ".lock") writeFileSync(authMarker, "locked");
  return mkdirSync.call(this, path, ...args);
};
for (const method of ["execSync", "spawnSync"]) {
  const original = childProcess[method];
  childProcess[method] = function (...args) {
    if (args.some((arg) => String(arg).includes("papi-45-forbidden-serper-helper"))) {
      writeFileSync(helperMarker, "attempted");
      throw new Error("Prompt preview must not evaluate stored Serper commands");
    }
    return original.apply(this, args);
  };
}
require("node:module").syncBuiltinESMExports();
const spawn = ChildProcess.prototype.spawn;
ChildProcess.prototype.spawn = function (options) {
  if (options.args.includes(${JSON.stringify(join(projectDir, "mcp-launch-probe.cjs"))})) {
    writeFileSync(${JSON.stringify(join(projectDir, "mcp-server-launched"))}, "attempted");
    throw new Error("Prompt preview must not spawn a local MCP server");
  }
  return spawn.call(this, options);
};
function unexpectedConnection() {
  const error = new Error("Prompt preview must not connect to a provider or daemon");
  writeFileSync(${JSON.stringify(networkMarker)}, error.stack);
  throw error;
}
globalThis.fetch = unexpectedConnection;
Socket.prototype.connect = unexpectedConnection;`,
			);
			configure?.(projectDir, agentDir);
			const result = spawnSync(
				process.execPath,
				[
					"--import",
					resolve(__dirname, "../../../node_modules/tsx/dist/loader.mjs"),
					// Let the TypeScript loader initialize its own IPC before probing CLI connections.
					"--import",
					pathToFileURL(offlineGuard).href,
					resolve(__dirname, "../src/cli.ts"),
					...args,
				],
				{
					cwd: projectDir,
					// Do not pass through provider credentials or internal daemon state.
					env: {
						PATH: process.env.PATH,
						SystemRoot: process.env.SystemRoot,
						HOME: tempDir,
						USERPROFILE: tempDir,
						TMPDIR: runtimeDir,
						TEMP: runtimeDir,
						TMP: runtimeDir,
						TSX_TSCONFIG_PATH: resolve(__dirname, "../../../tsconfig.json"),
						[ENV_AGENT_DIR]: agentDir,
						[ENV_SESSION_DIR]: sessionDir,
					},
					encoding: "utf8",
					stdio: ["ignore", "pipe", "pipe"],
					timeout: 20_000,
					killSignal: "SIGKILL",
				},
			);
			expect(existsSync(networkMarker) ? readFileSync(networkMarker, "utf8") : "").toBe("");
			expect(result.error, result.stderr).toBeUndefined();
			expect(result.signal).toBeNull();
			expect(existsSync(extensionMarker), "live extension module executed").toBe(false);
			expect(existsSync(packageMarker), "package manager executed").toBe(false);
			expect(existsSync(sessionDir), "session storage created").toBe(false);
			return {
				...result,
				projectDir,
				mcpLaunched: existsSync(join(projectDir, "mcp-server-launched")),
				authTouched: existsSync(join(tempDir, "auth-storage-attempt")),
				authCreated: existsSync(join(agentDir, "auth.json")),
				helperEvaluated: existsSync(join(tempDir, "credential-helper-attempt")),
			};
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	}

	it.each([
		{ websearch: undefined, storedHelper: false, included: false },
		{ websearch: undefined, storedHelper: true, included: false },
		{ websearch: true, storedHelper: true, included: true },
		{ websearch: false, storedHelper: true, included: false },
	])(
		"PAPI-45 previews websearch=$websearch with stored helper=$storedHelper without touching credentials",
		({ websearch, storedHelper, included }) => {
			const result = runCli(["prompt", "--json"], (cwd, agentDir) => {
				writeFileSync(
					join(cwd, ".prime", "agent", "settings.json"),
					JSON.stringify({ bundledSkills: { websearch } }),
				);
				if (storedHelper) {
					writeFileSync(
						join(agentDir, "auth.json"),
						JSON.stringify({ serper: { type: "api_key", key: "!papi-45-forbidden-serper-helper" } }),
					);
				}
			});
			expect(result.status, result.stderr).toBe(0);
			const preview = JSON.parse(result.stdout);
			expect(preview.instructions.includes("<name>websearch</name>")).toBe(included);
			expect(result.helperEvaluated, "stored Serper helper evaluated").toBe(false);
			expect(result.authTouched, "auth storage initialized or locked").toBe(false);
			expect(result.authCreated, "auth storage created").toBe(storedHelper);
		},
	);

	function configureModelPrompts(cwd: string, agentDir: string) {
		writeFileSync(
			join(agentDir, "models.json"),
			JSON.stringify({
				providers: {
					preview: {
						api: "openai-completions",
						baseUrl: "https://preview.invalid/v1",
						apiKey: "not-a-real-key",
						models: [{ id: "family/model-a" }, { id: "family/model-b" }],
					},
				},
			}),
		);
		writeFileSync(
			join(agentDir, "model-prompts.toml"),
			'[[rule]]\nmatch = ["preview/family/model-a"]\nfiles = ["model-a.md"]\n',
		);
		writeFileSync(join(agentDir, "model-a.md"), "PAPI-19 model-specific addition.");
		writeFileSync(join(cwd, ".prime", "agent", "APPEND_SYSTEM.md"), "PAPI-19 appended instructions.");
	}

	it.each([
		{ selector: "preview/model-a:high", saved: false },
		{ selector: "preview/family/model-a", saved: true },
		{ selector: "model-a", saved: false },
	])(
		"PAPI-19 resolves $selector locally before selecting default prompt additions (saved $saved)",
		({ selector, saved }) => {
			const result = runCli(["prompt", "--json", ...(saved ? [] : ["--model", selector])], (cwd, agentDir) => {
				configureModelPrompts(cwd, agentDir);
				if (saved) {
					writeFileSync(
						join(cwd, ".prime", "agent", "settings.json"),
						JSON.stringify({ defaultProvider: "preview", defaultModel: "family/model-a" }),
					);
				}
			});
			expect(result.status, result.stderr).toBe(0);
			const preview = JSON.parse(result.stdout);
			expect(Object.keys(preview).sort()).toEqual(["cwd", "dynamic", "instructions", "model", "static"]);
			expect(preview.model).toBe(selector);
			expect(preview.instructions).toContain("Python REPL");
			expect(preview.instructions).toContain("PAPI-19 model-specific addition.");
			expect(preview.static).toContain("PAPI-19 model-specific addition.");
			expect(preview.instructions.indexOf("PAPI-19 model-specific addition.")).toBeLessThan(
				preview.instructions.indexOf("PAPI-19 appended instructions."),
			);
		},
	);

	it("PAPI-19 preserves the saved model ID instead of resolving it as a CLI suffix alias", () => {
		const result = runCli(["prompt", "--json"], (cwd, agentDir) => {
			configureModelPrompts(cwd, agentDir);
			writeFileSync(
				join(cwd, ".prime", "agent", "settings.json"),
				JSON.stringify({ defaultProvider: "preview", defaultModel: "model-a" }),
			);
			writeFileSync(join(agentDir, "saved-model.md"), "PAPI-19 saved model identity.");
			writeFileSync(
				join(agentDir, "model-prompts.toml"),
				readFileSync(join(agentDir, "model-prompts.toml"), "utf8") +
					'[[rule]]\nmatch = ["preview/model-a"]\nfiles = ["saved-model.md"]\n',
			);
		});
		expect(result.status, result.stderr).toBe(0);
		const preview = JSON.parse(result.stdout);
		expect(preview.model).toBe("preview/model-a");
		expect(preview.instructions).toContain("PAPI-19 saved model identity.");
		expect(preview.instructions).not.toContain("PAPI-19 model-specific addition.");
	});

	it.each(["default", "custom", "custom-invalid-map", "different-model", "no-model"])(
		"PAPI-19 preserves %s prompt selection and append behavior in text output",
		(kind) => {
			const args =
				kind === "no-model" ? [] : ["--model", kind === "different-model" ? "preview/model-b" : "preview/model-a"];
			const result = runCli(["prompt", ...args], (cwd, agentDir) => {
				configureModelPrompts(cwd, agentDir);
				if (kind.startsWith("custom")) {
					writeFileSync(join(cwd, ".prime", "agent", "SYSTEM.md"), "PAPI-19 custom replacement.");
					if (kind === "custom-invalid-map") writeFileSync(join(agentDir, "model-prompts.toml"), "[[rule");
				}
			});
			expect(result.status, result.stderr).toBe(0);
			expect(result.stdout).toContain("PAPI-19 appended instructions.");
			if (kind === "default") expect(result.stdout).toContain("PAPI-19 model-specific addition.");
			else expect(result.stdout).not.toContain("PAPI-19 model-specific addition.");
			if (kind.startsWith("custom")) {
				expect(result.stdout).toContain("PAPI-19 custom replacement.");
				expect(result.stderr).not.toContain("Model prompt additions disabled");
			}
		},
	);

	it.each(["malformed-map", "missing-file"])(
		"PAPI-19 reports %s only on stderr while keeping JSON preview usable",
		(kind) => {
			const result = runCli(["prompt", "--json", "--model", "preview/model-a"], (cwd, agentDir) => {
				configureModelPrompts(cwd, agentDir);
				if (kind === "malformed-map") writeFileSync(join(agentDir, "model-prompts.toml"), "[[rule");
				else rmSync(join(agentDir, "model-a.md"));
			});
			expect(result.status, result.stderr).toBe(0);
			const preview = JSON.parse(result.stdout);
			expect(preview.model).toBe("preview/model-a");
			expect(preview.instructions).toContain("PAPI-19 appended instructions.");
			expect(result.stdout).not.toContain("Model prompt additions disabled");
			expect(result.stdout).not.toContain("PAPI-19 model-specific addition.");
			expect(result.stderr).toContain("Model prompt additions disabled");
		},
	);

	it("previews the invocation directory and Python defaults in JSON without a model", () => {
		const result = runCli(["prompt", "--json"]);
		expect(result.status, result.stderr).toBe(0);
		const preview = JSON.parse(result.stdout);
		expect(preview).toEqual({
			cwd: result.projectDir,
			model: null,
			instructions: expect.stringContaining("Invocation project instructions."),
			static: expect.stringContaining("Python REPL"),
			dynamic: expect.stringContaining(result.projectDir.replace(/\\/g, "/")),
		});
		expect(preview.instructions).toContain("Python REPL");
		expect(preview.instructions).toContain("<name>compact</name>");
		expect(preview.instructions).toMatch(/^Installed Python skill modules \(pre-imported\): [^\n]*`compact`/m);
	});

	it("uses the selected directory's instructions, skills, and model override in JSON", () => {
		const result = runCli(
			["prompt", "--cwd", "../selected", "--model", "preview/override-model", "--json"],
			(cwd) => {
				const selected = resolve(cwd, "../selected");
				const config = join(selected, ".prime", "agent");
				const skills = join(config, "skills");
				mkdirSync(skills, { recursive: true });
				writeFileSync(join(selected, "AGENTS.md"), "Selected project instructions.");
				writeFileSync(join(config, "SYSTEM.md"), "Selected custom system instructions.");
				writeFileSync(join(config, "APPEND_SYSTEM.md"), "Selected appended instructions.");
				writeFileSync(join(config, "settings.json"), JSON.stringify({ defaultModel: "configured-model" }));
				writeFileSync(
					join(skills, "preview-skill.md"),
					"---\nname: preview-skill\ndescription: Visible preview skill.\n---\n",
				);
				writeFileSync(
					join(skills, "hidden-preview-skill.md"),
					"---\nname: hidden-preview-skill\ndescription: Hidden preview skill.\ndisable-model-invocation: true\n---\n",
				);
			},
		);
		expect(result.status, result.stderr).toBe(0);
		const preview = JSON.parse(result.stdout);
		expect(preview).toMatchObject({
			cwd: resolve(result.projectDir, "../selected"),
			model: "preview/override-model",
		});
		for (const text of [
			"Selected project instructions.",
			"Selected custom system instructions.",
			"Selected appended instructions.",
			"Visible preview skill.",
		]) {
			expect(preview.instructions).toContain(text);
		}
		expect(preview.instructions).not.toContain("Invocation project instructions.");
		expect(preview.instructions).not.toContain("Hidden preview skill.");
	});

	it("reports the configured model without requiring a provider", () => {
		const result = runCli(["prompt", "--json"], (cwd) => {
			writeFileSync(
				join(cwd, ".prime", "agent", "settings.json"),
				JSON.stringify({ defaultProvider: "fixture-provider", defaultModel: "local-default-model" }),
			);
		});
		expect(result.status, result.stderr).toBe(0);
		expect(JSON.parse(result.stdout)).toMatchObject({ model: "fixture-provider/local-default-model" });
	});

	it("includes Python guidance only for valid enabled local MCP servers without launching them", () => {
		const result = runCli(["prompt", "--json"], (cwd, agentDir) => {
			const probe = join(cwd, "mcp-launch-probe.cjs");
			const marker = join(cwd, "mcp-server-launched");
			writeFileSync(probe, `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "launched");`);
			const stdio = { type: "stdio", command: process.execPath, args: [probe] };
			const settingsPath = join(agentDir, "settings.json");
			const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
			writeFileSync(
				settingsPath,
				JSON.stringify({
					...settings,
					mcpServers: {
						"preview-local": { ...stdio, enabled: true },
						"preview-disabled": { ...stdio, enabled: false },
						"preview-invalid": { ...stdio, command: " " },
					},
				}),
			);
		});
		expect(result.status, result.stderr).toBe(0);
		const preview = JSON.parse(result.stdout);
		for (const prompt of [preview.instructions, preview.dynamic]) {
			expect(prompt).toContain('mcp.list_tools("preview-local")');
			expect(prompt).toContain('mcp.call_tool("preview-local",');
			expect(prompt).not.toContain("preview-disabled");
			expect(prompt).not.toContain("preview-invalid");
		}
		expect(result.mcpLaunched, "local MCP command executed").toBe(false);
	});

	it("omits the compact skill listing and Python module guidance when agent compaction is disabled", () => {
		const result = runCli(["prompt", "--json"], (cwd) => {
			writeFileSync(
				join(cwd, ".prime", "agent", "settings.json"),
				JSON.stringify({ compaction: { agentCallable: false } }),
			);
		});
		expect(result.status, result.stderr).toBe(0);
		const preview = JSON.parse(result.stdout);
		expect(preview.instructions).toContain("Python REPL");
		expect(preview.instructions).toContain("Installed Python skill modules (pre-imported):");
		expect(preview.instructions).not.toContain("<name>compact</name>");
		expect(preview.instructions).not.toContain("`compact`");
	});

	it.each([
		{ args: [], model: null },
		{ args: ["--model", "FiXtUrE/family/Exact-Model:high"], model: "FiXtUrE/family/Exact-Model:high" },
	])("reports $model with an incomplete saved model selector", ({ args, model }) => {
		const result = runCli(["prompt", "--json", ...args], (cwd) => {
			writeFileSync(
				join(cwd, ".prime", "agent", "settings.json"),
				JSON.stringify({ defaultModel: "unqualified-saved-model" }),
			);
		});
		expect(result.status, result.stderr).toBe(0);
		expect(JSON.parse(result.stdout)).toMatchObject({ model });
	});

	it("prints static and dynamic sections with fixture instructions in text mode", () => {
		const result = runCli(["prompt"]);
		expect(result.status, result.stderr).toBe(0);
		for (const heading of [/^#+ Instructions$/m, /^#+ Static$/m, /^#+ Dynamic$/m]) {
			expect(result.stdout).toMatch(heading);
		}
		expect(result.stdout).toContain("Invocation project instructions.");
		expect(result.stdout).toContain("Python REPL");
		expect(result.stdout).toContain(result.projectDir.replace(/\\/g, "/"));
	});

	it.each([
		["prompt", "--help"],
		["help", "prompt"],
	])("advertises the prompt options via %j %j", (...args) => {
		const result = runCli(args);
		expect(result.status, result.stderr).toBe(0);
		for (const text of ["prime-agent prompt", "--cwd", "--model", "--json"]) {
			expect(result.stdout).toContain(text);
		}
	});

	it.each([
		{ args: ["--unknown"], diagnostic: "--unknown" },
		{ args: ["--model"], diagnostic: "--model" },
		{ args: ["--cwd"], diagnostic: "--cwd" },
		{ args: ["--cwd", "missing-preview-directory"], diagnostic: "missing-preview-directory" },
		{ args: ["--cwd", "AGENTS.md"], diagnostic: "AGENTS.md" },
	])("reports invalid prompt arguments $args on stderr", ({ args, diagnostic }) => {
		const result = runCli(["prompt", "--json", ...args]);
		expect(result.status).not.toBe(0);
		expect(result.stdout).toBe("");
		expect(result.stderr).toContain(diagnostic);
	});
});

describe("PAPI-50 telemetry CLI", () => {
	const initial = { theme: "fixture", telemetry: { localMirror: true } };
	let root: string;
	let agentDir: string;
	let sessionDir: string;
	let settings: string;
	let projectSettings: string;

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "prime-telemetry-cli-"));
		agentDir = join(root, "agent");
		sessionDir = join(root, "sessions");
		settings = join(agentDir, "settings.json");
		projectSettings = join(root, ".prime", "agent", "settings.json");
		mkdirSync(agentDir);
		mkdirSync(join(root, ".prime", "agent"), { recursive: true });
		writeFileSync(settings, JSON.stringify(initial));
	});

	afterEach(() => {
		rmSync(root, { recursive: true, force: true });
	});

	describe("dispatcher", () => {
		let originalExitCode: typeof process.exitCode;
		let fetchGuard: MockInstance<typeof fetch>;
		let connectGuard: MockInstance<Socket["connect"]>;

		beforeEach(() => {
			originalExitCode = process.exitCode;
			vi.spyOn(process, "cwd").mockReturnValue(root);
			vi.stubEnv(ENV_AGENT_DIR, agentDir);
			vi.stubEnv(ENV_SESSION_DIR, sessionDir);
			vi.stubEnv("PI_OFFLINE", undefined);
			vi.stubEnv("DO_NOT_TRACK", undefined);
			vi.stubEnv("PRIME_AGENT_TELEMETRY", undefined);
			vi.spyOn(console, "log").mockImplementation(() => {});
			vi.spyOn(console, "error").mockImplementation(() => {});
			function unexpectedConnection(): never {
				throw new Error("Telemetry settings command attempted a connection");
			}
			fetchGuard = vi.spyOn(globalThis, "fetch").mockImplementation(unexpectedConnection);
			connectGuard = vi.spyOn(Socket.prototype, "connect").mockImplementation(unexpectedConnection);
		});

		afterEach(() => {
			try {
				expect(fetchGuard).not.toHaveBeenCalled();
				expect(connectGuard).not.toHaveBeenCalled();
				expect(existsSync(sessionDir)).toBe(false);
				expect(readdirSync(agentDir)).toEqual(["settings.json"]);
			} finally {
				vi.restoreAllMocks();
				vi.unstubAllEnvs();
				process.exitCode = originalExitCode;
			}
		});

		async function run(...args: string[]) {
			vi.mocked(console.log).mockClear();
			vi.mocked(console.error).mockClear();
			process.exitCode = undefined;
			expect((await handlePublicCommand(["telemetry", ...args])).handled).toBe(true);
			return {
				exitCode: process.exitCode ?? 0,
				stdout: vi.mocked(console.log).mock.calls.flat().join("\n"),
				stderr: vi.mocked(console.error).mock.calls.flat().join("\n"),
			};
		}

		async function status(pattern: RegExp, ...args: string[]) {
			const result = await run(...args);
			expect(result.exitCode, result.stderr).toBe(0);
			expect(result.stdout).toMatch(pattern);
		}

		it("reports effective precedence without writing settings", async () => {
			await status(/enabled.*settings/i);
			const projectText = JSON.stringify({ telemetry: { enabled: false } });
			writeFileSync(projectSettings, projectText);
			vi.stubEnv("PRIME_AGENT_TELEMETRY", "invalid");
			await status(/disabled.*settings/i, "status");
			vi.stubEnv("PRIME_AGENT_TELEMETRY", "yes");
			await status(/enabled.*PRIME_AGENT_TELEMETRY/, "status");
			expect(readFileSync(settings, "utf8")).toBe(JSON.stringify(initial));
			expect(readFileSync(projectSettings, "utf8")).toBe(projectText);
		});

		it("persists only the global switch and keeps opt-outs effective", async () => {
			const projectText = JSON.stringify({ telemetry: { enabled: false } });
			writeFileSync(projectSettings, projectText);
			await status(/disabled.*settings/i, "off");
			expect(JSON.parse(readFileSync(settings, "utf8"))).toEqual({
				...initial,
				telemetry: { ...initial.telemetry, enabled: false },
			});
			expect(readFileSync(projectSettings, "utf8")).toBe(projectText);
			rmSync(projectSettings);
			await status(/disabled.*settings/i, "status"); // Fresh dispatch reloads global settings.
			writeFileSync(projectSettings, projectText);
			await status(/disabled.*settings/i, "on");
			expect(readFileSync(projectSettings, "utf8")).toBe(projectText);
			vi.stubEnv("DO_NOT_TRACK", "1");
			vi.stubEnv("PRIME_AGENT_TELEMETRY", "1");
			await status(/disabled.*DO_NOT_TRACK/, "on");
			expect(JSON.parse(readFileSync(settings, "utf8"))).toEqual({
				...initial,
				telemetry: { ...initial.telemetry, enabled: true },
			});
		});

		it("shows help and rejects invalid arguments and settings without saving", async () => {
			await status(/telemetry \[status\|on\|off\]/, "--help");
			const invalid = await run("off", "extra");
			expect(invalid.exitCode).toBe(1);
			expect(invalid.stderr).toMatch(/Usage:.*telemetry/i);
			expect(readFileSync(settings, "utf8")).toBe(JSON.stringify(initial));
			writeFileSync(settings, "{");
			const failed = await run("off");
			expect(failed.exitCode).toBe(1);
			expect(failed.stderr).toMatch(/settings/i);
			expect(failed.stdout).not.toMatch(/saved/i);
			expect(readFileSync(settings, "utf8")).toBe("{");
		});

		it("reports a write failure without claiming to save", async () => {
			const storage = new InMemorySettingsStorage();
			const manager = SettingsManager.fromStorage(storage);
			vi.spyOn(storage, "withLock").mockImplementation(() => {
				throw new Error("fixture write failure");
			});
			vi.spyOn(SettingsManager, "create").mockReturnValue(manager);
			const failed = await run("off");
			expect(failed.exitCode).toBe(1);
			expect(failed.stderr).toMatch(/fixture write failure/);
			expect(failed.stdout).not.toMatch(/saved/i);
		});
	});

	it("routes --offline telemetry through the public CLI without connecting", () => {
		const guard = join(root, "no-network.cjs");
		const attemptedNetwork = join(root, "network-attempted");
		writeFileSync(
			guard,
			`
const { writeFileSync } = require("node:fs");
function unexpectedConnection() {
  writeFileSync(${JSON.stringify(attemptedNetwork)}, "attempted");
  throw new Error("Telemetry settings command attempted a connection");
}
globalThis.fetch = unexpectedConnection;
require("node:net").Socket.prototype.connect = unexpectedConnection;`,
		);
		const result = spawnSync(
			process.execPath,
			[
				"--import",
				resolve(__dirname, "../../../node_modules/tsx/dist/loader.mjs"),
				"--import",
				pathToFileURL(guard).href,
				resolve(__dirname, "../src/cli.ts"),
				"--offline",
				"telemetry",
			],
			{
				cwd: root,
				env: {
					PATH: process.env.PATH,
					SystemRoot: process.env.SystemRoot,
					HOME: root,
					USERPROFILE: root,
					TMPDIR: root,
					TMP: root,
					TEMP: root,
					TSX_TSCONFIG_PATH: resolve(__dirname, "../../../tsconfig.json"),
					[ENV_AGENT_DIR]: agentDir,
					[ENV_SESSION_DIR]: sessionDir,
					DO_NOT_TRACK: "1",
					PRIME_AGENT_TELEMETRY: "1",
				},
				encoding: "utf8",
				timeout: 10_000,
			},
		);
		expect(result.error, result.stderr).toBeUndefined();
		expect(existsSync(attemptedNetwork)).toBe(false);
		expect(existsSync(sessionDir)).toBe(false);
		expect(result.status, result.stderr).toBe(0);
		expect(result.stdout).toMatch(/disabled.*PI_OFFLINE/);
		expect(readFileSync(settings, "utf8")).toBe(JSON.stringify(initial));
		expect(readdirSync(agentDir)).toEqual(["settings.json"]);
	});
});
