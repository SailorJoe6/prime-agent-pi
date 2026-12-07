import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep, win32 } from "node:path";
import { Minimatch } from "minimatch";
import { parse } from "smol-toml";

export interface ModelPromptOptions {
	/** Resolved provider/model identity, never a CLI alias. */
	model?: { provider: string; id: string };
	agentDir: string;
	/** Embedded shipped map and files. The shipped defaults are empty. */
	shippedMap?: string;
	shippedFiles?: Readonly<Record<string, string>>;
}

export interface ModelPromptResult {
	text: string;
	/** Display outside model context; this resolver never writes to stdout. */
	diagnostics: string[];
}

interface Rule {
	patterns: Minimatch[];
	files: string[];
}

function record(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fileName(name: string): string {
	if (isAbsolute(name) || win32.isAbsolute(name) || name.includes("\\") || name.includes("\0")) {
		throw new Error(`Expected a relative prompt file: ${name}`);
	}
	const parts = name.split("/");
	if (parts.includes("..")) throw new Error(`Prompt file cannot contain '..': ${name}`);
	const normalized = parts.filter((part) => part !== "." && part !== "").join("/");
	if (!normalized) throw new Error("Prompt file name is empty");
	return normalized;
}

function pattern(value: string): Minimatch {
	// Unlike minimatch's permissive literal fallback, malformed globs are configuration errors.
	const stack: string[] = [];
	let classStart = -1;
	for (let i = 0; i < value.length; i++) {
		const char = value[i];
		if (char === "\\") {
			if (++i === value.length) throw new Error(`Invalid glob: ${value}`);
		} else if (char === "[" || (char === "{" && stack.at(-1) !== "[")) {
			stack.push(char);
			if (char === "[") classStart = i;
		} else if (char === "]" || (char === "}" && stack.at(-1) !== "[")) {
			if (stack.pop() !== (char === "]" ? "[" : "{")) throw new Error(`Invalid glob: ${value}`);
			if (char === "]") {
				try {
					new RegExp(value.slice(classStart, i + 1));
				} catch {
					throw new Error(`Invalid glob character range: ${value}`);
				}
			}
		}
	}
	if (stack.length) throw new Error(`Invalid glob: ${value}`);
	return new Minimatch(value, { nocase: true, dot: true, nonegate: true, nocomment: true, noext: true });
}

function rules(text: string): Rule[] {
	const map: unknown = parse(text);
	if (!record(map) || Object.keys(map).some((key) => key !== "rule")) throw new Error("Expected only [[rule]] tables");
	if (map.rule === undefined) return [];
	if (!Array.isArray(map.rule)) throw new Error("Expected [[rule]] tables");
	return map.rule.map((rule: unknown) => {
		if (!record(rule) || Object.keys(rule).some((key) => key !== "match" && key !== "files")) {
			throw new Error("Each rule requires only match and files arrays");
		}
		const matches = rule.match;
		const files = rule.files;
		if (
			!Array.isArray(matches) ||
			!matches.every((item): item is string => typeof item === "string") ||
			!Array.isArray(files) ||
			!files.every((item): item is string => typeof item === "string")
		) {
			throw new Error("Each rule requires match and files string arrays");
		}
		return { patterns: matches.map(pattern), files: files.map(fileName) };
	});
}

function missing(error: unknown): boolean {
	return record(error) && error.code === "ENOENT";
}

function readText(path: string): string {
	if (!statSync(path).isFile()) throw new Error(`Not a regular file: ${path}`);
	return new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(path));
}

/** Resolve all additions atomically. Configuration errors disable additions, not the model. */
export function resolveModelPrompts(options: ModelPromptOptions): ModelPromptResult {
	let context = "shipped model-prompts map";
	try {
		const shipped = rules(options.shippedMap ?? "");
		context = resolve(options.agentDir, "model-prompts.toml");
		let userText = "";
		try {
			userText = readText(context);
		} catch (error) {
			if (!missing(error)) throw error;
		}
		const user = rules(userText);
		const allRules = [...shipped, ...user];
		const contents = new Map<string, string>();
		for (const rule of allRules) {
			for (const file of rule.files) {
				if (contents.has(file)) continue;
				context = resolve(options.agentDir, file);
				let content: string;
				try {
					const canonical = realpathSync(context);
					const within = relative(realpathSync(options.agentDir), canonical);
					if (within === ".." || within.startsWith(`..${sep}`) || isAbsolute(within)) {
						throw new Error(`Prompt file escapes agent directory: ${file}`);
					}
					content = readText(canonical);
				} catch (error) {
					const embedded = options.shippedFiles?.[file];
					if (!missing(error) || embedded === undefined) throw error;
					content = embedded;
				}
				contents.set(file, content.trim());
			}
		}
		const identity = options.model ? `${options.model.provider}/${options.model.id}` : undefined;
		const suffixes = identity?.split("/").map((_, index, parts) => parts.slice(index).join("/")) ?? [];
		const selected = new Set<string>();
		for (const rule of allRules) {
			if (rule.patterns.some((glob) => suffixes.some((suffix) => glob.match(suffix)))) {
				for (const file of rule.files) selected.add(file);
			}
		}
		return {
			text: [...selected]
				.map((file) => contents.get(file))
				.filter(Boolean)
				.join("\n\n"),
			diagnostics: [],
		};
	} catch (error) {
		return {
			text: "",
			diagnostics: [
				`Model prompt additions disabled (${context}): ${error instanceof Error ? error.message : String(error)}`,
			],
		};
	}
}
