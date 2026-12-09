import { type GenerateContentParameters, ThinkingLevel } from "@google/genai";
import { describe, expect, it, vi } from "vitest";
import { streamSimpleGoogle } from "../src/providers/google.js";
import { streamSimpleGoogleVertex } from "../src/providers/google-vertex.js";
import type { Context, Model, SimpleStreamOptions } from "../src/types.js";
import { firstPrompt, reloadAssistantTurn } from "./persisted-assistant-fixture.js";

const model: Model<"google-vertex"> = {
	id: "gemma-4-26b-a4b-it",
	name: "Gemma 4 26B (Vertex)",
	api: "google-vertex",
	provider: "google-vertex",
	baseUrl: "https://{location}-aiplatform.googleapis.com",
	reasoning: true,
	input: ["text"],
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	contextWindow: 131072,
	maxTokens: 8192,
};

const context: Context = {
	messages: [{ role: "user", content: "hello", timestamp: Date.now() }],
};

async function captureThinkingConfig(reasoning: SimpleStreamOptions["reasoning"]) {
	let params: GenerateContentParameters | undefined;
	const stream = streamSimpleGoogleVertex(model, context, {
		apiKey: "AIzaSyExampleRealisticLookingApiKey123456",
		reasoning,
		onPayload: (payload) => {
			params = payload as GenerateContentParameters;
			throw new Error("payload captured");
		},
	});
	await stream.result();
	if (!params) throw new Error("expected onPayload to capture params");
	return params.config?.thinkingConfig;
}

describe("google-vertex gemma-4 thinking config", () => {
	it.each([
		["off", { thinkingLevel: ThinkingLevel.MINIMAL }],
		["low", { includeThoughts: true, thinkingLevel: ThinkingLevel.MINIMAL }],
		["high", { includeThoughts: true, thinkingLevel: ThinkingLevel.HIGH }],
	] as const)("reasoning %s -> %o", async (reasoning, expected) => {
		expect(await captureThinkingConfig(reasoning)).toEqual(expected);
	});
});

describe.each(["google-generative-ai", "google-vertex"] as const)("PAPI-54 %s serialized thinking requests", (api) => {
	it.each([
		{
			id: "gemini-flash-latest",
			reasoning: "medium",
			map: { off: null, minimal: "low", low: "low", medium: "HIGH", high: "high" },
			expected: { includeThoughts: true, thinkingLevel: "HIGH" },
		},
		{
			id: "gemini-flash-latest",
			reasoning: "off",
			map: { off: null, minimal: null, low: "low", medium: "high", high: "high" },
			expected: { thinkingLevel: "LOW" },
		},
		{
			id: "gemini-flash-latest",
			reasoning: "minimal",
			map: { off: null, minimal: null, low: "MEDIUM" },
			expected: { includeThoughts: true, thinkingLevel: "MEDIUM" },
		},
		{
			id: "gemini-flash-latest",
			reasoning: "off",
			map: { off: null, minimal: "minimal" },
			expected: { thinkingLevel: "MINIMAL" },
		},
		{
			id: "gemini-4-argon",
			reasoning: "xhigh",
			map: { xhigh: "MEDIUM" },
			expected: { includeThoughts: true, thinkingLevel: "MEDIUM" },
		},
		{ id: "gemma-4-26b-a4b-it", reasoning: "off", expected: { thinkingLevel: "MINIMAL" } },
		{ id: "gemini-4-argon", reasoning: "minimal", expected: { includeThoughts: true, thinkingLevel: "LOW" } },
		{ id: "gemini-4-argon", reasoning: "off", expected: { thinkingLevel: "LOW" } },
		{ id: "gemini-3.7-flash", reasoning: "off", expected: { thinkingLevel: "MINIMAL" } },
		{
			id: "gemini-3-flash-preview",
			reasoning: "off",
			map: { off: null },
			expected: { thinkingLevel: "MINIMAL" },
		},
		{
			id: "gemini-3-flash-preview",
			reasoning: "minimal",
			map: { off: null },
			expected: { includeThoughts: true, thinkingLevel: "MINIMAL" },
		},
		{
			id: "gemini-3-flash-preview",
			reasoning: "off",
			map: { off: null, minimal: "LOW" },
			expected: { thinkingLevel: "LOW" },
		},
		{
			id: "gemini-3-flash-preview",
			reasoning: "minimal",
			map: { off: null, minimal: "LOW" },
			expected: { includeThoughts: true, thinkingLevel: "LOW" },
		},
		{
			id: "gemini-3-flash-preview",
			reasoning: "off",
			map: { off: null, minimal: null },
			expected: { thinkingLevel: "LOW" },
		},
		{ id: "gemini-3-pro-preview", reasoning: "medium", expected: { includeThoughts: true, thinkingLevel: "HIGH" } },
		{
			id: "gemini-2.5-flash",
			reasoning: "low",
			map: { low: "HIGH" },
			expected: { includeThoughts: true, thinkingBudget: 2048 },
		},
		{
			id: "gemini-2.5-flash",
			reasoning: "low",
			budgets: { low: 0 },
			expected: { includeThoughts: true, thinkingBudget: 0 },
		},
		{ id: "gemini-2.5-flash", reasoning: "off", expected: { thinkingBudget: 0 } },
	] satisfies Array<{
		id: string;
		reasoning: SimpleStreamOptions["reasoning"];
		map?: Model<"google-vertex">["thinkingLevelMap"];
		budgets?: SimpleStreamOptions["thinkingBudgets"];
		expected: Record<string, unknown>;
	}>)("$id $reasoning -> $expected", async (fixture) => {
		const requests: Record<string, unknown>[] = [];
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
			if (typeof init?.body !== "string") throw new Error("expected serialized SDK request");
			requests.push(JSON.parse(init.body));
			return new Response('data: {"candidates":[{"content":{"parts":[{"text":"ok"}]},"finishReason":"STOP"}]}\n\n', {
				headers: { "Content-Type": "text/event-stream" },
			});
		});
		try {
			const fixtureModel = {
				...model,
				api,
				provider: api,
				id: fixture.id,
				baseUrl: "https://offline.invalid/v1",
				thinkingLevelMap: "map" in fixture ? fixture.map : undefined,
			};
			const options: SimpleStreamOptions = {
				apiKey: "offline-test-key",
				reasoning: fixture.reasoning,
				thinkingBudgets: "budgets" in fixture ? fixture.budgets : undefined,
			};
			const stream =
				api === "google-vertex"
					? streamSimpleGoogleVertex({ ...fixtureModel, api: "google-vertex" }, context, options)
					: streamSimpleGoogle({ ...fixtureModel, api: "google-generative-ai" }, context, options);
			const result = await stream.result();
			expect(result.stopReason).toBe("stop");
			expect(requests).toHaveLength(1);
			expect((requests[0].generationConfig as Record<string, unknown>).thinkingConfig).toEqual(fixture.expected);
		} finally {
			fetchSpy.mockRestore();
		}
	});
});

