import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR } from "../../src/config.js";
import { getKernelVenvDir, kernelVenvPython } from "../../src/core/kernel/bootstrap.js";
import { createHarness, getMessageText } from "./harness.js";

const provider = "faux-eng-subagent-default-model";

describe("subagent default model setting", () => {
	it("resolves unpinned spawns against subagentDefaultModel", { timeout: 30_000 }, async () => {
		const harness = await createHarness({
			provider,
			models: [{ id: "parent-model" }, { id: "child-model" }],
			settings: { subagentDefaultModel: `${provider}/child-model` },
		});
		try {
			harness.setResponses([fauxAssistantMessage("child answer")]);

			const result = await harness.session.runRlmChild("do the work");

			expect(result.model).toBe(`${provider}/child-model`);
			await vi.waitFor(
				async () => {
					const childEntry = (await harness.session.listRlmSubagents()).subagents[0];
					expect(childEntry?.status).toBe("completed");
					expect(harness.session.getRlmChildSession(childEntry!.rlm_child_id)?.model?.id).toBe("child-model");
				},
				{ timeout: 10_000 },
			);
		} finally {
			harness.cleanup();
		}
	});

	it("keeps an explicit spawn model ahead of subagentDefaultModel", { timeout: 30_000 }, async () => {
		const harness = await createHarness({
			provider,
			models: [{ id: "parent-model" }, { id: "child-model" }],
			settings: { subagentDefaultModel: `${provider}/child-model` },
		});
		try {
			harness.setResponses([fauxAssistantMessage("parent answer")]);

			const result = await harness.session.runRlmChild("do the work", { model: `${provider}/parent-model` });

			expect(result.model).toBe(`${provider}/parent-model`);
			await vi.waitFor(
				async () => {
					const childEntry = (await harness.session.listRlmSubagents()).subagents[0];
					expect(childEntry?.status).toBe("completed");
					expect(harness.session.getRlmChildSession(childEntry!.rlm_child_id)?.model?.id).toBe("parent-model");
				},
				{ timeout: 10_000 },
			);
		} finally {
			harness.cleanup();
		}
	});

	it("fails an unpinned spawn when the configured default is unavailable", { timeout: 30_000 }, async () => {
		const harness = await createHarness({
			provider,
			models: [{ id: "parent-model" }],
			settings: { subagentDefaultModel: `${provider}/missing-model` },
		});
		try {
			await expect(harness.session.runRlmChild("do the work")).rejects.toThrow(
				`Requested subagent model "${provider}/missing-model" is unavailable, unauthenticated, or expired`,
			);
			expect((await harness.session.listRlmSubagents()).subagents).toEqual([]);
		} finally {
			harness.cleanup();
		}
	});

	it("fails an unpinned spawn when the configured parent-model default is stale", { timeout: 30_000 }, async () => {
		// A default naming the parent model must pass the same availability and
		// authentication preflight as any other reference; the parent-model
		// equality shortcut would start a child that fails its model request.
		const harness = await createHarness({
			provider,
			models: [{ id: "parent-model" }, { id: "child-model" }],
			settings: { subagentDefaultModel: `${provider}/parent-model` },
		});
		try {
			expect(harness.session.modelRegistry.markProviderAuthStale(provider)).toBe(true);
			expect(harness.session.modelRegistry.markProviderAuthStale(provider)).toBe(true);
			expect(harness.session.modelRegistry.getProviderAuthStatus(provider)).toMatchObject({
				source: "stale",
				label: "expired",
			});
			harness.setResponses([fauxAssistantMessage("child answer")]);

			await expect(harness.session.runRlmChild("do the work")).rejects.toThrow(
				`Requested subagent model "${provider}/parent-model" is unavailable, unauthenticated, or expired`,
			);
			expect((await harness.session.listRlmSubagents()).subagents).toEqual([]);
		} finally {
			harness.cleanup();
		}
	});

	it("inherits the parent model when no default is configured", { timeout: 30_000 }, async () => {
		const harness = await createHarness({
			provider,
			models: [{ id: "parent-model" }, { id: "child-model" }],
		});
		try {
			harness.setResponses([fauxAssistantMessage("parent answer")]);

			const result = await harness.session.runRlmChild("do the work");

			expect(result.model).toBe(`${provider}/parent-model`);
			await vi.waitFor(
				async () => {
					const childEntry = (await harness.session.listRlmSubagents()).subagents[0];
					expect(childEntry?.status).toBe("completed");
				},
				{ timeout: 10_000 },
			);
		} finally {
			harness.cleanup();
		}
	});

	it("treats a non-string subagentDefaultModel setting as unset on unpinned spawns", { timeout: 30_000 }, async () => {
		// Corrupted settings (e.g. 42) must degrade to "unset" in the spawn hot
		// path: the child inherits the parent model instead of throwing.
		const harness = await createHarness({
			provider,
			models: [{ id: "parent-model" }, { id: "child-model" }],
			settings: { subagentDefaultModel: 42 as unknown as string },
		});
		try {
			harness.setResponses([fauxAssistantMessage("parent answer")]);

			const result = await harness.session.runRlmChild("do the work");

			expect(result.model).toBe(`${provider}/parent-model`);
			await vi.waitFor(
				async () => {
					const childEntry = (await harness.session.listRlmSubagents()).subagents[0];
					expect(childEntry?.status).toBe("completed");
				},
				{ timeout: 10_000 },
			);
		} finally {
			harness.cleanup();
		}
	});
});

