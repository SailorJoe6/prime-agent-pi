import type {
	ConverseStreamCommandInput,
	ConverseStreamOutput,
	ReasoningContentBlockDelta,
} from "@aws-sdk/client-bedrock-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type BedrockOptions, streamBedrock, streamSimpleBedrock } from "../src/providers/amazon-bedrock.js";
import type { Context, Model } from "../src/types.js";
import { getFixtureModel } from "./fixture-models.js";
import { firstPrompt, reloadAssistantTurn } from "./persisted-assistant-fixture.js";

const bedrockMock = vi.hoisted(() => ({
	constructorCalls: [] as Array<Record<string, unknown>>,
	commandInputs: [] as unknown[],
	responses: [] as ConverseStreamOutput[][],
}));

vi.mock("@aws-sdk/client-bedrock-runtime", () => {
	class BedrockRuntimeServiceException extends Error {}

	class BedrockRuntimeClient {
		constructor(config: Record<string, unknown>) {
			bedrockMock.constructorCalls.push(config);
		}

		async send(command: { input: unknown }) {
			bedrockMock.commandInputs.push(command.input);
			const output = bedrockMock.responses.shift();
			if (!output) throw new Error("mock send");
			return {
				$metadata: {},
				stream: (async function* () {
					yield* output;
				})(),
			};
		}
	}

	class ConverseStreamCommand {
		readonly input: unknown;

		constructor(input: unknown) {
			this.input = input;
		}
	}

	return {
		BedrockRuntimeClient,
		BedrockRuntimeServiceException,
		ConverseStreamCommand,
		StopReason: {
			END_TURN: "end_turn",
			STOP_SEQUENCE: "stop_sequence",
			MAX_TOKENS: "max_tokens",
			MODEL_CONTEXT_WINDOW_EXCEEDED: "model_context_window_exceeded",
			TOOL_USE: "tool_use",
		},
		CachePointType: { DEFAULT: "default" },
		CacheTTL: { ONE_HOUR: "1h" },
		ConversationRole: { ASSISTANT: "assistant", USER: "user" },
		ImageFormat: { JPEG: "jpeg", PNG: "png", GIF: "gif", WEBP: "webp" },
		ToolResultStatus: { ERROR: "error", SUCCESS: "success" },
	};
});

interface BedrockThinkingPayload extends Pick<ConverseStreamCommandInput, "system" | "messages"> {
	inferenceConfig?: { maxTokens?: number; temperature?: number };
	additionalModelRequestFields?: {
		thinking?: { type: string; budget_tokens?: number; display?: string };
		output_config?: { effort?: string };
		anthropic_beta?: string[];
	};
}

function makeContext(): Context {
	return {
		messages: [{ role: "user", content: "Hello", timestamp: Date.now() }],
	};
}

async function capturePayload(
	model: Model<"bedrock-converse-stream">,
	options?: BedrockOptions,
	context: Context = makeContext(),
	adapter: typeof streamBedrock = streamBedrock,
): Promise<BedrockThinkingPayload> {
	const commandIndex = bedrockMock.commandInputs.length;
	const s = adapter(model, context, { reasoning: "high", ...options });

	for await (const event of s) {
		if (event.type === "error") {
			break;
		}
	}

	if (bedrockMock.commandInputs.length !== commandIndex + 1) {
		throw new Error("Expected one Bedrock command at the SDK boundary");
	}

	return bedrockMock.commandInputs[commandIndex] as BedrockThinkingPayload;
}

