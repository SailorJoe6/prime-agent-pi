import { existsSync } from "node:fs";
import type { AgentContext, AgentTool } from "@earendil-works/pi-agent-core";
import { Agent } from "@earendil-works/pi-agent-core";
import {
	type AssistantMessage,
	createAssistantMessageEventStream,
	fauxAssistantMessage,
	fauxToolCall,
	getApiProvider,
	registerApiProvider,
	type Usage,
	unregisterApiProviders,
} from "@earendil-works/pi-ai";
import { Type } from "typebox";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AgentSession } from "../../src/core/agent-session.js";
import type { AgentSessionRuntime } from "../../src/core/agent-session-runtime.js";
import { AuthStorage } from "../../src/core/auth-storage.js";
import type { ExtensionFactory } from "../../src/core/extensions/types.js";
import { GOAL_STATE_CUSTOM_TYPE } from "../../src/core/goals.js";
import { ModelRegistry } from "../../src/core/model-registry.js";
import { SessionManager } from "../../src/core/session-manager.js";
import { SettingsManager } from "../../src/core/settings-manager.js";
import type { SideQuestionEvent } from "../../src/core/side-question.js";
import { InProcessAgentConnection } from "../../src/modes/agent-connection/in-process-agent-connection.js";
import { createTestResourceLoader } from "../utilities.js";
import {
	conversationMessages,
	createHarness,
	getAssistantTexts,
	getMessageText,
	type Harness,
	type HarnessOptions,
} from "./harness.js";
import { createDeferred } from "./scheduling.js";

function assistantWithUsage(message: string | AssistantMessage, usage: Partial<Usage>): AssistantMessage {
	const base = typeof message === "string" ? fauxAssistantMessage(message) : message;
	return {
		...base,
		usage: { ...base.usage, ...usage, cost: { ...base.usage.cost, ...usage.cost } },
	};
}

function goalContextMessages(harness: Harness) {
	return harness.session.messages.filter(
		(message) => message.role === "custom" && message.customType === "goal_context",
	);
}

function visibleAssistantTexts(harness: Harness): string[] {
	return getAssistantTexts(harness).filter(Boolean);
}

function currentAgentContext(harness: Harness): AgentContext {
	const state = harness.session.agent.state;
	return {
		systemPrompt: state.systemPrompt,
		messages: [...state.messages],
		tools: [...state.tools],
	};
}

async function waitForCondition(predicate: () => boolean): Promise<void> {
	for (let attempt = 0; attempt < 100; attempt++) {
		if (predicate()) {
			return;
		}
		await new Promise((resolve) => setTimeout(resolve, 0));
	}
	throw new Error("condition was not met");
}

/**
 * Stand-in for the real ipython tool. Goal calls reach the host over the
 * kernel comm bridge while an ipython cell executes; this stub mirrors that
 * timing by dispatching `goal.*` host requests from inside tool execution.
 *
 * Cell format: `goal.<op>` optionally followed by a JSON payload, e.g.
 * `goal.create {"objective": "write a note"}`.
 */
function createFauxIpythonTool(sessionRef: { current?: AgentSession }): AgentTool {
	return {
		name: "ipython",
		label: "ipython",
		description: "Execute Python code in the agent kernel.",
		parameters: Type.Object({ code: Type.String() }),
		execute: async (_toolCallId, params) => {
			const session = sessionRef.current;
			if (!session) {
				throw new Error("test session is not initialized");
			}
			const code = (params as { code: string }).code.trim();
			let text = "";
			if (code.startsWith("goal.")) {
				const spaceIndex = code.indexOf(" ");
				const type = spaceIndex < 0 ? code : code.slice(0, spaceIndex);
				const payload = spaceIndex < 0 ? {} : JSON.parse(code.slice(spaceIndex + 1));
				text = JSON.stringify(session.handleGoalHostRequest(type, payload));
			}
			return { content: [{ type: "text", text }], details: {} };
		},
	};
}

const COMPLETE_GOAL_CELL = { code: "goal.complete" };

function completeGoalResponses(): AssistantMessage[] {
	return [
		fauxAssistantMessage(fauxToolCall("ipython", COMPLETE_GOAL_CELL), { stopReason: "toolUse" }),
		fauxAssistantMessage("Goal complete."),
	];
}

