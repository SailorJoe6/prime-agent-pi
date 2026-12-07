import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { homedir, tmpdir } from "os";
import { delimiter, join, resolve } from "path";
import { pathToFileURL } from "url";
import { afterEach, describe, expect, test } from "vitest";
import {
	detectInstallMethod,
	ENV_LEGACY_SESSION_DIR,
	ENV_SESSION_DIR,
	getDaemonLogPath,
	getSelfUpdateCommand,
	getSelfUpdateUnavailableInstruction,
	getSessionsDir,
} from "../src/config.js";

import { listingUrl, taggedRelease } from "./fixtures/pi-release-feed.js";

const execPathDescriptor = Object.getOwnPropertyDescriptor(process, "execPath");
const originalEnv = {
	PATH: process.env.PATH,
	PI_PACKAGE_DIR: process.env.PI_PACKAGE_DIR,
	[ENV_SESSION_DIR]: process.env[ENV_SESSION_DIR],
	[ENV_LEGACY_SESSION_DIR]: process.env[ENV_LEGACY_SESSION_DIR],
};
let tempDir: string | undefined;

function setExecPath(value: string): void {
	Object.defineProperty(process, "execPath", { value, configurable: true });
}

afterEach(() => {
	if (execPathDescriptor) Object.defineProperty(process, "execPath", execPathDescriptor);
	for (const [key, value] of Object.entries(originalEnv)) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
	if (tempDir) {
		chmodSync(tempDir, 0o700);
		rmSync(tempDir, { recursive: true, force: true });
		tempDir = undefined;
	}
});

// Fake package-manager CLI that answers one argv probe (`pnpm root -g`, `yarn global dir`, `bun pm bin -g`).
function writeFakeCli(binDir: string, name: string, probe: string[], output: string): void {
	mkdirSync(binDir, { recursive: true });
	const isWindows = process.platform === "win32";
	const file = join(binDir, isWindows ? `${name}.cmd` : name);
	const script = isWindows
		? `@echo off\r\n${probe.map((arg, index) => `if "%${index + 1}"=="${arg}" `).join("")}echo ${output}\r\n`
		: `#!/bin/sh\nif ${probe
				.map((arg, index) => `[ "$${index + 1}" = "${arg}" ]`)
				.join(" && ")}; then\n\tprintf '%s\\n' '${output.replaceAll("'", "'\\''")}'\n\texit 0\nfi\nexit 1\n`;
	writeFileSync(file, script);
	chmodSync(file, 0o755);
	process.env.PATH = `${binDir}${delimiter}${originalEnv.PATH ?? ""}`;
}

function usePackageDir(packageDir: string, execPath = join(packageDir, "dist", "cli.js")): void {
	mkdirSync(packageDir, { recursive: true });
	process.env.PI_PACKAGE_DIR = packageDir;
	setExecPath(execPath);
}

function createNpmPrefixInstall(template = "pi-prefix-"): { prefix: string; packageDir: string } {
	const prefix = mkdtempSync(join(tmpdir(), template));
	const packageDir = join(prefix, "lib", "node_modules", "@earendil-works", "pi-coding-agent");
	tempDir = prefix;
	usePackageDir(packageDir);
	return { prefix, packageDir };
}

function createHomebrewInstall(): void {
	const prefix = mkdtempSync(join(tmpdir(), "pi-homebrew-"));
	tempDir = prefix;
	usePackageDir(join(prefix, "Cellar", "prime-agent", "0.7.0", "libexec", "lib", "node_modules", "prime-agent"));
}

function createPnpmGlobalInstall(): void {
	const temp = mkdtempSync(join(tmpdir(), "pi-pnpm-"));
	tempDir = temp;
	const root = join(temp, "pnpm", "global", "5", "node_modules");
	const packageDir = join(root, "@mariozechner", "pi-coding-agent");
	writeFakeCli(join(temp, "bin"), "pnpm", ["root", "-g"], root);
	usePackageDir(
		packageDir,
		join(
			root,
			".pnpm",
			"@mariozechner+pi-coding-agent@0.0.0",
			"node_modules",
			"@mariozechner",
			"pi-coding-agent",
			"dist",
			"cli.js",
		),
	);
}