describe("PAPI-88 Bedrock stored reasoning replay", () => {
	const delta = (reasoningContent: ReasoningContentBlockDelta): ConverseStreamOutput => ({
		contentBlockDelta: { contentBlockIndex: 0, delta: { reasoningContent } },
	});
	const stop: ConverseStreamOutput = { contentBlockStop: { contentBlockIndex: 0 } };
	const signed = (text: string, signature: string) => ({ reasoningContent: { reasoningText: { text, signature } } });
	const storedThinking = (thinking: string, thinkingSignature: string) => ({
		type: "thinking",
		thinking,
		thinkingSignature,
	});
	const frame = (blocks: ConverseStreamOutput[]): ConverseStreamOutput[] => [
		{ messageStart: { role: "assistant" } },
		...blocks,
		{ messageStop: { stopReason: "end_turn" } },
	];
	it.each([
		{
			name: "split text and signature deltas within one block",
			events: [
				delta({ text: "on" }),
				delta({ text: "e" }),
				delta({ signature: "sig+" }),
				delta({ signature: "one/=" }),
				stop,
			],
			stored: [storedThinking("one", "sig+one/=")],
			wire: [signed("one", "sig+one/=")],
		},
		{
			name: "empty signed thinking",
			events: [delta({ signature: "sig+empty/=" }), stop],
			stored: [storedThinking("", "sig+empty/=")],
			wire: [signed("", "sig+empty/=")],
		},
		{
			name: "distinct signed blocks sharing a content index with a stop between them",
			events: [
				delta({ text: "one" }),
				delta({ signature: "sig+one/=" }),
				stop,
				delta({ text: "two" }),
				delta({ signature: "sig+two/=" }),
				stop,
			],
			stored: [storedThinking("one", "sig+one/="), storedThinking("two", "sig+two/=")],
			wire: [signed("one", "sig+one/="), signed("two", "sig+two/=")],
		},
		{
			name: "distinct signed blocks sharing one index without an intervening stop (#4013)",
			events: [
				delta({ text: "one" }),
				delta({ signature: "sig+one/=" }),
				delta({ text: "two" }),
				delta({ signature: "sig+two/=" }),
				stop,
			],
			stored: [storedThinking("one", "sig+one/="), storedThinking("two", "sig+two/=")],
			wire: [signed("one", "sig+one/="), signed("two", "sig+two/=")],
		},
		{
			name: "redacted bytes split over two deltas",
			events: [
				delta({ redactedContent: Uint8Array.of(0, 255) }),
				delta({ redactedContent: Uint8Array.of(128, 1) }),
				stop,
			],
			stored: [{ type: "thinking", redacted: true, thinkingSignature: "AP+AAQ==" }],
			wire: [{ reasoningContent: { redactedContent: Uint8Array.of(0, 255, 128, 1) } }],
		},
	])("preserves $name", async (testCase) => {
		const model = getFixtureModel<"bedrock-converse-stream">("amazon-bedrock", "global.anthropic.claude-opus-4-6-v1");
		const commandIndex = bedrockMock.commandInputs.length;
		bedrockMock.responses.push(frame(testCase.events), frame([]));
		try {
			const first = await streamBedrock(
				model,
				{ messages: [firstPrompt] },
				{ cacheRetention: "none", reasoning: "high" },
			).result();
			expect(first.stopReason).toBe("stop");
			const { stored, messages } = reloadAssistantTurn(first);
			const next = await streamBedrock(model, { messages }, { cacheRetention: "none", reasoning: "high" }).result();
			expect(next.stopReason).toBe("stop");
			expect(bedrockMock.commandInputs).toHaveLength(commandIndex + 2);
			const payload = bedrockMock.commandInputs[commandIndex + 1] as ConverseStreamCommandInput;
			expect.soft(stored.content).toMatchObject(testCase.stored);
			expect(
				payload.messages?.filter((message) => message.role === "assistant").map((message) => message.content),
			).toEqual([testCase.wire]);
		} finally {
			bedrockMock.responses.length = 0;
		}
	});
});

