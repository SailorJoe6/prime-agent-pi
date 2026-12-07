import type * as PiAi from "@earendil-works/pi-ai";
import { fauxAssistantMessage } from "@earendil-works/pi-ai";
import { describe, expect, it, vi } from "vitest";
import { SUMMARIZATION_SYSTEM_PROMPT } from "../../src/core/compaction/utils.js";
import { createHarness, getMessageText } from "./harness.js";

const { completeSimpleMock, realCompleteSimple } = vi.hoisted(() => ({
	completeSimpleMock: vi.fn(),
	realCompleteSimple: vi.fn<typeof PiAi.completeSimple>(),
}));
vi.mock("@earendil-works/pi-ai", async (importOriginal) => {
	const actual = await importOriginal<typeof PiAi>();
	realCompleteSimple.mockImplementation(actual.completeSimple);
	return { ...actual, completeSimple: completeSimpleMock };
});
function expectOutstandingWorkInstructions(instructions: string): void {
	expect(instructions).toContain("## Outstanding Work");
	const outstandingWork = instructions.split("## Outstanding Work")[1].split(/\n## /)[0];
	for (const pattern of [
		/\(none\)[^\n]*no[^\n]*outstanding/i,
		/do not assume[^\n]*lost handle[^\n]*await/i,
		/in.flight|running|pending/i,
		/subagents?|child(?:ren)?/i,
		/known/i,
		/name/i,
		/task/i,
		/status/i,
		/rlm\.list_subagents\(\)/,
		/(?:pending|background|async).*jobs?|jobs?.*(?:pending|background|async)/is,
		/existing[^\n]*(?:result|notification)[^\n]*(?:delivery|path)/i,
		/results?/i,
		/notifications?|delivery|follow.up/i,
		/goals?/i,
		/heartbeats?/i,
		/goal\.get\(\)/,
		/rlm_heartbeat\.list\(\)/,
	]) {
		expect(outstandingWork).toMatch(pattern);
	}
}

describe("AgentSession branch summary auxiliary model", () => {
	it.each([
		{ customInstructions: undefined, replaceInstructions: false },
		{ customInstructions: "Focus on src/request.ts and preserve the error path.", replaceInstructions: false },
		{ customInstructions: "Return only my custom branch notes.", replaceInstructions: true },
	])(
		"PAPI-16: captures branch request with focus $customInstructions and replacement $replaceInstructions",
		async ({ customInstructions, replaceInstructions }) => {
			completeSimpleMock.mockReset().mockImplementation(realCompleteSimple);
			const harness = await createHarness();
			try {
				let request = "";
				const workState = [
					"Finished the request parser investigation in src/request.ts; the error path still needs review.",
					"Child reviewer-child is running the task: review src/request.ts error handling; refresh with rlm.list_subagents().",
					"Background job capture-7 runs the focused request test and is pending; output is saved at /tmp/capture-7.log and arrives through [bash-done].",
					"Active goal: finish request capture coverage (goal.get()); heartbeat review-watch checks reviewer-child on its scheduled interval (rlm_heartbeat.list()).",
				].join("\n");
				harness.setResponses([
					fauxAssistantMessage(workState),
					fauxAssistantMessage("branch response"),
					(context) => {
						request = context.messages.map(getMessageText).join("\n");
						return fauxAssistantMessage("branch checkpoint");
					},
				]);
				await harness.session.prompt("Start the investigation.");
				await harness.session.prompt("Continue on this branch.");
				const [rootNode] = harness.sessionManager.getTree();
				const result = await harness.session.navigateTree(rootNode.entry.id, {
					summarize: true,
					customInstructions,
					replaceInstructions,
				});
				expect(result.summaryEntry?.summary).toContain("branch checkpoint");
				expect(request).toContain("<conversation>");
				expect(request).toContain("branch response");
				const conversation = request.split("<conversation>")[1].split("</conversation>")[0];
				expect(conversation).toContain(workState);
				const instructions = request
					.slice(request.lastIndexOf("</conversation>") + "</conversation>".length)
					.trim();
				if (replaceInstructions) {
					expect(instructions).toBe(customInstructions);
				} else {
					for (const section of [
						"## Goal",
						"## Constraints & Preferences",
						"## Progress",
						"### Done",
						"### In Progress",
						"### Blocked",
						"## Key Decisions",
						"## Next Steps",
					]) {
						expect(instructions).toContain(section);
					}
					if (customInstructions) expect(instructions).toContain(`Additional focus: ${customInstructions}`);
					expectOutstandingWorkInstructions(instructions);
				}
			} finally {
				harness.cleanup();
			}
		},
	);

	type Case = { auxiliaryModel?: string; window?: number; sessionWindow?: number; stub?: boolean };
	const cases: Array<[string, Case, string]> = [
		["routes branch summaries to the auxiliary model", { auxiliaryModel: "faux/aux-model" }, "aux-model"],
		["falls back when the auxiliary model is unusable", { auxiliaryModel: "faux/missing-model" }, "session-model"],
		["falls back when the window is small", { auxiliaryModel: "faux/aux-model", window: 8192 }, "session-model"],
		["falls back when only the body fits", { auxiliaryModel: "faux/aux-model", window: 30000 }, "session-model"],
		[
			"falls back when the reserve outgrows the window",
			{ auxiliaryModel: "faux/aux-model", window: 8192, sessionWindow: 16400, stub: true },
			"session-model",
		],
	];
	it.each(cases)("%s", async (_label, options, expectedModel) => {
		completeSimpleMock.mockReset().mockResolvedValue(fauxAssistantMessage("Test summary"));
		const warnSpy = vi.spyOn(console, "warn");
		warnSpy.mockReset().mockImplementation(() => {});
		const harness = await createHarness({
			models: [
				{ id: "session-model", name: "Session Model", contextWindow: options.sessionWindow },
				{ id: "aux-model", name: "Aux Model", contextWindow: options.window },
			],
			settings: { auxiliaryModel: options.auxiliaryModel },
			persistSession: true,
		});
		const turnText = "long branch turn text ".repeat(options.window ? 600 : 1);
		harness.setResponses([1, 2, 3].map(() => fauxAssistantMessage(turnText)));
		for (const _ of [1, 2, 3]) await harness.session.prompt(turnText);
		const [rootNode] = harness.sessionManager.getTree();
		const result = await harness.session.navigateTree(rootNode.entry.id, { summarize: true });
		const calls = completeSimpleMock.mock.calls.filter(
			(call) => (call[1] as { systemPrompt?: string }).systemPrompt === SUMMARIZATION_SYSTEM_PROMPT,
		);
		expect(calls.length).toBe(options.stub ? 0 : 1);
		expect(result.summaryEntry?.summary).toContain(options.stub ? "No content to summarize" : "Test summary");
		for (const call of calls) {
			expect(call[0]).toMatchObject({ provider: "faux", id: expectedModel });
		}
		const fallbackWarn = expectedModel === "session-model" ? options.auxiliaryModel : undefined;
		const expectedWarnings = fallbackWarn
			? [`Warning: auxiliaryModel "${fallbackWarn}" unusable for branch summary; using the session model.`]
			: [];
		expect(warnSpy.mock.calls.map(([message]) => String(message))).toStrictEqual(expectedWarnings);
		harness.cleanup();
	});
});
