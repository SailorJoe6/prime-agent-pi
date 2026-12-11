import stripAnsi from "strip-ansi";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IPythonCellComponent } from "../src/modes/interactive/components/ipython-cell.js";
import { initTheme, preloadCodeHighlighter, theme } from "../src/modes/interactive/theme/theme.js";

type CellState = ConstructorParameters<typeof IPythonCellComponent>[0];

/**
 * The collapsed summary row shows a one-line code preview next to the status
 * marker. It renders plain and dim (matching the quieted thinking trace) so it
 * reads as metadata; the expanded block keeps full highlighting.
 */
describe("IPythonCellComponent collapsed preview styling", () => {
	let previousColorTerm: string | undefined;

	beforeAll(async () => {
		previousColorTerm = process.env.COLORTERM;
		await preloadCodeHighlighter();
	});

	afterAll(() => {
		if (previousColorTerm === undefined) {
			delete process.env.COLORTERM;
		} else {
			process.env.COLORTERM = previousColorTerm;
		}
	});

	function useTruecolor(): void {
		process.env.COLORTERM = "truecolor";
		initTheme("dark");
	}

	function renderCell(state: CellState): string {
		return new IPythonCellComponent(state).render(100).join("\n");
	}

	it("renders the collapsed python preview plain and dim, without syntax colors", () => {
		useTruecolor();
		const raw = renderCell({
			code: 'print("hello world")',
			content: [{ type: "text", text: "hello world" }],
			details: { status: "ok", durationMs: 12, stdout: "hello world" },
			executionStarted: true,
			argsComplete: true,
			expanded: false,
		});

		expect(raw).toContain(theme.fg("dim", 'print("hello world")'));
		expect(raw).not.toContain(theme.getFgAnsi("syntaxString"));
		// Line counts and duration render in the same dim tone as the preview.
		expect(raw).toContain(theme.fg("dim", "↑ 1 ↓ 1 lines"));
		expect(raw).toContain(theme.fg("dim", "12ms"));
	});

	it("renders the collapsed bash preview dim instead of bash-mode green", () => {
		useTruecolor();
		const raw = renderCell({
			code: "!git status --short",
			content: [{ type: "text", text: "ok" }],
			details: { status: "ok", durationMs: 12, stdout: "ok" },
			executionStarted: true,
			argsComplete: true,
			expanded: false,
		});

		expect(raw).toContain(theme.fg("dim", "!git status --short"));
		expect(raw).not.toContain(theme.fg("bashMode", "!git status --short"));
	});

	it("PAPI-34 uses attributed shell metadata at the dominance boundary and keeps the original source", () => {
		useTruecolor();
		const code = "await helper()\nif False:\n    await bash('printf never')\nprint('done')";
		const state = { code, details: { status: "ok", bashCommands: { first: "printf first", count: 2, lines: 2 } } };
		const collapsed = renderCell(state);
		expect(collapsed).toContain("printf first");
		expect(collapsed).toContain("+1 more");
		expect(collapsed).not.toContain("never");
		const expanded = stripAnsi(renderCell({ ...state, expanded: true }));
		expect(expanded).toContain("await helper()");
		expect(expanded).toContain("printf never");
		const old = renderCell({ code, details: { status: "ok" } });
		expect(old).not.toContain("+1 more");
		expect(renderCell({ ...state, code: `${code}\nprint(42)` })).not.toContain("printf first");
	});

	it("keeps syntax highlighting on the expanded python code block", () => {
		useTruecolor();
		const raw = renderCell({
			code: 'print("hello world")',
			content: [{ type: "text", text: "hello world" }],
			details: { status: "ok", durationMs: 12, stdout: "hello world" },
			executionStarted: true,
			argsComplete: true,
			expanded: true,
		});

		expect(raw).toContain(theme.getFgAnsi("syntaxString"));
	});

	it.each([100, 14])("PAPI-207 preserves highlighted Unicode Python source at width %i", (width) => {
		useTruecolor();
		const code = 'v=r"\\é界𐐀abcdefghij"';
		const lines = new IPythonCellComponent({ code, expanded: true }).render(width).slice(1);
		expect(lines.join("\n")).toContain(theme.getFgAnsi("syntaxString"));
		if (width === 14) expect(lines.length).toBeGreaterThan(1);
		const source = lines.map((line) => stripAnsi(line).slice(4)).join("");
		expect(source).toBe(code);
	});

	it("PAPI-207 preserves Unicode and line numbers in expanded Python edit diffs", () => {
		useTruecolor();
		const oldStr = 'label = "é𐐀"';
		const newStr = 'label = "界𐐁"';
		const raw = renderCell({
			code: 'print("edit witness")',
			expanded: true,
			editDiffsExpanded: true,
			details: { status: "ok", diffs: [{ path: "fixture.py", startLine: 27, oldStr, newStr }] },
		});
		const lines = stripAnsi(raw).split("\n");
		expect(lines.some((line) => /fixture\.py.*\+1.*-1/.test(line))).toBe(true);
		expect(lines.filter((line) => /^\s*27 [+-] /.test(line)).map((line) => line.trim())).toEqual([
			`27 - ${oldStr}`,
			`27 + ${newStr}`,
		]);
		expect(lines.join("\n")).not.toContain("\uFFFD");
	});

	it("keeps bash-mode green on the expanded bash code block", () => {
		useTruecolor();
		const raw = renderCell({
			code: "!git status --short",
			content: [{ type: "text", text: "ok" }],
			details: { status: "ok", durationMs: 12, stdout: "ok" },
			executionStarted: true,
			argsComplete: true,
			expanded: true,
		});

		expect(raw).toContain(theme.fg("bashMode", "!git status --short"));
	});
});