describe("Bedrock thinking payload", () => {
	it("uses adaptive thinking for Claude Opus 4.7 when reasoning is enabled", async () => {
		const baseModel = getFixtureModel<"bedrock-converse-stream">(
			"amazon-bedrock",
			"global.anthropic.claude-opus-4-6-v1",
		)!;
		const model: Model<"bedrock-converse-stream"> = {
			...baseModel,
			id: "global.anthropic.claude-opus-4-7-v1",
			name: "Claude Opus 4.7 (Global)",
		};

		const payload = await capturePayload(model);

		expect(payload.additionalModelRequestFields?.thinking).toEqual({ type: "adaptive", display: "summarized" });
		expect(payload.additionalModelRequestFields?.output_config).toEqual({ effort: "high" });
		expect(payload.additionalModelRequestFields?.anthropic_beta).toBeUndefined();
	});

	it("maps xhigh reasoning to effort=xhigh for Claude Opus 4.7", async () => {
		const model = getFixtureModel<"bedrock-converse-stream">("amazon-bedrock", "global.anthropic.claude-opus-4-7")!;

		const payload = await capturePayload(model, { reasoning: "xhigh" });

		expect(payload.additionalModelRequestFields?.thinking).toEqual({ type: "adaptive", display: "summarized" });
		expect(payload.additionalModelRequestFields?.output_config).toEqual({ effort: "xhigh" });
		expect(payload.additionalModelRequestFields?.anthropic_beta).toBeUndefined();
	});

	it("clamps xhigh reasoning to effort=max for Claude Opus 4.6 (no native xhigh)", async () => {
		const model = getFixtureModel<"bedrock-converse-stream">(
			"amazon-bedrock",
			"global.anthropic.claude-opus-4-6-v1",
		)!;

		const payload = await capturePayload(model, { reasoning: "xhigh" });

		expect(payload.additionalModelRequestFields?.output_config).toEqual({ effort: "max" });
	});

	it("maps max reasoning to effort=max for Claude Opus 4.6 (adaptive)", async () => {
		const model = getFixtureModel<"bedrock-converse-stream">(
			"amazon-bedrock",
			"global.anthropic.claude-opus-4-6-v1",
		)!;

		const payload = await capturePayload(model, { reasoning: "max" });

		expect(payload.additionalModelRequestFields?.thinking).toEqual({ type: "adaptive", display: "summarized" });
		expect(payload.additionalModelRequestFields?.output_config).toEqual({ effort: "max" });
		expect(payload.additionalModelRequestFields?.anthropic_beta).toBeUndefined();
	});

	it("uses adaptive thinking with effort for Claude Fable 5", async () => {
		const model = getFixtureModel<"bedrock-converse-stream">("amazon-bedrock", "global.anthropic.claude-fable-5")!;

		const payload = await capturePayload(model, { reasoning: "xhigh" });

		expect(payload.additionalModelRequestFields?.thinking).toEqual({ type: "adaptive", display: "summarized" });
		expect(payload.additionalModelRequestFields?.output_config).toEqual({ effort: "xhigh" });
	});

	it("drops temperature for Claude Fable 5 (sampling params are rejected)", async () => {
		const model = getFixtureModel<"bedrock-converse-stream">("amazon-bedrock", "global.anthropic.claude-fable-5")!;

		const payload = await capturePayload(model, { reasoning: "high", temperature: 0.5 });

		expect(payload.inferenceConfig?.temperature).toBeUndefined();
	});

	it("omits display for GovCloud model ids on non-adaptive Claude thinking", async () => {
		const baseModel = getFixtureModel<"bedrock-converse-stream">(
			"amazon-bedrock",
			"us.anthropic.claude-sonnet-4-5-20250929-v1:0",
		)!;
		const model: Model<"bedrock-converse-stream"> = {
			...baseModel,
			id: "us-gov.anthropic.claude-sonnet-4-5-20250929-v1:0",
			name: "Claude Sonnet 4.5 (GovCloud)",
		};

		const payload = await capturePayload(model);

		expect(payload.additionalModelRequestFields?.thinking).toEqual({ type: "enabled", budget_tokens: 16384 });
		expect(payload.additionalModelRequestFields?.anthropic_beta).toEqual(["interleaved-thinking-2025-05-14"]);
	});

	it("omits display for GovCloud regions on adaptive Claude thinking", async () => {
		const baseModel = getFixtureModel<"bedrock-converse-stream">(
			"amazon-bedrock",
			"global.anthropic.claude-opus-4-6-v1",
		)!;
		const model: Model<"bedrock-converse-stream"> = {
			...baseModel,
			id: "global.anthropic.claude-opus-4-7-v1",
			name: "Claude Opus 4.7 (Global)",
		};

		const payload = await capturePayload(model, { region: "us-gov-west-1" });

		expect(payload.additionalModelRequestFields?.thinking).toEqual({ type: "adaptive" });
		expect(payload.additionalModelRequestFields?.output_config).toEqual({ effort: "high" });
		expect(payload.additionalModelRequestFields?.anthropic_beta).toBeUndefined();
	});
});