describe.each(["google-generative-ai", "google-vertex"] as const)("PAPI-88 %s stored thought signatures", (api) => {
	it.each([
		{
			name: "separate signed thoughts",
			incoming: [
				{ text: "First thought", thought: true, thoughtSignature: "Zmlyc3Q=" },
				{ text: "Second thought", thought: true, thoughtSignature: "c2Vjb25k" },
			],
		},
		{
			name: "released signed visible and empty native parts",
			incoming: [
				{ text: "First.", thoughtSignature: "c2lnQQ==" },
				{ text: "Second.", thoughtSignature: "c2lnQg==" },
				{ text: "Unsigned." },
				{ text: "", thoughtSignature: "c2lnQw==" },
				{ thought: true, text: "", thoughtSignature: "c2lnRA==" },
			],
		},
		{
			name: "signed empty thought and unsigned sibling in one event",
			incoming: [
				{ thought: true, text: "", thoughtSignature: "c2lnRA==" },
				{ thought: true, text: "Next thought" },
			],
			oneEvent: true,
		},
		{
			name: "unsigned thought continuation",
			incoming: [
				{ text: "First ", thought: true },
				{ text: "thought", thought: true, thoughtSignature: "Zmlyc3Q=" },
			],
			replayed: [{ text: "First thought", thought: true, thoughtSignature: "Zmlyc3Q=" }],
		},
	])("preserves $name", async ({ incoming, replayed = incoming, oneEvent }) => {
		const chunk = (parts: Array<Record<string, unknown>>, finishReason?: string) =>
			`data: ${JSON.stringify({ candidates: [{ content: { parts }, finishReason }] })}\n\n`;
		const responses = [
			(oneEvent ? chunk(incoming) : incoming.map((part) => chunk([part])).join("")) + chunk([], "STOP"),
			chunk([{ text: "ok" }], "STOP"),
		];
		const requests: Array<{ contents: Array<{ role: string; parts: unknown[] }> }> = [];
		const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
			const body = responses.shift();
			if (!body || typeof init?.body !== "string") throw new Error("Unexpected Google fixture request");
			requests.push(JSON.parse(init.body));
			return new Response(body, { headers: { "content-type": "text/event-stream" } });
		});
		try {
			const fixtureModel = {
				...model,
				api,
				provider: api === "google-vertex" ? "google-vertex" : "google",
				id: "gemini-3-pro-preview",
				baseUrl: "https://offline.invalid/v1",
			};
			const send = (ctx: Context) =>
				api === "google-vertex"
					? streamSimpleGoogleVertex({ ...fixtureModel, api }, ctx, {
							apiKey: "offline-test-key",
							reasoning: "high",
						}).result()
					: streamSimpleGoogle({ ...fixtureModel, api }, ctx, {
							apiKey: "offline-test-key",
							reasoning: "high",
						}).result();
			const first = await send({ messages: [firstPrompt] });
			expect(first.stopReason).toBe("stop");
			const { stored, messages } = reloadAssistantTurn(first);
			expect((await send({ messages })).stopReason).toBe("stop");
			expect(requests).toHaveLength(2);
			expect.soft(stored.content).toEqual(
				replayed.map((part) =>
					part.thought
						? {
								type: "thinking",
								thinking: part.text,
								...(part.thoughtSignature ? { thinkingSignature: part.thoughtSignature } : {}),
							}
						: {
								type: "text",
								text: part.text,
								...(part.thoughtSignature ? { textSignature: part.thoughtSignature } : {}),
							},
				),
			);
			expect(requests[1].contents.find((entry) => entry.role === "model")?.parts).toEqual(replayed);
		} finally {
			fetchSpy.mockRestore();
		}
	});
});