function createYarnGlobalInstall(): void {
	const temp = mkdtempSync(join(tmpdir(), "pi-yarn-"));
	tempDir = temp;
	const globalDir = join(temp, "yarn", "global");
	writeFakeCli(join(temp, "bin"), "yarn", ["global", "dir"], globalDir);
	usePackageDir(
		join(globalDir, "node_modules", "@mariozechner", "pi-coding-agent"),
		join(globalDir, ".yarn", "@mariozechner", "pi-coding-agent", "dist", "cli.js"),
	);
}

function createBunGlobalInstall(): void {
	const temp = mkdtempSync(join(tmpdir(), "pi-bun-"));
	tempDir = temp;
	const prefix = join(temp, ".bun");
	const bunBin = join(prefix, "bin");
	writeFakeCli(bunBin, "bun", ["pm", "bin", "-g"], bunBin);
	usePackageDir(join(prefix, "install", "global", "node_modules", "@earendil-works", "pi-coding-agent"));
}

describe("detectInstallMethod", () => {
	// Misdetecting the install method breaks self-update: it runs the wrong package manager.
	test.each<[string, () => void, string]>([
		[
			"Windows .pnpm install paths",
			() =>
				setExecPath(
					"C:\\Users\\Admin\\Documents\\pnpm-repository\\global\\5\\.pnpm\\@earendil-works+pi-coding-agent@0.67.68\\node_modules\\@earendil-works\\pi-coding-agent\\dist\\cli.js",
				),
			"pnpm",
		],
		[
			"Windows npm package dirs",
			() => {
				const packageDir = "C:\\Users\\Admin\\npm prefix\\node_modules\\@earendil-works\\pi-coding-agent";
				process.env.PI_PACKAGE_DIR = packageDir;
				setExecPath(`${packageDir}\\dist\\cli.js`);
			},
			"npm",
		],
		["npm custom prefixes", () => createNpmPrefixInstall(), "npm"],
		["pnpm global installs", () => createPnpmGlobalInstall(), "pnpm"],
		["yarn global installs", () => createYarnGlobalInstall(), "yarn"],
		["bun global installs", () => createBunGlobalInstall(), "bun"],
		["Homebrew installs", () => createHomebrewInstall(), "homebrew"],
		["unknown wrapper installs", () => setExecPath("/usr/local/bin/node"), "unknown"],
	])("detects %s", (_label, setup, expected) => {
		setup();
		expect(detectInstallMethod()).toBe(expected);
	});

	test.each<[string, () => void]>([
		["Homebrew", () => createHomebrewInstall()],
		["unknown wrappers", () => setExecPath("/usr/local/bin/node")],
	])("refuses to self-update %s installs", (_label, setup) => {
		setup();
		expect(getSelfUpdateCommand("prime-agent")).toBeUndefined();
	});

	test("does not self-update when the npm install path is not writable", () => {
		const { packageDir } = createNpmPrefixInstall();
		chmodSync(packageDir, 0o500);

		expect(getSelfUpdateCommand("@earendil-works/pi-coding-agent")).toBeUndefined();
		expect(getSelfUpdateUnavailableInstruction("@earendil-works/pi-coding-agent")).toContain(
			"the install path is not writable",
		);
	});

	test.each<[string, (prefix: string) => string[] | undefined]>([
		["defaults to the detected prefix", () => undefined],
		["respects a configured npmCommand", (prefix) => ["npm", "--prefix", prefix]],
		["treats an empty npmCommand as unset", () => []],
	])("npm self-update %s", (_label, npmCommand) => {
		const { prefix } = createNpmPrefixInstall();

		expect(getSelfUpdateCommand("@earendil-works/pi-coding-agent", npmCommand(prefix))).toEqual({
			command: "npm",
			args: ["--prefix", prefix, "install", "-g", "@earendil-works/pi-coding-agent"],
			display: `npm --prefix ${prefix} install -g @earendil-works/pi-coding-agent`,
		});
	});

	test("quotes npm self-update display paths", () => {
		const { prefix } = createNpmPrefixInstall("pi prefix ");

		expect(getSelfUpdateCommand("@earendil-works/pi-coding-agent")?.display).toBe(
			`npm --prefix "${prefix}" install -g @earendil-works/pi-coding-agent`,
		);
	});

	const tarballUrl = "https://downloads.example.test/prime-agent/prime-agent-0.73.0.tgz";

	test("installs a tarball spec without uninstalling the same logical package", () => {
		const { prefix } = createNpmPrefixInstall();

		expect(getSelfUpdateCommand("@earendil-works/pi-coding-agent", undefined, tarballUrl)).toEqual({
			command: "npm",
			args: ["--prefix", prefix, "install", "-g", tarballUrl],
			display: `npm --prefix ${prefix} install -g ${tarballUrl}`,
		});
	});

	test("installs a renamed tarball package before uninstalling the old one", () => {
		const { prefix } = createNpmPrefixInstall();

		expect(getSelfUpdateCommand("@earendil-works/pi-coding-agent", undefined, tarballUrl, "prime-agent")).toEqual({
			command: "npm",
			args: ["--prefix", prefix, "install", "-g", tarballUrl],
			display: `npm --prefix ${prefix} install -g ${tarballUrl} && npm --prefix ${prefix} uninstall -g @earendil-works/pi-coding-agent`,
			steps: [
				{
					command: "npm",
					args: ["--prefix", prefix, "install", "-g", tarballUrl],
					display: `npm --prefix ${prefix} install -g ${tarballUrl}`,
				},
				{
					command: "npm",
					args: ["--prefix", prefix, "uninstall", "-g", "@earendil-works/pi-coding-agent"],
					display: `npm --prefix ${prefix} uninstall -g @earendil-works/pi-coding-agent`,
				},
			],
		});
	});

	// A rename must remove the old global package first, with each manager's own remove verb.
	test.each<[string, () => string[], string, string[], string[]]>([
		["npm", () => ["--prefix", createNpmPrefixInstall().prefix], "npm", ["uninstall", "-g"], ["install", "-g"]],
		[
			"pnpm",
			() => {
				createPnpmGlobalInstall();
				return [];
			},
			"pnpm",
			["remove", "-g"],
			["install", "-g"],
		],
		[
			"yarn",
			() => {
				createYarnGlobalInstall();
				return [];
			},
			"yarn",
			["global", "remove"],
			["global", "add"],
		],
		[
			"bun",
			() => {
				createBunGlobalInstall();
				return [];
			},
			"bun",
			["uninstall", "-g"],
			["install", "-g"],
		],
	])("renames a %s global install by removing the old package first", (_label, setup, command, remove, install) => {
		const argPrefix = setup();

		const result = getSelfUpdateCommand("@mariozechner/pi-coding-agent", undefined, "@new-scope/pi");

		expect(result?.command).toBe(command);
		expect(result?.steps?.map((step) => ({ command: step.command, args: step.args }))).toEqual([
			{ command, args: [...argPrefix, ...remove, "@mariozechner/pi-coding-agent"] },
			{ command, args: [...argPrefix, ...install, "@new-scope/pi"] },
		]);
	});
});