describe("Bedrock Haiku 5 thinking (PAPI-55)", () => {
	const baseModel = getFixtureModel<"bedrock-converse-stream">(
		"amazon-bedrock",
		"global.anthropic.claude-opus-4-6-v1",
	);
	const model: Model<"bedrock-converse-stream"> = {
		...baseModel,
		id: "global.anthropic.claude-haiku-5",
		name: "Claude Haiku 5 (Global)",
		thinkingLevelMap: { minimal: null, low: "low", medium: "medium", high: "high", xhigh: null, max: null },
	};

	it.each(["low", "medium", "high"] as const)(
		"sends adaptive thinking with %s effort through the simple adapter",
		async (reasoning) => {
			const payload = await capturePayload(
				model,
				{ reasoning, maxTokens: 4096, thinkingBudgets: { high: 1234 } },
				makeContext(),
				streamSimpleBedrock,
			);

			expect(payload.additionalModelRequestFields).toEqual({
				thinking: { type: "adaptive", display: "summarized" },
				output_config: { effort: reasoning },
			});
			expect(payload.inferenceConfig?.maxTokens).toBe(4096);
		},
	);

	it.each([
		{ id: "us.anthropic.claude-haiku-5-v1:0", name: "Model" },
		{ id: "eu.anthropic.claude-haiku-5-v1:0", name: "Model" },
		{
			id: "arn:aws:bedrock:us-east-1:123456789012:application-inference-profile/haiku-profile",
			name: "Claude Haiku 5",
		},
	])("recognizes $id / $name for adaptive thinking and explicit off", async ({ id, name }) => {
		const target = { ...model, id, name };
		const enabled = await capturePayload(target, { reasoning: "high" }, makeContext(), streamSimpleBedrock);
		expect(enabled.additionalModelRequestFields).toEqual({
			thinking: { type: "adaptive", display: "summarized" },
			output_config: { effort: "high" },
		});

		const disabled = await capturePayload(
			target,
			{ reasoning: "off", thinkingBudgets: { high: 1234 } },
			makeContext(),
			streamSimpleBedrock,
		);
		expect(disabled.additionalModelRequestFields).toEqual({ thinking: { type: "disabled" } });
	});

	it.each([streamBedrock, streamSimpleBedrock])("preserves omitted reasoning and explicit off", async (adapter) => {
		const omitted = await capturePayload(model, { reasoning: undefined }, makeContext(), adapter);
		expect(omitted.additionalModelRequestFields).toBeUndefined();
		const disabled = await capturePayload(model, { reasoning: "off" }, makeContext(), adapter);
		expect(disabled.additionalModelRequestFields).toEqual({ thinking: { type: "disabled" } });
	});

	it.each([
		{ id: "anthropic.claude-haiku-4-5", name: "Claude Haiku 4.5", adaptive: false },
		{ id: "anthropic.claude-sonnet-4-5", name: "Claude Sonnet 4.5", adaptive: false },
		{ id: baseModel.id, name: baseModel.name, adaptive: true },
	])("keeps legacy behavior for $name", async ({ id, name, adaptive }) => {
		const target = { ...baseModel, id, name };
		const enabled = await capturePayload(target, { reasoning: "high" }, makeContext(), streamSimpleBedrock);
		expect(enabled.additionalModelRequestFields).toEqual(
			adaptive
				? {
						thinking: { type: "adaptive", display: "summarized" },
						output_config: { effort: "high" },
					}
				: {
						thinking: { type: "enabled", budget_tokens: 16384, display: "summarized" },
						anthropic_beta: ["interleaved-thinking-2025-05-14"],
					},
		);
		for (const reasoning of ["off", undefined] as const) {
			const payload = await capturePayload(target, { reasoning }, makeContext(), streamSimpleBedrock);
			expect(payload.additionalModelRequestFields).toBeUndefined();
		}
	});
});