function createWaitingTool(): {
	tool: AgentTool;
	release: () => void;
	waitForStart: (harness: Harness) => Promise<void>;
} {
	let releaseToolExecution: (() => void) | undefined;
	const toolRelease = new Promise<void>((resolve) => {
		releaseToolExecution = resolve;
	});
	const tool: AgentTool = {
		name: "wait",
		label: "Wait",
		description: "Wait for release.",
		parameters: Type.Object({}),
		execute: async (_toolCallId, _params, signal) => {
			await new Promise<void>((resolve, reject) => {
				if (signal?.aborted) {
					reject(new Error("aborted"));
					return;
				}
				const abort = () => reject(new Error("aborted"));
				signal?.addEventListener("abort", abort, { once: true });
				toolRelease.then(() => {
					signal?.removeEventListener("abort", abort);
					resolve();
				});
			});
			return { content: [{ type: "text", text: "released" }], details: {}, terminate: true };
		},
	};
	return {
		tool,
		release: () => releaseToolExecution?.(),
		waitForStart: (harness) =>
			new Promise<void>((resolve) => {
				const unsubscribe = harness.session.subscribe((event) => {
					if (event.type === "tool_execution_start" && event.toolName === "wait") {
						unsubscribe();
						resolve();
					}
				});
			}),
	};
}

async function accountThreeTokenTurn(harness: Harness, waiting: ReturnType<typeof createWaitingTool>): Promise<void> {
	const stream = harness.session.agent.streamFn;
	harness.session.agent.streamFn = (model, context, options) => {
		const outer = createAssistantMessageEventStream();
		void (async () => {
			for await (const event of await stream(model, context, options)) {
				if (event.type === "done") {
					event.message.usage = assistantWithUsage(event.message, {
						input: 2,
						output: 1,
						cacheRead: 0,
						cacheWrite: 0,
						totalTokens: 3,
					}).usage;
				}
				outer.push(event);
			}
		})();
		return outer;
	};
	harness.setResponses([fauxAssistantMessage(fauxToolCall("wait", {}), { stopReason: "toolUse" })]);
	const waitForStart = waiting.waitForStart(harness);
	const prompt = harness.session.prompt("Continue with one turn.");
	await waitForStart;
	await harness.session.abort();
	await prompt;
}

