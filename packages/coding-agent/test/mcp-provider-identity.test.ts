// ENG-6108 OAuth client identity wiring. The five provider registration sites must resolve the SAME identity
// (settings fields -> engine options) at login and refresh time; the engine pins client identity on stored
// credentials and refuses drift, so a mismatched factory breaks refresh spuriously. Offline: temporary files, denied
// fetch outside the mocked OAuth exchange, and synthetic credentials.

import { mkdtempSync, rmSync } from "node:fs";
import { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resetOAuthProviders } from "@earendil-works/pi-ai/oauth";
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
		const origin = "https://mcp.slack.test";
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