it("PAPI-13 passes output from a saved subagent to the next named machine step through IPython", async () => {
	// CI provisions this interpreter before Vitest; never bootstrap it inside the test.
	const python =
		process.env.PRIME_AGENT_KERNEL_PYTHON ||
		[
			kernelVenvPython(getKernelVenvDir()),
			kernelVenvPython(
				join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "prime/agent/kernel-venv"),
			),
		].find((candidate) => existsSync(candidate));
	if (!python) throw new Error("Run the test:ci kernel bootstrap first or set PRIME_AGENT_KERNEL_PYTHON.");
	const agentDir = mkdtempSync(join(tmpdir(), "pi-suite-factory-"));
	vi.stubEnv(ENV_AGENT_DIR, agentDir);
	vi.stubEnv("PRIME_AGENT_KERNEL_PYTHON", python);
	try {
		writeFileSync(join(agentDir, "settings.json"), JSON.stringify({ factory: { enabled: true } }));
		const harness = await createHarness({ provider: "faux-named-factory", persistSession: true });
		try {
			const childPrompts: string[] = [];
			const savedPrompt = "Choose a title for the sample document.";
			const title = "Cobalt Meadow";
			const code = `
import asyncio
from rlm import rlm

rlm.harness.create_subagent("Title chooser", ${JSON.stringify(savedPrompt)}, id="title-chooser")
rlm.harness.save_factory("format-document", {
    "nodes": [
        {"id": "choose", "subagent": "title-chooser", "outputs": [{"name": "title", "type": "text"}]},
        {"id": "label", "subagent": {"prompt": "Label this document: {title}"},
         "inputs": [{"name": "title", "type": "text", "from": "choose.title"}]},
    ],
})
run_id = (await rlm.factory.run("format-document"))["run_id"]
async with asyncio.timeout(12):
    result = await rlm.factory.watch(run_id)
    while result["state"] == "running":
        result = await rlm.factory.watch(run_id, timeout=12)
        assert result["changed"], result
assert result["state"] == "done", result
print("named machine finished")
`;
			harness.session.setActiveToolsByName(["ipython"]);
			harness.setResponses([
				fauxAssistantMessage(fauxToolCall("ipython", { code }), { stopReason: "toolUse" }),
				(context) => {
					childPrompts.push(getMessageText(context.messages.filter((message) => message.role === "user").at(-1)));
					return fauxAssistantMessage(title);
				},
				(context) => {
					childPrompts.push(getMessageText(context.messages.filter((message) => message.role === "user").at(-1)));
					return fauxAssistantMessage("Document labeled");
				},
				fauxAssistantMessage("Finished"),
			]);

			await harness.session.promptAndWait("Run the sample document machine.");

			expect(
				harness.session.messages.filter((message) => message.role === "toolResult").map(getMessageText),
			).toEqual([expect.stringContaining("named machine finished")]);
			expect(childPrompts.map((prompt) => prompt.split("\n").at(-1))).toEqual([
				savedPrompt,
				`Label this document: ${title}`,
			]);
		} finally {
			await harness.session.disposeAsync({ kernelSnapshot: false });
			harness.cleanup();
		}
	} finally {
		vi.unstubAllEnvs();
		rmSync(agentDir, { recursive: true, force: true });
	}
});