describe("Application inference profile support", () => {
	it("uses adaptive thinking when model.name contains the model name but ARN does not", async () => {
		const baseModel = getFixtureModel<"bedrock-converse-stream">(
			"amazon-bedrock",
			"global.anthropic.claude-opus-4-6-v1",
		)!;
		const model: Model<"bedrock-converse-stream"> = {
			...baseModel,
			id: "arn:aws:bedrock:us-east-1:123456789012:application-inference-profile/my-profile",
			name: "Claude Opus 4.6",
		};

		const payload = await capturePayload(model);

		expect(payload.additionalModelRequestFields?.thinking).toEqual({ type: "adaptive", display: "summarized" });
		expect(payload.additionalModelRequestFields?.output_config).toEqual({ effort: "high" });
	});

	it("injects cache points when model.name identifies a supported Claude model", async () => {
		const baseModel = getFixtureModel<"bedrock-converse-stream">(
			"amazon-bedrock",
			"global.anthropic.claude-opus-4-6-v1",
		)!;
		const model: Model<"bedrock-converse-stream"> = {
			...baseModel,
			id: "arn:aws:bedrock:us-east-1:123456789012:application-inference-profile/my-profile",
			name: "Claude Sonnet 4.6",
		};

		let capturedPayload: any;
		const s = streamBedrock(
			model,
			{
				systemPrompt: "You are helpful.",
				messages: [{ role: "user", content: "Hello", timestamp: Date.now() }],
			},
			{
				signal: AbortSignal.abort(),
				onPayload: (payload) => {
					capturedPayload = payload;
					return payload;
				},
			},
		);

		for await (const event of s) {
			if (event.type === "error") break;
		}

		expect(capturedPayload.system).toHaveLength(2);
		expect(capturedPayload.system[1]).toHaveProperty("cachePoint");

		const lastMsg = capturedPayload.messages[capturedPayload.messages.length - 1];
		const lastContent = lastMsg.content[lastMsg.content.length - 1];
		expect(lastContent).toHaveProperty("cachePoint");
	});

	it("falls back to fixed-budget thinking for non-adaptive Claude via model.name", async () => {
		const baseModel = getFixtureModel<"bedrock-converse-stream">(
			"amazon-bedrock",
			"us.anthropic.claude-sonnet-4-5-20250929-v1:0",
		)!;
		const model: Model<"bedrock-converse-stream"> = {
			...baseModel,
			id: "arn:aws:bedrock:us-east-1:123456789012:application-inference-profile/my-profile",
			name: "Claude Sonnet 4.5",
		};

		const payload = await capturePayload(model);

		expect(payload.additionalModelRequestFields?.thinking).toMatchObject({
			type: "enabled",
			budget_tokens: expect.any(Number),
		});
		expect(payload.additionalModelRequestFields?.anthropic_beta).toEqual(["interleaved-thinking-2025-05-14"]);
	});
});

describe("Bedrock prompt caching (PAPI-58)", () => {
	const profileId = "arn:aws:bedrock:us-east-1:123456789012:application-inference-profile/cache-test";
	const baseModel = getFixtureModel<"bedrock-converse-stream">(
		"amazon-bedrock",
		"global.anthropic.claude-opus-4-6-v1",
	);
	const models = [
		{ id: "us.anthropic.claude-sonnet-5-5-v1:0", name: "Model", eligible: true },
		{ id: "global.anthropic.claude-opus-10-0", name: "Model", eligible: true },
		{ id: profileId, name: "Claude Sonnet 5.5", eligible: true },
		{ id: profileId, name: "Claude Opus 10.0", eligible: true },
		{ id: "global.anthropic.claude-fable-5-1", name: "Model", eligible: true },
		{ id: "global.anthropic.claude-mythos-6", name: "Model", eligible: true },
		{ id: "global.anthropic.claude-haiku-5", name: "Model", eligible: true },
		{ id: baseModel.id, name: "Model", eligible: true },
		{ id: "anthropic.claude-3-7-sonnet-v1:0", name: "Model", eligible: true },
		{ id: "anthropic.claude-3-5-haiku-v1:0", name: "Model", eligible: true },
		{ id: "anthropic.claude-3-5-sonnet-v1:0", name: "Model", eligible: false },
		{ id: "anthropic.claude-sonnet-3", name: "Model", eligible: false },
		{ id: "anthropic.claude-unknown-5", name: "Model", eligible: false },
	];

	it.each(
		models.flatMap((model) =>
			(["short", "long", "none"] as const).map((cacheRetention) => ({ ...model, cacheRetention })),
		),
	)(
		"places cache points for $id / $name with $cacheRetention retention",
		async ({ id, name, eligible, cacheRetention }) => {
			const payload = await capturePayload(
				{ ...baseModel, id, name },
				{ cacheRetention },
				{ systemPrompt: "Be helpful.", messages: [{ role: "user", content: "Hello", timestamp: 0 }] },
			);
			const cachePoints =
				eligible && cacheRetention !== "none"
					? [{ cachePoint: { type: "default", ...(cacheRetention === "long" ? { ttl: "1h" } : {}) } }]
					: [];
			expect(payload.system).toEqual([{ text: "Be helpful." }, ...cachePoints]);
			expect(payload.messages).toEqual([{ role: "user", content: [{ text: "Hello" }, ...cachePoints] }]);
		},
	);

	it("keeps system caching but adds no message cache point when ending on an assistant", async () => {
		const model = { ...baseModel, id: "global.anthropic.claude-sonnet-5", name: "Model" };
		const payload = await capturePayload(
			model,
			{ cacheRetention: "short" },
			{
				systemPrompt: "Be helpful.",
				messages: [
					{ role: "user", content: "Hello", timestamp: 0 },
					{
						role: "assistant",
						content: [{ type: "text", text: "Hi" }],
						api: model.api,
						provider: model.provider,
						model: model.id,
						usage: {
							input: 0,
							output: 0,
							cacheRead: 0,
							cacheWrite: 0,
							totalTokens: 0,
							cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
						},
						stopReason: "stop",
						timestamp: 0,
					},
				],
			},
		);
		expect(payload.system).toEqual([{ text: "Be helpful." }, { cachePoint: { type: "default" } }]);
		expect(payload.messages).toEqual([
			{ role: "user", content: [{ text: "Hello" }] },
			{ role: "assistant", content: [{ text: "Hi" }] },
		]);
	});
});

