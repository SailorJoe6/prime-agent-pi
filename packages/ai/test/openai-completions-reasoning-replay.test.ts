import { once } from "node:events";
import { createServer, type ServerResponse } from "node:http";
import { describe, expect, it, vi } from "vitest";
import { getModel } from "../src/models.js";
import { convertMessages, streamOpenAICompletions } from "../src/providers/openai-completions.js";
import type { AssistantMessage, Context, Model, OpenAICompletionsCompat, Usage } from "../src/types.js";
import { firstPrompt, reloadAssistantTurn } from "./persisted-assistant-fixture.js";

const emptyUsage: Usage = {
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
	totalTokens: 0,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

const compat = {
	supportsStore: true,
	supportsDeveloperRole: true,
	supportsReasoningEffort: true,
	supportsUsageInStreaming: true,
	maxTokensField: "max_completion_tokens",
	requiresToolResultName: false,
	requiresAssistantAfterToolResult: false,
	requiresThinkingAsText: false,
	requiresReasoningContentOnAssistantMessages: false,
	thinkingFormat: "openai",
	openRouterRouting: {},
	vercelGatewayRouting: {},
	zaiToolStream: false,
	supportsStrictMode: true,
	cacheControlFormat: undefined,
	sendSessionAffinityHeaders: false,
	supportsLongCacheRetention: true,
} satisfies Required<Omit<OpenAICompletionsCompat, "cacheControlFormat">> & {
	cacheControlFormat?: OpenAICompletionsCompat["cacheControlFormat"];
};

function buildModel(): Model<"openai-completions"> {
	return {
		id: "repro-model",
		name: "Repro Model",
		api: "openai-completions",
		provider: "repro-provider",
		baseUrl: "http://127.0.0.1:1",
		reasoning: true,
		input: ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 128000,
		maxTokens: 4096,
		compat,
	};
}

function buildContext(content: AssistantMessage["content"]): Context {
	return {
		messages: [
			{ role: "user", content: "hello", timestamp: 1 },
			{
				role: "assistant",
				content,
				api: "openai-completions",
				provider: "repro-provider",
				model: "repro-model",
				usage: emptyUsage,
				stopReason: "stop",
				timestamp: 2,
			} satisfies AssistantMessage,
			{ role: "user", content: "continue", timestamp: 3 },
		],
	};
}

describe("openai-completions reasoning replay", () => {
	it("replays thinking into the field recorded by thinkingSignature", () => {
		const messages = convertMessages(
			buildModel(),
			buildContext([
				{ type: "thinking", thinking: "step by step", thinkingSignature: "reasoning" },
				{ type: "text", text: "answer" },
			]),
			compat,
		);

		const assistant = messages[1] as unknown as Record<string, unknown>;
		expect(assistant.content).toBe("answer");
		expect(assistant.reasoning).toBe("step by step");
	});

	it("keeps unsigned thinking as text when the provider doesn't use a reasoning field", () => {
		const messages = convertMessages(
			buildModel(),
			buildContext([
				{ type: "thinking", thinking: "unsigned reasoning" },
				{ type: "text", text: "answer" },
			]),
			compat,
		);

		const assistant = messages[1] as unknown as Record<string, unknown>;
		expect(assistant.reasoning_content).toBeUndefined();
		expect(assistant.content).toBe("unsigned reasoning\n\nanswer");
	});

	it("uses reasoning_content for unsigned thinking only when the provider requires it", () => {
		const reasoningCompat = { ...compat, requiresReasoningContentOnAssistantMessages: true };
		const messages = convertMessages(
			buildModel(),
			buildContext([
				{ type: "thinking", thinking: "unsigned reasoning" },
				{ type: "text", text: "answer" },
			]),
			reasoningCompat,
		);

		const assistant = messages[1] as unknown as Record<string, unknown>;
		expect(assistant.reasoning_content).toBe("unsigned reasoning");
		expect(assistant.content).toBe("answer");
	});

	it("writes reasoning_content (not the signature field) when the provider requires it", () => {
		const reasoningCompat = { ...compat, requiresReasoningContentOnAssistantMessages: true };
		const messages = convertMessages(
			buildModel(),
			buildContext([
				{ type: "thinking", thinking: "step by step", thinkingSignature: "reasoning" },
				{ type: "text", text: "answer" },
			]),
			reasoningCompat,
		);

		const assistant = messages[1] as unknown as Record<string, unknown>;
		expect(assistant.reasoning_content).toBe("step by step");
	});

	it("sanitizes unpaired surrogates in replayed reasoning", () => {
		const reasoningCompat = { ...compat, requiresReasoningContentOnAssistantMessages: true };
		const messages = convertMessages(
			buildModel(),
			buildContext([
				{ type: "thinking", thinking: "before\ud800after" },
				{ type: "text", text: "answer" },
			]),
			reasoningCompat,
		);

		const assistant = messages[1] as unknown as Record<string, unknown>;
		expect(assistant.reasoning_content as string).not.toContain("\ud800");
	});

	it.each([
		{
			name: "thinking plus text",
			content: [
				{ type: "thinking", thinking: "internal reasoning" },
				{ type: "text", text: "visible answer" },
			] as AssistantMessage["content"],
			expected: [
				{ type: "text", text: "internal reasoning" },
				{ type: "text", text: "visible answer" },
			],
		},
		{
			name: "thinking only",
			content: [{ type: "thinking", thinking: "internal reasoning" }] as AssistantMessage["content"],
			expected: [{ type: "text", text: "internal reasoning" }],
		},
	])(
		"serializes $name as assistant text parts when the provider requires thinking-as-text",
		({ content, expected }) => {
			const messages = convertMessages(buildModel(), buildContext(content), {
				...compat,
				requiresThinkingAsText: true,
			});

			expect(messages[1]).toEqual({ role: "assistant", content: expected });
		},
	);

	it("replays signed thinking alongside a tool call", () => {
		const messages = convertMessages(
			buildModel(),
			buildContext([
				{ type: "thinking", thinking: "deciding to call a tool", thinkingSignature: "reasoning" },
				{ type: "toolCall", id: "call-1", name: "search", arguments: { q: "x" } },
			]),
			compat,
		);

		const assistant = messages[1] as unknown as Record<string, unknown>;
		expect(assistant.reasoning).toBe("deciding to call a tool");
		expect(Array.isArray(assistant.tool_calls)).toBe(true);
	});
});

function packet(delta: Record<string, unknown>, finish: string | null = null): string {
	return `data: ${JSON.stringify({ id: "fixture", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
}

async function withSse(
	write: (response: ServerResponse) => void,
	run: (model: Model<"openai-completions">, closed: Promise<void>) => Promise<void>,
	contentType: string | null = "text/event-stream",
): Promise<void> {
	let closeResponse = () => {};
	const closed = new Promise<void>((resolve) => {
		closeResponse = resolve;
	});
	const server = createServer((request, response) => {
		request.resume();
		response.on("close", closeResponse);
		response.writeHead(200, contentType === null ? {} : { "Content-Type": contentType });
		write(response);
	});
	try {
		server.listen(0, "127.0.0.1");
		await once(server, "listening");
		const address = server.address();
		if (!address || typeof address === "string") throw new Error("No fixture port");
		await run({ ...buildModel(), baseUrl: `http://127.0.0.1:${address.port}/v1` }, closed);
	} finally {
		server.closeAllConnections();
		await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
	}
}

