import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthStorage } from "../src/core/auth-storage.js";
import { createExtensionRuntime } from "../src/core/extensions/loader.js";
import { ModelRegistry } from "../src/core/model-registry.js";
import type { ResourceLoader } from "../src/core/resource-loader.js";
import { createAgentSession } from "../src/core/sdk.js";
import { SessionManager } from "../src/core/session-manager.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import type { Skill } from "../src/core/skills.js";
import { createSyntheticSourceInfo } from "../src/core/source-info.js";
import { getCodingAgentFixtureModel } from "./fixture-models.js";

describe("createAgentSession session manager defaults", () => {
	let tempDir: string;
	let cwd: string;
	let agentDir: string;

	beforeEach(() => {
		tempDir = join(tmpdir(), `pi-sdk-session-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		cwd = join(tempDir, "project");
		agentDir = join(tempDir, "agent");
		mkdirSync(cwd, { recursive: true });
		mkdirSync(agentDir, { recursive: true });
	});

	afterEach(() => {
		if (tempDir && existsSync(tempDir)) {
			rmSync(tempDir, { recursive: true, force: true });
		}
	});

	function deferred() {
		let resolve!: () => void;
		const promise = new Promise<void>((done) => {
			resolve = done;
		});
		return { promise, resolve };
	}

	function scopedStartup(enabledModels = ["anthropic/claude-sonnet-4-5", "prime-inference/internal/*"]) {
		const fallback = getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5");
		const decoy = { ...fallback, provider: "openai", id: "gpt-5.4" };
		const privateModel = { ...fallback, provider: "prime-inference", id: "internal/sdk-default" };
		const authStorage = AuthStorage.inMemory();
		const modelRegistry = ModelRegistry.inMemory(authStorage);
		let available = [decoy, fallback];
		const readiness = deferred();
		const waiting = deferred();
		vi.spyOn(modelRegistry, "refreshAvailableModels").mockImplementation(async () => available);
		vi.spyOn(modelRegistry, "getAvailable").mockImplementation(() => available);
		vi.spyOn(modelRegistry, "waitForPendingModelRefreshes").mockImplementation(async () => {
			waiting.resolve();
			await readiness.promise;
			return true;
		});
		const sessionManager = SessionManager.create(cwd, join(agentDir, "sessions"));
		const options = {
			cwd,
			agentDir,
			sessionManager,
			authStorage,
			modelRegistry,
			settingsManager: SettingsManager.inMemory({
				enabledModels,
				defaultProvider: privateModel.provider,
				defaultModel: privateModel.id,
			}),
		};
		return {
			options,
			sessionManager,
			waiting,
			readiness,
			fallback,
			decoy,
			privateModel,
			grant: () => {
				available = [...available, privateModel];
			},
		};
	}

	it("PAPI-41 waits for an in-scope private grant before saving the fresh SDK selection", async () => {
		const fixture = scopedStartup();
		const opening = createAgentSession(fixture.options);
		try {
			const phase = await Promise.race([
				fixture.waiting.promise.then(() => "waiting"),
				opening.then(() => "created"),
			]);
			expect(phase).toBe("waiting");
			expect(fixture.sessionManager.buildSessionContext().model).toBeFalsy();
			fixture.grant();
			fixture.readiness.resolve();
			const result = await opening;
			expect(result.session.model?.id).toBe(fixture.privateModel.id);
			expect(result.modelFallbackMessage).toBeUndefined();
			fixture.sessionManager.flushNow();
			const readback = SessionManager.open(fixture.sessionManager.getSessionFile()!);
			expect(readback.buildSessionContext().model).toEqual({
				provider: fixture.privateModel.provider,
				modelId: fixture.privateModel.id,
			});
		} finally {
			fixture.readiness.resolve();
			(await opening).session.dispose();
		}
	});

	it.each([true, false])(
		"PAPI-41 does not widen SDK scope on denial (eligible alternative: %s)",
		async (hasFallback) => {
			const fixture = scopedStartup(hasFallback ? undefined : ["prime-inference/internal/*"]);
			fixture.readiness.resolve();
			const result = await createAgentSession(fixture.options);
			try {
				expect(result.session.model?.id).toBe(hasFallback ? fixture.fallback.id : "unknown");
				expect(fixture.sessionManager.buildSessionContext().model?.modelId).toBe(
					hasFallback ? fixture.fallback.id : undefined,
				);
				expect(result.modelFallbackMessage).toContain(fixture.privateModel.id);
				expect(result.modelFallbackMessage).not.toContain(fixture.decoy.id);
			} finally {
				result.session.dispose();
			}
		},
	);

	it("uses agentDir for the default persisted session path", async () => {
		const model = getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5");
		expect(model).toBeTruthy();

		const { session } = await createAgentSession({
			cwd,
			agentDir,
			model: model!,
		});

		const expectedSessionDir = join(agentDir, "sessions");
		const sessionDir = session.sessionManager.getSessionDir();
		const sessionFile = session.sessionManager.getSessionFile();

		expect(sessionDir).toBe(expectedSessionDir);
		expect(sessionFile?.startsWith(`${expectedSessionDir}/`)).toBe(true);

		session.dispose();
	});

	it("keeps an explicit sessionManager override", async () => {
		const model = getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5");
		expect(model).toBeTruthy();

		const sessionManager = SessionManager.inMemory(cwd);
		const { session } = await createAgentSession({
			cwd,
			agentDir,
			model: model!,
			sessionManager,
		});

		expect(session.sessionManager).toBe(sessionManager);
		expect(session.sessionManager.isPersisted()).toBe(false);

		session.dispose();
	});

	it("derives cwd from an explicit sessionManager when cwd is omitted", async () => {
		const model = getCodingAgentFixtureModel("anthropic", "claude-sonnet-4-5");
		expect(model).toBeTruthy();

		const sessionCwd = join(tempDir, "session-project");
		mkdirSync(sessionCwd, { recursive: true });
		const sessionManager = SessionManager.inMemory(sessionCwd);
		const { session } = await createAgentSession({
			agentDir,
			model: model!,
			sessionManager,
			tools: ["ipython"],
		});

		expect(session.sessionManager).toBe(sessionManager);
		expect(session.systemPrompt).toContain(`Working directory: ${sessionCwd}`);

		const ipythonTool = session.agent.state.tools.find((tool) => tool.name === "ipython");
		expect(ipythonTool).toBeTruthy();
		const result = await ipythonTool!.execute("test", { code: "import os\nprint(os.getcwd())" });
		const output = result.content
			.filter((item): item is { type: "text"; text: string } => item.type === "text")
			.map((item) => item.text)
			.join("");

		expect(realpathSync(output.trim())).toBe(realpathSync(sessionCwd));

		session.dispose();
	}, 120_000);

	describe("createAgentSession skills option wiring", () => {
		const stubLoader = (skills: Skill[]): ResourceLoader => ({
			getExtensions: () => ({ extensions: [], errors: [], runtime: createExtensionRuntime() }),
			getSkills: () => ({ skills, diagnostics: [] }),
			getPrompts: () => ({ prompts: [], diagnostics: [] }),
			getThemes: () => ({ themes: [], diagnostics: [] }),
			getAgentsFiles: () => ({ agentsFiles: [] }),
			getSystemPrompt: () => undefined,
			getAppendSystemPrompt: () => [],
			extendResources: () => {},
			reload: async () => {},
		});

		it("discovers skills from agentDir by default", async () => {
			const skillDir = join(agentDir, "skills", "test-skill");
			mkdirSync(skillDir, { recursive: true });
			writeFileSync(
				join(skillDir, "SKILL.md"),
				"---\nname: test-skill\ndescription: A test skill for SDK tests.\n---\n\n# Test Skill\n",
			);

			const { session } = await createAgentSession({
				cwd: agentDir,
				agentDir,
				sessionManager: SessionManager.inMemory(),
			});

			expect(session.resourceLoader.getSkills().skills.some((s) => s.name === "test-skill")).toBe(true);
			session.dispose();
		});

		it.each([
			["no skills (--no-skills)", [] as Skill[]],
			[
				"skills supplied by the loader",
				[
					{
						name: "custom-skill",
						description: "A custom skill",
						filePath: "/fake/path/SKILL.md",
						baseDir: "/fake/path",
						sourceInfo: createSyntheticSourceInfo("/fake/path/SKILL.md", { source: "sdk" }),
						disableModelInvocation: false,
						kind: "markdown" as const,
					},
				] as Skill[],
			],
		])("passes through an explicit resource loader with %s", async (_label, skills) => {
			const { session } = await createAgentSession({
				cwd: agentDir,
				agentDir,
				sessionManager: SessionManager.inMemory(),
				resourceLoader: stubLoader(skills),
			});

			expect(session.resourceLoader.getSkills().skills).toEqual(skills);
			expect(session.resourceLoader.getSkills().diagnostics).toEqual([]);
			session.dispose();
		});
	});
});