it.each(["run", "resume"] as const)(
	"PAPI-64 delivers an actual named factory %s child between parent turns",
	async (action) => {
		const python =
			process.env.PRIME_AGENT_KERNEL_PYTHON ||
			[
				kernelVenvPython(getKernelVenvDir()),
				kernelVenvPython(
					join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "prime/agent/kernel-venv"),
				),
			].find((candidate) => existsSync(candidate));
		if (!python) throw new Error("Run the test:ci kernel bootstrap first or set PRIME_AGENT_KERNEL_PYTHON.");
		const agentDir = mkdtempSync(join(tmpdir(), "pi-suite-between-turns-"));
		vi.stubEnv(ENV_AGENT_DIR, agentDir);
		vi.stubEnv("PRIME_AGENT_KERNEL_PYTHON", python);
		writeFileSync(join(agentDir, "settings.json"), JSON.stringify({ factory: { enabled: true } }));
		const harness = await createHarness({ provider: `faux-between-turns-${action}`, persistSession: true });
		let release!: () => void;
		const answer = new Promise<void>((resolve) => {
			release = resolve;
		});
		let received!: (prompt: string) => void;
		const reception = new Promise<string>((resolve) => {
			received = resolve;
		});
		const setup = `
import asyncio
from rlm import rlm
rlm.harness.save_factory("between-turns", {
    "run": {"max_children": 1},
    "nodes": [
        {"id": "first", "subagent": {"prompt": "First actual prompt"}},
        {"id": "second", "subagent": {"prompt": "Second actual prompt"}, "depends_on": ["first"]},
    ],
})
${
	action === "resume"
		? `run_id = (await rlm.factory.run("between-turns", name="idle-machine"))["run_id"]
async with asyncio.timeout(12):
    result = await rlm.factory.status(run_id)
    while result["state"] == "running":
        result = await rlm.factory.watch(run_id, timeout=12)
assert result["state"] == "paused", result`
		: ""
}
print("prepared")
`;
		try {
			harness.session.setActiveToolsByName(["ipython"]);
			harness.setResponses([
				fauxAssistantMessage(fauxToolCall("ipython", { code: setup }), { stopReason: "toolUse" }),
				...(action === "resume" ? [fauxAssistantMessage("first completed")] : []),
				fauxAssistantMessage("Parent turn finished"),
				async (context) => {
					received(getMessageText(context.messages.filter((message) => message.role === "user").at(-1)));
					await answer;
					return fauxAssistantMessage("actual child completed");
				},
			]);
			await harness.session.promptAndWait("Prepare the named machine.");
			expect(
				harness.session.messages.filter((message) => message.role === "toolResult").map(getMessageText),
			).toEqual([expect.stringContaining("prepared")]);
			expect(harness.session.isStreaming).toBe(false);
			const ipython = harness.session.agent.state.tools.find((tool) => tool.name === "ipython");
			if (!ipython) throw new Error("Missing IPython tool");
			const command =
				action === "run"
					? 'run_id = (await rlm.factory.run("between-turns", name="idle-machine"))["run_id"]'
					: "await rlm.factory.resume(run_id)";
			let admitted!: (id: string) => void;
			const admission = new Promise<string>((resolve) => {
				admitted = resolve;
			});
			harness.session.subscribe((event) => {
				if (event.type === "rlm_child_update" && event.child.status === "running") admitted(event.child.id);
			});
			const started = await ipython.execute("between-turn-start", { code: `${command}\nprint("factory accepted")` });
			expect(getMessageText(started)).toContain("factory accepted");
			const childId = await admission;
			const receivedPrompt = await Promise.race([
				reception,
				harness.session
					.collectRlmChildren([childId], 10_000)
					.then(() => "Child settled without provider reception"),
			]);
			expect(receivedPrompt).toContain(action === "run" ? "First actual prompt" : "Second actual prompt");
			expect(harness.session.isStreaming).toBe(false);
			expect(harness.session.messages.filter((message) => message.role === "assistant").map(getMessageText)).toEqual(
				["", "Parent turn finished"],
			);
			release();
			const collected = await harness.session.collectRlmChildren([], 10_000);
			expect(
				collected.results.some((entry) => entry.settled && entry.answer_preview === "actual child completed"),
			).toBe(true);
			const stopped = await ipython.execute("between-turn-stop", {
				code: 'await rlm.factory.stop(run_id)\nprint("factory stopped")',
			});
			expect(getMessageText(stopped)).toContain("factory stopped");
		} finally {
			release();
			await harness.session.disposeAsync({ kernelSnapshot: false });
			harness.cleanup();
			vi.unstubAllEnvs();
			rmSync(agentDir, { recursive: true, force: true });
		}
	},
);