async function bounded<T>(promise: Promise<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await Promise.race([
			promise,
			new Promise<never>((_, reject) => {
				// test-policy: allow wall-clock-timer -- Failure-only deadline bounds a held-open offline HTTP stream; it cannot make the test pass.
				timer = setTimeout(() => reject(new Error("Terminal stream did not settle")), 1500);
			}),
		]);
	} finally {
		clearTimeout(timer);
	}
}

const requestContext: Context = { messages: [{ role: "user", content: "test", timestamp: 1 }] };

describe("openai-completions terminal transport", () => {
	it.each(
		[
			{ name: "missing MIME", mime: null, prefix: "", marker: "[DONE]" },
			{ name: "plain MIME", mime: "text/plain", prefix: "", marker: "[DONE]" },
			{ name: "BOM empty DONE", mime: "text/event-stream", prefix: "\ufeff", marker: "[DONE]" },
			{ name: "trailing-space DONE", mime: "text/event-stream", prefix: "", marker: "[DONE] " },
			{ name: "SDK marker prefix", mime: "text/event-stream", prefix: "", marker: "[DONE]suffix" },
		].flatMap((test) => [false, true].map((heldOpen) => ({ ...test, heldOpen }))),
	)("PAPI-73 preserves SDK $name over HTTP (heldOpen=$heldOpen)", async ({ name, mime, prefix, marker, heldOpen }) => {
		await withSse(
			(response) => {
				const body = `${prefix}${name === "BOM empty DONE" ? "" : packet({ content: "answer" })}data: ${marker}\n\n`;
				if (heldOpen) response.write(body);
				else response.end(body);
			},
			async (model, closed) => {
				const result = await bounded(
					streamOpenAICompletions(model, requestContext, { apiKey: "offline" }).result(),
				);
				expect(result.stopReason).toBe("stop");
				expect(result.content).toEqual(name === "BOM empty DONE" ? [] : [{ type: "text", text: "answer" }]);
				await bounded(closed);
			},
			mime,
		);
	});

	it("PAPI-75 preserves explicit provider-error block end before terminal error", async () => {
		await withSse(
			(response) => response.end(packet({ content: "partial" }, "network_error")),
			async (model) => {
				const stream = streamOpenAICompletions(model, requestContext, { apiKey: "offline" });
				const events: string[] = [];
				for await (const event of stream) events.push(event.type);
				expect(events).toEqual(["start", "text_start", "text_delta", "text_end", "error"]);
				const result = await stream.result();
				expect(result.stopReason).toBe("error");
				expect(result.errorMessage).toBe("Provider finish_reason: network_error");
				expect(result.content).toEqual([{ type: "text", text: "partial" }]);
			},
		);
	});

	it.each(["\n", "\r\n", "\r"])(
		"PAPI-73 handles bytewise %j framing and UTF8 without accepting comments or literal markers",
		async (newline) => {
			const bytes = new TextEncoder().encode(
				`${packet({ content: "café [DONE]" })}: data: [DONE]${newline}${newline}data:[DONE]${newline}${newline}`,
			);
			let offset = 0;
			let cancelled = false;
			const source = new ReadableStream<Uint8Array>(
				{
					pull(controller) {
						if (offset < bytes.length) controller.enqueue(bytes.subarray(offset, ++offset));
					},
					cancel() {
						cancelled = true;
					},
				},
				{ highWaterMark: 0 },
			);
			const fetch = vi
				.spyOn(globalThis, "fetch")
				.mockResolvedValue(
					new Response(source, { headers: { "Content-Type": "text/event-stream; charset=utf-8" } }),
				);
			try {
				const result = await bounded(
					streamOpenAICompletions(buildModel(), requestContext, { apiKey: "offline" }).result(),
				);
				expect(result.stopReason).toBe("stop");
				expect(result.content).toEqual([{ type: "text", text: "café [DONE]" }]);
				expect(cancelled).toBe(true);
			} finally {
				fetch.mockRestore();
				await source.cancel().catch(() => {});
			}
		},
	);

	it("PAPI-73/PAPI-75 preserves preterminal transport errors and partial content", async () => {
		let pull = 0;
		const source = new ReadableStream<Uint8Array>(
			{
				pull(controller) {
					if (pull++ === 0) controller.enqueue(new TextEncoder().encode(packet({ content: "partial" })));
					else controller.error(new Error("fixture transport failure"));
				},
			},
			{ highWaterMark: 0 },
		);
		const fetch = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response(source, { headers: { "Content-Type": "text/event-stream" } }));
		try {
			const result = await streamOpenAICompletions(buildModel(), requestContext, { apiKey: "offline" }).result();
			expect(result.stopReason).toBe("error");
			expect(result.errorMessage).toBe("fixture transport failure");
			expect(result.content).toEqual([{ type: "text", text: "partial" }]);
		} finally {
			fetch.mockRestore();
			await source.cancel().catch(() => {});
		}
	});

	it("PAPI-73 leaves HTTP error identity intact", async () => {
		const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(JSON.stringify({ error: { message: "fixture rejection", type: "invalid_request_error" } }), {
				status: 400,
				headers: { "Content-Type": "application/json" },
			}),
		);
		try {
			const result = await streamOpenAICompletions(buildModel(), requestContext, { apiKey: "offline" }).result();
			expect(result.stopReason).toBe("error");
			expect(result.errorMessage).toContain("fixture rejection");
			expect(result.diagnostics?.[0]?.details).toMatchObject({ status: 400 });
		} finally {
			fetch.mockRestore();
		}
	});

	it.each(["\n", "\r\n"])(
		"PAPI-73 completes held-open DONE with %j framing and post-finish usage",
		async (newline) => {
			await withSse(
				(response) => {
					response.write(
						packet(
							{
								content: "literal [DONE] café",
								tool_calls: [
									{ index: 0, id: "call", type: "function", function: { name: "ping", arguments: "{}" } },
								],
							},
							"tool_calls",
						),
					);
					response.write(
						`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 7, completion_tokens: 3 } })}\n\n`,
					);
					response.write(`: [DONE]${newline}data: [DO`);
					response.write(`NE]${newline}${newline}`);
				},
				async (model, closed) => {
					const result = await bounded(
						streamOpenAICompletions(model, requestContext, { apiKey: "offline" }).result(),
					);
					expect(result.stopReason).toBe("toolUse");
					expect(result.content).toEqual([
						{ type: "text", text: "literal [DONE] café" },
						{ type: "toolCall", id: "call", name: "ping", arguments: {} },
					]);
					expect(result.usage.totalTokens).toBe(10);
					await bounded(closed);
				},
			);
		},
	);

	it.each([
		{ name: "thinking", delta: { reasoning_content: "unfinished" } },
		{ name: "text", delta: { content: "partial" } },
		{
			name: "tool",
			delta: {
				tool_calls: [{ index: 0, id: "call", type: "function", function: { name: "ping", arguments: '{"x":' } }],
			},
		},
	])("PAPI-75 rejects bare EOF during $name before terminal block events", async ({ delta }) => {
		await withSse(
			(response) => response.end(packet(delta)),
			async (model) => {
				const stream = streamOpenAICompletions(model, requestContext, { apiKey: "offline" });
				const events: string[] = [];
				for await (const event of stream) events.push(event.type);
				const result = await stream.result();
				expect(result.stopReason).toBe("error");
				expect(result.content).toHaveLength(1);
				expect(result.errorMessage).toContain("terminal");
				expect(events).not.toContain("toolcall_end");
				expect(events).not.toContain("done");
			},
		);
	});

	it.each([
		{ name: "empty DONE", body: "data: [DONE]\n\n", reason: "stop" },
		{ name: "empty finish", body: packet({}, "stop"), reason: "stop" },
		{ name: "thinking length", body: packet({ reasoning_content: "thought" }, "length"), reason: "length" },
		{ name: "text EOF after finish", body: packet({ content: "answer" }, "stop"), reason: "stop" },
		{ name: "provider error", body: packet({ content: "partial" }, "network_error"), reason: "error" },
	])("PAPI-75 preserves $name", async ({ body, reason }) => {
		await withSse(
			(response) => response.end(body),
			async (model) => {
				const result = await streamOpenAICompletions(model, requestContext, { apiKey: "offline" }).result();
				expect(result.stopReason).toBe(reason);
				if (reason === "error") expect(result.errorMessage).toBe("Provider finish_reason: network_error");
			},
		);
	});

	it("PAPI-73/PAPI-75 preserves cancellation and closes an unfinished body", async () => {
		await withSse(
			(response) => response.write(packet({ reasoning_content: "partial" })),
			async (model, closed) => {
				const abort = new AbortController();
				const stream = streamOpenAICompletions(model, requestContext, { apiKey: "offline", signal: abort.signal });
				for await (const event of stream) {
					if (event.type === "thinking_delta") abort.abort();
				}
				const result = await stream.result();
				expect(result.stopReason).toBe("aborted");
				expect(result.content).toEqual([
					{ type: "thinking", thinking: "partial", thinkingSignature: "reasoning_content" },
				]);
				await bounded(closed);
			},
		);
	});
});

