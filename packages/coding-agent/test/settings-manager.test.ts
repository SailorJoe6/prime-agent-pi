import { randomUUID } from "node:crypto";
import type { SettingsManager as PublicSettingsManager } from "@earendil-works/pi-coding-agent";
import {
	existsSync,
	lstatSync,
	mkdirSync,
	readFileSync,
	readlinkSync,
	rmSync,
	statSync,
	symlinkSync,
	writeFileSync,
} from "fs";
import { homedir, tmpdir } from "os";
import { dirname, join, relative } from "path";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it } from "vitest";
import { FileSettingsStorage, InMemorySettingsStorage, SettingsManager } from "../src/core/settings-manager.js";

describe("SettingsManager", () => {
	const testDir = join(tmpdir(), `prime-settings-${randomUUID()}`);
	const agentDir = join(testDir, "agent");
	const projectDir = join(testDir, "project");
	const globalPath = join(agentDir, "settings.json");
	const projectPath = join(projectDir, ".prime", "agent", "settings.json");

	beforeEach(() => {
		if (existsSync(testDir)) rmSync(testDir, { recursive: true });
		mkdirSync(agentDir, { recursive: true });
		mkdirSync(join(projectDir, ".prime", "agent"), { recursive: true });
	});

	afterEach(() => {
		if (existsSync(testDir)) rmSync(testDir, { recursive: true });
	});

	const writeSettings = (path: string, value: unknown): void => writeFileSync(path, JSON.stringify(value));
	const readSettings = (path: string): Record<string, unknown> =>
		JSON.parse(readFileSync(path, "utf-8")) as Record<string, unknown>;

	it("PAPI-61 preserves the v0.9.8 TypeScript API and round-trips the global nightly preference", async () => {
		writeSettings(projectPath, { updateChannel: "nightly" });
		expect(SettingsManager.create(projectDir, agentDir).getUpdateChannel()).toBeUndefined();
		writeSettings(globalPath, { updateChannel: "preview", theme: "dark" });
		const manager: PublicSettingsManager = SettingsManager.create(projectDir, agentDir);
		expectTypeOf(manager.getUpdateChannel).toEqualTypeOf<() => "stable" | "nightly" | undefined>();
		expectTypeOf(manager.setUpdateChannel).toEqualTypeOf<(channel: "stable" | "nightly") => void>();
		expect(manager.getUpdateChannel()).toBeUndefined();

		manager.setUpdateChannel("nightly");
		await manager.flush();
		const reloaded = SettingsManager.create(projectDir, agentDir);
		expect(reloaded.getUpdateChannel()).toBe("nightly");
		expect(readSettings(globalPath)).toEqual({ updateChannel: "nightly", theme: "dark" });

		reloaded.setUpdateChannel("stable");
		await reloaded.flush();
		expect(SettingsManager.create(projectDir, agentDir).getUpdateChannel()).toBe("stable");
		expect(readSettings(projectPath)).toEqual({ updateChannel: "nightly" });
	});

	describe("on-disk settings file", () => {
		it("preserves keys it does not own, including ones written after load", async () => {
			writeSettings(globalPath, { theme: "dark", defaultModel: "claude-sonnet" });
			const manager = SettingsManager.create(projectDir, agentDir);

			// A second writer (another process, or the user's editor) adds keys after load.
			writeSettings(globalPath, {
				...readSettings(globalPath),
				enabledModels: ["claude-opus-4-5", "gpt-5.2-codex"],
				shellPath: "/bin/zsh",
				extensions: ["/path/to/extension.ts"],
				defaultThinkingLevel: "low",
			});

			manager.setDefaultThinkingLevel("high");
			manager.setTheme("light");
			await manager.flush();

			expect(readSettings(globalPath)).toEqual({
				theme: "light",
				defaultModel: "claude-sonnet",
				enabledModels: ["claude-opus-4-5", "gpt-5.2-codex"],
				shellPath: "/bin/zsh",
				extensions: ["/path/to/extension.ts"],
				// In-memory changes win for keys the manager owns.
				defaultThinkingLevel: "high",
			});
		});

		it("reloads rewritten settings from disk", async () => {
			writeSettings(globalPath, { theme: "dark", extensions: ["/before.ts"] });
			const manager = SettingsManager.create(projectDir, agentDir);

			writeSettings(globalPath, { theme: "light", extensions: ["/after.ts"], defaultModel: "claude-sonnet" });
			await manager.reload();

			expect(manager.getTheme()).toBe("light");
			expect(manager.getExtensionPaths()).toEqual(["/after.ts"]);
			expect(manager.getDefaultModel()).toBe("claude-sonnet");
		});

		// An unparsable file must never be clobbered: the user's settings would be lost.
		it.each<[string, string, (manager: SettingsManager) => void, string]>([
			["global", globalPath, (manager) => manager.setRlmMaxDepth(3), "Global settings not saved"],
			[
				"project",
				projectPath,
				(manager) => manager.setProjectPackages(["npm:test-pkg"]),
				"Project settings not saved",
			],
		])("keeps invalid %s settings on disk and reports the failed save", async (scope, path, mutate, message) => {
			const invalid = `{ invalid ${scope} json`;
			writeFileSync(path, invalid);

			const manager = SettingsManager.create(projectDir, agentDir);
			expect(manager.drainErrors().map((entry) => entry.scope)).toEqual([scope]);
			expect(manager.drainErrors()).toEqual([]);

			mutate(manager);
			await manager.flush();

			const errors = manager.drainErrors();
			expect(errors).toHaveLength(1);
			expect(errors[0]?.scope).toBe(scope);
			expect(errors[0]?.error.message).toContain(message);
			expect(readFileSync(path, "utf-8")).toBe(invalid);
		});

		it("keeps the previously loaded values when a reload finds invalid JSON", async () => {
			writeSettings(globalPath, { theme: "dark" });
			const manager = SettingsManager.create(projectDir, agentDir);

			writeFileSync(globalPath, "{ invalid json");
			await manager.reload();

			expect(manager.getTheme()).toBe("dark");
		});

		it("drains errors per scope", () => {
			writeFileSync(globalPath, "{ invalid global json");
			writeFileSync(projectPath, "{ invalid project json");
			const manager = SettingsManager.create(projectDir, agentDir);

			expect(manager.drainErrors("global").map((entry) => entry.scope)).toEqual(["global"]);
			expect(manager.drainErrors().map((entry) => entry.scope)).toEqual(["project"]);
		});

		it("creates the project settings directory only when project settings are written", async () => {
			writeSettings(globalPath, { theme: "dark" });
			rmSync(join(projectDir, ".prime", "agent"), { recursive: true });

			const manager = SettingsManager.create(projectDir, agentDir);
			expect(existsSync(join(projectDir, ".prime", "agent"))).toBe(false);
			expect(manager.getTheme()).toBe("dark");

			manager.setProjectPackages([{ source: "npm:test-pkg" }]);
			await manager.flush();

			expect(existsSync(projectPath)).toBe(true);
		});
	});

	describe("PAPI-200 project settings boundaries", () => {
		const limit = 4 * 1024 * 1024;

		it.each(["file", "parent", "missing-file"])("writes through an internal %s link", async (kind) => {
			const target = join(projectDir, "internal", kind === "parent" ? "settings.json" : "target.json");
			mkdirSync(dirname(target), { recursive: true });
			if (kind !== "missing-file") writeSettings(target, { theme: "kept", prompts: ["before"] });
			const link = kind === "parent" ? dirname(projectPath) : projectPath;
			rmSync(link, { recursive: true, force: true });
			const linkTarget = relative(dirname(link), kind === "parent" ? dirname(target) : target);
			symlinkSync(linkTarget, link, kind === "parent" ? "dir" : "file");

			const manager = SettingsManager.create(projectDir, agentDir);
			if (kind !== "missing-file") {
				writeSettings(target, { theme: "kept", prompts: ["external"] });
			}
			manager.setProjectExtensionPaths(["./updated.ts"]);
			await manager.flush();

			expect(manager.drainErrors()).toEqual([]);
			expect(lstatSync(link).isSymbolicLink()).toBe(true);
			expect(readlinkSync(link)).toBe(linkTarget);
			expect(readSettings(target)).toEqual(
				kind === "missing-file"
					? { extensions: ["./updated.ts"] }
					: { theme: "kept", prompts: ["external"], extensions: ["./updated.ts"] },
			);
			expect(SettingsManager.create(projectDir, agentDir).getExtensionPaths()).toEqual(["./updated.ts"]);
		});

		it.each(["file", "parent"])("PAPI-200 honors filesystem case equivalence for a %s link", async (kind) => {
			const root = join(testDir, "MixedProject");
			const alternateRoot = join(testDir, "mixedproject");
			const path = join(root, ".prime", "agent", "settings.json");
			const target = join(alternateRoot, "data", "settings.json");
			mkdirSync(dirname(path), { recursive: true });
			mkdirSync(join(root, "data"), { recursive: true });
			mkdirSync(dirname(target), { recursive: true });
			writeSettings(target, { theme: "native", prompts: ["kept"] });
			const before = readFileSync(target);
			const rootStat = statSync(root);
			const alternateStat = statSync(alternateRoot);
			const sameRoot = rootStat.dev === alternateStat.dev && rootStat.ino === alternateStat.ino;
			const unrelated = join(projectDir, "unrelated.json");
			writeSettings(unrelated, { theme: "unrelated" });
			const unrelatedBefore = readFileSync(unrelated);
			const link = kind === "file" ? path : dirname(path);
			rmSync(link, { recursive: true, force: true });
			const linkTarget = kind === "file" ? target : dirname(target);
			symlinkSync(linkTarget, link, kind === "file" ? "file" : "dir");
			expect(readSettings(path)).toEqual({ theme: "native", prompts: ["kept"] });
			expect(statSync(path).dev).toBe(statSync(target).dev);
			expect(statSync(path).ino).toBe(statSync(target).ino);

			// Distinct case-sensitive directories are outside, not equivalent spellings.
			const manager = SettingsManager.create(root, agentDir);
			expect(manager.getTheme()).toBe(sameRoot ? "native" : undefined);
			manager.setProjectExtensionPaths(["./updated.ts"]);
			await manager.flush();
			if (sameRoot) {
				expect(manager.drainErrors()).toEqual([]);
				expect(readSettings(target)).toEqual({ theme: "native", prompts: ["kept"], extensions: ["./updated.ts"] });
			} else {
				const errors = manager.drainErrors();
				expect(errors.length).toBeGreaterThan(0);
				expect(errors.every((entry) => entry.scope === "project")).toBe(true);
				expect(readFileSync(target)).toEqual(before);
			}
			expect(lstatSync(link).isSymbolicLink()).toBe(true);
			expect(readlinkSync(link)).toBe(linkTarget);
			expect(readFileSync(unrelated)).toEqual(unrelatedBefore);
			await manager.reload();
			expect(manager.getProjectSettings()).toEqual(
				sameRoot
					? { theme: "native", prompts: ["kept"], extensions: ["./updated.ts"] }
					: { extensions: ["./updated.ts"] },
			);
			expect(manager.drainErrors().map((entry) => entry.scope)).toEqual(sameRoot ? [] : ["project"]);
		});

		it.each([false, true])(
			"PAPI-200 follows a link before '..' with intended target existing=%s",
			async (existing) => {
				const nested = join(projectDir, "physical", "nested");
				mkdirSync(nested, { recursive: true });
				symlinkSync(nested, join(projectDir, "alias"), "dir");
				const intended = join(projectDir, "physical", "generated.json");
				const unrelated = join(projectDir, "generated.json");
				writeSettings(unrelated, { theme: "unrelated", prompts: ["unrelated"] });
				const before = readFileSync(unrelated);
				const linkTarget = "../../alias/../generated.json";
				symlinkSync(linkTarget, projectPath, "file");
				if (existing) {
					writeSettings(intended, { theme: "intended", prompts: ["kept"] });
					expect(readSettings(projectPath)).toEqual({ theme: "intended", prompts: ["kept"] });
				} else {
					expect(() => readFileSync(projectPath)).toThrow(expect.objectContaining({ code: "ENOENT" }));
				}

				const manager = SettingsManager.create(projectDir, agentDir);
				expect(manager.getTheme()).toBe(existing ? "intended" : undefined);
				manager.setProjectExtensionPaths(["./updated.ts"]);
				await manager.flush();

				expect(manager.drainErrors()).toEqual([]);
				expect(readFileSync(unrelated)).toEqual(before);
				expect(lstatSync(projectPath).isSymbolicLink()).toBe(true);
				expect(readlinkSync(projectPath)).toBe(linkTarget);
				expect(readSettings(intended)).toEqual(
					existing
						? { theme: "intended", prompts: ["kept"], extensions: ["./updated.ts"] }
						: { extensions: ["./updated.ts"] },
				);
				expect(readSettings(projectPath)).toEqual(readSettings(intended));
				await manager.reload();
				expect(manager.getProjectSettings()).toEqual(readSettings(intended));
				expect(manager.drainErrors()).toEqual([]);
			},
		);

		it.each([
			["file", "load"],
			["parent", "load"],
			["file", "reload"],
			["parent", "reload"],
			["file", "save"],
			["parent", "save"],
		])("refuses an outside %s link on %s without changing its target", async (kind, phase) => {
			writeSettings(projectPath, { theme: "local" });
			let manager = SettingsManager.create(projectDir, agentDir);
			// A prefix-sharing sibling is still outside the physical project root.
			const outsideDir = `${projectDir}-outside`;
			mkdirSync(outsideDir, { recursive: true });
			const target = join(outsideDir, "settings.json");
			writeSettings(target, { theme: "outside", extensions: ["outside.ts"] });
			const before = readFileSync(target);
			const link = kind === "parent" ? dirname(projectPath) : projectPath;
			rmSync(link, { recursive: true, force: true });
			const linkTarget = relative(dirname(link), kind === "parent" ? outsideDir : target);
			symlinkSync(linkTarget, link, kind === "parent" ? "dir" : "file");

			if (phase === "load") manager = SettingsManager.create(projectDir, agentDir);
			if (phase === "reload") await manager.reload();
			expect(manager.getTheme()).toBe(phase === "load" ? undefined : "local");
			manager.setProjectExtensionPaths(["./refused.ts"]);
			await manager.flush();

			const errors = manager.drainErrors();
			expect(errors.length).toBeGreaterThan(0);
			expect(errors.every((entry) => entry.scope === "project")).toBe(true);
			const retained = manager.getProjectSettings();
			expect(retained).toEqual(
				phase === "load" ? { extensions: ["./refused.ts"] } : { theme: "local", extensions: ["./refused.ts"] },
			);
			await manager.reload();
			expect(manager.getProjectSettings()).toEqual(retained);
			expect(manager.drainErrors().map((entry) => entry.scope)).toEqual(["project"]);
			expect(readFileSync(target)).toEqual(before);
			expect(lstatSync(link).isSymbolicLink()).toBe(true);
			expect(readlinkSync(link)).toBe(linkTarget);
		});

		it("refuses a dangling outside link without creating its target", async () => {
			const outside = join(`${projectDir}-missing`, "settings.json");
			symlinkSync(outside, projectPath, "file");
			const manager = SettingsManager.create(projectDir, agentDir);
			manager.setProjectExtensionPaths(["./refused.ts"]);
			await manager.flush();
			expect(manager.drainErrors().length).toBeGreaterThan(0);
			expect(existsSync(dirname(outside))).toBe(false);
			expect(lstatSync(projectPath).isSymbolicLink()).toBe(true);
		});

		it("uses the physical project root when cwd itself is a link", async () => {
			const alias = join(testDir, "project-alias");
			symlinkSync(projectDir, alias, "dir");
			const manager = SettingsManager.create(alias, agentDir);
			manager.setProjectExtensionPaths(["./inside.ts"]);
			await manager.flush();
			expect(manager.drainErrors()).toEqual([]);
			expect(readSettings(projectPath)).toEqual({ extensions: ["./inside.ts"] });
		});

		it.each([limit, limit + 1])("bounds project reads at %i UTF-8 bytes and retains reload values", async (size) => {
			writeSettings(projectPath, { theme: "previous" });
			const manager = SettingsManager.create(projectDir, agentDir);
			const json = JSON.stringify({ theme: "é" });
			const content = json + " ".repeat(size - Buffer.byteLength(json));
			writeFileSync(projectPath, content);
			const loaded = SettingsManager.create(projectDir, agentDir);
			await manager.reload();
			if (size === limit) {
				expect(loaded.getTheme()).toBe("é");
				expect(manager.getTheme()).toBe("é");
				expect(loaded.drainErrors()).toEqual([]);
				expect(manager.drainErrors()).toEqual([]);
			} else {
				expect(loaded.getProjectSettings()).toEqual({});
				expect(manager.getProjectSettings()).toEqual({ theme: "previous" });
				expect(loaded.drainErrors("project")).toHaveLength(1);
				expect(manager.drainErrors("project")).toHaveLength(1);
				loaded.setProjectExtensionPaths(["./refused.ts"]);
				await loaded.flush();
				expect(loaded.drainErrors("project")).toHaveLength(1);
			}
			expect(readFileSync(projectPath, "utf-8")).toBe(content);
		});

		it.each([limit, limit + 1])("bounds serialized project saves at %i UTF-8 bytes", async (size) => {
			const target = join(projectDir, "target.json");
			writeSettings(target, { theme: "kept" });
			const before = readFileSync(target);
			symlinkSync(target, projectPath, "file");
			const manager = SettingsManager.create(projectDir, agentDir);
			const overhead = Buffer.byteLength(JSON.stringify({ theme: "kept", extensions: [""] }, null, 2));
			const value = `é${"x".repeat(size - overhead - Buffer.byteLength("é"))}`;
			manager.setProjectExtensionPaths([value]);
			await manager.flush();
			if (size === limit) {
				expect(manager.drainErrors()).toEqual([]);
				expect(readFileSync(target)).toHaveLength(limit);
				expect(readSettings(target)).toEqual({ theme: "kept", extensions: [value] });
			} else {
				expect(manager.drainErrors("project")).toHaveLength(1);
				expect(readFileSync(target)).toEqual(before);
			}
			expect(lstatSync(projectPath).isSymbolicLink()).toBe(true);
		});

		it("checks a rival first write under the project lock before replacing it", () => {
			const storage = new FileSettingsStorage(projectDir, agentDir);
			const oversized = " ".repeat(limit + 1);
			expect(() =>
				storage.withLock("project", () => {
					writeFileSync(projectPath, oversized);
					return "{}";
				}),
			).toThrow();
			expect(readFileSync(projectPath, "utf-8")).toBe(oversized);
		});

		it("does not impose the project limit on global or custom storage", async () => {
			const value = "x".repeat(limit + 1);
			writeSettings(globalPath, { theme: value });
			const manager = SettingsManager.create(projectDir, agentDir);
			expect(manager.getTheme()).toBe(value);
			manager.setExtensionPaths([value]);
			await manager.flush();
			expect(manager.drainErrors()).toEqual([]);
			expect(readSettings(globalPath)).toEqual({ theme: value, extensions: [value] });

			const storage = new InMemorySettingsStorage();
			const custom = SettingsManager.fromStorage(storage);
			custom.setProjectExtensionPaths([value]);
			await custom.flush();
			expect(custom.drainErrors()).toEqual([]);
			expect(SettingsManager.fromStorage(storage).getExtensionPaths()).toEqual([value]);
		});
	});

	describe("PAPI-27 Python cell timeout settings", () => {
		it.each<[unknown, number]>([
			[undefined, 60_000],
			[null, 60_000],
			["1000", 60_000],
			[true, 60_000],
			[{}, 60_000],
			[[], 60_000],
			[-1, 60_000],
			[-0.5, 60_000],
			[Number.NaN, 60_000],
			[Infinity, 60_000],
			[-Infinity, 60_000],
			[0, 0],
			[Number.MIN_VALUE, 1],
			[0.5, 1],
			[1, 1],
			[1500.9, 1500],
			[180_001, 180_001],
			[2_147_483_647, 2_147_483_647],
			[2_147_483_648, 2_147_483_647],
			[Number.MAX_VALUE, 2_147_483_647],
		])("normalizes %j to %s through settings loading and runtime overrides", (value, expected) => {
			const settings = { pythonCellTimeoutMs: value as number };
			writeSettings(globalPath, settings);
			expect(SettingsManager.create(projectDir, agentDir).getPythonCellTimeoutMs()).toBe(expected);
			expect(SettingsManager.inMemory(settings).getPythonCellTimeoutMs()).toBe(expected);
			// Runtime overrides retain non-finite numbers instead of JSON encoding them as null.
			const manager = SettingsManager.inMemory();
			manager.applyOverrides(settings);
			expect(manager.getPythonCellTimeoutMs()).toBe(expected);
		});

		it("preserves timeout persistence, scope precedence and reload behavior", async () => {
			writeSettings(globalPath, { pythonCellTimeoutMs: 300_000.9, theme: "dark" });
			const manager = SettingsManager.create(projectDir, agentDir);
			expect(manager.getPythonCellTimeoutMs()).toBe(300_000);
			manager.setTheme("light");
			await manager.flush();
			expect(readSettings(globalPath)).toEqual({ pythonCellTimeoutMs: 300_000.9, theme: "light" });
			expect(SettingsManager.create(projectDir, agentDir).getPythonCellTimeoutMs()).toBe(300_000);

			writeSettings(projectPath, { pythonCellTimeoutMs: 0 });
			await manager.reload();
			expect(manager.getPythonCellTimeoutMs()).toBe(0);
			manager.applyOverrides({ pythonCellTimeoutMs: 0.25 });
			expect(manager.getPythonCellTimeoutMs()).toBe(1);
			expect(readSettings(projectPath)).toEqual({ pythonCellTimeoutMs: 0 });

			writeSettings(projectPath, { pythonCellTimeoutMs: 2_147_483_648 });
			await manager.reload();
			expect(manager.getPythonCellTimeoutMs()).toBe(2_147_483_647);
			rmSync(projectPath);
			writeSettings(globalPath, { pythonCellTimeoutMs: -1 });
			await manager.reload();
			expect(manager.getPythonCellTimeoutMs()).toBe(60_000);
		});
	});

	describe("PAPI-15 compaction threshold settings", () => {
		it.each([1, 100, 72.5, 95])("preserves valid threshold %s and project precedence", (thresholdPercent) => {
			writeSettings(globalPath, { compaction: { thresholdPercent, reserveTokens: 2048 } });
			const global = SettingsManager.create(projectDir, agentDir);
			expect(global.getCompactionSettings()).toEqual({
				enabled: true,
				reserveTokens: 2048,
				keepRecentTokens: 20000,
				thresholdPercent,
			});

			writeSettings(projectPath, { compaction: { thresholdPercent, keepRecentTokens: 4096 } });
			writeSettings(globalPath, { compaction: { thresholdPercent: 80, reserveTokens: 2048 } });
			const project = SettingsManager.create(projectDir, agentDir);
			expect(project.getCompactionSettings()).toEqual({
				enabled: true,
				reserveTokens: 2048,
				keepRecentTokens: 4096,
				thresholdPercent,
			});
		});

		it.each([undefined, null, "80", true, [], {}, 0, -1, 0.5, 100.5, Number.NaN, Infinity, -Infinity])(
			"treats invalid threshold %j as unset before scope precedence",
			(thresholdPercent) => {
				writeSettings(globalPath, { compaction: { thresholdPercent } });
				expect(SettingsManager.create(projectDir, agentDir).getCompactionThresholdPercent()).toBe(95);

				writeSettings(globalPath, { compaction: { thresholdPercent: 82.5 } });
				writeSettings(projectPath, { compaction: { thresholdPercent } });
				const manager = SettingsManager.create(projectDir, agentDir);
				expect(manager.getCompactionThresholdPercent()).toBe(82.5);
				// Overrides can contain non-finite numbers that JSON files cannot encode.
				manager.applyOverrides({ compaction: { thresholdPercent: thresholdPercent as number } });
				expect(manager.getCompactionThresholdPercent()).toBe(82.5);
			},
		);

		it("defaults legacy settings and reloads threshold edits without rewriting other compaction fields", async () => {
			writeSettings(globalPath, { compaction: { enabled: false, reserveTokens: 1024, agentCallable: false } });
			const manager = SettingsManager.create(projectDir, agentDir);
			expect(manager.getCompactionThresholdPercent()).toBe(95);
			writeSettings(globalPath, { compaction: { thresholdPercent: 90.25, reserveTokens: 1024 } });
			await manager.reload();
			expect(manager.getCompactionThresholdPercent()).toBe(90.25);
			manager.setCompactionEnabled(false);
			await manager.flush();
			expect(readSettings(globalPath)).toEqual({
				compaction: { thresholdPercent: 90.25, reserveTokens: 1024, enabled: false },
			});
		});
	});

	describe("PAPI-17 global harness refinements", () => {
		it.each([undefined, true, false, null, "false", 0, {}, []])(
			"uses only the global boolean preference (%j)",
			(harnessRefinements) => {
				writeSettings(globalPath, { harnessRefinements });
				writeSettings(projectPath, { harnessRefinements: harnessRefinements === false });
				const manager = SettingsManager.create(projectDir, agentDir);
				manager.applyOverrides({ harnessRefinements: harnessRefinements === false });
				expect(manager.getHarnessRefinementsEnabled()).toBe(harnessRefinements !== false);
			},
		);

		it("PAPI-17 observes persisted off/on in an existing worker without reloading its other settings", async () => {
			const autoRefine = { enabled: false, turnInterval: 7, compact: false, cooldownMs: 1234 };
			writeSettings(globalPath, { autoRefine, theme: "dark" });
			writeSettings(projectPath, { harnessRefinements: true });
			const worker = SettingsManager.create(projectDir, agentDir);
			const ui = SettingsManager.create(projectDir, agentDir);
			expect(worker.getHarnessRefinementsEnabled()).toBe(true);

			for (const enabled of [false, true]) {
				ui.setHarnessRefinementsEnabled(enabled);
				expect(ui.getHarnessRefinementsEnabled()).toBe(enabled);
				await ui.flush();
				expect(worker.getHarnessRefinementsEnabled()).toBe(enabled);
				expect(worker.getAutoRefineSettings()).toEqual(autoRefine);
				expect(readSettings(globalPath)).toEqual({ autoRefine, theme: "dark", harnessRefinements: enabled });
				expect(readSettings(projectPath)).toEqual({ harnessRefinements: true });
			}

			ui.setHarnessRefinementsEnabled(false);
			await ui.flush();
			worker.setTheme("light");
			await worker.flush();
			expect(worker.getHarnessRefinementsEnabled()).toBe(false);
			expect(readSettings(globalPath)).toEqual({ autoRefine, theme: "light", harnessRefinements: false });
		});

		it("PAPI-17 retains the last readable switch on invalid storage and recovers without reload", async () => {
			const worker = SettingsManager.create(projectDir, agentDir);
			const ui = SettingsManager.create(projectDir, agentDir);
			ui.setHarnessRefinementsEnabled(false);
			await ui.flush();
			expect(worker.getHarnessRefinementsEnabled()).toBe(false);
			writeFileSync(globalPath, "{ invalid json");
			expect(worker.getHarnessRefinementsEnabled()).toBe(false);
			writeSettings(globalPath, { harnessRefinements: true });
			expect(worker.getHarnessRefinementsEnabled()).toBe(true);
		});

		it("PAPI-17 keeps the latest local switch until its own queued write completes", async () => {
			const storage = new InMemorySettingsStorage();
			let themeWritten!: () => void;
			let enabledWritten!: () => void;
			const themeWrite = new Promise<void>((resolve) => {
				themeWritten = resolve;
			});
			const enabledWrite = new Promise<void>((resolve) => {
				enabledWritten = resolve;
			});
			const manager = SettingsManager.fromStorage({
				withLock(scope, fn) {
					let written: string | undefined;
					storage.withLock(scope, (current) => {
						written = fn(current);
						return written;
					});
					if (scope === "global" && written !== undefined) {
						const settings = JSON.parse(written);
						if (settings.harnessRefinements === undefined) themeWritten();
						if (settings.harnessRefinements === true) enabledWritten();
					}
				},
			});
			manager.setTheme("light");
			manager.setHarnessRefinementsEnabled(true);
			manager.setHarnessRefinementsEnabled(false);
			await themeWrite;
			expect(manager.getHarnessRefinementsEnabled()).toBe(false);
			await enabledWrite;
			expect(manager.getHarnessRefinementsEnabled()).toBe(false);
			await manager.flush();
			expect(SettingsManager.fromStorage(storage).getHarnessRefinementsEnabled()).toBe(false);
		});

		it("round-trips the master switch without changing autoRefine preferences or project settings", async () => {
			const autoRefine = { enabled: false, turnInterval: 7, compact: false, cooldownMs: 1234 };
			writeSettings(globalPath, { autoRefine, theme: "dark" });
			writeSettings(projectPath, { harnessRefinements: true });
			const manager = SettingsManager.create(projectDir, agentDir);
			expect(manager.getHarnessRefinementsEnabled()).toBe(true);

			for (const enabled of [false, true]) {
				manager.setHarnessRefinementsEnabled(enabled);
				expect(manager.getHarnessRefinementsEnabled()).toBe(enabled);
				await manager.flush();
				const restored = SettingsManager.create(projectDir, agentDir);
				expect(restored.getHarnessRefinementsEnabled()).toBe(enabled);
				expect(restored.getAutoRefineSettings()).toEqual(autoRefine);
				expect(readSettings(globalPath)).toEqual({ autoRefine, theme: "dark", harnessRefinements: enabled });
				expect(readSettings(projectPath)).toEqual({ harnessRefinements: true });
			}

			writeSettings(globalPath, { autoRefine, harnessRefinements: false });
			await manager.reload();
			expect(manager.getHarnessRefinementsEnabled()).toBe(false);
		});
	});

	describe("PAPI-14 global factory opt-in", () => {
		it.each([undefined, {}, { enabled: "true" }, { enabled: 1 }, true, null, []].map((factory) => ({ factory })))(
			"ignores project and runtime opt-ins for missing or malformed global factory (%j)",
			({ factory }) => {
				if (factory !== undefined) writeSettings(globalPath, { factory });
				writeSettings(projectPath, { factory: { enabled: true } });
				const manager = SettingsManager.create(projectDir, agentDir);
				manager.applyOverrides({ factory: { enabled: true } });
				expect(manager.getFactoryEnabled()).toBe(false);
			},
		);

		it("tracks live global edits without a session reload", () => {
			const manager = SettingsManager.create(projectDir, agentDir);
			writeSettings(globalPath, { factory: { enabled: true } });
			writeSettings(projectPath, { factory: { enabled: false } });
			manager.applyOverrides({ factory: { enabled: false } });
			expect(manager.getFactoryEnabled()).toBe(true);

			writeFileSync(globalPath, "{ broken settings");
			expect(manager.getFactoryEnabled()).toBe(false);
		});

		it("persists ordered changes before resolving and preserves other global and project settings", async () => {
			writeSettings(globalPath, { factory: { preserved: "old" }, theme: "dark" });
			writeSettings(projectPath, { factory: { enabled: true } });
			const manager = SettingsManager.create(projectDir, agentDir);
			writeSettings(globalPath, { factory: { preserved: "new" }, theme: "dark", queueMode: "all" });

			await manager.setFactoryEnabled(true);
			expect(SettingsManager.create(projectDir, agentDir).getFactoryEnabled()).toBe(true);
			expect(readSettings(globalPath)).toEqual({
				factory: { enabled: true, preserved: "new" },
				theme: "dark",
				queueMode: "all",
			});

			const disable = manager.setFactoryEnabled(false);
			const enable = manager.setFactoryEnabled(true);
			const disableAgain = manager.setFactoryEnabled(false);
			await Promise.all([disable, enable, disableAgain]);
			expect(SettingsManager.create(projectDir, agentDir).getFactoryEnabled()).toBe(false);
			expect(readSettings(globalPath).factory).toEqual({ enabled: false, preserved: "new" });
			expect(readSettings(projectPath)).toEqual({ factory: { enabled: true } });
		});

		it.each(["", "{ broken settings", "[]", "null"])(
			"rejects without overwriting invalid settings (%j)",
			async (text) => {
				const manager = SettingsManager.create(projectDir, agentDir);
				writeFileSync(globalPath, text);
				await expect(manager.setFactoryEnabled(true)).rejects.toThrow();
				expect(readFileSync(globalPath, "utf-8")).toBe(text);
				expect(manager.getFactoryEnabled()).toBe(false);

				// A failed write must not poison the queue for later changes.
				rmSync(globalPath);
				await manager.setFactoryEnabled(true);
				expect(readSettings(globalPath)).toEqual({ factory: { enabled: true } });
			},
		);
	});

	describe("PAPI-7 global model admission policy", () => {
		it.each([
			["missing file", undefined],
			["missing key", { enabledModels: ["provider/cycling-only"] }],
			["null", { allowedModels: null }],
			["empty array", { allowedModels: [] }],
			["blank-only array", { allowedModels: ["", " \t\n"] }],
		])("treats %s as unset even with a project allowlist", (_label, global) => {
			if (global !== undefined) writeSettings(globalPath, global);
			writeSettings(projectPath, { allowedModels: ["project/*"] });

			expect(SettingsManager.create(projectDir, agentDir).getModelAdmissionPolicy()).toEqual({ patterns: [] });
		});

		it("normalizes only the global allowlist and leaves cycling independent", () => {
			writeSettings(globalPath, { allowedModels: ["  Provider/Exact ", "\t", "  other/*"] });
			writeSettings(projectPath, { allowedModels: false, enabledModels: ["provider/cycling-only"] });
			const manager = SettingsManager.create(projectDir, agentDir);
			manager.applyOverrides({ allowedModels: ["overrides/*"] });

			const policy = manager.getModelAdmissionPolicy();
			expect(policy).toEqual({ patterns: ["Provider/Exact", "other/*"] });
			if ("error" in policy) throw new Error(policy.error);
			policy.patterns.length = 0;
			expect(manager.getModelAdmissionPolicy()).toEqual({ patterns: ["Provider/Exact", "other/*"] });
			expect(manager.getEnabledModels()).toEqual(["provider/cycling-only"]);
		});

		it.each(["", " \t\n", "{ invalid json"])("reports invalid JSON (%j)", (content) => {
			writeFileSync(globalPath, content);
			expect(SettingsManager.create(projectDir, agentDir).getModelAdmissionPolicy()).toEqual({
				error: expect.stringMatching(/JSON/),
			});
		});

		it.each(["null", "false", "42", '"string"', "[]"])("rejects non-object global settings (%s)", (content) => {
			writeFileSync(globalPath, content);
			expect(SettingsManager.create(projectDir, agentDir).getModelAdmissionPolicy()).toEqual({
				error: expect.stringMatching(/object/),
			});
		});

		it.each(['""', '"provider/*"', "42", "false", "{}", '["provider/*", null]', '[" ", 42]', "[[]]"])(
			"rejects malformed allowedModels (%s) without blocking unrelated settings",
			async (content) => {
				writeSettings(globalPath, { allowedModels: JSON.parse(content), theme: "dark" });
				const manager = SettingsManager.create(projectDir, agentDir);

				expect(manager.getModelAdmissionPolicy()).toEqual({ error: expect.stringMatching(/allowedModels/) });
				expect(manager.getTheme()).toBe("dark");
				manager.setTheme("light");
				await manager.flush();
				expect(readSettings(globalPath)).toEqual({ allowedModels: JSON.parse(content), theme: "light" });
			},
		);

		it("reports an injected global read failure even when project settings are readable", () => {
			const manager = SettingsManager.fromStorage({
				withLock(scope, fn) {
					if (scope === "global") throw new Error("injected read failure");
					fn(JSON.stringify({ allowedModels: ["project/*"], theme: "dark" }));
				},
			});

			expect(manager.getModelAdmissionPolicy()).toEqual({ error: expect.stringMatching(/read/) });
			expect(manager.getTheme()).toBe("dark");
		});

		it("fails closed on reload without losing unrelated settings and recovers on the next reload", async () => {
			writeSettings(globalPath, { allowedModels: ["provider/*"], theme: "dark" });
			const manager = SettingsManager.create(projectDir, agentDir);
			expect(manager.getModelAdmissionPolicy()).toEqual({ patterns: ["provider/*"] });

			writeFileSync(globalPath, "{ invalid json");
			await manager.reload();
			expect(manager.getModelAdmissionPolicy()).toEqual({ error: expect.stringMatching(/JSON/) });
			expect(manager.getTheme()).toBe("dark");

			rmSync(globalPath);
			await manager.reload();
			expect(manager.getModelAdmissionPolicy()).toEqual({ patterns: [] });
		});
	});

	describe("project vs global precedence", () => {
		it.each<[string, unknown, unknown, (manager: SettingsManager) => unknown, unknown]>([
			[
				"project sessionDir overrides global",
				{ sessionDir: "/global/sessions" },
				{ sessionDir: "./sessions" },
				(manager) => manager.getSessionDir(),
				"./sessions",
			],
			[
				"global sessionDir expands ~",
				{ sessionDir: "~/sessions" },
				{},
				(manager) => manager.getSessionDir(),
				join(homedir(), "sessions"),
			],
			[
				"mcpServers stay global-only",
				{ mcpServers: { shared: { type: "http", url: "https://global.shared/mcp" } } },
				{ mcpServers: { shared: { type: "http", url: "https://project.shared/mcp" } } },
				(manager) => manager.getGlobalMcpServers(),
				{ shared: { type: "http", url: "https://global.shared/mcp" } },
			],
			[
				"idle eviction stays global-only",
				{ idleEvictionMinutes: 60 },
				{ idleEvictionMinutes: 30 },
				(manager) => manager.getIdleEvictionMinutes(),
				60,
			],
			[
				"autonomous limits merge project over global, dropping invalid entries",
				{ autonomous: { maxContinuations: 10, maxTurns: 40 } },
				{ autonomous: { maxContinuations: "unlimited", maxTokens: "one million" } },
				(manager) => manager.getAutonomousLimits(),
				{
					maxContinuations: Number.MAX_SAFE_INTEGER,
					maxTurns: 40,
					maxTokens: undefined,
					timeoutMs: undefined,
				},
			],
		])("%s", (_label, global, project, read, expected) => {
			writeSettings(globalPath, global);
			writeSettings(projectPath, project);

			expect(read(SettingsManager.create(projectDir, agentDir))).toEqual(expected);
		});
	});

	// Telemetry may only ever be narrowed: no project file or runtime override can opt a user back in.
	describe("telemetry privacy controls", () => {
		it.each<[string, unknown, unknown, boolean]>([
			[
				"a global opt-out survives project opt-in",
				{ enabled: false, noticeShown: false },
				{ enabled: true, noticeShown: true },
				false,
			],
			["a project opt-out disables globally enabled telemetry", { enabled: true }, { enabled: false }, false],
			["both enabled keeps telemetry on", { enabled: true }, { enabled: true }, true],
		])("%s", (_label, global, project, expected) => {
			writeSettings(globalPath, { telemetry: global });
			writeSettings(projectPath, { telemetry: project });

			const manager = SettingsManager.create(projectDir, agentDir);

			expect(manager.getTelemetryEnabled()).toBe(expected);
			if (!expected) expect(manager.getTelemetryNoticeShown()).toBe(false);
		});

		it.each<[string, boolean, boolean, boolean]>([
			["further disable telemetry", true, false, false],
			["not re-enable a global opt-out", false, true, false],
		])("runtime overrides can %s", (_label, globalEnabled, overrideEnabled, expected) => {
			writeSettings(globalPath, { telemetry: { enabled: globalEnabled, noticeShown: true } });
			const manager = SettingsManager.create(projectDir, agentDir);

			manager.applyOverrides({ telemetry: { enabled: overrideEnabled, noticeShown: overrideEnabled } });

			expect(manager.getTelemetryEnabled()).toBe(expected);
		});
	});

	describe("PAPI-8 telemetry local mirror", () => {
		it.each<[string, unknown, unknown, boolean | undefined, boolean]>([
			["missing settings", undefined, undefined, undefined, false],
			["unset mirror", { enabled: true, noticeShown: true }, undefined, undefined, false],
			["explicit false", { localMirror: false }, { localMirror: true }, true, false],
			["legacy telemetry boolean", true, undefined, undefined, false],
			["truthy non-boolean mirror", { localMirror: "true" }, undefined, undefined, false],
			["project-only opt-in", undefined, { localMirror: true }, undefined, false],
			["runtime-only opt-in", undefined, undefined, true, false],
			["literal global opt-in", { localMirror: true }, { localMirror: false }, false, true],
		])("uses only literal global true: %s", (_label, global, project, override, expected) => {
			if (global !== undefined) writeSettings(globalPath, { telemetry: global });
			if (project !== undefined) writeSettings(projectPath, { telemetry: project });
			const manager = SettingsManager.create(projectDir, agentDir);
			if (override !== undefined) manager.applyOverrides({ telemetry: { localMirror: override } });

			expect(manager.getTelemetryLocalMirror()).toBe(expected);
		});
	});

	// Park bounds are clamped like the other wait bounds: one week per park at most,
	// and non-finite park settings fall back to the defaults.
	describe("provider park bounds", () => {
		it("clamps park bounds and falls back to defaults on invalid values", () => {
			const wait = SettingsManager.inMemory({
				retry: { provider: { waitForUsage: { maxPauseMs: 365 * 86_400_000, maxParks: 99 } } },
			}).getProviderWaitSettings();
			expect([wait.pauseUntilReset, wait.maxPauseMs, wait.maxParks]).toEqual([true, 7 * 86_400_000, 99]);
			const invalid = SettingsManager.inMemory({
				retry: { provider: { waitForUsage: { maxPauseMs: Number.NaN, maxParks: -1 } } },
			}).getProviderWaitSettings();
			expect([invalid.maxPauseMs, invalid.maxParks]).toEqual([86_400_000, 0]);
		});
	});
});