it.each(["actual factory provider failure", "prompt is too long"])(
	"PAPI-64 applies fail-fast factory policy to the actual child provider failure: %s",
	async (providerError) => {
		// CI provisions this interpreter before Vitest; never bootstrap it inside the test.
		const python =
			process.env.PRIME_AGENT_KERNEL_PYTHON ||
			[
				kernelVenvPython(getKernelVenvDir()),
				kernelVenvPython(
					join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "prime/agent/kernel-venv"),
				),
			].find((candidate) => existsSync(candidate));
		if (!python) throw new Error("Run the test:ci kernel bootstrap first or set PRIME_AGENT_KERNEL_PYTHON.");
		const agentDir = mkdtempSync(join(tmpdir(), "pi-suite-factory-"));
		vi.stubEnv(ENV_AGENT_DIR, agentDir);
		vi.stubEnv("PRIME_AGENT_KERNEL_PYTHON", python);
		try {
			writeFileSync(join(agentDir, "settings.json"), JSON.stringify({ factory: { enabled: true } }));
			const harness = await createHarness({
				provider: "faux-factory-failure",
				persistSession: true,
				settings: { retry: { enabled: false }, compaction: { enabled: true } },
			});
			try {
				const childPrompts: string[] = [];
				const savedPrompt = "Choose a title for the sample document.";
				const code = `
import asyncio
from rlm import rlm

rlm.harness.create_subagent("Title chooser", ${JSON.stringify(savedPrompt)}, id="title-chooser")
rlm.harness.save_factory("format-document", {
    "run": {"failure_policy": "fail_fast"},
    "nodes": [
        {"id": "choose", "subagent": "title-chooser", "outputs": [{"name": "title", "type": "text"}]},
        {"id": "label", "subagent": {"prompt": "Label this document: {title}"},
         "inputs": [{"name": "title", "type": "text", "from": "choose.title"}]},
    ],
})
run_id = (await rlm.factory.run("format-document"))["run_id"]
async with asyncio.timeout(12):
    result = await rlm.factory.watch(run_id)
    while result["state"] == "running":
        result = await rlm.factory.watch(run_id, timeout=12)
        assert result["changed"], result
assert result["state"] == "error", result
assert ${JSON.stringify(providerError)} in result["error"], result
print("actual provider failure reached factory")
`;
				harness.session.setActiveToolsByName(["ipython"]);
				harness.setResponses([
					fauxAssistantMessage(fauxToolCall("ipython", { code }), { stopReason: "toolUse" }),
					(context) => {
						childPrompts.push(
							getMessageText(context.messages.filter((message) => message.role === "user").at(-1)),
						);
						return fauxAssistantMessage("", {
							stopReason: "error",
							errorMessage: providerError,
						});
					},
					fauxAssistantMessage("Finished"),
				]);

				await harness.session.promptAndWait("Run the sample document machine.");

				expect(
					harness.session.messages.filter((message) => message.role === "toolResult").map(getMessageText),
				).toEqual([expect.stringContaining("actual provider failure reached factory")]);
				expect(childPrompts.map((prompt) => prompt.split("\n").at(-1))).toEqual([savedPrompt]);
				const collected = await harness.session.collectRlmChildren([], 0);
				expect(collected.results).toEqual([
					expect.objectContaining({ status: "error", settled: true, error: providerError }),
				]);
			} finally {
				await harness.session.disposeAsync({ kernelSnapshot: false });
				harness.cleanup();
			}
		} finally {
			vi.unstubAllEnvs();
			rmSync(agentDir, { recursive: true, force: true });
		}
	},
);