describe("AgentSession goals", () => {
	const harnesses: Harness[] = [];

	afterEach(() => {
		while (harnesses.length > 0) {
			harnesses.pop()?.cleanup();
		}
	});

	async function createGoalHarness(
		extraTools: AgentTool[] = [],
		options?: Pick<HarnessOptions, "settings" | "persistSession" | "extensionFactories">,
	): Promise<Harness> {
		const sessionRef: { current?: AgentSession } = {};
		const harness = await createHarness({ tools: [createFauxIpythonTool(sessionRef), ...extraTools], ...options });
		sessionRef.current = harness.session;
		harnesses.push(harness);
		return harness;
	}

	it("counts both billed final-answer attempts against the goal budget (PAPI-193)", async () => {
		const harness = await createGoalHarness();
		const stream = harness.session.agent.streamFn;
		const bills = [8, 12, 4];
		let calls = 0;
		harness.session.agent.streamFn = (model, context, options) => {
			const bill = bills[calls++];
			const outer = createAssistantMessageEventStream();
			void (async () => {
				for await (const event of await stream(model, context, options)) {
					if (event.type === "done" && bill !== undefined) {
						event.message.usage = assistantWithUsage(event.message, {
							input: 1,
							output: bill - 1,
							cacheRead: 0,
							cacheWrite: 0,
							totalTokens: bill,
						}).usage;
					}
					outer.push(event);
				}
			})();
			return outer;
		};
		harness.setResponses([
			fauxAssistantMessage("An unfinished answer", { stopReason: "length" }),
			fauxAssistantMessage("Forty-two."),
			fauxAssistantMessage("Budget noted."),
		]);

		await harness.session.prompt("/goal --budget 10 give a final answer");
		await harness.session.waitForIdle();

		expect(getAssistantTexts(harness)).toContain("Forty-two.");
		// The retry crosses the goal budget; any subsequent budget acknowledgement is not goal spend.
		expect(harness.session.goalState).toMatchObject({ status: "budget_limited", tokensUsed: 20 });
	});

	it("keeps continuing until the model completes the goal through ipython", async () => {
		const harness = await createGoalHarness();
		harness.setResponses([
			fauxAssistantMessage("I need another step."),
			fauxAssistantMessage("The work is complete."),
			...completeGoalResponses(),
		]);

		await harness.session.prompt("/goal finish the task");

		expect(visibleAssistantTexts(harness)).toEqual([
			"I need another step.",
			"The work is complete.",
			"Goal complete.",
		]);
		expect(goalContextMessages(harness)).toHaveLength(3);
		expect(getMessageText(goalContextMessages(harness)[0])).toMatch(/^\[goal: continuation\]\n\n/);
		expect(harness.session.goalState).toMatchObject({
			active: false,
			status: "complete",
			continuationsUsed: 2,
			lastReason: "Goal achieved",
		});
		expect(harness.getPendingResponseCount()).toBe(0);
	});

	it("returns goal snapshots over the host bridge and allows a fresh goal after completion", async () => {
		const harness = await createGoalHarness();

		expect(harness.session.handleGoalHostRequest("goal.get")).toEqual({
			goal: null,
			remaining_tokens: null,
			completion_budget_report: null,
		});

		const created = harness.session.handleGoalHostRequest("goal.create", {
			objective: "write a benchmark note",
			token_budget: 50,
		});
		expect(created.goal).toMatchObject({
			objective: "write a benchmark note",
			status: "active",
			token_budget: 50,
			tokens_used: 0,
		});
		expect(created.remaining_tokens).toBe(50);

		const completed = harness.session.handleGoalHostRequest("goal.complete");
		expect(completed.goal).toMatchObject({ status: "complete" });
		expect(completed.completion_budget_report).toContain("tokens used: 0 of 50");

		const second = harness.session.handleGoalHostRequest("goal.create", { objective: "second goal" });
		expect(second.goal).toMatchObject({ objective: "second goal", status: "active", tokens_used: 0 });
		expect(second.goal?.goal_id).not.toBe(created.goal?.goal_id);
		expect(harness.session.goalState).toMatchObject({
			active: true,
			status: "active",
			objective: "second goal",
			continuationsUsed: 0,
		});
	});

	it.each([
		{
			name: "goal.create without an objective",
			type: "goal.create",
			payload: {},
			active: false,
			error: "goal.create objective must be a string",
		},
		{
			name: "an unknown request type",
			type: "goal.nonsense",
			payload: {},
			active: false,
			error: 'unknown goal request type "goal.nonsense"',
		},
		{
			name: "goal.complete without a goal",
			type: "goal.complete",
			payload: {},
			active: false,
			error: "cannot complete goal because this thread has no goal",
		},
		{
			name: "goal.create while a goal is active",
			type: "goal.create",
			payload: { objective: "second" },
			active: true,
			error: "already has an active goal",
		},
	])("rejects $name", async ({ type, payload, active, error }) => {
		const harness = await createGoalHarness();
		if (active) {
			harness.session.handleGoalHostRequest("goal.create", { objective: "first goal" });
		}

		expect(() => harness.session.handleGoalHostRequest(type, payload)).toThrow(error);
	});

	it.each([
		{ scenario: "billed side question", action: "continue", sideTokens: 17 },
		{ scenario: "billed side question before goal replacement", action: "replace", sideTokens: 0 },
		{ scenario: "unbilled cancelled side question", action: "cancel", sideTokens: 0 },
		{ scenario: "billed side question before reopening", action: "reopen", sideTokens: 17 },
		{ scenario: "pending side question before goal completion", action: "complete", sideTokens: 17 },
		{ scenario: "checkpointed side question before a resumed turn", action: "checkpoint", sideTokens: 17 },
		{ scenario: "pending side question before summary navigation", action: "summarize", sideTokens: 17 },
		{ scenario: "accounted side question before summary navigation", action: "summarize-accounted", sideTokens: 17 },
		{ scenario: "billed side question before plain rewind", action: "rewind", sideTokens: 0 },
	])("accounts goal usage after a $scenario (PAPI-84)", async ({ action, sideTokens }) => {
		const cancel = action === "cancel";
		const summarize = action === "summarize" || action === "summarize-accounted";
		const persistSession = summarize || ["reopen", "complete", "checkpoint", "rewind"].includes(action);
		const waiting = createWaitingTool();
		const accountedTokens = action === "summarize-accounted" ? 20 : 0;
		const harness = await createGoalHarness(accountedTokens ? [waiting.tool] : [], {
			persistSession,
			extensionFactories: summarize
				? [(pi) => pi.on("session_before_tree", () => ({ summary: { summary: "Preserved context." } }))]
				: undefined,
		});
		const connection = new InProcessAgentConnection({
			session: harness.session,
			setRebindSession() {},
			async dispose() {},
		} as unknown as AgentSessionRuntime);
		const sideStarted = createDeferred();
		const sideDone = createDeferred<SideQuestionEvent>();
		const unsubscribe = connection.subscribe((event) => {
			if (event.type === "side_question_event" && event.event.status !== "running") {
				sideDone.resolve(event.event);
			}
		});
		const question = "What belongs in the sidebar?";
		const providerSource = `goal-usage:${harness.faux.api}`;
		try {
			const provider = getApiProvider(harness.faux.api)!;
			// Faux estimates usage. Supply fixed bills at its provider boundary instead.
			const streamSimple: typeof provider.streamSimple = (model, context, options) => {
				const isSide = context.messages.some((message) => getMessageText(message).includes(question));
				const outer = createAssistantMessageEventStream();
				void (async () => {
					for await (const event of provider.streamSimple(model, context, options)) {
						if (isSide && (event.type === "done" || event.type === "error")) {
							const turn = event.type === "done" ? event.message : event.error;
							const cost = event.type === "done" ? 0.25 : 0;
							turn.usage = {
								input: 12,
								output: 5,
								cacheRead: 60,
								cacheWrite: 30,
								totalTokens: 107,
								cost: { input: 0, output: cost, cacheRead: 0, cacheWrite: 0, total: cost },
							};
						}
						outer.push(event);
					}
				})();
				return outer;
			};
			registerApiProvider({ ...provider, streamSimple }, providerSource);
			if (persistSession) {
				// Start from a saved conversation before creating the goal.
				harness.setResponses([fauxAssistantMessage("Ready.")]);
				await harness.session.prompt("Set up the conversation.");
			}
			harness.setResponses([
				async (_context, options) => {
					if (cancel) {
						const aborted = new Promise<void>((resolve) => {
							options?.signal?.addEventListener("abort", () => resolve(), { once: true });
						});
						sideStarted.resolve();
						await aborted;
					}
					return fauxAssistantMessage("Side answer.");
				},
				...completeGoalResponses(),
			]);
			const original = harness.session.handleGoalHostRequest("goal.create", { objective: "Finish the task" });
			const goalStart = harness.sessionManager.getLeafId();
			await connection.startSideQuestion("goal-side", question);
			if (cancel) {
				await sideStarted.promise;
				expect(await connection.abortSideQuestion("goal-side")).toBe(true);
			}
			expect(await sideDone.promise).toMatchObject({ status: cancel ? "cancelled" : "complete" });
			expect(harness.session.goalState).toMatchObject({ status: "active", tokensUsed: 0 });
			if (action === "checkpoint") {
				// Model a saved goal checkpoint created while the side bill was still pending.
				harness.sessionManager.appendCustomEntry(GOAL_STATE_CUSTOM_TYPE, {
					...harness.session.goalState,
					pendingAuxiliaryTokens: sideTokens,
				});
			}
			if (accountedTokens) {
				await accountThreeTokenTurn(harness, waiting);
				expect(harness.session.goalState).toMatchObject({ status: "active", tokensUsed: accountedTokens });
			}
			if (summarize || action === "rewind") {
				if (!goalStart) throw new Error("expected an earlier entry for the same goal");
				const navigation = await harness.session.navigateTree(goalStart, { summarize });
				expect(navigation.cancelled).toBe(false);
				expect(harness.session.handleGoalHostRequest("goal.get").goal?.goal_id).toBe(original.goal?.goal_id);
				if (action === "rewind") {
					await harness.session.prompt("/goal pause");
					expect(harness.session.goalState).toMatchObject({ status: "paused", tokensUsed: 0 });
					return;
				}
				expect(navigation.summaryEntry?.summary).toBe("Preserved context.");
				expect(harness.session.goalState).toMatchObject({ status: "active", tokensUsed: accountedTokens });
			}
			if (persistSession) {
				const sessionFile = harness.sessionManager.getSessionFile();
				if (!sessionFile) throw new Error("expected a persistent session file");
				if (action === "complete") {
					harness.session.handleGoalHostRequest("goal.complete");
					expect.soft(harness.session.goalState, "resident goal").toMatchObject({
						status: "complete",
						tokensUsed: sideTokens,
					});
				}
				harness.session.dispose();

				const reopened = await createHarness({ existingSessionFile: sessionFile, tools: [waiting.tool] });
				harnesses.push(reopened);
				if (action === "complete") {
					expect(reopened.session.goalState, "reopened goal").toMatchObject({
						status: "complete",
						tokensUsed: sideTokens,
					});
					return;
				}
				expect(reopened.session.goalState).toMatchObject({ status: "active", tokensUsed: accountedTokens });
				if (action === "checkpoint") {
					await accountThreeTokenTurn(reopened, waiting);
					expect(reopened.session.goalState).toMatchObject({ status: "active", tokensUsed: 20 });
					reopened.session.dispose();

					const reopenedAgain = await createHarness({ existingSessionFile: sessionFile });
					harnesses.push(reopenedAgain);
					await reopenedAgain.session.prompt("/goal pause");
					expect(reopenedAgain.session.goalState).toMatchObject({ status: "paused", tokensUsed: 20 });
					return;
				}
				const pausedTokens = accountedTokens || sideTokens;
				await reopened.session.prompt("/goal pause");
				expect(reopened.session.goalState).toMatchObject({ status: "paused", tokensUsed: pausedTokens });
				reopened.session.dispose();

				const reopenedAgain = await createHarness({ existingSessionFile: sessionFile });
				harnesses.push(reopenedAgain);
				expect(reopenedAgain.session.goalState).toMatchObject({ status: "paused", tokensUsed: pausedTokens });
				return;
			}
			if (action === "replace") {
				await harness.session.prompt("/goal clear");
				const replacement = harness.session.handleGoalHostRequest("goal.create", { objective: "Replacement task" });
				expect(replacement.goal?.goal_id).not.toBe(original.goal?.goal_id);
			}

			await harness.session.prompt("Finish now.");

			const firstTurn = harness.session.messages.find((message) => message.role === "assistant");
			if (firstTurn?.role !== "assistant") {
				throw new Error("expected the main assistant tool-call turn");
			}
			expect(firstTurn.stopReason).toBe("toolUse");
			expect(harness.session.goalState).toMatchObject({
				status: "complete",
				tokensUsed: firstTurn.usage.input + firstTurn.usage.output + sideTokens,
			});
			expect(harness.getPendingResponseCount()).toBe(0);
		} finally {
			unsubscribe();
			unregisterApiProviders(providerSource);
			await connection.dispose();
		}
	});

	it("does not count post-completion turns against the finished goal", async () => {
		const harness = await createGoalHarness();
		harness.setResponses([
			assistantWithUsage(
				fauxAssistantMessage(fauxToolCall("ipython", COMPLETE_GOAL_CELL), { stopReason: "toolUse" }),
				{ input: 4, output: 2, totalTokens: 6 },
			),
			assistantWithUsage("Goal complete; here is a long closing summary.", {
				input: 20,
				output: 10,
				totalTokens: 30,
			}),
		]);

		await harness.session.prompt("/goal finish the task");

		expect(harness.session.goalState.status).toBe("complete");
		const completeUpdates = harness.eventsOfType("goal_update").filter((event) => event.goal.status === "complete");
		const tokensAtCompletion = completeUpdates[0]?.goal.tokensUsed ?? 0;
		expect(tokensAtCompletion).toBeGreaterThan(0);
		// The closing-summary turn runs after goal.complete() over the host bridge;
		// it must not increase the finished goal's token usage.
		expect(harness.session.goalState.tokensUsed).toBe(tokensAtCompletion);
	});

	it.each([
		{ name: "without an active goal", withGoal: false, expected: [] as string[] },
		{ name: "with an active goal", withGoal: true, expected: ["ipython"] },
	])("runtime rebuild restores tools $name", async ({ withGoal, expected }) => {
		const harness = await createGoalHarness();
		if (withGoal) {
			harness.session.handleGoalHostRequest("goal.create", { objective: "finish the active goal" });
		} else {
			harness.session.setActiveToolsByName([]);
		}

		await harness.session.reload();

		expect(harness.session.getActiveToolNames()).toEqual(expected);
	});

	it("reloads goal state after tree navigation", async () => {
		const harness = await createGoalHarness();
		harness.setResponses([fauxAssistantMessage("before goal")]);
		await harness.session.prompt("normal prompt");
		const beforeGoalEntry = harness.sessionManager
			.getEntries()
			.find((entry) => entry.type === "message" && entry.message.role === "assistant");
		if (!beforeGoalEntry) {
			throw new Error("expected assistant entry before goal");
		}

		harness.setResponses(completeGoalResponses());
		await harness.session.prompt("/goal finish the task");
		expect(harness.session.goalState.status).toBe("complete");

		await harness.session.navigateTree(beforeGoalEntry.id, { summarize: false });

		expect(harness.session.goalState).toMatchObject({ active: false, status: "idle" });
	});

	it.each([
		{ command: "/goal clear", status: "idle" },
		{ command: "/goal pause", status: "paused" },
	])("removes queued goal context after $command while streaming", async ({ command, status }) => {
		const waiting = createWaitingTool();
		const harness = await createGoalHarness([waiting.tool]);
		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("wait", {}), { stopReason: "toolUse" }),
			fauxAssistantMessage("stale goal response"),
		]);

		const waitForStart = waiting.waitForStart(harness);
		const promptPromise = harness.session.prompt("start a blocking turn");
		await waitForStart;
		await harness.session.prompt("/goal stale goal");
		await harness.session.prompt(command);
		waiting.release();
		await promptPromise;

		expect(goalContextMessages(harness)).toHaveLength(0);
		expect(visibleAssistantTexts(harness)).toEqual([]);
		expect(harness.session.goalState.status).toBe(status);
		expect(harness.getPendingResponseCount()).toBe(1);
	});

	it("pauses a goal, rejects a replacement, then resumes it with /goal resume", async () => {
		const waiting = createWaitingTool();
		const harness = await createGoalHarness([waiting.tool]);
		harness.setResponses([fauxAssistantMessage(fauxToolCall("wait", {}), { stopReason: "toolUse" })]);

		const waitForStart = waiting.waitForStart(harness);
		const promptPromise = harness.session.prompt("/goal complete the long task");
		await waitForStart;
		await harness.session.prompt("/goal pause");
		waiting.release();
		await promptPromise;

		expect(harness.session.goalState).toMatchObject({
			active: false,
			status: "paused",
			lastReason: "Paused by user",
		});
		expect(() => harness.session.handleGoalHostRequest("goal.create", { objective: "replacement" })).toThrow(
			"a paused goal exists; ask the user to resume it with /goal resume or clear it with /goal clear",
		);

		harness.setResponses(completeGoalResponses());
		await harness.session.prompt("/goal resume");

		expect(harness.session.goalState).toMatchObject({
			active: false,
			status: "complete",
			continuationsUsed: 0,
		});
	});

	it.each([
		{
			name: "completed",
			status: "complete",
			start: async (harness: Harness) => {
				harness.setResponses([...completeGoalResponses(), fauxAssistantMessage("should not run")]);
				await harness.session.prompt("/goal finish the task");
			},
			expected: {},
		},
		{
			name: "errored",
			status: "error",
			start: async (harness: Harness) => {
				harness.setResponses([
					fauxAssistantMessage("", { stopReason: "error", errorMessage: "invalid_api_key" }),
					fauxAssistantMessage("should not run"),
				]);
				await harness.session.prompt("/goal do work");
			},
			expected: { lastError: "invalid_api_key\n\nRun /login to update credentials." },
		},
	])("does not resume a $name goal", async ({ status, start, expected }) => {
		const harness = await createGoalHarness([], { settings: { retry: { enabled: false } } });
		await start(harness);

		await harness.session.prompt("/goal resume");

		expect(harness.session.goalState).toMatchObject({ active: false, status, ...expected });
		expect(harness.getPendingResponseCount()).toBe(1);
	});

	it.each(["/goal clear", "/goal status"])("runs %s without consuming a provider response", async (command) => {
		const harness = await createHarness();
		harnesses.push(harness);
		harness.setResponses([fauxAssistantMessage("unused")]);

		await harness.session.prompt(command);

		expect(
			conversationMessages(harness.session).map((message) =>
				message.role === "custom" ? message.customType : message.role,
			),
		).toEqual(["session_slash_command", "session_slash_command_result"]);
		expect(harness.eventsOfType("goal_update").at(-1)?.goal.status).toBe("idle");
		expect(harness.getPendingResponseCount()).toBe(1);
	});

	it.each(["/goal --budget=1abc task", "/goal --budget 1.5 task", "/goal --budget 1e6 task"])(
		"rejects malformed goal budget %s",
		async (command) => {
			const harness = await createHarness();
			harnesses.push(harness);
			harness.setResponses([fauxAssistantMessage("unused")]);

			await harness.session.prompt(command);

			expect(harness.session.messages.at(-1)).toMatchObject({
				role: "custom",
				customType: "session_slash_command_result",
				details: { success: false, error: "Goal token budget must be a positive integer." },
			});
			expect(harness.session.goalState).toMatchObject({ active: false, status: "idle" });
			expect(harness.getPendingResponseCount()).toBe(1);
		},
	);

	it("does not persist a goal when start preflight fails", async () => {
		const harness = await createHarness({ withConfiguredAuth: false });
		harnesses.push(harness);

		await harness.session.prompt("/goal do task");

		expect(harness.session.goalState).toMatchObject({ active: false, status: "idle" });
		expect(harness.session.messages.at(-1)).toMatchObject({
			role: "custom",
			customType: "session_slash_command_result",
			details: { success: false },
		});
	});

	it("completes a goal whose completing turn crosses the budget without a stale budget-limit steer", async () => {
		const harness = await createGoalHarness();
		harness.setResponses([
			assistantWithUsage(
				fauxAssistantMessage(fauxToolCall("ipython", COMPLETE_GOAL_CELL), { stopReason: "toolUse" }),
				{ input: 6, output: 5, totalTokens: 11 },
			),
			fauxAssistantMessage("Goal complete."),
		]);

		await harness.session.prompt("/goal --budget 10 finish the task");

		const contextKinds = goalContextMessages(harness).map(
			(message) => (message as { details?: { kind?: string } }).details?.kind,
		);
		expect(contextKinds).not.toContain("budget_limit");
		expect(harness.session.goalState).toMatchObject({
			active: false,
			status: "complete",
			tokenBudget: 10,
			lastReason: "Goal achieved",
		});
		expect(harness.getPendingResponseCount()).toBe(0);
	});

	it("checks goal budget before continuation while event processing is delayed", async () => {
		let releaseMessageEnd: (() => void) | undefined;
		const blockedMessageEnd = new Promise<void>((resolve) => {
			releaseMessageEnd = resolve;
		});
		let didBlock = false;
		const extension: ExtensionFactory = (pi) => {
			pi.on("message_end", async (event) => {
				if (event.message.role === "assistant" && !didBlock) {
					didBlock = true;
					await blockedMessageEnd;
				}
			});
		};
		const harness = await createHarness({ extensionFactories: [extension] });
		harnesses.push(harness);
		harness.setResponses([
			assistantWithUsage("Spent the budget.", { input: 6, output: 5, totalTokens: 11 }),
			fauxAssistantMessage("Wrapping up."),
			fauxAssistantMessage("Should not continue."),
		]);

		const promptPromise = harness.session.prompt("/goal --budget 10 do work");
		try {
			await waitForCondition(() => harness.session.goalState.status === "budget_limited");
		} finally {
			releaseMessageEnd?.();
		}
		await promptPromise;
		await harness.session.waitForIdle();
		await vi.waitFor(() => expect(visibleAssistantTexts(harness)).toHaveLength(2));

		expect(harness.getPendingResponseCount()).toBe(1);
		expect(harness.session.goalState).toMatchObject({
			active: false,
			status: "budget_limited",
			tokenBudget: 10,
			continuationsUsed: 0,
		});
	});

	it("lets the user abort a goal turn, prompt in between, then resume the goal", async () => {
		const waiting = createWaitingTool();
		const harness = await createGoalHarness([waiting.tool]);
		harness.setResponses([fauxAssistantMessage(fauxToolCall("wait", {}), { stopReason: "toolUse" })]);

		const waitForStart = waiting.waitForStart(harness);
		const promptPromise = harness.session.prompt("/goal complete the long task");
		await waitForStart;
		await harness.session.abort();
		await promptPromise;

		// An aborted provider turn leaves the goal active.
		expect(harness.session.goalState).toMatchObject({ active: true, status: "active" });

		harness.setResponses([fauxAssistantMessage("answered the interjection"), ...completeGoalResponses()]);
		await harness.session.prompt("answer this before continuing the goal");

		expect(visibleAssistantTexts(harness)).toEqual(["answered the interjection", "Goal complete."]);
		expect(harness.session.goalState).toMatchObject({ active: false, status: "complete" });
	});
});

