import { execFile } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { VERSION } from "../src/config.js";

const execute = promisify(execFile);
const launcher = fileURLToPath(new URL("../../../prime-agent.sh", import.meta.url));
const tsx = fileURLToPath(new URL("../../../node_modules/.bin/tsx", import.meta.url));
const launchModes = ["direct", "absolute symlink", "relative symlink chain"] as const;

function launcherCommand(script: string, bin: string, mode: (typeof launchModes)[number]): string {
	if (mode === "direct") return script;
	const target = mode === "absolute symlink" ? script : "./target";
	if (mode === "relative symlink chain") symlinkSync(script, join(bin, "target"));
	symlinkSync(target, join(bin, "prime-agent"));
	return "prime-agent";
}

describe("source launcher", () => {
	it.each(launchModes)("reports its version through %s", async (mode) => {
		const directory = mkdtempSync(join(tmpdir(), "prime source launcher "));
		try {
			const bin = join(directory, "bin");
			const home = join(directory, "home");
			mkdirSync(bin);
			mkdirSync(home);
			const executable = launcherCommand(launcher, bin, mode);
			const env = {
				HOME: home,
				PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
				PRIME_AGENT_CODING_AGENT_DIR: join(home, "agent"),
				TSX_DISABLE_CACHE: "1",
				NODE_DISABLE_COMPILE_CACHE: "1",
			};
			const { stdout, stderr } = await execute(executable, ["--version"], { cwd: directory, env, timeout: 10000 });
			expect((stdout + stderr).trim()).toBe(VERSION);
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});

	const sourceCases = launchModes.flatMap((mode) =>
		(["absent", "different"] as const).map((override) => ({ mode, override })),
	);
	it.each(sourceCases)(
		"PAPI-79 resolves source through $mode with a $override TSX override",
		async ({ mode, override }) => {
			const directory = mkdtempSync(join(tmpdir(), "prime source launcher "));
			try {
				const checkout = join(directory, "checkout");
				const cwd = join(directory, "external");
				const bin = join(cwd, "bin");
				const script = join(checkout, "prime-agent.sh");
				const cliDir = join(checkout, "packages/coding-agent/src");
				const aiDir = join(checkout, "packages/ai");
				const nodeModules = join(checkout, "node_modules");
				for (const dir of [
					bin,
					cliDir,
					join(aiDir, "src"),
					join(aiDir, "dist"),
					join(nodeModules, ".bin"),
					join(nodeModules, "@earendil-works"),
				]) {
					mkdirSync(dir, { recursive: true });
				}
				copyFileSync(launcher, script);
				symlinkSync(tsx, join(nodeModules, ".bin", "tsx"));
				symlinkSync(aiDir, join(nodeModules, "@earendil-works/pi-ai"), "dir");
				writeFileSync(join(checkout, "package.json"), JSON.stringify({ type: "module" }));
				writeFileSync(
					join(checkout, "tsconfig.json"),
					JSON.stringify({
						compilerOptions: { paths: { "@earendil-works/pi-ai": ["./packages/ai/src/index.ts"] } },
					}),
				);
				writeFileSync(join(aiDir, "package.json"), JSON.stringify({ type: "module", exports: "./dist/index.js" }));
				writeFileSync(join(aiDir, "dist/index.js"), "export const stale = true;");
				writeFileSync(join(aiDir, "src/index.ts"), 'export const configuredMaxTokens = Symbol("source");');
				writeFileSync(
					join(cliDir, "cli.ts"),
					[
						'import { configuredMaxTokens } from "@earendil-works/pi-ai";',
						"console.log(JSON.stringify({ api: typeof configuredMaxTokens, cwd: process.cwd() }));",
					].join("\n"),
				);
				const env: NodeJS.ProcessEnv = {
					HOME: directory,
					PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
					TSX_DISABLE_CACHE: "1",
					NODE_DISABLE_COMPILE_CACHE: "1",
				};
				if (override === "different") {
					env.TSX_TSCONFIG_PATH = join(cwd, "other.json");
					writeFileSync(env.TSX_TSCONFIG_PATH, "{}");
				}
				const { stdout } = await execute(launcherCommand(script, bin, mode), [], { cwd, env, timeout: 10000 });
				expect(JSON.parse(stdout)).toEqual({ api: "symbol", cwd: realpathSync(cwd) });
			} finally {
				rmSync(directory, { recursive: true, force: true });
			}
		},
	);

	it("PAPI-79 keeps --dist independent of TSX and preserves its arguments and cwd", async () => {
		const directory = mkdtempSync(join(tmpdir(), "prime dist launcher "));
		try {
			const checkout = join(directory, "checkout");
			const bundle = join(checkout, "packages/coding-agent/dist/bundle");
			const script = join(checkout, "prime-agent.sh");
			mkdirSync(bundle, { recursive: true });
			copyFileSync(launcher, script);
			writeFileSync(
				join(bundle, "cli.js"),
				"console.log(JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd() }));",
			);
			const args = ["argument with spaces", "--custom"];
			const { stdout } = await execute(script, ["--dist", ...args], {
				cwd: directory,
				env: { HOME: directory, PATH: process.env.PATH, NODE_DISABLE_COMPILE_CACHE: "1" },
				timeout: 10000,
			});
			expect(JSON.parse(stdout)).toEqual({ args, cwd: realpathSync(directory) });
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});
});
