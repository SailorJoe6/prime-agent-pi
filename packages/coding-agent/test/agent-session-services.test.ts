import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerFauxProvider } from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR, getBundledSkillsDir } from "../src/config.js";
import { AGENT_MESSAGE_SKILL_NAME, type AgentSessionMessageController } from "../src/core/agent-messages.js";
import { AGENT_OBSERVE_SKILL_NAME, type AgentObserveController } from "../src/core/agent-observe.js";
import { createAgentSessionFromServices, createAgentSessionServices } from "../src/core/agent-session-services.js";
import { AuthStorage } from "../src/core/auth-storage.js";
import { McpConnectionStore } from "../src/core/mcp/connection-store.js";
import { McpManager } from "../src/core/mcp/mcp-manager.js";
import { ModelRegistry } from "../src/core/model-registry.js";
import { createAgentSession } from "../src/core/sdk.js";
import { SessionManager } from "../src/core/session-manager.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import { createSyntheticSourceInfo } from "../src/core/source-info.js";

describe("createAgentSessionFromServices", () => {
	const cleanupPaths: string[] = [];
	const unregisters: Array<() => void> = [];

	afterEach(() => {
		vi.unstubAllEnvs();
		while (unregisters.length > 0) {
			unregisters.pop()?.();
		}
		while (cleanupPaths.length > 0) {
			const path = cleanupPaths.pop();
			if (path && existsSync(path)) {
				rmSync(path, { recursive: true, force: true });
			}
		}
	});

	function websearchFixture() {
		const tempDir = mkdtempSync(join(tmpdir(), "pi-papi-45-"));
		vi.stubEnv("HOME", tempDir);
		cleanupPaths.push(tempDir);
		const cwd = join(tempDir, "project");
		const agentDir = join(tempDir, "agent");
		mkdirSync(join(cwd, ".prime", "agent"), { recursive: true });
		mkdirSync(agentDir, { recursive: true });
		vi.stubEnv("SERPER_API_KEY", "");
		vi.stubEnv("PAPI_45_SERPER_KEY", "");
		return {
			cwd,
			agentDir,
			telemetryDisabled: true as const,
			resourceLoaderOptions: {
				noExtensions: true,
				noPromptTemplates: true,
				noThemes: true,
				noContextFiles: true,
			},
		};
	}

	it.each([
		{ serper: "offline-serper", eco: "", loaded: false },
		{ serper: "", eco: "offline-eco", loaded: true },
	])(
		"PAPI-46 discovers bundled search from the selected Eco key (loaded=$loaded)",
		async ({ serper, eco, loaded }) => {
			const fixture = websearchFixture();
			vi.stubEnv("SERPER_API_KEY", serper);
			vi.stubEnv("YOU_API_KEY", eco);
			writeFileSync(join(fixture.agentDir, "settings.json"), JSON.stringify({ webSearchProvider: "eco" }));
			const services = await createAgentSessionServices(fixture);
			try {
				expect(services.resourceLoader.getSkills().skills.some((skill) => skill.name === "websearch")).toBe(loaded);
			} finally {
				services.mcpManager.dispose();
			}
		},
	);

	it.each([
		{ slot: "eco", loaded: false },
		{ slot: "service:websearch:eco", loaded: true },
	])(
		"PAPI-46 Eco discovery reads the search slot, not $slot as a model credential (loaded=$loaded)",
		async ({ slot, loaded }) => {
			const fixture = websearchFixture();
			vi.stubEnv("YOU_API_KEY", "");
			writeFileSync(
				join(fixture.agentDir, "auth.json"),
				JSON.stringify({ [slot]: { type: "api_key", key: "offline-key" } }),
			);
			writeFileSync(join(fixture.agentDir, "settings.json"), JSON.stringify({ webSearchProvider: "eco" }));
			const services = await createAgentSessionServices(fixture);
			try {
				expect(services.resourceLoader.getSkills().skills.some((skill) => skill.name === "websearch")).toBe(loaded);
			} finally {
				services.mcpManager.dispose();
			}
		},
	);

	it("PAPI-46 keeps Eco when --skill loads the shipped file with built-ins disabled", async () => {
		const fixture = websearchFixture();
		vi.stubEnv("SERPER_API_KEY", "offline-serper");
		vi.stubEnv("YOU_API_KEY", "offline-eco");
		const shipped = join(getBundledSkillsDir(), "websearch", "SKILL.md");
		writeFileSync(
			join(fixture.agentDir, "settings.json"),
			JSON.stringify({ webSearchProvider: "eco", enableBuiltinSkills: false }),
		);
		const services = await createAgentSessionServices({
			...fixture,
			resourceLoaderOptions: { ...fixture.resourceLoaderOptions, additionalSkillPaths: [shipped] },
		});
		const { session } = await createAgentSessionFromServices({
			services,
			sessionManager: SessionManager.inMemory(fixture.cwd),
		});
		try {
			const skill = services.resourceLoader.getSkills().skills.find((entry) => entry.name === "websearch");
			expect(skill?.filePath).toBe(shipped);
			expect(skill?.sourceInfo.source).toBe("local");
			const kernel = session as unknown as { _rlmKernelEnv(): Record<string, string> };
			expect(kernel._rlmKernelEnv().PRIME_AGENT_WEBSEARCH_PROVIDER).toBe("eco");
		} finally {
			session.dispose();
			services.mcpManager.dispose();
		}
	});

	const credentialCases = [
		{ name: "absent credentials", ambient: undefined, stored: undefined, available: false },
		{ name: "blank credentials", ambient: " \t ", stored: " \n ", available: false },
		{ name: "ambient key", ambient: " offline-ambient ", stored: undefined, available: true },
		{ name: "stored key", ambient: "", stored: " offline-stored ", available: true },
		{ name: "blank ambient with stored key", ambient: " \t ", stored: "offline-stored", available: true },
		{ name: "unresolved stored environment reference", ambient: "", stored: "PAPI_45_SERPER_KEY", available: false },
	];

	it.each(
		[undefined, true, false].flatMap((enabled) => credentialCases.map((credential) => ({ enabled, ...credential }))),
	)(
		"PAPI-45 discovers bundled websearch with setting $enabled and $name",
		async ({ enabled, ambient, stored, available }) => {
			const fixture = websearchFixture();
			vi.stubEnv("SERPER_API_KEY", ambient);
			writeFileSync(
				join(fixture.agentDir, "auth.json"),
				JSON.stringify(stored === undefined ? {} : { serper: { type: "api_key", key: stored } }),
			);
			writeFileSync(
				join(fixture.agentDir, "settings.json"),
				JSON.stringify(enabled === undefined ? {} : { bundledSkills: { websearch: enabled } }),
			);
			const services = await createAgentSessionServices(fixture);
			try {
				const websearch = services.resourceLoader.getSkills().skills.filter((skill) => skill.name === "websearch");
				expect(websearch).toHaveLength((enabled ?? available) ? 1 : 0);
				if (enabled ?? available) {
					expect(websearch[0]?.kind).toBe("python");
					expect(websearch[0]?.sourceInfo.source).toBe("builtin");
					expect(websearch[0]?.filePath).toBe(join(getBundledSkillsDir(), "websearch", "SKILL.md"));
				}
			} finally {
				services.mcpManager.dispose();
			}
		},
	);

	it.each([false, true])(
		"PAPI-45 preserves a user websearch override when automatic availability is %s",
		async (available) => {
			const fixture = websearchFixture();
			vi.stubEnv("SERPER_API_KEY", available ? "offline-key" : "");
			const skillDir = join(fixture.agentDir, "skills", "websearch");
			mkdirSync(skillDir, { recursive: true });
			const filePath = join(skillDir, "SKILL.md");
			writeFileSync(filePath, "---\nname: websearch\ndescription: User websearch.\n---\nUser search workflow.\n");
			const services = await createAgentSessionServices(fixture);
			try {
				const websearch = services.resourceLoader.getSkills().skills.filter((skill) => skill.name === "websearch");
				expect(websearch).toHaveLength(1);
				expect(websearch[0]?.filePath).toBe(filePath);
				expect(websearch[0]?.kind).toBe("markdown");
				expect(
					services.resourceLoader
						.getSkills()
						.diagnostics.some(
							(diagnostic) => diagnostic.type === "collision" && diagnostic.collision?.name === "websearch",
						),
				).toBe(available);
			} finally {
				services.mcpManager.dispose();
			}
		},
	);

	it("PAPI-45 observes credential changes on fresh service builds without changing settings", async () => {
		const fixture = websearchFixture();
		for (const credential of [undefined, "offline-key", undefined]) {
			writeFileSync(
				join(fixture.agentDir, "auth.json"),
				JSON.stringify(credential ? { serper: { type: "api_key", key: credential } } : {}),
			);
			const services = await createAgentSessionServices(fixture);
			try {
				expect(services.resourceLoader.getSkills().skills.some((skill) => skill.name === "websearch")).toBe(
					Boolean(credential),
				);
				expect(services.settingsManager.getGlobalSettings().bundledSkills?.websearch).toBeUndefined();
			} finally {
				services.mcpManager.dispose();
			}
		}
	});

	it.each([true, false])("PAPI-45 applies project websearch setting %s over the global setting", async (enabled) => {
		const fixture = websearchFixture();
		vi.stubEnv("SERPER_API_KEY", enabled ? "" : "offline-key");
		writeFileSync(
			join(fixture.agentDir, "settings.json"),
			JSON.stringify({ bundledSkills: { websearch: !enabled } }),
		);
		writeFileSync(
			join(fixture.cwd, ".prime", "agent", "settings.json"),
			JSON.stringify({ bundledSkills: { websearch: enabled } }),
		);
		const services = await createAgentSessionServices(fixture);
		try {
			expect(services.resourceLoader.getSkills().skills.some((skill) => skill.name === "websearch")).toBe(enabled);
		} finally {
			services.mcpManager.dispose();
		}
	});

	it.each([false, true])(
		"PAPI-45 gates service and default SDK loaders using registry credentials (available: %s)",
		async (available) => {
			const fixture = websearchFixture();
			const authStorage = AuthStorage.inMemory(available ? {} : { serper: { type: "api_key", key: "unused-key" } });
			const registryStorage = AuthStorage.inMemory(
				available ? { serper: { type: "api_key", key: "offline-key" } } : {},
			);
			const modelRegistry = ModelRegistry.inMemory(registryStorage);
			const services = await createAgentSessionServices({ ...fixture, authStorage, modelRegistry });
			try {
				expect(services.resourceLoader.getSkills().skills.some((skill) => skill.name === "websearch")).toBe(
					available,
				);
			} finally {
				services.mcpManager.dispose();
			}
			const { session } = await createAgentSession({
				cwd: fixture.cwd,
				agentDir: fixture.agentDir,
				authStorage,
				modelRegistry,
				settingsManager: SettingsManager.inMemory(),
				sessionManager: SessionManager.inMemory(fixture.cwd),
			});
			try {
				expect(session.resourceLoader.getSkills().skills.some((skill) => skill.name === "websearch")).toBe(
					available,
				);
			} finally {
				session.dispose();
			}
		},
	);

	it("enables CLI login reuse only for default services storage", async () => {
		const tempDir = join(tmpdir(), `pi-default-services-auth-${Date.now()}`);
		mkdirSync(tempDir, { recursive: true });
		cleanupPaths.push(tempDir);
		vi.stubEnv("HOME", tempDir);
		vi.stubEnv(ENV_AGENT_DIR, "");
		const injected = AuthStorage.inMemory();
		for (const options of [{}, { agentDir: join(tempDir, "custom") }, { authStorage: injected }]) {
			const services = await createAgentSessionServices({
				cwd: tempDir,
				...options,
				telemetryDisabled: true,
				resourceLoaderOptions: {
					noExtensions: true,
					noSkills: true,
					noPromptTemplates: true,
					noThemes: true,
					noContextFiles: true,
				},
			});
			expect(services.modelRegistry.authStorage).toBe(services.authStorage);
			expect(services.authStorage.getPrimeCliConfigPath()).toBe(
				"agentDir" in options || "authStorage" in options ? undefined : join(tempDir, ".prime", "config.json"),
			);
			if ("authStorage" in options) expect(services.authStorage).toBe(injected);
		}
	});

	it("shows the telemetry disclosure independently of the Herdr reporter", async () => {
		vi.stubEnv("DO_NOT_TRACK", "0");
		vi.stubEnv("PRIME_AGENT_TELEMETRY", "1");
		const tempDir = join(tmpdir(), `pi-session-telemetry-notice-${Date.now()}`);
		mkdirSync(tempDir, { recursive: true });
		cleanupPaths.push(tempDir);
		const settingsManager = SettingsManager.inMemory();
		settingsManager.setOnboardingShown(true);

		const services = await createAgentSessionServices({
			cwd: tempDir,
			agentDir: tempDir,
			settingsManager,
			noBuiltinHerdrReporter: true,
			resourceLoaderOptions: { noPromptTemplates: true, noThemes: true },
		});

		expect(services.diagnostics).toContainEqual(
			expect.objectContaining({ type: "info", message: expect.stringContaining("pseudonymous usage") }),
		);
		expect(settingsManager.getTelemetryNoticeShown()).toBe(true);
	});

	it("defers the telemetry disclosure on a first interactive launch", async () => {
		vi.stubEnv("DO_NOT_TRACK", "0");
		vi.stubEnv("PRIME_AGENT_TELEMETRY", "1");
		const tempDir = join(tmpdir(), `pi-session-telemetry-first-run-${Date.now()}`);
		mkdirSync(tempDir, { recursive: true });
		cleanupPaths.push(tempDir);
		// A settings profile that has never seen onboarding: the notice would land
		// on the welcome screen, so it waits for the next launch.
		const settingsManager = SettingsManager.inMemory();

		const services = await createAgentSessionServices({
			cwd: tempDir,
			agentDir: tempDir,
			settingsManager,
			noBuiltinHerdrReporter: true,
			deferTelemetryNoticeForOnboarding: true,
			resourceLoaderOptions: { noPromptTemplates: true, noThemes: true },
		});

		expect(services.diagnostics).not.toContainEqual(
			expect.objectContaining({ message: expect.stringContaining("pseudonymous usage") }),
		);
		expect(settingsManager.getTelemetryNoticeShown()).toBe(false);
	});

	it("discloses telemetry immediately for sessions that never onboard", async () => {
		vi.stubEnv("DO_NOT_TRACK", "0");
		vi.stubEnv("PRIME_AGENT_TELEMETRY", "1");
		const tempDir = join(tmpdir(), `pi-session-telemetry-headless-${Date.now()}`);
		mkdirSync(tempDir, { recursive: true });
		cleanupPaths.push(tempDir);
		// No onboarding will run here, so holding the notice back would hide it forever.
		const settingsManager = SettingsManager.inMemory();

		const services = await createAgentSessionServices({
			cwd: tempDir,
			agentDir: tempDir,
			settingsManager,
			noBuiltinHerdrReporter: true,
			resourceLoaderOptions: { noPromptTemplates: true, noThemes: true },
		});

		expect(services.diagnostics).toContainEqual(
			expect.objectContaining({ message: expect.stringContaining("pseudonymous usage") }),
		);
		expect(settingsManager.getTelemetryNoticeShown()).toBe(true);
	});

	it("honors an explicit daemon-carried telemetry opt-out", async () => {
		vi.stubEnv("DO_NOT_TRACK", "0");
		vi.stubEnv("PRIME_AGENT_TELEMETRY", "1");
		const tempDir = join(tmpdir(), `pi-session-daemon-telemetry-opt-out-${Date.now()}`);
		mkdirSync(tempDir, { recursive: true });
		cleanupPaths.push(tempDir);
		const settingsManager = SettingsManager.inMemory();
		const services = await createAgentSessionServices({
			cwd: tempDir,
			agentDir: tempDir,
			settingsManager,
			telemetryDisabled: true,
			resourceLoaderOptions: { noPromptTemplates: true, noThemes: true },
		});

		expect(services.diagnostics).not.toContainEqual(
			expect.objectContaining({ message: expect.stringContaining("pseudonymous usage") }),
		);
		expect(settingsManager.getTelemetryNoticeShown()).toBe(false);

		const { session } = await createAgentSessionFromServices({
			services,
			sessionManager: SessionManager.create(tempDir, join(tempDir, "sessions")),
			telemetryDisabled: true,
		});
		try {
			expect(existsSync(join(tempDir, "telemetry.json"))).toBe(false);
		} finally {
			session.dispose();
		}
	});

	it("does not install top-level telemetry for a resumed child session", async () => {
		vi.stubEnv("DO_NOT_TRACK", "0");
		vi.stubEnv("PRIME_AGENT_TELEMETRY", "1");
		const tempDir = join(tmpdir(), `pi-session-child-telemetry-${Date.now()}`);
		mkdirSync(tempDir, { recursive: true });
		cleanupPaths.push(tempDir);
		const services = await createAgentSessionServices({
			cwd: tempDir,
			agentDir: tempDir,
			settingsManager: SettingsManager.inMemory({ telemetry: { noticeShown: true } }),
			resourceLoaderOptions: { noPromptTemplates: true, noThemes: true },
		});
		const sessionManager = SessionManager.create(tempDir, join(tempDir, "sessions"));
		sessionManager.newSession({ rlmDepth: 1 });

		const { session } = await createAgentSessionFromServices({ services, sessionManager });
		try {
			expect(session.rlmDepth).toBe(1);
			expect(existsSync(join(tempDir, "telemetry.json"))).toBe(false);
		} finally {
			session.dispose();
		}
	});

	it("advertises enabled generic MCP servers and refreshes the prompt on reload", async () => {
		/**
		 * The enabled-generic-servers line: user-declared servers plus per-account
		 * records; a catalog entry appears only when it is explicitly public
		 * no-auth AND setup-ready (credential-free dispatch — api_key and
		 * requires-setup rows fail closed). The exact catalog contents evolve, so
		 * the contract pins WHICH servers appear, not the full list.
		 */
		const enabledServersLine = (prompt: string): string => {
			const match = prompt.match(/Enabled generic MCP servers: ([^\n]*)\./);
			return match?.[1] ?? "";
		};

		const tempDir = join(tmpdir(), `pi-session-mcp-prompt-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		const projectDir = join(tempDir, "project");
		const agentDir = join(tempDir, "agent");
		mkdirSync(join(projectDir, ".prime", "agent"), { recursive: true });
		mkdirSync(agentDir, { recursive: true });
		cleanupPaths.push(tempDir);

		writeFileSync(
			join(agentDir, "settings.json"),
			JSON.stringify({
				mcpServers: {
					zebra: { type: "http", url: "https://secret.example/mcp", headers: { Authorization: "secret" } },
					filesystem: {
						type: "stdio",
						command: "/secret/bin/filesystem",
						args: ["/private/data"],
						cwd: "/secret/cwd",
						env: { TOKEN: { env: "FILESYSTEM_SECRET" } },
					},
					disabled: { type: "stdio", command: "disabled-secret", enabled: false },
					linear: { type: "stdio", command: "reserved-secret" },
				},
			}),
		);
		writeFileSync(
			join(projectDir, ".prime", "agent", "settings.json"),
			JSON.stringify({ mcpServers: { projectOnly: { type: "stdio", command: "project-secret" } } }),
		);

		const settingsManager = SettingsManager.create(projectDir, agentDir);
		const services = await createAgentSessionServices({
			cwd: projectDir,
			agentDir,
			settingsManager,
			resourceLoaderOptions: { noPromptTemplates: true, noThemes: true },
		});
		const { session } = await createAgentSessionFromServices({
			services,
			sessionManager: SessionManager.create(projectDir, join(tempDir, "sessions")),
		});

		try {
			const initialPrompt = session.systemPrompt;
			expect(initialPrompt).toContain(
				"Generic MCP connections are accessed through the pre-imported Python `mcp` object in the Python REPL, not as top-level native tool namespaces or installed Python skills.",
			);
			// Zero none+ready catalog rows exist today, so the enabled line is exactly the user-declared servers.
			expect(enabledServersLine(initialPrompt)).toBe("`filesystem`, `zebra`");
			expect(initialPrompt).toContain('await mcp.list_tools("filesystem")');
			expect(initialPrompt).toContain('await mcp.call_tool("filesystem", "<tool>", arguments)');
			for (const hidden of [
				"disabled",
				"projectOnly",
				"https://secret.example/mcp",
				"Authorization",
				"/secret/bin/filesystem",
				"/private/data",
				"/secret/cwd",
				"FILESYSTEM_SECRET",
				"reserved-secret",
			]) {
				expect(initialPrompt).not.toContain(hidden);
			}
			expect(initialPrompt).not.toContain("Enabled generic MCP servers: `linear`");

			const rebuildRuntime = vi.spyOn(
				session as unknown as { _rebuildRuntimeForAcpMcpServers(): void },
				"_rebuildRuntimeForAcpMcpServers",
			);
			session.replaceAcpMcpServers(
				[
					{
						name: "task",
						type: "http",
						url: "https://task-secret.example/mcp",
						headers: { Authorization: "Bearer task-secret" },
					},
				],
				"owner-a",
			);
			expect(enabledServersLine(session.systemPrompt)).toBe("`filesystem`, `zebra`");
			expect(session.systemPrompt).not.toContain('await mcp.list_tools("task")');
			expect(session.getActiveToolNames()).toEqual(expect.arrayContaining(["mcp_list_tools_task", "mcp_call_task"]));
			expect(session.systemPrompt).not.toContain("task-secret");
			rebuildRuntime.mockClear();
			const waitForIdle = vi.spyOn(session.agent, "waitForIdle");
			await session.releaseAcpMcpServers("unknown-owner", ["task"]);
			expect(waitForIdle).not.toHaveBeenCalled();
			const originalProvisioner = Reflect.get(session, "_ipythonKernelProvisioner");
			const execute = vi.fn(async (_code: string) => ({ status: "ok" }));
			Reflect.set(session, "_ipythonKernelProvisioner", { manager: { isRunning: true, execute } });
			await session.releaseAcpMcpServers("owner-a", ["task"]);
			Reflect.set(session, "_ipythonKernelProvisioner", originalProvisioner);
			expect(rebuildRuntime).not.toHaveBeenCalled();
			expect(execute).toHaveBeenCalledOnce();
			expect(execute.mock.calls[0]?.[0]).toContain("await _prime_mcp.reload(_prime_mcp_name)");
			expect(execute.mock.calls[0]?.[0]).toContain('["task"]');
			expect(enabledServersLine(session.systemPrompt)).toBe("`filesystem`, `zebra`");
			expect(session.getAllTools().map((tool) => tool.name)).not.toContain("mcp_call_task");
			expect(session.getActiveToolNames()).not.toContain("mcp_call_task");

			settingsManager.setGlobalMcpServer("added", { type: "stdio", command: "new-secret" });
			settingsManager.removeGlobalMcpServer("filesystem");
			await settingsManager.flush();
			await session.reload();

			expect(enabledServersLine(session.systemPrompt)).toBe("`added`, `zebra`");
			expect(session.systemPrompt).toContain('await mcp.list_tools("added")');
			expect(session.systemPrompt).not.toContain('await mcp.list_tools("filesystem")');
			expect(session.systemPrompt).not.toContain("new-secret");
		} finally {
			session.dispose();
		}
	});

	it("ENG-6108: activates a verified catalog connection in the live conversation after /plugins login", async () => {
		// A /plugins login must become usable in the current (daemon-backed) conversation without a restart: credentials
		// land in the shared credential store, the connection is verified with a real MCP handshake (token presence alone
		// is never Connected), and the session reload the picker triggers rebuilds the system prompt and serves the catalog
		// service through the generic mcp route.
		const tempDir = join(
			tmpdir(),
			`pi-session-catalog-activation-${Date.now()}-${Math.random().toString(36).slice(2)}`,
		);
		mkdirSync(tempDir, { recursive: true });
		cleanupPaths.push(tempDir);
		const faux = registerFauxProvider({ provider: "faux-eng6108" });
		unregisters.push(() => faux.unregister());
		const authStorage = AuthStorage.inMemory();
		const store = McpConnectionStore.open(join(tempDir, "mcp-connections.json"));
		// Pin a minimal catalog: this exercises connect-then-activate, not the merged catalog's breadth.
		const mcpManager = new McpManager({
			authStorage,
			connectionStore: store,
			getServiceCatalog: () => [
				{
					serviceId: "notion",
					label: "Notion",
					aliases: [],
					transport: { type: "http", url: "https://mcp.notion.com/mcp" },
					authStrategy: "oauth",
					setup: { status: "ready" },
					metadataReviewed: true,
					legacyBuiltin: true,
				},
			],
			noBackgroundVerification: true,
			probeConnection: async () => ({ ok: true, toolCount: 3 }),
		});
		const model = faux.getModel();
		const modelRegistry = ModelRegistry.inMemory(authStorage);
		modelRegistry.registerProvider(model.provider, {
			baseUrl: model.baseUrl,
			apiKey: "faux-key",
			api: faux.api,
			models: faux.models.map((registeredModel) => ({
				id: registeredModel.id,
				name: registeredModel.name,
				api: registeredModel.api,
				reasoning: registeredModel.reasoning,
				input: registeredModel.input,
				cost: registeredModel.cost,
				contextWindow: registeredModel.contextWindow,
				maxTokens: registeredModel.maxTokens,
				baseUrl: registeredModel.baseUrl,
			})),
		});
		const services = await createAgentSessionServices({
			cwd: tempDir,
			agentDir: join(tempDir, "agent"),
			authStorage,
			settingsManager: SettingsManager.inMemory(),
			modelRegistry,
			mcpManager,
			telemetryDisabled: true,
			noBuiltinHerdrReporter: true,
			resourceLoaderOptions: { noExtensions: true },
		});
		const { session } = await createAgentSessionFromServices({
			services,
			sessionManager: SessionManager.inMemory(),
			model,
		});
		try {
			expect(session.agent.state.systemPrompt).not.toContain("Enabled generic MCP servers");
			expect(services.mcpManager.getDisabledBuiltinSkillOverrides()).toContain("-notion/SKILL.md");

			// The /plugins connect flow, minus the UI: browser OAuth writes the
			// shared credential, then the host verifies with a real handshake.
			authStorage.set("mcp:notion", {
				type: "oauth",
				access: "notion-access",
				refresh: "notion-refresh",
				expires: Date.now() + 3600_000,
				endpoint: "https://mcp.notion.com/mcp",
			});
			const record = await services.mcpManager.verifyConnection("notion");
			expect(record.status).toBe("connected");

			// The picker triggers the same session reload the interactive client performs: the prompt now
			// advertises the service and the authored skill override clears.
			await session.reload();
			const promptAfter = session.agent.state.systemPrompt;
			expect(promptAfter).toContain("Enabled generic MCP servers");
			expect(promptAfter).toContain('await mcp.list_tools("notion")');
			expect(services.mcpManager.getDisabledBuiltinSkillOverrides()).not.toContain("-notion/SKILL.md");
		} finally {
			session.dispose();
		}
	});

	it("forwards daemon-backed agent message controllers into AgentSession", async () => {
		const tempDir = join(tmpdir(), `pi-session-services-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		mkdirSync(tempDir, { recursive: true });
		cleanupPaths.push(tempDir);

		const faux = registerFauxProvider();
		unregisters.push(() => faux.unregister());

		const authStorage = AuthStorage.inMemory();
		authStorage.setRuntimeApiKey(faux.getModel().provider, "faux-key");
		const services = await createAgentSessionServices({
			cwd: tempDir,
			agentDir: tempDir,
			authStorage,
			resourceLoaderOptions: {
				noPromptTemplates: true,
				noThemes: true,
				skillsOverride: () => ({
					skills: [
						{
							name: AGENT_MESSAGE_SKILL_NAME,
							description: "hidden agent message skill",
							filePath: "<test:agent-message>",
							baseDir: tempDir,
							sourceInfo: createSyntheticSourceInfo("<test:agent-message>", { source: "test" }),
							disableModelInvocation: true,
							kind: "python" as const,
							python: {
								importName: "agent_message",
								packagePath: tempDir,
								pyprojectPath: join(tempDir, "pyproject.toml"),
							},
						},
					],
					diagnostics: [],
				}),
			},
		});
		services.modelRegistry.registerProvider(faux.getModel().provider, {
			baseUrl: faux.getModel().baseUrl,
			apiKey: "faux-key",
			api: faux.api,
			models: faux.models,
		});

		const agentMessageController: AgentSessionMessageController = {
			listAgents: () => ({
				current: { activeSessionId: "current", sessionId: "session-current", runtimeKind: "top-level" },
				agents: [
					{
						activeSessionId: "worker",
						sessionId: "session-worker",
						runtimeKind: "top-level",
						cwd: tempDir,
						isStreaming: false,
						unfinishedActionCount: 0,
					},
				],
			}),
			sendAgentMessage: async () => {
				throw new Error("not used");
			},
		};

		const { session } = await createAgentSessionFromServices({
			services,
			sessionManager: SessionManager.create(tempDir, join(tempDir, "sessions")),
			model: faux.getModel(),
			agentMessageController,
		});

		try {
			expect(() => session.handleAgentMessageHostRequest("agent_message.list")).toThrow(
				"unknown agent message request",
			);
			expect(
				(
					session as unknown as {
						_createKernelHostHandlers(): Record<string, unknown>;
					}
				)._createKernelHostHandlers(),
			).not.toHaveProperty("agent_message.send");
		} finally {
			session.dispose();
		}
	});

	it("hides daemon-backed orchestration skills unless their host bridges are available", async () => {
		const tempDir = join(tmpdir(), `pi-session-skills-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		mkdirSync(tempDir, { recursive: true });
		cleanupPaths.push(tempDir);

		const authStorage = AuthStorage.inMemory();
		const services = await createAgentSessionServices({
			cwd: tempDir,
			agentDir: tempDir,
			authStorage,
			resourceLoaderOptions: {
				noPromptTemplates: true,
				noThemes: true,
			},
		});

		const createSession = async (options: Parameters<typeof createAgentSessionFromServices>[0]) => {
			const { session } = await createAgentSessionFromServices(options);
			return session;
		};
		const visibleSkillNames = (session: unknown) =>
			(
				session as {
					_modelVisibleSkills(): Array<{ name: string }>;
				}
			)
				._modelVisibleSkills()
				.map((skill) => skill.name);
		const kernelHostHandlers = (session: unknown) =>
			(
				session as {
					_createKernelHostHandlers(): Record<string, unknown>;
				}
			)._createKernelHostHandlers();

		const withoutControllers = await createSession({
			services,
			sessionManager: SessionManager.create(tempDir, join(tempDir, "sessions-without")),
		});
		try {
			expect(visibleSkillNames(withoutControllers)).not.toContain(AGENT_MESSAGE_SKILL_NAME);
			expect(visibleSkillNames(withoutControllers)).not.toContain(AGENT_OBSERVE_SKILL_NAME);
		} finally {
			withoutControllers.dispose();
		}

		const agentObserveController: AgentObserveController = {
			listAgents: () => ({
				current: {
					activeSessionId: "current",
					sessionId: "session-current",
					runtimeKind: "top-level",
					cwd: tempDir,
					status: "idle",
					isCurrent: true,
					isStreaming: false,
					isCompacting: false,
					attachedClients: 1,
					messageCount: 0,
					queuedCount: 0,
					isSessionActive: false,
				},
				agents: [],
			}),
			getAgent: () => {
				throw new Error("not used");
			},
			recentMessages: () => {
				throw new Error("not used");
			},
		};
		const withControllers = await createSession({
			services,
			sessionManager: SessionManager.create(tempDir, join(tempDir, "sessions-with")),
			agentObserveController,
		});
		try {
			expect(visibleSkillNames(withControllers)).toContain(AGENT_OBSERVE_SKILL_NAME);
			expect(visibleSkillNames(withControllers)).not.toContain(AGENT_MESSAGE_SKILL_NAME);
		} finally {
			withControllers.dispose();
		}

		const agentMessageController: AgentSessionMessageController = {
			listAgents: () => ({
				current: { activeSessionId: "current", sessionId: "session-current" },
				agents: [],
			}),
			sendAgentMessage: async () => {
				throw new Error("not used");
			},
		};
		const withMessageController = await createSession({
			services,
			sessionManager: SessionManager.create(tempDir, join(tempDir, "sessions-with-message")),
			agentMessageController,
		});
		try {
			expect(visibleSkillNames(withMessageController)).toContain(AGENT_MESSAGE_SKILL_NAME);
			expect(kernelHostHandlers(withMessageController)).toHaveProperty("agent_message.send");
		} finally {
			withMessageController.dispose();
		}
	});
});
