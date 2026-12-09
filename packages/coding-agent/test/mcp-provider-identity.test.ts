// ENG-6108 OAuth client identity wiring. The five provider registration sites must resolve the SAME identity
// (settings fields -> engine options) at login and refresh time; the engine pins client identity on stored
// credentials and refuses drift, so a mismatched factory breaks refresh spuriously. Offline: temporary files, denied
// fetch outside the mocked OAuth exchange, and synthetic credentials.

import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getOAuthProvider, resetOAuthProviders } from "@earendil-works/pi-ai/oauth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthStorage } from "../src/core/auth-storage.js";
import { McpConnectionStore } from "../src/core/mcp/connection-store.js";
import { McpManager } from "../src/core/mcp/mcp-manager.js";
import { createConfiguredMcpProvider, resolveMcpOAuthIdentity } from "../src/core/mcp/service-catalog.js";
import { type McpServerConfig, SettingsManager } from "../src/core/settings-manager.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";

const createProviderMock = vi.hoisted(() => vi.fn());
vi.mock("@earendil-works/pi-ai/mcp", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@earendil-works/pi-ai/mcp")>();
	return {
		...actual,
		createMcpOAuthProvider: ((config: unknown) => {
			createProviderMock(config);
			// The real provider keeps every downstream behavior intact.
			return actual.createMcpOAuthProvider(config as never);
		}) as typeof actual.createMcpOAuthProvider,
	};
});

const IDENTITY_CONFIG: McpServerConfig = {
	type: "http",
	url: "https://mcp.acme.test/mcp",
	oauth: true,
	oauthClientId: "my-client",
	oauthClientSecretEnvVar: "ACME_IDENTITY_SECRET",
	oauthClientMetadataUrl: "https://mcp.acme.test/.well-known/client-metadata",
	oauthScopes: ["read", "write"],
};