describe("initial goal seeding from config", () => {
	const harnesses: Harness[] = [];

	afterEach(() => {
		while (harnesses.length > 0) {
			harnesses.pop()?.cleanup();
		}
	});

	/** Reopen the persisted session file with a fresh AgentSession, as a restart does. */
	function createRestartSession(harness: Harness): AgentSession {
		const sessionFile = harness.sessionManager.getSessionFile()!;
		expect(existsSync(sessionFile)).toBe(true);
		const newSessionManager = SessionManager.open(sessionFile);
		const model = harness.getModel();
		const newAuth = AuthStorage.inMemory();
		newAuth.setRuntimeApiKey(model.provider, "faux-key");

		return new AgentSession({
			agent: new Agent({
				getApiKey: () => "faux-key",
				initialState: { model, systemPrompt: "You are a test assistant.", tools: [] },
			}),
			sessionManager: newSessionManager,
			settingsManager: SettingsManager.inMemory(),
			cwd: harness.tempDir,
			modelRegistry: ModelRegistry.inMemory(newAuth),
			resourceLoader: createTestResourceLoader(),
			rlmDepth: 0,
			initialGoal: { objective: "Should not reseed" },
		});
	}

	it("seeds and persists an active goal from initialGoal config on a fresh top-level session", async () => {
		const harness = await createHarness({
			persistSession: true,
			initialGoal: { objective: "Write tests", tokenBudget: 50000 },
		});
		harnesses.push(harness);

		expect(harness.session.goalState).toMatchObject({
			active: true,
			status: "active",
			objective: "Write tests",
			tokenBudget: 50000,
		});
		// The goal reaches disk before the first prompt.
		expect(
			harness.sessionManager
				.getBranch()
				.find((entry) => entry.type === "custom" && entry.customType === GOAL_STATE_CUSTOM_TYPE),
		).toBeDefined();

		// The seeded goal context must reach the model before its first reply.
		harness.setResponses([fauxAssistantMessage("ack")]);
		await harness.session.prompt("hello");
		const messages = harness.session.messages;
		const firstContextIndex = messages.findIndex(
			(message) => message.role === "custom" && message.customType === "goal_context",
		);
		expect(firstContextIndex).toBeGreaterThanOrEqual(0);
		expect(firstContextIndex).toBeLessThan(messages.findIndex((message) => message.role === "assistant"));
		expect(getMessageText(messages[firstContextIndex])).toContain("Write tests");
		expect(currentAgentContext(harness).messages).toContain(messages[firstContextIndex]);
	});

	it("drops the seeded goal context when the goal is cleared before the first prompt", async () => {
		const harness = await createHarness({
			persistSession: true,
			initialGoal: { objective: "Write tests", tokenBudget: 50000 },
		});
		harnesses.push(harness);

		harness.setResponses([fauxAssistantMessage("ack")]);
		await harness.session.prompt("/goal clear");
		expect(harness.session.goalState.status).toBe("idle");

		await harness.session.prompt("hello");
		expect(goalContextMessages(harness)).toHaveLength(0);
	});

	it("does not seed initialGoal for subagent sessions (rlmDepth > 0)", async () => {
		const harness = await createHarness({
			persistSession: true,
			rlmDepth: 1,
			initialGoal: { objective: "Subagent goal" },
		});
		harnesses.push(harness);

		expect(harness.session.goalState).toMatchObject({ status: "idle", active: false });
	});

	it.each([
		{
			name: "cleared",
			objective: "Initial goal",
			prepare: async (harness: Harness) => {
				harness.setResponses([fauxAssistantMessage("unused")]);
				await harness.session.prompt("/goal clear");
				expect(harness.session.goalState.status).toBe("idle");
			},
			expected: { status: "idle", objective: undefined },
		},
		{
			name: "completed",
			objective: "Complete me",
			prepare: async (harness: Harness) => {
				harness.session.handleGoalHostRequest("goal.complete");
			},
			expected: { status: "complete", objective: "Complete me" },
		},
		{
			name: "used (the branch already has messages)",
			objective: "Initial goal",
			prepare: async (harness: Harness) => {
				// Append directly so no autonomous goal continuation runs.
				harness.sessionManager.appendMessage({
					role: "user",
					content: [{ type: "text", text: "do something" }],
					timestamp: Date.now(),
				});
			},
			expected: { status: "active", objective: "Initial goal" },
		},
	])(
		"does not reseed initialGoal after the goal was $name (idempotent restart)",
		async ({ objective, prepare, expected }) => {
			const harness = await createHarness({ persistSession: true, initialGoal: { objective } });
			harnesses.push(harness);
			expect(harness.session.goalState.status).toBe("active");

			await prepare(harness);
			const restarted = createRestartSession(harness);

			try {
				expect(restarted.goalState.status).toBe(expected.status);
				expect(restarted.goalState.objective).toBe(expected.objective);
			} finally {
				restarted.dispose();
			}
		},
	);
});
