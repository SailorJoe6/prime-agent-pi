import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveModelPrompts } from "../src/core/model-prompts.js";

function rule(match: string[], files: string[]): string {
	return `[[rule]]\nmatch = ${JSON.stringify(match)}\nfiles = ${JSON.stringify(files)}\n`;
}

describe("PAPI-19 model prompt resolution", () => {
	let root: string;
	let agentDir: string;
	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "model-prompts-"));
		agentDir = join(root, "agent");
		mkdirSync(agentDir);
	});
	afterEach(() => rmSync(root, { recursive: true, force: true }));

	it("orders shipped then user rules, prefers user content, and deduplicates normalized names", () => {
		writeFileSync(join(agentDir, "shared.md"), "  user override  ");
		writeFileSync(join(agentDir, "last.md"), "last");
		writeFileSync(join(agentDir, "model-prompts.toml"), rule(["model-*"], ["./shared.md", "last.md"]));
		expect(
			resolveModelPrompts({
				agentDir,
				model: { provider: "provider", id: "model-one" },
				shippedMap: rule(["provider/*"], ["first.md", "shared.md", "empty.md"]),
				shippedFiles: { "first.md": " first ", "shared.md": "shipped", "empty.md": "  " },
			}),
		).toEqual({ text: "first\n\nuser override\n\nlast", diagnostics: [] });
	});

	it.each([
		["MODEL-?", "internal/model-a", true],
		["internal/model-*", "internal/model-a", true],
		["provider/internal/*", "internal/model-a", true],
		["provider/*", "internal/model-a", false],
		["model-a", "internal/model-a-fast", false],
		["model.{a,b}", "model.a", true],
		["model.a", "modelXa", false],
		["!model-a", "model-a", false],
	])("matches resolved identities with glob %s against %s", (glob, id, matched) => {
		writeFileSync(join(agentDir, "model-prompts.toml"), rule([glob], ["a.md"]));
		writeFileSync(join(agentDir, "a.md"), "addition");
		expect(resolveModelPrompts({ agentDir, model: { provider: "provider", id } })).toEqual({
			text: matched ? "addition" : "",
			diagnostics: [],
		});
	});

	it("recomputes from current files and model without retaining old additions", () => {
		writeFileSync(join(agentDir, "model-prompts.toml"), rule(["one"], ["a.md"]));
		writeFileSync(join(agentDir, "a.md"), "first");
		expect(resolveModelPrompts({ agentDir, model: { provider: "p", id: "one" } }).text).toBe("first");
		expect(resolveModelPrompts({ agentDir, model: { provider: "p", id: "two" } }).text).toBe("");
		writeFileSync(join(agentDir, "a.md"), "edited");
		expect(resolveModelPrompts({ agentDir, model: { provider: "p", id: "one" } }).text).toBe("edited");
	});

	it("accepts an absent user map, no model, and empty maps or rule arrays", () => {
		expect(resolveModelPrompts({ agentDir })).toEqual({ text: "", diagnostics: [] });
		writeFileSync(join(agentDir, "model-prompts.toml"), "rule = []");
		expect(resolveModelPrompts({ agentDir })).toEqual({ text: "", diagnostics: [] });
		writeFileSync(join(agentDir, "model-prompts.toml"), rule([], []));
		expect(resolveModelPrompts({ agentDir })).toEqual({ text: "", diagnostics: [] });
	});

	it.each([
		["bad TOML", "[[rule"],
		["unknown root key", "rules = []"],
		["unknown rule key", `${rule(["*"], [])}extra = true`],
		["missing field", '[[rule]]\nmatch = ["*"]'],
		["wrong field type", '[[rule]]\nmatch = "*"\nfiles = []'],
		["invalid glob", rule(["unclosed["], [])],
		["invalid range", rule(["model-[z-a]"], [])],
		["parent path", rule(["never"], ["../outside.md"])],
		["absolute path", rule(["never"], ["/outside.md"])],
		["Windows path", rule(["never"], ["C:\\outside.md"])],
		["missing file", rule(["never"], ["absent.md"])],
	])("disables all additions and returns a separate diagnostic for %s even without a model", (_name, map) => {
		writeFileSync(join(agentDir, "model-prompts.toml"), map);
		const result = resolveModelPrompts({
			agentDir,
			shippedMap: rule(["*"], ["ok.md"]),
			shippedFiles: { "ok.md": "ok" },
		});
		expect(result.text).toBe("");
		expect(result.diagnostics).toHaveLength(1);
		expect(result.diagnostics[0]).toContain("Model prompt additions disabled");
		expect(result.diagnostics[0]).toContain(agentDir);
	});

	it("disables matching additions when another rule has an invalid character range", () => {
		writeFileSync(join(agentDir, "model-prompts.toml"), rule(["model-[z-a]"], []));
		const result = resolveModelPrompts({
			agentDir,
			model: { provider: "p", id: "model-a" },
			shippedMap: rule(["*"], ["ok.md"]),
			shippedFiles: { "ok.md": "otherwise selected" },
		});
		expect(result.text).toBe("");
		expect(result.diagnostics).toHaveLength(1);
		expect(result.diagnostics[0]).toContain("Invalid glob character range");
	});

	it("validates the shipped map even if the user map is valid", () => {
		writeFileSync(join(agentDir, "model-prompts.toml"), rule(["*"], []));
		const result = resolveModelPrompts({ agentDir, shippedMap: "unknown = true" });
		expect(result.text).toBe("");
		expect(result.diagnostics).toHaveLength(1);
		expect(result.diagnostics[0]).toContain("shipped model-prompts map");
	});

	it.each(["directory", "invalid-utf8", "escaping-symlink"])(
		"rejects %s instead of falling back to shipped text",
		(kind) => {
			const file = join(agentDir, "a.md");
			if (kind === "directory") mkdirSync(file);
			else if (kind === "invalid-utf8") writeFileSync(file, Buffer.from([0xff]));
			else {
				writeFileSync(join(root, "outside.md"), "outside");
				symlinkSync(join(root, "outside.md"), file);
			}
			const result = resolveModelPrompts({
				agentDir,
				model: { provider: "p", id: "m" },
				shippedMap: rule(["*"], ["a.md"]),
				shippedFiles: { "a.md": "fallback" },
			});
			expect(result.text).toBe("");
			expect(result.diagnostics).toHaveLength(1);
			expect(result.diagnostics[0]).toContain("a.md");
		},
	);

	it("allows a symlink to a regular file inside the agent directory", () => {
		writeFileSync(join(agentDir, "real.md"), "inside");
		symlinkSync(join(agentDir, "real.md"), join(agentDir, "alias.md"));
		writeFileSync(join(agentDir, "model-prompts.toml"), rule(["*"], ["alias.md"]));
		expect(resolveModelPrompts({ agentDir, model: { provider: "p", id: "m" } })).toEqual({
			text: "inside",
			diagnostics: [],
		});
	});
});
