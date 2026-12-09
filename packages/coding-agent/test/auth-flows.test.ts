import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resetOAuthProviders } from "@earendil-works/pi-ai/oauth";
import { type Component, Container, type OverlayHandle, Text, type TUI } from "@earendil-works/pi-tui";
import stripAnsi from "strip-ansi";
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { ENV_AGENT_DIR } from "../src/config.js";
import { createAgentSessionServices } from "../src/core/agent-session-services.js";
import { AuthStorage } from "../src/core/auth-storage.js";
import type { McpRemoveAccountResult } from "../src/core/mcp/connection-store.js";
import { ModelRegistry } from "../src/core/model-registry.js";
import { PRIME_INFERENCE_PROVIDER_ID } from "../src/core/prime-inference-auth.js";
import { createAgentSession } from "../src/core/sdk.js";
import { SessionManager } from "../src/core/session-manager.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import type { AuthenticationResult } from "../src/modes/interactive/auth-flows.js";
import { ProviderAuthFlows, type ProviderAuthFlowsHost } from "../src/modes/interactive/auth-flows.js";
import { ConfigurationMenuComponent } from "../src/modes/interactive/components/configuration-menu.js";
import { ExtensionSelectorComponent } from "../src/modes/interactive/components/extension-selector.js";
import { LoginDialogComponent } from "../src/modes/interactive/components/login-dialog.js";
import { OAuthSelectorComponent } from "../src/modes/interactive/components/oauth-selector.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";
import { createDeferred } from "./suite/scheduling.js";

function jsonResponse(body: unknown, status: number = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"Content-Type": "application/json",
		},
	});
}

function createOverlayHandle(): OverlayHandle {
	return {
		hide: vi.fn(),
		setHidden: vi.fn(),
		isHidden: () => false,
		focus: vi.fn(),
		unfocus: vi.fn(),
		isFocused: () => true,
	};
}

function createFakeTui(overlays: Component[] = []): TUI {
	return {
		terminal: { columns: 80, rows: 24 },
		requestRender: vi.fn(),
		showOverlay: vi.fn((component: Component) => {
			overlays.push(component);
			return createOverlayHandle();
		}),
	} as unknown as TUI;
}

function createHost(authStorage: AuthStorage): {
	host: ProviderAuthFlowsHost;
	statusMessages: string[];
	errorMessages: string[];
	overlays: Component[];
	panels: Component[];
} {
	const statusMessages: string[] = [];
	const errorMessages: string[] = [];
	const overlays: Component[] = [];
	const panels: Component[] = [];
	const modelRegistry = {
		authStorage,
		refresh: vi.fn(),
		getAll: () => [],
		getProviderDisplayName: (providerId: string) => providerId,
		getProviderAuthStatus: (providerId: string) => authStorage.getAuthStatus(providerId),
	} as unknown as ModelRegistry;

	return {
		host: {
			ui: createFakeTui(overlays),
			modelRegistry,
			showStatus: (message) => statusMessages.push(message),
			showError: (message) => errorMessages.push(message),
			showAuthPanel: (component) => {
				panels.push(component);
				return () => {
					const index = panels.lastIndexOf(component);
					if (index !== -1) {
						panels.splice(index, 1);
					}
				};
			},
			getAuthPanelRows: () => 24,
			getAvailableModels: async () => [],
		},
		statusMessages,
		errorMessages,
		overlays,
		panels,
	};
}

describe("Prime login completion guard", () => {
	it("does not complete the Prime login after the dialog was aborted", async () => {
		const onAuthChanged = vi.fn();
		const host = {
			modelRegistry: { refresh: vi.fn(), authStorage: { setPrimeInferenceApiKey: vi.fn() } },
			onAuthChanged,
			isOnboardingSurface: () => true,
		};
		const flows = new ProviderAuthFlows(host as never);
		const complete = (
			flows as unknown as {
				completePrimeInferenceLogin: (
					apiKey: string,
					dialog: unknown,
					close: () => void,
					team?: unknown,
				) => Promise<AuthenticationResult>;
			}
		).completePrimeInferenceLogin;
		const controller = new AbortController();
		controller.abort();
		const dialog = { signal: controller.signal } as never;
		const select = vi
			.spyOn(
				flows as unknown as { selectPrimeInferenceTeam: () => Promise<string | undefined> },
				"selectPrimeInferenceTeam",
			)
			.mockResolvedValue(undefined);

		const result = await complete.call(flows, "key", dialog, () => {}, undefined);

		expect(result).toEqual({ status: "cancelled" });
		expect(onAuthChanged).not.toHaveBeenCalled();
		expect(host.modelRegistry.refresh).not.toHaveBeenCalled();
		expect(select).toHaveBeenCalledOnce();
	});
});