describe("session paths", () => {
	test("prefers the app-prefixed session dir env var over the legacy one and expands tilde", () => {
		expect(ENV_SESSION_DIR).toBe("PRIME_AGENT_SESSION_DIR");

		const sessionRoot = join(tmpdir(), `pi-session-root-${Date.now()}`);
		process.env[ENV_SESSION_DIR] = sessionRoot;
		process.env[ENV_LEGACY_SESSION_DIR] = join(tmpdir(), "legacy-root");
		expect(getSessionsDir("/agent")).toBe(sessionRoot);

		delete process.env[ENV_SESSION_DIR];
		expect(getSessionsDir("/agent")).toBe(join(tmpdir(), "legacy-root"));

		process.env[ENV_SESSION_DIR] = "~/prime-agent-sessions";
		expect(getSessionsDir("/agent")).toBe(join(homedir(), "prime-agent-sessions"));
	});
});

describe("getDaemonLogPath", () => {
	test("normalizes POSIX socket path spellings to one log file", () => {
		const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform");
		Object.defineProperty(process, "platform", { value: "linux", configurable: true });
		try {
			expect(getDaemonLogPath("/a//b.sock")).toBe(getDaemonLogPath("/a/b.sock"));
		} finally {
			if (platformDescriptor) Object.defineProperty(process, "platform", platformDescriptor);
		}
	});
});