it("PAPI-64 completes a named factory after actual child overflow recovery", async () => {
	const python =
		process.env.PRIME_AGENT_KERNEL_PYTHON ||
		[
			kernelVenvPython(getKernelVenvDir()),
			kernelVenvPython(
				join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "prime/agent/kernel-venv"),
			),
		].find((candidate) => existsSync(candidate));
	if (!python) throw new Error("Run the test:ci kernel bootstrap first or set PRIME_AGENT_KERNEL_PYTHON.");
	const agentDir = mkdtempSync(join(tmpdir(), "pi-suite-factory-recovery-"));
	vi.stubEnv(ENV_AGENT_DIR, agentDir);
	vi.stubEnv("PRIME_AGENT_KERNEL_PYTHON", python);
	writeFileSync(join(agentDir, "settings.json"), JSON.stringify({ factory: { enabled: true } }));
	let release!: () => void;
	const answer = new Promise<void>((resolve) => {
		release = resolve;
	});
	let received!: () => void;
	const recovering = new Promise<void>((resolve) => {
		received = resolve;
	});
	const child = await createHarness({
		provider: "faux-factory-recovery-child",
		settings: { retry: { enabled: false }, compaction: { enabled: true, keepRecentTokens: 1 } },
		extensionFactories: [
			(pi) => {
				pi.on("session_before_compact", async (event) => ({
					compaction: {
						summary: "Earlier child work",
						firstKeptEntryId: event.preparation.firstKeptEntryId,
						tokensBefore: event.preparation.tokensBefore,
					},
				}));
			},
		],
	});
	const harness = await createHarness({
		provider: "faux-factory-recovery-parent",
		persistSession: true,
		subagentRuntimeHost: {
			createRlmSubagentRuntime: async () => ({ session: child.session }),
			deleteRlmSubagentRuntime: async () => {},
		},
	});
	try {
		child.setResponses([fauxAssistantMessage("first history"), fauxAssistantMessage("second history")]);
		await child.session.promptAndWait("First ordinary history turn");
		await child.session.promptAndWait("Second ordinary history turn");
		child.setResponses([
			fauxAssistantMessage("", { stopReason: "error", errorMessage: "prompt is too long" }),
			async () => {
				received();
				await answer;
				return fauxAssistantMessage("Recovered factory title");
			},
		]);
		const code = `
import asyncio
from rlm import rlm
rlm.harness.save_factory("overflow-recovery", {
    "run": {"failure_policy": "fail_fast"},
    "nodes": [{"id": "choose", "subagent": {"prompt": "Choose the recovered title"},
               "outputs": [{"name": "title", "type": "text"}]}],
})
run_id = (await rlm.factory.run("overflow-recovery"))["run_id"]
async with asyncio.timeout(12):
    result = await rlm.factory.watch(run_id)
    while result["state"] == "running":
        result = await rlm.factory.watch(run_id, timeout=12)
        assert result["changed"], result
assert result["state"] == "done", result
print("named factory recovered")
`;
		harness.session.setActiveToolsByName(["ipython"]);
		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("ipython", { code }), { stopReason: "toolUse" }),
			fauxAssistantMessage("Finished"),
		]);
		const prompt = harness.session.promptAndWait("Run the recovery machine");
		await recovering;
		expect(child.eventsOfType("compaction_end")).toContainEqual(
			expect.objectContaining({ reason: "overflow", willRetry: true }),
		);
		expect((await harness.session.collectRlmChildren([], 0)).results).toEqual([
			expect.objectContaining({ status: "running", settled: false }),
		]);
		release();
		await prompt;
		expect(harness.session.messages.filter((message) => message.role === "toolResult").map(getMessageText)).toEqual([
			expect.stringContaining("named factory recovered"),
		]);
		expect((await harness.session.collectRlmChildren([], 0)).results).toEqual([
			expect.objectContaining({ status: "done", settled: true, answer_preview: "Recovered factory title" }),
		]);
	} finally {
		release();
		await harness.session.disposeAsync({ kernelSnapshot: false });
		await child.session.disposeAsync({ kernelSnapshot: false });
		harness.cleanup();
		child.cleanup();
		vi.unstubAllEnvs();
		rmSync(agentDir, { recursive: true, force: true });
	}
});