describe("Bedrock endpoint resolution", () => {
	const awsEnvVars = ["AWS_REGION", "AWS_DEFAULT_REGION", "AWS_PROFILE"] as const;
	const originalEnv = Object.fromEntries(awsEnvVars.map((name) => [name, process.env[name]]));

	beforeEach(() => {
		bedrockMock.constructorCalls.length = 0;
		for (const name of awsEnvVars) delete process.env[name];
	});

	afterEach(() => {
		for (const name of awsEnvVars) {
			const value = originalEnv[name];
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
		}
	});

	it("assigns eu-central-1 runtime URLs to built-in EU inference profiles", () => {
		expect(
			getFixtureModel<"bedrock-converse-stream">("amazon-bedrock", "eu.anthropic.claude-sonnet-4-5-20250929-v1:0")!
				.baseUrl,
		).toBe("https://bedrock-runtime.eu-central-1.amazonaws.com");
	});

	it.each([
		{
			name: "does not pin standard AWS endpoints when AWS_REGION is configured",
			env: "us-east-2",
			modelId: "us.anthropic.claude-opus-4-7" as const,
			baseUrl: undefined,
			endpoint: undefined,
			region: "us-east-2",
		},
		{
			name: "derives the region from a built-in EU endpoint when nothing is configured",
			env: undefined,
			modelId: "eu.anthropic.claude-sonnet-4-5-20250929-v1:0" as const,
			baseUrl: undefined,
			endpoint: "https://bedrock-runtime.eu-central-1.amazonaws.com",
			region: "eu-central-1",
		},
		{
			name: "passes custom Bedrock endpoints through to the SDK client",
			env: "us-west-2",
			modelId: "us.anthropic.claude-opus-4-7" as const,
			baseUrl: "https://bedrock-vpc.example.com",
			endpoint: "https://bedrock-vpc.example.com",
			region: "us-west-2",
		},
	])("$name", async ({ env, modelId, baseUrl, endpoint, region }) => {
		if (env) process.env.AWS_REGION = env;
		const baseModel = getFixtureModel<"bedrock-converse-stream">("amazon-bedrock", modelId)!;
		const model: Model<"bedrock-converse-stream"> = baseUrl ? { ...baseModel, baseUrl } : baseModel;

		await streamBedrock(model, makeContext(), { cacheRetention: "none" }).result();

		expect(bedrockMock.constructorCalls).toHaveLength(1);
		expect(bedrockMock.constructorCalls[0].endpoint).toBe(endpoint);
		expect(bedrockMock.constructorCalls[0].region).toBe(region);
	});
});