describe("ENG-6108 OAuth client identity wiring", () => {
	let tempDir: string;
	let realFetch: typeof globalThis.fetch;

	beforeEach(() => {
		tempDir = mkdtempSync(join(tmpdir(), "mcp-identity-"));
		process.env.ACME_IDENTITY_SECRET = "configured-secret";
		createProviderMock.mockClear();
		resetOAuthProviders();
		realFetch = globalThis.fetch;
		globalThis.fetch = (() => {
			throw new Error("unexpected network fetch in offline mcp identity test");
		}) as typeof fetch;
	});

	afterEach(() => {
		delete process.env.ACME_IDENTITY_SECRET;
		globalThis.fetch = realFetch;
		resetOAuthProviders();
		rmSync(tempDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
	});

	function providerConfigs(): Array<Record<string, unknown>> {
		return createProviderMock.mock.calls.map((call) => call[0] as Record<string, unknown>);
	}

	// The resolver itself (configured identity, fail-closed missing secret, non-OAuth configs staying empty) is pinned
	// in mcp-service-catalog.test.ts ("resolves a configured OAuth client identity with fail-closed secret semantics"
	// and neighbors).

	it("factory maps identity onto engine options: settings scopes win, catalog scopes fill otherwise", () => {
		createConfiguredMcpProvider({
			server: "acme",
			label: "Acme",
			url: "https://mcp.acme.test/mcp",
			identity: resolveMcpOAuthIdentity(IDENTITY_CONFIG),
			reviewedScopes: ["catalog-only"],
			clientRegistration: "pre-registered",
		});
		expect(providerConfigs()).toEqual([
			{
				server: "acme",
				label: "Acme",
				url: "https://mcp.acme.test/mcp",
				clientId: "my-client",
				clientSecret: "configured-secret",
				clientMetadataUrl: "https://mcp.acme.test/.well-known/client-metadata",
				scopes: "read write",
				clientRegistration: "pre-registered",
			},
		]);
	});

	it("PAPI-48 uses the exact Slack redirect URI from settings for authorization and code exchange", async () => {
		const origin = "https://mcp.slack.com";
		const url = `${origin}/mcp`;
		const redirectUri = "http://localhost:3118/callback";
		const settings = SettingsManager.inMemory({
			mcpServers: {
				slack: { type: "http", url, oauth: true, oauthClientId: "slack-client", oauthRedirectUri: redirectUri },
			},
		});
		const provider = createConfiguredMcpProvider({
			server: "slack",
			url,
			identity: resolveMcpOAuthIdentity(settings.getGlobalMcpServers()?.slack),
		});

		const exchangeUrl = `${origin}/token`;
		globalThis.fetch = async (input, init) => {
			switch (String(input)) {
				case url:
					return new Response(null, { status: 401 });
				case `${origin}/.well-known/oauth-protected-resource/mcp`:
					return Response.json({ resource: url, authorization_servers: [origin] });
				case `${origin}/.well-known/oauth-authorization-server`:
					return Response.json({
						issuer: origin,
						authorization_endpoint: `${origin}/authorize`,
						token_endpoint: exchangeUrl,
						response_types_supported: ["code"],
						token_endpoint_auth_methods_supported: ["none"],
					});
				case exchangeUrl:
					expect(init?.method).toBe("POST");
					expect(new URLSearchParams(String(init?.body)).get("redirect_uri")).toBe(redirectUri);
					return Response.json({ access_token: "slack-access", token_type: "Bearer", expires_in: 3600 });
				default:
					throw new Error(`Unexpected offline OAuth request: ${input}`);
			}
		};
		const listen = vi.spyOn(Server.prototype, "listen").mockImplementation(function (this: Server, ...args) {
			const onListening = args.at(-1);
			if (typeof onListening !== "function") throw new Error("Expected an OAuth listen callback");
			onListening();
			return this;
		});
		const close = vi.spyOn(Server.prototype, "close").mockImplementation(function (this: Server) {
			return this;
		});
		try {
			let state: string | null = null;
			const creds = await provider.login({
				onAuth: ({ url }) => {
					const params = new URL(url).searchParams;
					expect(params.get("client_id")).toBe("slack-client");
					expect(params.get("redirect_uri")).toBe(redirectUri);
					state = params.get("state");
				},
				onPrompt: async () => {
					throw new Error("Expected a manual callback URL paste");
				},
				onManualCodeInput: async () => {
					return `${redirectUri}?code=slack-code&state=${state}`;
				},
			});
			expect(creds.access).toBe("slack-access");
		} finally {
			close.mockRestore();
			listen.mockRestore();
		}
	});

	it.each([
		{ issuer: "https://accounts.google.com", consent: "consent", access: "offline" },
		{ issuer: "https://accounts.google.com.example.test", consent: null, access: null },
	])("PAPI-49 requests offline consent only for the Google issuer ($issuer)", async ({ issuer, consent, access }) => {
		const url = "https://sheetsmcp.googleapis.com/mcp/v1";
		const exchangeUrl = `${issuer}/token`;
		const redirectUri = "http://localhost:8719/callback";
		const scopes = ["https://www.googleapis.com/auth/drive.readonly", "https://www.googleapis.com/auth/spreadsheets"];
		const settings = SettingsManager.inMemory({
			mcpServers: {
				workspace: {
					type: "http",
					url,
					oauth: true,
					oauthClientId: "workspace-client",
					oauthRedirectUri: redirectUri,
					oauthClientSecretEnvVar: "ACME_IDENTITY_SECRET",
					oauthScopes: scopes,
				},
			},
		});
		const provider = createConfiguredMcpProvider({
			server: "workspace",
			url,
			identity: resolveMcpOAuthIdentity(settings.getGlobalMcpServers()?.workspace),
		});
		globalThis.fetch = async (input, init) => {
			switch (String(input)) {
				case url:
					return new Response(null, { status: 401 });
				case "https://sheetsmcp.googleapis.com/.well-known/oauth-protected-resource/mcp/v1":
					return Response.json({
						resource: url,
						authorization_servers: [issuer],
						scopes_supported: [...scopes, "extra"],
					});
				case `${issuer}/.well-known/oauth-authorization-server`:
					return Response.json({
						issuer,
						authorization_endpoint: `${issuer}/authorize`,
						token_endpoint: exchangeUrl,
						response_types_supported: ["code"],
						token_endpoint_auth_methods_supported: ["client_secret_post"],
					});
				case exchangeUrl:
					expect(init?.method).toBe("POST");
					expect(new URLSearchParams(String(init?.body)).get("client_secret")).toBe("configured-secret");
					return Response.json({ access_token: "fixture-access", token_type: "Bearer", expires_in: 3600 });
				default:
					throw new Error(`Unexpected offline OAuth request: ${input}`);
			}
		};
		const listen = vi.spyOn(Server.prototype, "listen").mockImplementation(function (this: Server, ...args) {
			const onListening = args.at(-1);
			if (typeof onListening !== "function") throw new Error("Expected an OAuth listen callback");
			onListening();
			return this;
		});
		const close = vi.spyOn(Server.prototype, "close").mockImplementation(function (this: Server) {
			return this;
		});
		try {
			let authUrl = "";
			const creds = await provider.login({
				onAuth: ({ url }) => {
					authUrl = url;
				},
				onPrompt: async () => {
					throw new Error("Expected a manual callback URL paste");
				},
				onManualCodeInput: async () =>
					`${redirectUri}?code=fixture-code&state=${new URL(authUrl).searchParams.get("state")}`,
			});
			const params = new URL(authUrl).searchParams;
			expect(params.get("scope")).toBe(scopes.join(" "));
			expect(params.has("client_secret")).toBe(false);
			expect(authUrl).not.toContain("configured-secret");
			expect(creds.access).toBe("fixture-access");
			expect(params.get("access_type")).toBe(access);
			expect(params.get("prompt")).toBe(consent);
		} finally {
			close.mockRestore();
			listen.mockRestore();
		}
	});

	it.each([
		"https://mcp.slack.com/mcp/",
		"https://mcp.slack.com/mcp?tenant=custom",
		"https://mcp.slack.com.example.test/mcp",
		"https://mcp.acme.test/mcp",
	])("PAPI-78 does not send the Slack public client to %s", async (url) => {
		const origin = new URL(url).origin;
		globalThis.fetch = async (input) => {
			if (String(input) === url) return new Response(null, { status: 401 });
			if (String(input).includes("/.well-known/oauth-protected-resource")) {
				return Response.json({ resource: url, authorization_servers: [origin] });
			}
			if (String(input) === `${origin}/.well-known/oauth-authorization-server`) {
				return Response.json({
					issuer: origin,
					authorization_endpoint: `${origin}/authorize`,
					token_endpoint: `${origin}/token`,
					response_types_supported: ["code"],
				});
			}
			throw new Error(`Unexpected offline discovery request: ${input}`);
		};
		const listen = vi.spyOn(Server.prototype, "listen").mockImplementation(function (this: Server, ...args) {
			const onListening = args.at(-1);
			if (typeof onListening !== "function") throw new Error("Expected OAuth listen callback");
			onListening();
			return this;
		});
		const close = vi.spyOn(Server.prototype, "close").mockImplementation(function (this: Server) {
			return this;
		});
		try {
			await expect(
				createConfiguredMcpProvider({ server: "slack", url }).login({
					onAuth: () => {
						throw new Error("Unexpected Slack client authorization");
					},
					onPrompt: async () => {
						throw new Error("Unexpected prompt");
					},
				}),
			).rejects.toThrow("no clientId was configured");
		} finally {
			close.mockRestore();
			listen.mockRestore();
		}
	});

	it("PAPI-78 connects Slack without settings and refreshes its saved public-client grant", async () => {
		const origin = "https://mcp.slack.com";
		const endpoint = `${origin}/mcp`;
		const clientId = "1601185624273.8899143856786";
		const redirectUri = "http://localhost:3118/callback";
		const authStorage = AuthStorage.create(join(tempDir, "auth.json"));
		const store = McpConnectionStore.open(join(tempDir, "mcp-connections.json"));
		const settingsManager = SettingsManager.inMemory({});
		let authorization: URLSearchParams | undefined;
		const tokenGrants: string[] = [];
		globalThis.fetch = async (input, init) => {
			const url = String(input);
			if (url === endpoint) {
				if (new Headers(init?.headers).get("authorization") !== "Bearer slack-access") {
					return new Response(null, { status: 401 });
				}
				if (init?.method !== "POST") return new Response(null, { status: 405 });
				const request = JSON.parse(String(init.body)) as { id?: number; method: string };
				if (request.method === "notifications/initialized") return new Response(null, { status: 202 });
				if (request.method === "initialize") {
					return Response.json({
						jsonrpc: "2.0",
						id: request.id,
						result: {
							protocolVersion: "2025-03-26",
							capabilities: { tools: {} },
							serverInfo: { name: "offline-slack", version: "1" },
						},
					});
				}
				if (request.method === "tools/list") {
					return Response.json({
						jsonrpc: "2.0",
						id: request.id,
						result: { tools: [{ name: "search", inputSchema: { type: "object" } }] },
					});
				}
				throw new Error(`Unexpected MCP method: ${request.method}`);
			}
			if (url === `${origin}/.well-known/oauth-protected-resource/mcp`) {
				return Response.json({ resource: endpoint, authorization_servers: [origin] });
			}
			if (url === `${origin}/.well-known/oauth-authorization-server`) {
				return Response.json({
					issuer: origin,
					authorization_endpoint: `${origin}/authorize`,
					token_endpoint: `${origin}/token`,
					registration_endpoint: `${origin}/register`,
					response_types_supported: ["code"],
					code_challenge_methods_supported: ["S256"],
					token_endpoint_auth_methods_supported: ["none"],
				});
			}
			if (url === `${origin}/token`) {
				const params = new URLSearchParams(String(init?.body));
				expect(params.get("client_id")).toBe(clientId);
				expect(params.has("client_secret")).toBe(false);
				expect(new Headers(init?.headers).has("authorization")).toBe(false);
				const grant = params.get("grant_type")!;
				tokenGrants.push(grant);
				if (grant === "authorization_code") {
					expect(params.get("redirect_uri")).toBe(redirectUri);
					expect(params.get("code")).toBe("slack-code");
					const verifier = params.get("code_verifier")!;
					expect(createHash("sha256").update(verifier).digest("base64url")).toBe(
						authorization?.get("code_challenge"),
					);
					expect(verifier).not.toBe(authorization?.get("state"));
				} else {
					expect(grant).toBe("refresh_token");
					expect(params.get("refresh_token")).toBe("slack-refresh");
				}
				return Response.json({
					access_token: "slack-access",
					refresh_token: "slack-refresh",
					token_type: "Bearer",
					expires_in: 3600,
				});
			}
			throw new Error(`Unexpected offline OAuth request: ${url}`);
		};
		const listen = vi.spyOn(Server.prototype, "listen").mockImplementation(function (this: Server, ...args) {
			expect(args[0]).toBe(3118);
			const onListening = args.at(-1);
			if (typeof onListening !== "function") throw new Error("Expected OAuth listen callback");
			onListening();
			return this;
		});
		const close = vi.spyOn(Server.prototype, "close").mockImplementation(function (this: Server) {
			return this;
		});
		try {
			const fake = {
				mcpConnectionStore: store,
				modelRegistry: { authStorage },
				settingsManager,
				createAuthFlows: () => ({
					runMcpLogin: async (serverId: string) => {
						const provider = getOAuthProvider(`mcp:${serverId}`);
						if (!provider) throw new Error("Missing staged Slack provider");
						const credential = await provider.login({
							onAuth: ({ url }) => {
								authorization = new URL(url).searchParams;
								expect(authorization.get("client_id")).toBe(clientId);
								expect(authorization.get("redirect_uri")).toBe(redirectUri);
								expect(authorization.get("code_challenge_method")).toBe("S256");
								expect(authorization.get("state")).toBeTruthy();
							},
							onPrompt: async () => {
								throw new Error("Expected manual callback paste");
							},
							onManualCodeInput: async () =>
								`${redirectUri}?code=slack-code&state=${authorization?.get("state")}`,
						});
						authStorage.set(`mcp:${serverId}`, { type: "oauth", ...credential });
						return { status: "success" };
					},
				}),
				ui: { requestRender: vi.fn() },
				uiServices: { settingsManager },
				showStatus: vi.fn(),
				showWarning: vi.fn(),
				showError: vi.fn(),
				isAgentStreaming: () => false,
				isAgentCompacting: () => false,
				handleReloadCommand: vi.fn(async () => true),
			} as unknown as Record<string, unknown>;
			Object.setPrototypeOf(fake, InteractiveMode.prototype);
			const outcome = await (
				fake as unknown as {
					connectMcpAccountByName: (name: string) => Promise<{ resolved: boolean; result: { status: string } }>;
				}
			).connectMcpAccountByName("slack");
			expect(outcome).toMatchObject({ resolved: true, result: { status: "success" } });
			expect(McpConnectionStore.open(join(tempDir, "mcp-connections.json")).get("slack")).toMatchObject({
				status: "connected",
				endpoint,
				toolCount: 1,
			});
			expect(AuthStorage.create(join(tempDir, "auth.json")).get("mcp:slack")).toMatchObject({
				type: "oauth",
				clientId,
				clientRegistration: "pre-registered",
				endpoint,
			});
			expect(authStorage.list().filter((id) => id.includes("--"))).toEqual([]);
			const saved = authStorage.get("mcp:slack");
			if (saved?.type !== "oauth") throw new Error("Expected saved Slack grant");
			expect(saved.clientSecret).toBeUndefined();
			authStorage.set("mcp:slack", { ...saved, expires: Date.now() - 1 });
			const manager = new McpManager({ authStorage, connectionStore: store, noBackgroundVerification: true });
			await manager.hostHandlers()["mcp.refresh"]({ server: "slack" });
			expect(tokenGrants).toEqual(["authorization_code", "refresh_token"]);
			expect(settingsManager.getGlobalMcpServers()).toBeUndefined();
		} finally {
			close.mockRestore();
			listen.mockRestore();
		}
	});

	it("PAPI-78 guarded Connect uses the explicit local Slack catalog endpoint and no Slack public identity", async () => {
		const endpoint = "https://local-slack.test/mcp";
		const catalogPath = join(tempDir, "local-services.json");
		writeFileSync(
			catalogPath,
			JSON.stringify({
				version: 1,
				entries: [
					{
						server: "slack",
						service: "slack",
						label: "Local Slack",
						url: endpoint,
						aliases: [],
						transport: { type: "http", url: endpoint },
						auth: { strategy: "oauth", clientRegistration: "dynamic" },
						setup: { status: "ready" },
						verification: { status: "unverified" },
						legacyBuiltin: false,
						provenance: [{ source: "user" }],
					},
				],
			}),
		);
		const authStorage = AuthStorage.create(join(tempDir, "auth.json"));
		const store = McpConnectionStore.open(join(tempDir, "mcp-connections.json"));
		const settingsManager = SettingsManager.inMemory({ mcpCatalogSources: [catalogPath] });
		const probed: string[] = [];
		globalThis.fetch = async (input, init) => {
			if (String(input) !== endpoint) throw new Error(`Unexpected offline endpoint: ${input}`);
			expect(new Headers(init?.headers).get("authorization")).toBe("Bearer local-access");
			const request = JSON.parse(String(init?.body)) as { id?: number; method: string };
			probed.push(request.method);
			if (request.method === "notifications/initialized") return new Response(null, { status: 202 });
			if (request.method === "initialize") {
				return Response.json({
					jsonrpc: "2.0",
					id: request.id,
					result: {
						protocolVersion: "2025-03-26",
						capabilities: { tools: {} },
						serverInfo: { name: "local", version: "1" },
					},
				});
			}
			if (request.method === "tools/list") {
				return Response.json({ jsonrpc: "2.0", id: request.id, result: { tools: [] } });
			}
			throw new Error(`Unexpected MCP method: ${request.method}`);
		};
		const fake = {
			mcpConnectionStore: store,
			modelRegistry: { authStorage },
			settingsManager,
			createAuthFlows: () => ({
				runMcpLogin: async (serverId: string) => {
					authStorage.set(`mcp:${serverId}`, {
						type: "oauth",
						access: "local-access",
						refresh: "r",
						expires: Date.now() + 3600_000,
						endpoint,
					});
					return { status: "success" };
				},
			}),
			ui: { requestRender: vi.fn() },
			uiServices: { settingsManager },
			showStatus: vi.fn(),
			showWarning: vi.fn(),
			showError: vi.fn(),
			isAgentStreaming: () => false,
			isAgentCompacting: () => false,
			handleReloadCommand: vi.fn(async () => true),
		} as unknown as Record<string, unknown>;
		Object.setPrototypeOf(fake, InteractiveMode.prototype);
		const outcome = await (
			fake as unknown as {
				connectMcpAccountByName: (name: string) => Promise<{ resolved: boolean; result: { status: string } }>;
			}
		).connectMcpAccountByName("slack");
		expect(outcome).toMatchObject({ resolved: true, result: { status: "success" } });
		expect(store.get("slack")).toMatchObject({ endpoint, status: "connected", toolCount: 0 });
		expect(probed).toEqual(["initialize", "notifications/initialized", "tools/list"]);
		const configs = providerConfigs().filter((config) => String(config.server).startsWith("slack"));
		expect(configs).toHaveLength(2);
		for (const config of configs) {
			expect(config.url).toBe(endpoint);
			expect(config.clientId).toBeUndefined();
			expect(config.redirectUri).toBeUndefined();
		}
		expect(authStorage.get("mcp:slack")).toMatchObject({ endpoint, access: "local-access" });
	});

	it("factory falls back to reviewed catalog scopes when no settings scopes exist", () => {
		createConfiguredMcpProvider({
			server: "acme",
			url: "https://mcp.acme.test/mcp",
			identity: {},
			reviewedScopes: ["catalog-a", "catalog-b"],
		});
		expect(providerConfigs()).toEqual([
			{ server: "acme", url: "https://mcp.acme.test/mcp", scopes: "catalog-a catalog-b" },
		]);
	});

	// Manager registration failing closed on a missing secret env is the SAME resolver invariant pinned in
	// mcp-service-catalog.test.ts ("a configured secret env that is missing resolves to the explicit empty string"): the
	// manager passes the resolved identity straight to the factory pinned above.

	it("manager catalog and per-account sites carry catalog advisory data, not user identity", async () => {
		const store = McpConnectionStore.open(join(tempDir, "mcp-connections.json"));
		const now = Date.now();
		store.upsert({
			connectionId: "acme-2",
			serviceId: "acme",
			endpoint: "https://mcp.acme.test/mcp",
			label: "Acme (acme-2)",
			status: "connected",
			verifiedAt: now,
			createdAt: now,
			updatedAt: now,
		});
		await store.flush();
		createProviderMock.mockClear();
		new McpManager({
			authStorage: AuthStorage.inMemory(),
			connectionStore: store,
			getServiceCatalog: () => [
				{
					serviceId: "acme",
					label: "Acme",
					aliases: [],
					transport: { type: "http", url: "https://mcp.acme.test/mcp" },
					authStrategy: "oauth",
					setup: { status: "ready" },
					metadataReviewed: true,
					legacyBuiltin: false,
					clientRegistration: "dynamic",
					reviewedScopes: ["catalog-a"],
				},
			],
		});
		const configs = providerConfigs().filter((config) => config.server === "acme" || config.server === "acme-2");
		expect(configs).toEqual([
			{
				server: "acme",
				label: "Acme",
				url: "https://mcp.acme.test/mcp",
				scopes: "catalog-a",
				clientRegistration: "dynamic",
			},
			{
				server: "acme-2",
				label: "Acme (acme-2)",
				url: "https://mcp.acme.test/mcp",
				scopes: "catalog-a",
				clientRegistration: "dynamic",
			},
		]);
	});

	it("a guarded settings login registers staged and real ids with the IDENTICAL identity", async () => {
		const authStorage = AuthStorage.inMemory();
		const store = McpConnectionStore.open(join(tempDir, "mcp-connections.json"));
		const fake = {
			mcpConnectionStore: store,
			modelRegistry: { authStorage },
			createAuthFlows: () => ({
				runMcpLogin: async (serverId: string) => {
					authStorage.set(`mcp:${serverId}`, {
						type: "oauth",
						access: "identity-credential",
						refresh: "r",
						expires: Date.now() + 3600_000,
						endpoint: "https://mcp.acme.test/mcp",
					});
					return { status: "success" };
				},
			}),
			ui: { requestRender: vi.fn() },
			showStatus: vi.fn(),
			showWarning: vi.fn(),
			showError: vi.fn(),
			isAgentStreaming: () => false,
			isAgentCompacting: () => false,
			handleReloadCommand: vi.fn(async () => true),
			settingsManager: {
				getGlobalMcpServers: () => ({ acme: IDENTITY_CONFIG }),
				getMcpCatalogSources: () => [],
			},
			uiServices: { settingsManager: { getGlobalMcpServers: () => ({ acme: IDENTITY_CONFIG }) } },
		} as unknown as Record<string, unknown>;
		Object.setPrototypeOf(fake, InteractiveMode.prototype);
		await (
			fake as unknown as {
				connectMcpAccountByName: (name: string) => Promise<{ resolved: boolean; result: { status: string } }>;
			}
		).connectMcpAccountByName.call(fake, "acme");

		const staged = providerConfigs().find(
			(config) => typeof config.server === "string" && config.server.includes("--"),
		);
		const real = providerConfigs().find((config) => config.server === "acme");
		expect(staged).toBeDefined();
		expect(real).toBeDefined();
		// The SAME resolved identity lands on the staged login and the real
		// account provider: the engine's refresh binding never sees drift.
		for (const config of [staged, real]) {
			expect(config).toMatchObject({
				url: "https://mcp.acme.test/mcp",
				clientId: "my-client",
				clientSecret: "configured-secret",
				clientMetadataUrl: "https://mcp.acme.test/.well-known/client-metadata",
				scopes: "read write",
			});
		}
	});
});
