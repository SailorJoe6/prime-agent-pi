import stripAnsi from "strip-ansi";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PRIME_INFERENCE_DEFAULT_MODEL_ID } from "../src/core/model-resolver.js";
import { PRIME_INFERENCE_PROVIDER_ID } from "../src/core/prime-inference-auth.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import type { OnboardingPickerComponent } from "../src/modes/interactive/components/onboarding-picker.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import type { OnboardingStartupState } from "../src/modes/interactive/onboarding.js";
import { initTheme } from "../src/modes/interactive/theme/theme.js";

type Context = Record<string, unknown> & {
	settingsManager: {
		getOnboardingShown: () => boolean;
		setOnboardingShown: (shown: boolean) => void;
		flush: () => Promise<void>;
	};
};

type Prototype = {
	runStartupOnboarding(this: Context): Promise<boolean>;
};

const prototype = InteractiveMode.prototype as unknown as Prototype;

function makeContext(options: { modelReady: boolean }): Context {
	const shown = { value: false };
	const context: Context = {
		settingsManager: {
			getOnboardingShown: () => shown.value,
			setOnboardingShown: (value: boolean) => {
				shown.value = value;
			},
			flush: vi.fn(async () => {}),
		},
		shouldRunOnboarding: () => true,
		// The flow reports completion; readiness alone no longer persists the flag.
		runOnboardingFlow: vi.fn(async () => true),
		markOnboardingShown: InteractiveMode.prototype[
			"markOnboardingShown" as keyof typeof InteractiveMode.prototype
		] as (this: Context) => void,
		getOnboardingState: (): OnboardingStartupState =>
			({
				settingsManager: context.settingsManager,
				modelRegistry: {
					refresh: () => {},
					hasConfiguredAuth: () => options.modelReady,
					getProviderAuthStatus: () => ({
						configured: options.modelReady,
						source: options.modelReady ? "runtime" : undefined,
					}),
					authStorage: { get: () => undefined },
				},
				model: options.modelReady ? { id: "m", provider: "anthropic" } : undefined,
			}) as unknown as OnboardingStartupState,
		getCurrentModel: () => (options.modelReady ? { id: "m", provider: "anthropic" } : undefined),
		modelRegistry: {
			getProviderAuthStatus: () => ({ configured: options.modelReady, source: "runtime" }),
			authStorage: { get: () => undefined },
		},
	};
	return context;
}

