import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SERVICE_CATALOG } from "../src/mcp/catalog.js";
import { loadLocalServiceCatalog } from "../src/mcp/local-catalog.js";

describe("local MCP service catalog", () => {
	it.each(["slack", "acme", "linear", "notion"])("PAPI-78 local catalog reserves only legacy ids (%s)", (server) => {
		const tempDir = mkdtempSync(join(tmpdir(), "mcp-local-catalog-"));
		const path = join(tempDir, "services.json");
		const endpoint = "https://local.test/mcp";
		try {
			writeFileSync(
				path,
				JSON.stringify({
					version: 1,
					entries: [
						{
							server,
							service: server,
							label: server,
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
			if (SERVICE_CATALOG.some((entry) => entry.server === server && entry.legacyBuiltin)) {
				expect(() => loadLocalServiceCatalog(path)).toThrow("collides with the bundled catalog entry");
			} else {
				expect(loadLocalServiceCatalog(path)).toMatchObject({
					path,
					entries: [{ server, url: endpoint, legacyBuiltin: false, verification: { status: "unverified" } }],
				});
			}
		} finally {
			rmSync(tempDir, { recursive: true, force: true });
		}
	});
});