describe("ProviderAuthFlows", () => {
	let tempDir: string;
	let authJsonPath: string;
	let primeConfigPath: string;
	let originalHome: string | undefined;
	let originalPrimeTeamId: string | undefined;

	beforeAll(() => {
		initTheme("dark");
	});

	beforeEach(() => {
		resetOAuthProviders();
		vi.stubEnv("PRIME_AGENT_INFERENCE_API_BASE_URL", "");
		vi.stubEnv("PRIME_AGENT_INFERENCE_FRONTEND_URL", "");
		tempDir = join(tmpdir(), `pi-auth-flows-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		mkdirSync(tempDir, { recursive: true });
		authJsonPath = join(tempDir, "auth.json");
		primeConfigPath = join(tempDir, "prime-config.json");
		writeFileSync(authJsonPath, "{}");
		originalHome = process.env.HOME;
		originalPrimeTeamId = process.env.PRIME_TEAM_ID;
	});

	afterEach(() => {
		if (originalHome === undefined) {
			delete process.env.HOME;
		} else {
			process.env.HOME = originalHome;
		}
		if (originalPrimeTeamId === undefined) {
			delete process.env.PRIME_TEAM_ID;
		} else {
			process.env.PRIME_TEAM_ID = originalPrimeTeamId;
		}
		if (existsSync(tempDir)) {
			rmSync(tempDir, { recursive: true });
		}
		resetOAuthProviders();
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
	});

	it.each(["services", "sdk"])("imports CLI credentials through default %s", async (factory) => {
		process.env.HOME = tempDir;
		vi.stubEnv(ENV_AGENT_DIR, "");
		vi.stubEnv("PI_OFFLINE", "1");
		authJsonPath = join(tempDir, ".prime", "agent", "auth.json");
		primeConfigPath = join(tempDir, ".prime", "config.json");
		mkdirSync(join(tempDir, ".prime", "agent"), { recursive: true });
		process.env.PRIME_TEAM_ID = "env-team";
		writeFileSync(
			primeConfigPath,
			JSON.stringify({
				api_key: "prime-cli-key",
				team_id: "cli-team",
				team_name: "CLI Research",
				team_role: "admin",
			}),
		);
		writeFileSync(
			authJsonPath,
			JSON.stringify({
				[PRIME_INFERENCE_PROVIDER_ID]: {
					type: "api_key",
					key: "legacy-agent-key",
				},
			}),
		);
		const services = await createAgentSessionServices({
			cwd: tempDir,
			resourceLoaderOptions: { noExtensions: true },
		});
		let modelRegistry = services.modelRegistry;
		if (factory === "sdk") {
			const { session } = await createAgentSession({
				cwd: tempDir,
				resourceLoader: services.resourceLoader,
				sessionManager: SessionManager.inMemory(tempDir),
				noTools: "all",
			});
			onTestFinished(() => session.dispose());
			modelRegistry = session.modelRegistry;
		}
		const authStorage = modelRegistry.authStorage;
		expect(authStorage.getPrimeCliConfigPath()).toBe(primeConfigPath);
		const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
			jsonResponse({
				data: { scope: { inference: { write: true } } },
			}),
		);
		const { host, statusMessages, errorMessages } = createHost(authStorage);

		const result = await new ProviderAuthFlows({ ...host, modelRegistry }).runPrimeInferenceLogin();

		expect(errorMessages).toEqual([]);
		expect(result.status).toBe("success");
		expect(fetchMock).toHaveBeenCalledOnce();
		expect(statusMessages.join("\n")).toContain("Using team from PRIME_TEAM_ID.");

		const config = JSON.parse(readFileSync(primeConfigPath, "utf-8")) as Record<string, unknown>;
		expect(config.api_key).toBe("prime-cli-key");
		expect(config.team_id).toBe("cli-team");
		expect(config.team_name).toBe("CLI Research");
		expect(config.team_role).toBe("admin");
		expect(AuthStorage.create(authJsonPath).get(PRIME_INFERENCE_PROVIDER_ID)).toEqual({
			type: "api_key",
			key: "prime-cli-key",
			primeTeam: { teamId: "cli-team", name: "CLI Research", role: "admin" },
		});
		expect(statusMessages.join("\n")).not.toContain(primeConfigPath);
	});

	it("does not import default CLI credentials when CLI reuse is disabled", async () => {
		process.env.HOME = tempDir;
		const defaultPrimeDir = join(tempDir, ".prime");
		mkdirSync(defaultPrimeDir, { recursive: true });
		writeFileSync(join(defaultPrimeDir, "config.json"), JSON.stringify({ api_key: "prime-cli-key" }));
		const authStorage = AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
		const { host, overlays, panels } = createHost(authStorage);
		const result = new ProviderAuthFlows(host).runPrimeInferenceLogin();
		await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
		expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://api.primeintellect.ai/api/v1/auth_challenge/generate");
		panels[0]?.handleInput?.("\x1b");
		await expect(result).resolves.toEqual({ status: "cancelled" });
		expect(authStorage.has(PRIME_INFERENCE_PROVIDER_ID)).toBe(false);
		// The login dialog mounts inline in the host, never as an overlay.
		expect(overlays).toHaveLength(0);
	});

	it("the generic /logout route delegates MCP logouts whole before touching auth", async () => {
		const authStorage = AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		authStorage.set("mcp:acme-2", {
			type: "oauth",
			access: "real-for-acme-2",
			refresh: "r",
			expires: Date.now() + 3600_000,
			endpoint: "https://mcp.acme.test/mcp",
		});
		const { host, panels, statusMessages, errorMessages } = createHost(authStorage);
		const logout = vi.spyOn(authStorage, "logout");
		const delegated = vi.fn(async () => "removed" as McpRemoveAccountResult);
		(host as { onMcpAccountLogout?: unknown }).onMcpAccountLogout = delegated;

		const logoutResult = new ProviderAuthFlows(host).runLogout();
		expect(panels).toHaveLength(1); // #2331: the route selector mounts inline, not as an overlay
		for (const char of "acme-2") {
			panels[0]?.handleInput?.(char);
		}
		panels[0]?.handleInput?.("\r");
		await expect(logoutResult).resolves.toBe("mcp:acme-2");
		// The route never touched auth directly for the MCP id: the host-owned
		// critical section (store->auth) did everything.
		expect(logout).not.toHaveBeenCalled();
		expect(delegated).toHaveBeenCalledWith("mcp:acme-2");
		expect(errorMessages).toEqual([]);
		expect(statusMessages.join("\n")).toContain("Logged out of acme-2");
	});

	it("a failed MCP logout outcome reports the failure honestly instead of success", async () => {
		const authStorage = AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		authStorage.set("mcp:acme-2", {
			type: "oauth",
			access: "real-for-acme-2",
			refresh: "r",
			expires: Date.now() + 3600_000,
			endpoint: "https://mcp.acme.test/mcp",
		});
		const { host, panels, statusMessages, errorMessages } = createHost(authStorage);
		(host as { onMcpAccountLogout?: unknown }).onMcpAccountLogout = vi.fn(
			async () => "failed" as McpRemoveAccountResult,
		);

		const logoutResult = new ProviderAuthFlows(host).runLogout();
		expect(panels).toHaveLength(1); // #2331: the route selector mounts inline, not as an overlay
		for (const char of "acme-2") {
			panels[0]?.handleInput?.(char);
		}
		panels[0]?.handleInput?.("\r");
		await expect(logoutResult).resolves.toBeNull();
		expect(errorMessages.join("\n")).toContain("Logout failed");
		expect(statusMessages.join("\n")).not.toContain("Logged out of acme-2");
	});

	// The honest partial-state wording ("could not be saved... try again") is pinned ONCE at the removeAction seam in
	// mcp-activation-queue.test.ts ("a removeAccount whose record write fails after the logout reports the honest
	// partial state").

	it("the generic /login service option for an MCP account delegates to the guarded host hook", async () => {
		const authStorage = AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		const { host } = createHost(authStorage);
		const delegated = vi.fn(async () => ({
			status: "success" as const,
			providerId: "mcp:acme",
			providerName: "Acme",
			authType: "oauth" as const,
			kind: "service" as const,
		}));
		(host as { onMcpAccountLogin?: unknown }).onMcpAccountLogin = delegated;

		const result = await new ProviderAuthFlows(host).loginProvider({
			id: "mcp:acme",
			name: "Acme",
			authType: "oauth",
			category: "service",
		});

		// The MCP login went through the guarded hook — never a raw dialog writing the final credential directly.
		expect(delegated).toHaveBeenCalledWith("mcp:acme");
		expect(result.status).toBe("success");
	});

	it("an MCP login without a guarded host hook fails closed without opening a dialog", async () => {
		const { host, overlays, errorMessages } = createHost(
			AuthStorage.create(authJsonPath, { usePrimeCliConfig: false }),
		);
		const result = await new ProviderAuthFlows(host).loginProvider({
			id: "mcp:my--service",
			name: "My service",
			authType: "oauth",
			category: "service",
		});
		expect(result).toEqual({ status: "failed" });
		expect(overlays).toEqual([]);
		expect(errorMessages.join("\n")).toContain("guarded host");
	});

	it("an unresolvable MCP login reports an explicit failure — never a raw-dialog fallback", async () => {
		const authStorage = AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		const { host } = createHost(authStorage);
		const delegated = vi.fn(async () => ({ status: "failed" as const }));
		(host as { onMcpAccountLogin?: unknown }).onMcpAccountLogin = delegated;

		const result = await new ProviderAuthFlows(host).loginProvider({
			id: "mcp:acme",
			name: "Acme",
			authType: "oauth",
			category: "service",
		});

		// The hook OWNS every MCP login (including unresolvable names): its explicit failed outcome is the route's result —
		// no raw dialog ever writes the final credential directly.
		expect(delegated).toHaveBeenCalledWith("mcp:acme");
		expect(result).toEqual({ status: "failed" });
	});

	// A refused stale staged logout staying state-neutral is pinned at the STORE level in mcp-connection-store.test.ts
	// ("a staged-key logout queued behind a finalize-first move refuses fail-closed" and "a staged-key logout with a
	// bystander on the real key preserves the account shell") and at the resolution seam in
	// mcp-activation-queue.test.ts ("logoutMcpAccount resolves exact ids first...").

	it("non-MCP logouts stay unchanged: the route removes them directly", async () => {
		const authStorage = AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		authStorage.set("anthropic", { type: "api_key", key: "sk-ant-test" });
		const { host, panels, statusMessages } = createHost(authStorage);
		const delegated = vi.fn(async () => "removed" as McpRemoveAccountResult);
		(host as { onMcpAccountLogout?: unknown }).onMcpAccountLogout = delegated;
		const logout = vi.spyOn(authStorage, "logout");

		const logoutResult = new ProviderAuthFlows(host).runLogout();
		expect(panels).toHaveLength(1); // #2331: the route selector mounts inline, not as an overlay
		for (const char of "anthropic") {
			panels[0]?.handleInput?.(char);
		}
		panels[0]?.handleInput?.("\r");
		await expect(logoutResult).resolves.toBe("anthropic");
		expect(delegated).not.toHaveBeenCalled();
		expect(logout).toHaveBeenCalledWith("anthropic");
		expect(statusMessages.join("\n")).toContain("Removed stored API key for anthropic");
	});

	it("does not offer logout for credentials owned only by the Prime CLI", async () => {
		writeFileSync(primeConfigPath, JSON.stringify({ api_key: "prime-cli-key" }));
		const authStorage = AuthStorage.create(authJsonPath, { primeCliConfigPath: primeConfigPath });
		const { host, overlays, panels } = createHost(authStorage);
		await expect(new ProviderAuthFlows(host).runLogout()).resolves.toBeNull();
		expect(overlays).toHaveLength(0);
		expect(panels).toHaveLength(0);
		expect(JSON.parse(readFileSync(primeConfigPath, "utf-8"))).toEqual({ api_key: "prime-cli-key" });
	});

	it.each([undefined, "https://agent-api.example/api/v1/"])(
		"uses the Agent auth target for manual validation and teams (%s)",
		async (override) => {
			delete process.env.PRIME_TEAM_ID;
			if (override) vi.stubEnv("PRIME_AGENT_INFERENCE_API_BASE_URL", override);
			const baseUrl = override ? "https://agent-api.example" : "https://api.primeintellect.ai";
			const original = JSON.stringify({
				api_key: "dev-secret",
				base_url: "https://dev-api.example",
				team_id: "dev-team",
			});
			writeFileSync(primeConfigPath, original);
			const authStorage = AuthStorage.create(authJsonPath, { primeCliConfigPath: primeConfigPath });
			const urls: string[] = [];
			vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
				const url = String(input);
				urls.push(url);
				if (url === `${baseUrl}/api/v1/auth_challenge/generate`) throw new Error("browser unavailable");
				expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer manual-key");
				if (url === `${baseUrl}/api/v1/user/whoami`)
					return jsonResponse({ data: { scope: { inference: { write: true } } } });
				if (url === `${baseUrl}/api/v1/user/teams?offset=0&limit=100`)
					return jsonResponse({ data: [], total_count: 0 });
				throw new Error(`Unexpected URL: ${url}`);
			});
			const { host, overlays, panels, errorMessages } = createHost(authStorage);
			const result = new ProviderAuthFlows(host).runPrimeInferenceLogin();
			await vi.waitFor(() =>
				expect(stripAnsi(panels[0]?.render(80).join("\n") ?? "")).toContain("Paste a Prime API key below:"),
			);
			expect(overlays).toHaveLength(0);
			panels[0]?.handleInput?.("manual-key");
			panels[0]?.handleInput?.("\r");
			await expect(result).resolves.toMatchObject({ status: "success" });
			expect(errorMessages).toEqual([]);
			expect(urls).toEqual([
				`${baseUrl}/api/v1/auth_challenge/generate`,
				`${baseUrl}/api/v1/user/whoami`,
				`${baseUrl}/api/v1/user/teams?offset=0&limit=100`,
			]);
			expect(authStorage.get(PRIME_INFERENCE_PROVIDER_ID)).toEqual({
				type: "api_key",
				key: "manual-key",
				primeTeam: null,
			});
			expect(readFileSync(primeConfigPath, "utf8")).toBe(original);
		},
	);

	it("includes xAI subscription and API-key entries from the provider registry", () => {
		const { host } = createHost(AuthStorage.inMemory());
		const flows = new ProviderAuthFlows({
			...host,
			modelRegistry: ModelRegistry.inMemory(host.modelRegistry.authStorage),
		});

		expect(flows.getLoginProviderOptions().filter((provider) => provider.id === "xai")).toEqual([
			{ id: "xai", name: "xAI (Grok)", authType: "oauth" },
			{ id: "xai", name: "xAI (Grok)", authType: "api_key" },
		]);
	});

	it("opens login on the requested MCP Connections category", async () => {
		const authStorage = AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		const { host, overlays, panels } = createHost(authStorage);

		const loginResult = new ProviderAuthFlows(host).runLogin({ initialCategory: "service" });

		expect(overlays).toHaveLength(0);
		expect(panels).toHaveLength(1);
		expect(panels[0]).toBeInstanceOf(OAuthSelectorComponent);
		const output = stripAnsi(panels[0]?.render(80).join("\n") ?? "");
		expect(output).toContain("Serper (web search)");
		expect(output).toContain("You.com Eco (web search)");
		expect(output).not.toContain("Anthropic");
		panels[0]?.handleInput?.("\x1b");
		await expect(loginResult).resolves.toEqual({ status: "cancelled" });
		expect(panels).toHaveLength(0);
	});

	it("PAPI-46 /login and /logout keep Eco search credentials separate from the registered eco model and Serper", async () => {
		const authStorage = AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		const serper = { type: "api_key", key: "dummy-serper-key" } as const;
		const modelKey = "dummy-eco-model-key";
		const serviceId = "service:websearch:eco";
		authStorage.set("serper", serper);
		authStorage.set("eco", { type: "api_key", key: modelKey });
		const modelRegistry = ModelRegistry.inMemory(authStorage);
		modelRegistry.registerProvider("eco", {
			name: "Custom Eco Models",
			baseUrl: "https://eco-models.invalid/v1",
			api: "openai-completions",
			apiKey: "dummy-eco-config-key",
			models: [
				{
					id: "test-model",
					name: "Test Model",
					reasoning: false,
					input: ["text"],
					cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
					contextWindow: 4096,
					maxTokens: 1024,
				},
			],
		});
		const { host, panels, errorMessages } = createHost(authStorage);
		const authChanged = createDeferred();
		const flows = new ProviderAuthFlows({ ...host, modelRegistry, onAuthChanged: () => authChanged.resolve() });
		const editor = Object.assign(new Text(""), { getText: () => "", setText: () => {} });
		const editorContainer = new Container();
		editorContainer.addChild(editor);
		const defaultEditor: { onSubmit?: (text: string) => Promise<void> } = {};
		const mode = Object.assign(Object.create(InteractiveMode.prototype) as object, {
			editor,
			defaultEditor,
			editorContainer,
			ui: { ...host.ui, setFocus: vi.fn() },
			uiServices: { modelRegistry, settingsManager: SettingsManager.inMemory() },
			getCurrentModel: () => undefined,
			getScopedModelState: () => [],
			getCachedModelCandidates: () => [],
			getModelSelectorRefreshPromise: () => undefined,
			connectionConfiguredProviders: new Set<string>(),
			inputSubmissionGeneration: 0,
			inputSubmissionsPending: 0,
			pendingPromptStashReleases: [],
			promptStashState: {},
			clearShortcutGuide: () => {},
			createAuthFlows: () => flows,
			showError: host.showError,
		});
		const prototype = InteractiveMode.prototype as unknown as { setupEditorSubmitHandler(this: typeof mode): void };
		prototype.setupEditorSubmitHandler.call(mode);

		const loginDone = defaultEditor.onSubmit!("/login");
		const menu = editorContainer.children[0] as ConfigurationMenuComponent;
		expect(menu).toBeInstanceOf(ConfigurationMenuComponent);
		expect(menu.getActiveTab()).toBe("providers");
		menu.handleInput("Custom Eco Models");
		const providers = stripAnsi(menu.render(100).join("\n"));
		expect(providers).toContain("Custom Eco Models");
		expect(providers).not.toContain("You.com Eco (web search)");
		menu.setActiveTab("mcp-connections");
		const connections = stripAnsi(menu.render(100).join("\n"));
		expect(connections).toContain("You.com Eco (web search)");
		expect(connections).toContain("Serper (web search)");
		expect(connections).not.toContain("Custom Eco Models");
		menu.handleInput("You.com Eco");
		menu.handleInput("\r");

		const dialog = panels[0] as LoginDialogComponent;
		expect(dialog).toBeInstanceOf(LoginDialogComponent);
		const dialogOutput = stripAnsi(dialog.render(100).join("\n"));
		expect(dialogOutput).toMatch(/You\.com developer dashboard/);
		expect(dialogOutput).toContain("/settings");
		dialog.handleInput("dummy-eco-search-key");
		dialog.handleInput("\r");
		await authChanged.promise;
		menu.handleInput("\x1b");
		await loginDone;

		const readSaved = () => AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		await expect(modelRegistry.getApiKeyForProvider("eco")).resolves.toBe(modelKey);
		expect(readSaved().get(serviceId)).toEqual({ type: "api_key", key: "dummy-eco-search-key" });
		expect(readSaved().get("serper")).toEqual(serper);

		const logoutDone = defaultEditor.onSubmit!("/logout");
		const savedSelector = panels[0] as OAuthSelectorComponent;
		const savedProviders = stripAnsi(savedSelector.render(100).join("\n"));
		expect(savedProviders).toContain("Custom Eco Models");
		expect(savedProviders).not.toContain("You.com Eco (web search)");
		savedSelector.handleInput("\x1b[C");
		const savedServices = stripAnsi(savedSelector.render(100).join("\n"));
		expect(savedServices).toContain("You.com Eco (web search)");
		expect(savedServices).not.toContain("Custom Eco Models");
		savedSelector.handleInput("You.com Eco");
		savedSelector.handleInput("\r");
		await logoutDone;
		expect(readSaved().get(serviceId)).toBeUndefined();
		expect(readSaved().get("eco")).toEqual({ type: "api_key", key: modelKey });
		expect(readSaved().get("serper")).toEqual(serper);
		expect(errorMessages).toEqual([]);
	});

	it("PAPI-56: notifies model-provider API key replacement and logout after saving", async () => {
		const authStorage = AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		authStorage.set("xai", { type: "api_key", key: "old-test-key" });
		const { host, overlays, panels, statusMessages } = createHost(authStorage);
		const onAuthChanged = vi.fn((providerId?: string) => ({
			providerId,
			credential: providerId && AuthStorage.create(authJsonPath, { usePrimeCliConfig: false }).get(providerId),
		}));
		const flows = new ProviderAuthFlows({
			...host,
			onAuthChanged: (providerId) => {
				onAuthChanged(providerId);
			},
		});

		const promptReady = createDeferred<LoginDialogComponent>();
		const showPrompt = LoginDialogComponent.prototype.showPrompt;
		vi.spyOn(LoginDialogComponent.prototype, "showPrompt").mockImplementation(function (
			this: LoginDialogComponent,
			...args
		) {
			const answer = showPrompt.apply(this, args);
			promptReady.resolve(this);
			return answer;
		});
		const loginPromise = flows.loginProvider({
			id: "xai",
			name: "xAI (Grok)",
			authType: "api_key",
		});

		const dialog = await promptReady.promise;
		expect(panels[0]).toBe(dialog);
		expect(overlays).toHaveLength(0);
		dialog.handleInput("test-key");
		dialog.handleInput("\r");

		await expect(loginPromise).resolves.toMatchObject({ status: "success", providerId: "xai" });
		expect(panels).toHaveLength(0);
		expect(authStorage.get("xai")).toEqual({ type: "api_key", key: "test-key" });
		expect(statusMessages.join("\n")).toContain("Saved API key for xAI (Grok)");
		const logoutPromise = flows.runLogout();
		panels[0]?.handleInput?.("\r");
		await expect(logoutPromise).resolves.toBe("xai");
		expect(onAuthChanged.mock.calls).toEqual([["xai"], ["xai"]]);
		expect(onAuthChanged.mock.results.map(({ value }) => value.credential)).toEqual([
			{ type: "api_key", key: "test-key" },
			undefined,
		]);
	});

	it("restores the login dialog after an in-flow account selection", async () => {
		const authStorage = AuthStorage.create(authJsonPath, { usePrimeCliConfig: false });
		const { host, panels } = createHost(authStorage);
		const loginSpy = vi.spyOn(authStorage, "login").mockImplementation(async (_providerId, handlers) => {
			await handlers?.onSelect?.({
				message: "Choose an account",
				options: [
					{ id: "personal", label: "Personal" },
					{ id: "business", label: "Business" },
				],
			});
		});

		const loginPromise = new ProviderAuthFlows(host).loginProvider({
			id: "anthropic",
			name: "Anthropic",
			authType: "oauth",
		});

		await vi.waitFor(() => expect(panels).toHaveLength(2));
		expect(panels[0]).toBeInstanceOf(LoginDialogComponent);
		expect(panels[1]).toBeInstanceOf(ExtensionSelectorComponent);
		const selectorOutput = stripAnsi(panels[1]?.render(80).join("\n") ?? "");
		expect(selectorOutput).toContain("Choose an account");
		expect(selectorOutput).toContain("Personal");
		expect(selectorOutput).toContain("Business");

		panels[1]?.handleInput?.("\r");

		await expect(loginPromise).resolves.toMatchObject({ status: "success", providerId: "anthropic" });
		// Selecting an option unmounts the selector and restores the login dialog,
		// which is then unmounted when the flow finishes.
		expect(panels).toHaveLength(0);
		expect(loginSpy).toHaveBeenCalledOnce();
	});
});