describe("InteractiveMode startup onboarding completion", () => {
	beforeAll(() => initTheme("dark"));

	it("does not mark onboarding shown when the flow ends without a ready model", async () => {
		const context = makeContext({ modelReady: false });
		await prototype.runStartupOnboarding.call(context);
		expect(context.settingsManager.getOnboardingShown()).toBe(false);
	});

	it("marks onboarding shown only after a completed flow", async () => {
		const context = makeContext({ modelReady: true });
		await prototype.runStartupOnboarding.call(context);
		expect(context.settingsManager.getOnboardingShown()).toBe(true);
	});

	describe("PAPI-202 first-run model route", () => {
		it.each(["default", "selected", "ready", "unavailable", "apply failure"] as const)(
			"preserves and describes the %s route",
			async (scenario) => {
				const prime = { provider: PRIME_INFERENCE_PROVIDER_ID, id: PRIME_INFERENCE_DEFAULT_MODEL_ID };
				const selected = { provider: "anthropic", id: "synthetic-startup-model" };
				const initial = scenario === "selected" || scenario === "ready" ? selected : undefined;
				const defaultAvailable = scenario !== "unavailable";
				const settingsManager = SettingsManager.inMemory(
					initial ? { defaultProvider: initial.provider, defaultModel: initial.id } : {},
				);
				const flush = vi.spyOn(settingsManager, "flush");
				const connectionState = { sessionId: "offline-p202", model: initial };
				const writes: string[][] = [];
				const errors: string[] = [];
				const login = vi.fn(async () => ({ status: "success", providerId: PRIME_INFERENCE_PROVIDER_ID }));
				const extraLogin = vi.fn(() => {
					throw new Error("Continue must not log in to another provider");
				});
				const pickerWitnesses: {
					rendered: string;
					provider?: string;
					model?: string;
					writes: number;
					flushes: number;
				}[] = [];
				const flow = {
					...Object.fromEntries(
						[
							"getOnboardingState",
							"getCurrentModel",
							"prepareForModelSelectionAfterLogin",
							"applySelectedModel",
							"askOnboardingProviders",
						].map((name) => [name, Reflect.get(InteractiveMode.prototype, name)]),
					),
					connectionState,
					settingsManager,
					modelRegistry: {
						refresh: () => {},
						hasConfiguredAuth: () => scenario === "ready",
						getProviderAuthStatus: () => ({ configured: false }),
						find: (provider: string, id: string) =>
							defaultAvailable && provider === prime.provider && id === prime.id ? prime : undefined,
					},
					getConnectionAvailableModels: async () => (defaultAvailable ? [prime] : []),
					agentConnection: {
						setModel: async (provider: string, id: string) => {
							writes.push([provider, id]);
							if (scenario === "apply failure") throw new Error("faux model apply failure");
							connectionState.model = { provider, id };
						},
						getState: async () => ({ ...connectionState }),
					},
					applyModelSwitchUiState: () => {},
					showError: (message: string) => errors.push(message),
					createAuthFlows: () => ({
						runPrimeInferenceLogin: login,
						loginProvider: extraLogin,
						getLoginProviderOptions: () => [{ id: "anthropic", name: "Anthropic", category: "provider" }],
					}),
					onboardingSplash: {},
					showOnboardingSplash: async () => ({ dismiss: () => {} }),
					askOnboardingTraceOptIn: async () => {},
					ui: { requestRender: () => {} },
					showInlineAuthPanel: (panel: OnboardingPickerComponent) => {
						pickerWitnesses.push({
							rendered: stripAnsi(panel.render(100).join("\n")),
							provider: settingsManager.getDefaultProvider(),
							model: settingsManager.getDefaultModel(),
							writes: writes.length,
							flushes: flush.mock.calls.length,
						});
						panel.handleInput("\r");
						return () => {};
					},
				};
				const completed = await Reflect.get(InteractiveMode.prototype, "runOnboardingFlow").call(flow);
				const expected = initial ?? (scenario === "default" ? prime : undefined);
				expect(completed).toBe(true);
				expect(errors).toEqual(
					scenario === "unavailable"
						? [expect.stringMatching(/default.*unavailable/i)]
						: scenario === "apply failure"
							? [expect.stringContaining("faux model apply failure")]
							: [],
				);
				expect(connectionState.model).toEqual(expected);
				expect([settingsManager.getDefaultProvider(), settingsManager.getDefaultModel()]).toEqual([
					expected?.provider,
					expected?.id,
				]);
				expect(writes).toEqual(
					scenario === "default" || scenario === "apply failure" ? [[prime.provider, prime.id]] : [],
				);
				expect(flush).toHaveBeenCalledTimes(scenario === "default" ? 1 : 0);
				expect(extraLogin).not.toHaveBeenCalled();
				if (scenario === "ready") {
					expect(login).not.toHaveBeenCalled();
					expect(pickerWitnesses).toEqual([]);
				} else {
					expect(login).toHaveBeenCalledOnce();
					expect(pickerWitnesses).toEqual([
						{
							rendered: expect.any(String),
							provider: expected?.provider,
							model: expected?.id,
							writes: writes.length,
							flushes: flush.mock.calls.length,
						},
					]);
					const rendered = pickerWitnesses[0]!.rendered.replace(/\s+/g, " ");
					const primeDefaultClaim = /prime inference[^.]*default|default[^.]*prime inference/i;
					const currentModelClaim = /continu(?:e|ing)[^.]*(?:current|selected)[^.]*model/i;
					if (initial) {
						expect(rendered).toMatch(currentModelClaim);
						expect(rendered).not.toMatch(primeDefaultClaim);
					} else if (expected) {
						expect(rendered).toMatch(primeDefaultClaim);
					} else {
						expect(rendered).toMatch(/continue/i);
						expect(rendered).not.toMatch(primeDefaultClaim);
						expect(rendered).not.toMatch(currentModelClaim);
					}
				}
			},
		);
	});
});