describe("PAPI-67 runtime release identity", () => {
	test.each([
		{ label: "source", packageVersion: undefined, previewSequence: undefined },
		{ label: "staged stable", packageVersion: "0.10.0+pi.2", previewSequence: undefined },
		{ label: "staged preview", packageVersion: "0.10.0-preview.3+pi.2", previewSequence: 3 },
	])("$label reports and checks the public identity, not npm precedence", ({ packageVersion, previewSequence }) => {
		const root = mkdtempSync(join(tmpdir(), "pi-runtime-version-"));
		try {
			const agentDir = join(root, "agent");
			const packageDir = join(root, "package");
			const requestsPath = join(root, "requests.jsonl");
			const guard = join(root, "feed.cjs");
			const feedPath = join(root, "feed.json");
			mkdirSync(agentDir);
			mkdirSync(packageDir);
			const publicVersion: string =
				packageVersion === undefined
					? JSON.parse(readFileSync(resolve(__dirname, "../package.json"), "utf8")).piRelease.publicVersion
					: "0.10.0.2";
			const current = `${publicVersion}${previewSequence === undefined ? "" : `-preview.${previewSequence}`}`;
			if (packageVersion !== undefined) {
				writeFileSync(
					join(packageDir, "package.json"),
					JSON.stringify({
						version: packageVersion,
						piConfig: { name: "prime-agent", configDir: ".prime/agent" },
						piRelease: { publicVersion: "0.10.0.2", previewSequence },
					}),
				);
			}
			writeFileSync(
				guard,
				`
const { appendFileSync, readFileSync } = require("node:fs");
globalThis.fetch = async (input) => {
  const url = String(input);
  appendFileSync(${JSON.stringify(requestsPath)}, JSON.stringify(url) + "\\n");
  const release = JSON.parse(readFileSync(${JSON.stringify(feedPath)}, "utf8"));
  if (url === ${JSON.stringify(listingUrl)}) return Response.json([release.listing]);
  if (url === release.base + "/pi-release-manifest.json") return Response.json(release.manifest);
  throw new Error("Unexpected payload request: " + url);
};`,
			);
			const run = (args: string[]) => {
				const result = spawnSync(
					process.execPath,
					[
						"--import",
						resolve(__dirname, "../../../node_modules/tsx/dist/loader.mjs"),
						"--import",
						pathToFileURL(guard).href,
						resolve(__dirname, "../src/cli.ts"),
						...args,
					],
					{
						cwd: root,
						env: {
							PATH: process.env.PATH,
							SystemRoot: process.env.SystemRoot,
							HOME: root,
							USERPROFILE: root,
							TMPDIR: root,
							TEMP: root,
							TMP: root,
							TSX_TSCONFIG_PATH: resolve(__dirname, "../../../tsconfig.json"),
							PRIME_AGENT_CODING_AGENT_DIR: agentDir,
							...(packageVersion === undefined ? {} : { PI_PACKAGE_DIR: packageDir }),
						},
						encoding: "utf8",
						timeout: 20_000,
					},
				);
				expect(result.error, result.stderr).toBeUndefined();
				expect(result.status, result.stderr).toBe(0);
				return `${result.stdout}${result.stderr}`.trim();
			};
			expect(run(["--version"])).toBe(current);
			expect(existsSync(requestsPath)).toBe(false);
			const [major, minor, patch, revision = "0"] = publicVersion.split(".");
			const versions =
				packageVersion === undefined
					? ["0.10.0.3", current, `${major}.${minor}.${patch}.${Number(revision) + 1}`]
					: previewSequence === undefined
						? ["0.10.0.1", current, "0.10.0.10"]
						: ["0.10.0.2-preview.2", current, "0.10.0.2-preview.10"];
			const expectedRequests: string[] = [];
			for (const [index, version] of versions.entries()) {
				const release = taggedRelease(version);
				writeFileSync(feedPath, JSON.stringify(release));
				const stdout = run(["update", "--check", ...(previewSequence === undefined ? [] : ["--preview"])]);
				expect(stdout).toContain(`Current: ${current};`);
				expect(stdout).toContain(`latest: ${version}.`);
				expect(stdout).toContain(index === 2 ? "Update available." : "No update available.");
				expectedRequests.push(listingUrl, `${release.base}/pi-release-manifest.json`);
			}
			expect(
				readFileSync(requestsPath, "utf8")
					.trim()
					.split("\n")
					.map((line) => JSON.parse(line)),
			).toEqual(expectedRequests);
			expect(existsSync(join(agentDir, "settings.json"))).toBe(false);
			expect(existsSync(join(agentDir, "sessions"))).toBe(false);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
