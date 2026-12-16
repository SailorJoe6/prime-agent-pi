import type { TUI } from "@earendil-works/pi-tui";
import stripAnsi from "strip-ansi";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IPythonCellComponent } from "../src/modes/interactive/components/ipython-cell.js";
import { ToolExecutionComponent } from "../src/modes/interactive/components/tool-execution.js";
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
	describe("PAPI-27 timeout outcomes", () => {
		it.each(
			[80, 100].flatMap((width) =>
				[false, true].flatMap((executionStarted) =>
					["cooperative", "forced", "reset"].map((outcome) => ({ width, executionStarted, outcome })),
				),
			),
		)(
			"PAPI-27 keeps $outcome visible before long previews at $width columns, live=$executionStarted",
			({ width, executionStarted, outcome }) => {
				useTruecolor();
				const code = "await process_dataset_in_python(dataframe, columns=selected_columns, normalize=True)";
				const timeout = outcome !== "reset";
				const forced = outcome === "forced";
				const tool = new ToolExecutionComponent(
					"ipython",
					"cell-27",
					{ code },
					{},
					undefined,
					{ requestRender: () => {} } as unknown as TUI,
					"/tmp",
				);
				tool.setArgsComplete();
				if (executionStarted) tool.markExecutionStarted();
				tool.updateResult({
					content: [{ type: "text", text: timeout ? "Python cell exceeded its wall-time limit." : "42" }],
					isError: timeout,
					details: {
						status: timeout ? "error" : "ok",
						durationMs: 1023,
						stdout: "processed first batch",
						stderr: "dataset warning",
						result: timeout ? undefined : "42",
						kernelRestarted: forced || !timeout,
						...(timeout ? { cellTimeout: { limitMs: 1000, elapsedMs: 1023, forced } } : {}),
						...(outcome === "cooperative"
							? { error: { ename: "KeyboardInterrupt", evalue: "", traceback: ["KeyboardInterrupt"] } }
							: {}),
					},
				});
				const collapsed = stripAnsi(tool.render(width).join("\n"));
				expect(collapsed).toContain(timeout ? "✗" : "✓");
				expect(collapsed).toContain(timeout ? "timeout" : "kernel reset");
				if (forced) expect(collapsed).toContain("state lost");
				expect(collapsed).toContain("process_dataset");
				tool.setExpanded(true);
				const expanded = stripAnsi(tool.render(width).join("\n")).replace(/\s+/g, " ");
				expect(expanded).toContain("processed first batch");
				expect(expanded).toContain("dataset warning");
				if (outcome === "cooperative") expect(expanded).toContain("KeyboardInterrupt");
				if (!timeout) expect(expanded).toContain("42");
			},
		);

		it.each(
			[1000, 180000, 240001].flatMap((limitMs) => [
				{ limitMs, forced: false, stdout: "partial stdout", stderr: "partial stderr" },
				{ limitMs, forced: false, stdout: "", stderr: "" },
				{ limitMs, forced: true, stdout: "partial stdout", stderr: "partial stderr" },
				{ limitMs, forced: true, stdout: "", stderr: "" },
			]),
		)(
			"PAPI-27 renders actionable timeout cards at $limitMs ms: $forced / '$stdout'",
			({ limitMs, forced, stdout, stderr }) => {
				useTruecolor();
				const details = {
					status: "error",
					stdout,
					stderr,
					cellTimeout: { limitMs, elapsedMs: limitMs + 23, forced },
					kernelRestarted: forced,
					...(forced
						? {}
						: {
								error: {
									ename: "KeyboardInterrupt",
									evalue: "",
									traceback: ["Traceback (most recent call last):", "KeyboardInterrupt"],
								},
							}),
				};
				const state: CellState = {
					code: "await work()",
					content: [{ type: "text", text: `${stdout}\n${stderr}\nPython cell exceeded its wall-time limit.` }],
					details,
					isError: true,
					argsComplete: true,
				};
				// Replay has no live execution-start signal; both paths must show the same outcome.
				for (const executionStarted of [false, true]) {
					const cell = new IPythonCellComponent({ ...state, executionStarted });
					const collapsed = stripAnsi(cell.render(100).join("\n"));
					expect(collapsed).toMatch(/timeout/i);
					if (forced) expect(collapsed).toMatch(/state lost/i);
					cell.update({ ...state, executionStarted, expanded: true });
					const expanded = stripAnsi(cell.render(100).join("\n")).replace(/\s+/g, " ");
					expect(expanded).toMatch(new RegExp(`${limitMs} ms.*limit`, "i"));
					expect(expanded).toContain(`${limitMs + 23} ms`);
					expect(expanded).toContain("asyncio");
					expect(expanded).toContain("bash()");
					expect(/larger per-call timeout/i.test(expanded)).toBe(limitMs < 180000);
					expect(expanded).toMatch(/not rolled back/i);
					expect(expanded).toMatch(/host operation may still finish/i);
					expect(expanded).toMatch(/before retrying/i);
					expect(expanded).not.toContain("no output");
					if (forced) {
						expect(expanded).toMatch(/kernel was killed/i);
						expect(expanded).toMatch(/live variables and tasks were lost/i);
						expect(expanded).toMatch(/best-effort saved-state restore/i);
						expect(expanded).toMatch(/not replayed/i);
					} else {
						expect(expanded).toMatch(/kernel remains available/i);
						expect(expanded).toMatch(/earlier variables and partial changes/i);
						expect(expanded).toContain("Traceback (most recent call last):");
						expect(expanded).toContain("KeyboardInterrupt");
						expect(expanded).not.toMatch(/state lost|kernel was killed/i);
					}
					if (stdout) expect(expanded).toContain(stdout);
					if (stderr) expect(expanded).toContain(stderr);
				}
			},
		);

		it("discloses an existing kernel restart without suppressing normal result or message details", () => {
			useTruecolor();
			const raw = stripAnsi(
				renderCell({
					code: "notify_and_compute()",
					content: [{ type: "text", text: "kernel restart notice\n42" }],
					details: {
						status: "ok",
						stdout: "",
						stderr: "",
						result: "42",
						kernelRestarted: true,
						sentAgentMessages: [
							{
								id: "sent-27",
								message: "work accepted",
								deliveryStatus: "queued",
								receiverRole: "parent",
								target: { activeSessionId: "parent-route", sessionId: "parent-session" },
							},
						],
					},
					expanded: true,
				}),
			);
			expect(raw).toMatch(/kernel reset/i);
			expect(raw).toMatch(/variables.*imports.*tasks/i);
			expect(raw).toMatch(/recreate.*before using/i);
			expect(raw).toContain("42");
			expect(raw).toContain("work accepted");
			expect(raw).not.toMatch(/timeout|wall-time limit/i);
		});

		it.each(["ok", "error", "aborted"])("keeps ordinary %s output free of timeout diagnostics", (status) => {
			useTruecolor();
			const raw = stripAnsi(
				renderCell({
					code: "work()",
					expanded: true,
					details: {
						status,
						stdout: "ordinary stdout",
						stderr: "ordinary stderr",
						result: "42",
						...(status === "error"
							? { error: { ename: "ValueError", evalue: "bad input", traceback: ["ValueError: bad input"] } }
							: {}),
					},
				}),
			);
			expect(raw).toContain("ordinary stdout");
			expect(raw).toContain("ordinary stderr");
			expect(raw).toContain("42");
			if (status === "error") expect(raw).toContain("ValueError: bad input");
			expect(raw).not.toMatch(/timeout|kernel reset|state lost|not rolled back/i);
		});
	});
});
