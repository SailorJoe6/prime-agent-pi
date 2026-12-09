import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type * as PiAi from "@earendil-works/pi-ai";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { Type } from "typebox";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { completeSimpleMock } = vi.hoisted(() => ({
	completeSimpleMock: vi.fn(),
}));

vi.mock("@earendil-works/pi-ai", async (importOriginal) => {
	const actual = await importOriginal<typeof PiAi>();
	return {
		...actual,
		completeSimple: completeSimpleMock,
	};
});

import { ENV_AGENT_DIR } from "../../src/config.js";
import {
	createCompactionSummaryMessage,
	createHarnessDigestMessage,
	createRefinementNoticeMessage,
} from "../../src/core/messages.js";
import {
	applyRefinementProposal,
	getGlobalHarnessStateDir,
	getHarnessStatePath,
	getLocalHarnessStateDir,
	loadHarnessState,
	type RefinementProposal,
	saveHarnessState,
} from "../../src/core/refinement/index.js";
import { SettingsManager } from "../../src/core/settings-manager.js";
import { createHarness, getMessageText, type Harness } from "./harness.js";
import { createDeferred } from "./scheduling.js";

function assistantText(text: string): AssistantMessage {
	return {
		role: "assistant",
		content: [{ type: "text", text }],
		api: "faux",
		provider: "faux",
		model: "faux",
		usage: {
			input: 1,
			output: 1,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 2,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "stop",
		timestamp: Date.now(),
	};
}

function emptyProposalResponse(): AssistantMessage {
	return assistantText(
		JSON.stringify({ summary: "no-op", rationale: "nothing to record", expectedOutcome: "none", edits: [] }),
	);
}

const rawAuthFailure = "UNSAFE_AUTH_PROVIDER_PAYLOAD_SENTINEL";

function authFailureResponse(): AssistantMessage {
	const response = assistantText("");
	return {
		...response,
		stopReason: "error",
		errorMessage: rawAuthFailure,
		diagnostics: [
			{ type: "provider_stream_failure", timestamp: response.timestamp, details: { kind: "auth", status: 401 } },
		],
	};
}

function expectSafeAuthFailure(failures: string[] | undefined): void {
	expect(failures).toHaveLength(1);
	const [failure] = failures ?? [];
	expect.soft(failure).not.toContain(rawAuthFailure);
	expect(failure).toMatch(/401/);
	expect(failure).toMatch(/sign in/i);
}

describe("AgentSession refinement auxiliary model", () => {
	const harnesses: Harness[] = [];
	let agentDir: string;

	beforeEach(() => {
		agentDir = mkdtempSync(join(tmpdir(), "papi-17-refine-"));
		vi.stubEnv(ENV_AGENT_DIR, agentDir);
		completeSimpleMock.mockReset();
		completeSimpleMock.mockResolvedValue(emptyProposalResponse());
	});

	afterEach(() => {
		for (const harness of harnesses.splice(0)) harness.cleanup();
		vi.unstubAllEnvs();
		rmSync(agentDir, { recursive: true, force: true });
	});

	async function createRefineHarness(settings?: { auxiliaryModel?: string }): Promise<Harness> {
		const harness = await createHarness({
			models: [
				{ id: "session-model", name: "Session Model" },
				{ id: "aux-model", name: "Aux Model" },
			],
			settings,
			persistSession: true,
		});
		harnesses.push(harness);
		return harness;
	}

	async function createAttachedHarness(options: Parameters<typeof createHarness>[0] = {}) {
		writeFileSync(join(agentDir, "settings.json"), JSON.stringify(options.settings ?? {}));
		const uiSettings = SettingsManager.create(agentDir, agentDir);
		const workerSettings = SettingsManager.create(agentDir, agentDir);
		// The suite harness normally uses memory storage; supply the worker's real storage at construction.
		const factory = vi.spyOn(SettingsManager, "inMemory").mockReturnValueOnce(workerSettings);
		try {
			const harness = await createHarness({ rlmDepth: 0, ...options });
			harnesses.push(harness);
			expect(harness.settingsManager).not.toBe(uiSettings);
			return { ...harness, uiSettings };
		} finally {
			factory.mockRestore();
		}
	}

	const proposal: RefinementProposal = {
		summary: "Record test guidance",
		rationale: "Keep this durable marker available",
		expectedOutcome: "Marker reaches future context",
		edits: [
			{
				action: "create",
				kind: "prompt",
				id: "papi-17-marker",
				title: "PAPI-17 marker",
				content: "PAPI_17_DURABLE_MARKER",
			},
		],
	};

	function seedState(dir = getGlobalHarnessStateDir()): { path: string; bytes: string } {
		const state = loadHarnessState(dir);
		applyRefinementProposal(state, proposal, { id: "seed", scope: "global" });
		const path = saveHarnessState(dir, state);
		return { path, bytes: readFileSync(path, "utf8") };
	}

	it("PAPI-17: disabled manual and agent-host refinement reject without generating or changing durable state", async () => {
		const seeded = seedState();
		let proposals = 0;
		const harness = await createAttachedHarness({
			persistSession: true,
			settings: { harnessRefinements: true },
			extensionFactories: [
				(pi) => {
					pi.on("session_before_refine", async () => {
						proposals++;
						return { proposal };
					});
				},
			],
		});
		harness.uiSettings.setHarnessRefinementsEnabled(false);
		await harness.uiSettings.flush();
		await expect(harness.session.refine()).rejects.toThrow(/disabled/i);
		expect(() => harness.session.handleRefineHostRequest("refine.run", { instructions: "remember this" })).toThrow(
			/disabled/i,
		);
		expect(harness.session.handleRefineHostRequest("refine.status")).toMatchObject({ pending: false });
		expect(proposals).toBe(0);
		expect(harness.faux.state.callCount).toBe(0);
		expect(completeSimpleMock).not.toHaveBeenCalled();
		expect(readFileSync(seeded.path, "utf8")).toBe(seeded.bytes);
		expect(harness.eventsOfType("refine_complete")).toHaveLength(0);
	});

	it.each([false, true])(
		"PAPI-17: disabled automatic turn, compaction, and disposal refinement preserve state (serialized=%s)",
		async (serializedRefine) => {
			const seeded = seedState();
			const reviews: string[] = [];
			let proposals = 0;
			const harness = await createAttachedHarness({
				persistSession: true,
				serializedRefine,
				settings: {
					harnessRefinements: true,
					autoRefine: { enabled: true, turnInterval: 1, cooldownMs: 0, compact: true },
					compaction: { keepRecentTokens: 1 },
				},
				autoRefineReviewer: async ({ reason }) => {
					reviews.push(reason);
					return { shouldRefine: true, rationale: "Record the marker" };
				},
				extensionFactories: [
					(pi) => {
						pi.on("session_before_refine", async () => {
							proposals++;
							return { proposal };
						});
						pi.on("session_before_compact", async (event) => ({
							compaction: {
								summary: "Compacted disabled session",
								firstKeptEntryId: event.preparation.firstKeptEntryId,
								tokensBefore: event.preparation.tokensBefore,
							},
						}));
					},
				],
			});
			const autoRefineBefore = harness.settingsManager.getAutoRefineSettings();
			harness.uiSettings.setHarnessRefinementsEnabled(false);
			await harness.uiSettings.flush();
			const localSeed = seedState(getLocalHarnessStateDir(harness.sessionManager.getSessionArtifactDir()));
			harness.setResponses([fauxAssistantMessage("First response"), fauxAssistantMessage("Second response")]);
			await harness.session.prompt("First turn");
			await harness.session.prompt("Second turn");
			await harness.session.compact();
			await harness.session.disposeAsync();
			expect(readFileSync(localSeed.path, "utf8")).toBe(localSeed.bytes);
			expect(reviews).toEqual([]);
			expect(harness.settingsManager.getAutoRefineSettings()).toEqual(autoRefineBefore);
			expect(SettingsManager.create(agentDir, agentDir).getAutoRefineSettings()).toEqual(autoRefineBefore);
			expect(proposals).toBe(0);
			expect(harness.faux.state.callCount).toBe(2);
			expect(completeSimpleMock).not.toHaveBeenCalled();
			expect(readFileSync(seeded.path, "utf8")).toBe(seeded.bytes);
			expect(
				harness.sessionManager
					.getEntries()
					.filter((entry) => entry.type === "custom" && entry.customType === "prime-agent.refinement"),
			).toEqual([]);
			expect(harness.eventsOfType("refine_complete")).toHaveLength(0);
		},
	);

	it.each([false, true])(
		"PAPI-17: UI reenabling resumes automatic generation with unchanged autoRefine (serialized=%s)",
		async (serializedRefine) => {
			const reviews: string[] = [];
			let proposals = 0;
			const harness = await createAttachedHarness({
				persistSession: true,
				serializedRefine,
				settings: {
					harnessRefinements: false,
					autoRefine: { enabled: true, turnInterval: 1, cooldownMs: 0, compact: true },
				},
				autoRefineReviewer: async ({ reason }) => {
					reviews.push(reason);
					return { shouldRefine: true, rationale: "Record the marker" };
				},
				extensionFactories: [
					(pi) => {
						pi.on("session_before_refine", async () => {
							proposals++;
							return { proposal };
						});
					},
				],
			});
			const autoRefineBefore = harness.settingsManager.getAutoRefineSettings();
			harness.setResponses([fauxAssistantMessage("Disabled response"), fauxAssistantMessage("Enabled response")]);
			await harness.session.prompt("Disabled turn");
			expect(reviews).toEqual([]);
			expect(proposals).toBe(0);
			const completed = createDeferred();
			const unsubscribe = harness.session.subscribe((event) => {
				if (event.type === "refine_complete") completed.resolve();
			});
			try {
				harness.uiSettings.setHarnessRefinementsEnabled(true);
				await harness.uiSettings.flush();
				await harness.session.prompt("Enabled turn");
				await completed.promise;
				expect(reviews).toEqual(["turn_interval"]);
				expect(proposals).toBe(1);
				expect(completeSimpleMock).not.toHaveBeenCalled();
				expect(harness.eventsOfType("refine_complete")).toHaveLength(1);
				expect(harness.settingsManager.getAutoRefineSettings()).toEqual(autoRefineBefore);
				const state = loadHarnessState(getLocalHarnessStateDir(harness.sessionManager.getSessionArtifactDir()));
				expect(JSON.stringify(state)).toContain("PAPI_17_DURABLE_MARKER");
			} finally {
				unsubscribe();
			}
		},
	);

	it("PAPI-17: disabling during a real extension proposal prevents apply, history, notices, and success", async () => {
		const seeded = seedState();
		const reached = createDeferred();
		const release = createDeferred();
		const harness = await createAttachedHarness({
			persistSession: true,
			extensionFactories: [
				(pi) => {
					pi.on("session_before_refine", async () => {
						reached.resolve();
						await release.promise;
						return {
							proposal: {
								...proposal,
								edits: [{ ...proposal.edits[0], action: "update", content: "PAPI_17_UPDATED_MARKER" }],
							},
						};
					});
				},
			],
		});
		const localSeed = seedState(getLocalHarnessStateDir(harness.sessionManager.getSessionArtifactDir()));
		const entriesBefore = [...harness.sessionManager.getEntries()];
		const messagesBefore = [...harness.session.messages];
		const pending = harness.session.refine();
		const rejected = expect(pending).rejects.toThrow(/disabled/i);
		try {
			await reached.promise;
			harness.uiSettings.setHarnessRefinementsEnabled(false);
			await harness.uiSettings.flush();
		} finally {
			release.resolve();
		}
		await rejected;
		expect(readFileSync(seeded.path, "utf8")).toBe(seeded.bytes);
		expect(harness.sessionManager.getEntries()).toEqual(entriesBefore);
		expect(harness.session.messages).toEqual(messagesBefore);
		expect(readFileSync(localSeed.path, "utf8")).toBe(localSeed.bytes);
		expect(harness.eventsOfType("refine_complete")).toHaveLength(0);
		expect(completeSimpleMock).not.toHaveBeenCalled();
		harness.uiSettings.setHarnessRefinementsEnabled(true);
		await harness.uiSettings.flush();
		const result = await harness.session.refine();
		expect(result.appliedEdits).toHaveLength(1);
		expect(result.appliedEdits[0].applied).toBe(true);
		expect(harness.eventsOfType("refine_complete")).toHaveLength(1);
	});

	it("PAPI-17: a fresh disabled session omits seeded entries and reenabling restores the same entries to provider context", async () => {
		const seeded = seedState();
		const contexts: string[] = [];
		const harness = await createAttachedHarness({ settings: { harnessRefinements: false } });
		const capture = (context: { systemPrompt?: string; messages: unknown[] }) => {
			contexts.push([context.systemPrompt, ...context.messages.map(getMessageText)].join("\n"));
			return fauxAssistantMessage("Captured");
		};
		harness.setResponses([capture, capture]);
		await harness.session.prompt("Capture disabled context");
		harness.uiSettings.setHarnessRefinementsEnabled(true);
		await harness.uiSettings.flush();
		await harness.session.prompt("Capture enabled context");
		expect(contexts).toHaveLength(2);
		expect(contexts[0]).not.toContain("PAPI_17_DURABLE_MARKER");
		expect(contexts[1]).toContain("PAPI_17_DURABLE_MARKER");
		expect(readFileSync(getHarnessStatePath(), "utf8")).toBe(seeded.bytes);
	});

	it("PAPI-17: live toggles filter retained typed harness context without rewriting the transcript", async () => {
		const harness = await createAttachedHarness();
		const state = loadHarnessState();
		const result = applyRefinementProposal(
			state,
			{
				...proposal,
				summary: "PAPI_17_NOTICE_MARKER",
			},
			{ id: "retained", scope: "local" },
		);
		const retained = [
			createCompactionSummaryMessage(
				"PAPI_17_SUMMARY_BODY",
				10,
				new Date().toISOString(),
				undefined,
				undefined,
				"PAPI_17_COMPACT_DIGEST",
			),
			createHarnessDigestMessage("PAPI_17_TYPED_DIGEST"),
			createRefinementNoticeMessage(result, "self"),
		];
		harness.session.agent.state.messages = [...retained];
		const snapshot = JSON.stringify(retained);
		const contexts: string[] = [];
		const capture = (context: { systemPrompt?: string; messages: unknown[] }) => {
			contexts.push([context.systemPrompt, ...context.messages.map(getMessageText)].join("\n"));
			return fauxAssistantMessage("Context captured");
		};
		harness.setResponses([capture, capture]);
		harness.uiSettings.setHarnessRefinementsEnabled(false);
		await harness.uiSettings.flush();
		await harness.session.prompt("Capture live disabled context");
		expect(JSON.stringify(harness.session.messages.slice(0, retained.length))).toBe(snapshot);
		harness.uiSettings.setHarnessRefinementsEnabled(true);
		await harness.uiSettings.flush();
		await harness.session.prompt("Capture restored context");
		expect(contexts).toHaveLength(2);
		for (const marker of ["PAPI_17_COMPACT_DIGEST", "PAPI_17_TYPED_DIGEST", "PAPI_17_NOTICE_MARKER"]) {
			expect(contexts[0]).not.toContain(marker);
			expect(contexts[1]).toContain(marker);
		}
		expect(contexts[0]).toContain("PAPI_17_SUMMARY_BODY");
		expect(contexts[1]).toContain("PAPI_17_SUMMARY_BODY");
		expect(JSON.stringify(harness.session.messages.slice(0, retained.length))).toBe(snapshot);
	});

	it("PAPI-17: reenabling after disabled compaction restores saved entries beside the ordinary summary", async () => {
		const seeded = seedState();
		const contexts: string[] = [];
		const harness = await createAttachedHarness({
			persistSession: true,
			settings: { compaction: { keepRecentTokens: 1 }, autoRefine: { enabled: false } },
			extensionFactories: [
				(pi) => {
					pi.on("session_before_compact", async (event) => ({
						compaction: {
							summary: "PAPI_17_OFF_COMPACTION_SUMMARY",
							firstKeptEntryId: event.preparation.firstKeptEntryId,
							tokensBefore: event.preparation.tokensBefore,
						},
					}));
				},
			],
		});
		const capture = (context: { systemPrompt?: string; messages: unknown[] }) => {
			contexts.push([context.systemPrompt, ...context.messages.map(getMessageText)].join("\n"));
			return fauxAssistantMessage("Saved response");
		};
		harness.setResponses([capture, capture, capture]);
		await harness.session.prompt("Start enabled");
		harness.uiSettings.setHarnessRefinementsEnabled(false);
		await harness.uiSettings.flush();
		await harness.session.prompt("Continue disabled");
		await harness.session.compact();
		harness.uiSettings.setHarnessRefinementsEnabled(true);
		await harness.uiSettings.flush();
		await harness.session.prompt("Restore saved entries");
		expect(contexts).toHaveLength(3);
		expect(contexts[0]).toContain("PAPI_17_DURABLE_MARKER");
		expect(contexts[1]).not.toContain("PAPI_17_DURABLE_MARKER");
		expect(contexts[2]).toContain("PAPI_17_DURABLE_MARKER");
		expect(contexts[2]).toContain("PAPI_17_OFF_COMPACTION_SUMMARY");
		expect(readFileSync(seeded.path, "utf8")).toBe(seeded.bytes);
	});

	it.each([
		["interactive", false],
		["serialized direct", true],
	] as const)(
		"PAPI-191: %s compaction review reports terminal failure without applying edits",
		async (_mode, serializedRefine) => {
			const globalSeed = seedState();
			const harness = await createAttachedHarness({
				persistSession: true,
				serializedRefine,
				models: [
					{ id: "session-model", name: "Session Model" },
					{ id: "aux-model", name: "Aux Model" },
				],
				settings: {
					auxiliaryModel: "faux/aux-model",
					retry: { enabled: false },
					autoRefine: { enabled: true, turnInterval: 100, cooldownMs: 60_000, compact: true },
					compaction: { keepRecentTokens: 1 },
				},
				extensionFactories: [
					(pi) => {
						pi.on("session_before_compact", (event) => ({
							compaction: {
								summary: "Compaction review fixture",
								firstKeptEntryId: event.preparation.firstKeptEntryId,
								tokensBefore: event.preparation.tokensBefore,
							},
						}));
					},
				],
			});
			const localSeed = seedState(getLocalHarnessStateDir(harness.sessionManager.getSessionArtifactDir()));
			completeSimpleMock.mockResolvedValue(authFailureResponse());
			harness.setResponses([
				fauxAssistantMessage("First response"),
				fauxAssistantMessage("Second response"),
				fauxAssistantMessage("Third response"),
				fauxAssistantMessage("Fourth response"),
			]);
			vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
			try {
				await harness.session.prompt("First turn");
				await harness.session.prompt("Second turn");
				await harness.session.compact();
				// Interactive review is detached; drain the scheduled callback and its async auth/review work.
				// Serialized compaction review instead runs at the next turn boundary.
				const drainInteractiveReview = async () => {
					await vi.runOnlyPendingTimersAsync();
					const session = harness.session as unknown as { _autoRefineOperations: Set<Promise<void>> };
					await Promise.all(session._autoRefineOperations);
				};
				await drainInteractiveReview();
				expect(completeSimpleMock).toHaveBeenCalledTimes(serializedRefine ? 0 : 1);
				await harness.session.prompt("Third turn");
				await drainInteractiveReview();
				expect(completeSimpleMock).toHaveBeenCalledTimes(1);
				expect(completeSimpleMock).toHaveBeenCalledWith(
					expect.objectContaining({ provider: "faux", id: "aux-model" }),
					expect.objectContaining({
						messages: [
							expect.objectContaining({
								content: [expect.objectContaining({ text: expect.stringContaining("<trigger>\ncompact;") })],
							}),
						],
					}),
					expect.objectContaining({ apiKey: "faux-key" }),
				);

				await harness.session.compact();
				await harness.session.prompt("Fourth turn");
				await drainInteractiveReview();
				expect(completeSimpleMock).toHaveBeenCalledTimes(1);
				expect(readFileSync(globalSeed.path, "utf8")).toBe(globalSeed.bytes);
				expect(readFileSync(localSeed.path, "utf8")).toBe(localSeed.bytes);
				expect(harness.eventsOfType("refine_complete")).toEqual([]);
				expectSafeAuthFailure(harness.eventsOfType("refine_failed").map(({ error }) => error));
			} finally {
				vi.useRealTimers();
			}
		},
	);

	it("PAPI-191: serialized speculative interval review reports terminal failure before the next model request", async () => {
		const reviewStarted = createDeferred();
		const review = createDeferred<AssistantMessage>();
		const globalSeed = seedState();
		const harness = await createAttachedHarness({
			persistSession: true,
			serializedRefine: true,
			settings: {
				retry: { enabled: false },
				autoRefine: { enabled: true, turnInterval: 1, cooldownMs: 60_000, compact: false },
			},
			tools: [
				{
					name: "finish_after_review_starts",
					label: "Finish after review starts",
					description: "Hold the tool turn open until speculative review starts",
					parameters: Type.Object({}),
					execute: async () => {
						// A direct review can only run after this tool returns, so it cannot release the gate.
						await reviewStarted.promise;
						review.resolve(authFailureResponse());
						return { content: [{ type: "text", text: "Tool finished" }], details: {} };
					},
				},
			],
		});
		const localSeed = seedState(getLocalHarnessStateDir(harness.sessionManager.getSessionArtifactDir()));
		completeSimpleMock.mockImplementationOnce(() => {
			reviewStarted.resolve();
			return review.promise;
		});
		let failuresAtNextRequest: string[] | undefined;
		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("finish_after_review_starts", {}), { stopReason: "toolUse" }),
			() => {
				failuresAtNextRequest = harness.eventsOfType("refine_failed").map(({ error }) => error);
				return fauxAssistantMessage("Continued after tool execution");
			},
		]);

		await harness.session.prompt("Run the tool and continue");

		expect(harness.faux.state.callCount).toBe(2);
		expect(completeSimpleMock).toHaveBeenCalledTimes(1);
		const [, reviewContext] = completeSimpleMock.mock.calls[0];
		expect(getMessageText(reviewContext.messages[0])).toContain("<trigger>\nturn_interval;");
		expect(readFileSync(globalSeed.path, "utf8")).toBe(globalSeed.bytes);
		expect(readFileSync(localSeed.path, "utf8")).toBe(localSeed.bytes);
		expect(harness.eventsOfType("refine_complete")).toEqual([]);
		expectSafeAuthFailure(failuresAtNextRequest);
	});

	it("PAPI-191: graceful disposal reports a speculative interval review failure before the tool turn ends", async () => {
		const reviewStarted = createDeferred<AbortSignal>();
		const review = createDeferred<AssistantMessage>();
		const toolStarted = createDeferred();
		const releaseTool = createDeferred();
		const rawPayload = "UNSAFE_PROVIDER_PAYLOAD_SENTINEL";
		const globalSeed = seedState();
		const harness = await createAttachedHarness({
			persistSession: true,
			serializedRefine: true,
			settings: { autoRefine: { enabled: true, turnInterval: 1, cooldownMs: 60_000, compact: false } },
			tools: [
				{
					name: "hold_turn",
					label: "Hold turn",
					description: "Keep the tool turn open during graceful disposal",
					parameters: Type.Object({}),
					execute: async () => {
						toolStarted.resolve();
						await releaseTool.promise;
						return { content: [{ type: "text", text: "Tool finished" }], details: {} };
					},
				},
			],
		});
		const localSeed = seedState(getLocalHarnessStateDir(harness.sessionManager.getSessionArtifactDir()));
		completeSimpleMock.mockImplementationOnce((_model, _context, { signal }) => {
			reviewStarted.resolve(signal);
			return review.promise;
		});
		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("hold_turn", {}), { stopReason: "toolUse" }),
			fauxAssistantMessage("Finished"),
		]);
		const prompt = harness.session.prompt("Run the tool");
		const terminalReview: AssistantMessage = { ...assistantText(rawPayload), stopReason: "length" };
		try {
			const [signal] = await Promise.race([
				Promise.all([reviewStarted.promise, toolStarted.promise]),
				prompt.then(() => {
					throw new Error("The turn ended before the tool and speculative review both started");
				}),
			]);
			expect(harness.eventsOfType("refine_failed")).toEqual([]);
			const disposing = harness.session.disposeAsync();
			review.resolve(terminalReview);
			await expect(disposing).resolves.toBeUndefined();
			// The ordinary turn checkpoint cannot run until the held tool returns.
			expect(signal.aborted).toBe(false);
			expect(harness.faux.state.callCount).toBe(1);
			expect(completeSimpleMock).toHaveBeenCalledTimes(1);
			const [reviewModel, reviewContext, { maxTokens }] = completeSimpleMock.mock.calls[0];
			expect(getMessageText(reviewContext.messages[0])).toContain("<trigger>\nturn_interval;");
			expect(readFileSync(globalSeed.path, "utf8")).toBe(globalSeed.bytes);
			expect(readFileSync(localSeed.path, "utf8")).toBe(localSeed.bytes);
			expect(harness.eventsOfType("refine_complete")).toEqual([]);
			const failures = harness.eventsOfType("refine_failed").map(({ error }) => error);
			expect(failures).toHaveLength(1);
			expect(failures[0]).toContain(`${reviewModel.provider}/${reviewModel.id}`);
			expect(failures[0]).toContain(`${maxTokens} tokens`);
			expect(failures[0]).toMatch(/smaller scope/i);
			expect(failures[0]).not.toContain(rawPayload);
		} finally {
			review.resolve(terminalReview);
			releaseTool.resolve();
			await Promise.allSettled([prompt]);
		}
	});

	it("routes refinement planning to the configured auxiliary model", async () => {
		const harness = await createRefineHarness({ auxiliaryModel: "faux/aux-model" });
		await harness.session.refine({ instructions: "record a note" });
		expect(completeSimpleMock).toHaveBeenCalledTimes(1);
		expect(completeSimpleMock.mock.calls[0][0]).toMatchObject({
			provider: "faux",
			id: "aux-model",
		});
	});

	it("falls back to the session model when no auxiliary model is configured", async () => {
		const harness = await createRefineHarness();
		await harness.session.refine({ instructions: "record a note" });
		expect(completeSimpleMock).toHaveBeenCalledTimes(1);
		expect(completeSimpleMock.mock.calls[0][0]).toMatchObject({
			provider: "faux",
			id: "session-model",
		});
	});

	it.each([
		["the configured auxiliary model", "faux/aux-model", "aux-model"],
		["the fallback model", "faux/missing-model", "session-model"],
	])("PAPI-7: refuses to run refinement on %s when daemon policy rejects it", async (_label, selector, deniedId) => {
		const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
		try {
			const harness = await createRefineHarness({ auxiliaryModel: selector });
			const denied = new Error(`model ${deniedId} denied by daemon policy`);
			Object.assign(harness.session, {
				_validateBuiltInModel: (model: { id: string }) => {
					if (model.id === deniedId) throw denied;
				},
			});

			await expect(harness.session.refine({ instructions: "record a note" })).rejects.toBe(denied);
			expect(completeSimpleMock).not.toHaveBeenCalled();
		} finally {
			warnSpy.mockRestore();
		}
	});

	it("falls back to the session model when the auxiliary model is unusable", async () => {
		const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
		try {
			const harness = await createRefineHarness({ auxiliaryModel: "faux/missing-model" });
			await harness.session.refine({ instructions: "record a note" });
			expect(completeSimpleMock).toHaveBeenCalledTimes(1);
			expect(completeSimpleMock.mock.calls[0][0]).toMatchObject({
				provider: "faux",
				id: "session-model",
			});
			expect(warnSpy).toHaveBeenCalledTimes(1);
			const [message] = warnSpy.mock.calls[0];
			expect(message).toContain('auxiliaryModel "faux/missing-model" unusable for refinement');
			// Caught error details can embed credential material, so they must not be logged.
			expect(message).not.toContain("unavailable, unauthenticated, or expired");
		} finally {
			warnSpy.mockRestore();
		}
	});
});