it("PAPI-88 retains configured Prime Inference reasoning after a length-limited turn", async () => {
	const model = getModel("prime-inference", "deepseek/deepseek-v4-flash");
	expect(model.compat?.requiresReasoningContentOnAssistantMessages).toBe(true);
	const field = "reasoning";
	const thought = "Native reasoning only";
	const responses = [
		`${packet({ [field]: thought })}${packet({}, "length")}data: [DONE]\n\n`,
		`${packet({ content: "ok" }, "stop")}data: [DONE]\n\n`,
	];
	const requests: Array<{ messages: Array<Record<string, unknown>>; thinking?: { type: string } }> = [];
	const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
		const body = responses.shift();
		if (!body || typeof init?.body !== "string") throw new Error("Unexpected Chat Completions fixture request");
		requests.push(JSON.parse(init.body));
		return new Response(body, { headers: { "content-type": "text/event-stream" } });
	});
	try {
		const options = { apiKey: "offline-test-key", reasoningEffort: "high" } as const;
		const first = await streamOpenAICompletions(model, { messages: [firstPrompt] }, options).result();
		expect(first.stopReason).toBe("length");
		const { stored, messages } = reloadAssistantTurn(first);
		expect((await streamOpenAICompletions(model, { messages }, options).result()).stopReason).toBe("stop");
		expect(requests).toHaveLength(2);
		expect(requests[0].thinking).toEqual({ type: "enabled" });
		expect.soft(stored.content).toEqual([{ type: "thinking", thinking: thought, thinkingSignature: field }]);
		const replayed = requests[1].messages.find((message) => message.role === "assistant");
		expect(replayed).toMatchObject({ reasoning_content: thought });
		expect(replayed?.[field]).toBeUndefined();
		expect(replayed?.content ?? "").toBe("");
		expect(replayed?.tool_calls).toBeUndefined();
	} finally {
		fetchSpy.mockRestore();
	}
});
