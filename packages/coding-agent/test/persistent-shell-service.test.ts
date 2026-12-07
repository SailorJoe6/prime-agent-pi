import { appendFile, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_SESSION_DIR } from "../src/config.js";
import { getSessionArtifactsRoot } from "../src/core/session-manager.js";
import { listPersistentShells, readPersistentShellOutput } from "../src/modes/daemon/persistent-shell-service.js";
import { persistentShellTestPython } from "./fixtures/persistent-shell-runtime.js";

const runtime = fileURLToPath(new URL("../../../prime-agent-runtime", import.meta.url));
let python: string;
let temp: string;
let artifacts: string;

async function completed(
	sessionId: string,
	shellId: string,
	output: string,
	artifactRoot = artifacts,
): Promise<string> {
	const record = join(artifactRoot, sessionId, "persistent-shells", sessionId, shellId);
	await mkdir(record, { recursive: true });
	await writeFile(join(record, "output"), output);
	await writeFile(
		join(record, "result.json"),
		JSON.stringify({
			schemaVersion: 1,
			sessionId,
			shellId,
			exitCode: 7,
			duration: 0.25,
			outputBytes: Buffer.byteLength(output),
		}),
	);
	return record;
}

describe("PAPI-26 persistent shell read-only service", () => {
	beforeAll(async () => {
		python = await persistentShellTestPython();
	}, 120_000);

	beforeEach(async () => {
		temp = await mkdtemp(join(tmpdir(), "persistent-shell-service-"));
		const sessions = join(temp, "sessions");
		artifacts = getSessionArtifactsRoot(sessions);
		vi.stubEnv(ENV_SESSION_DIR, sessions);
		vi.stubEnv("PRIME_AGENT_KERNEL_PYTHON", python);
		vi.stubEnv("PYTHONPATH", join(runtime, "src"));
	});
	afterEach(async () => {
		vi.unstubAllEnvs();
		await rm(temp, { recursive: true, force: true });
	});

	it("joins saved idle owners and verified orphans and isolates sessions and jobs through the real bridge", async () => {
		const first = await completed("saved-idle", "job-one", "first π\n");
		await completed("saved-idle", "job-two", "second\n");
		await completed("deleted-owner", "job-one", "orphan\n");
		const before = await readFile(join(first, "result.json"), "utf8");
		expect(await listPersistentShells(new Set(["saved-idle"]))).toEqual([
			{
				sessionId: "deleted-owner",
				shellId: "job-one",
				state: "completed",
				ownership: "orphan",
				exitCode: 7,
				duration: 0.25,
			},
			{
				sessionId: "saved-idle",
				shellId: "job-one",
				state: "completed",
				ownership: "owned",
				ownerSessionId: "saved-idle",
				exitCode: 7,
				duration: 0.25,
			},
			{
				sessionId: "saved-idle",
				shellId: "job-two",
				state: "completed",
				ownership: "owned",
				ownerSessionId: "saved-idle",
				exitCode: 7,
				duration: 0.25,
			},
		]);
		expect(await readPersistentShellOutput("saved-idle", "job-one")).toEqual({
			sessionId: "saved-idle",
			shellId: "job-one",
			output: "first π\n",
		});
		expect(await readPersistentShellOutput("saved-idle", "job-two")).toEqual({
			sessionId: "saved-idle",
			shellId: "job-two",
			output: "second\n",
		});
		expect(await readPersistentShellOutput("deleted-owner", "job-one")).toEqual({
			sessionId: "deleted-owner",
			shellId: "job-one",
			output: "orphan\n",
		});
		expect(await readFile(join(first, "result.json"), "utf8")).toBe(before);
	});

	it("finds established nested child artifacts but never arbitrary directory trees", async () => {
		const childSessions = join(artifacts, "parent", "sub-1234abcd");
		await completed("child-uuid", "child-job", "child", getSessionArtifactsRoot(childSessions));
		const grandchildSessions = join(childSessions, "sub-deadbeef");
		await completed("grandchild-uuid", "child-job", "grandchild", getSessionArtifactsRoot(grandchildSessions));
		await completed("outside", "job", "hidden", join(artifacts, "parent", "arbitrary", "session-artifacts"));
		expect(
			(await listPersistentShells(new Set(["child-uuid", "grandchild-uuid"]))).map(({ sessionId, ownership }) => ({
				sessionId,
				ownership,
			})),
		).toEqual([
			{ sessionId: "child-uuid", ownership: "owned" },
			{ sessionId: "grandchild-uuid", ownership: "owned" },
		]);
		expect(await readPersistentShellOutput("grandchild-uuid", "child-job")).toEqual({
			sessionId: "grandchild-uuid",
			shellId: "child-job",
			output: "grandchild",
		});
		await expect(readPersistentShellOutput("outside", "job")).rejects.toThrow("Persistent shell read unavailable");
	});

	it("uses the daemon-selected custom saved-session root instead of the environment root", async () => {
		const selected = join(temp, "selected", "sessions");
		await completed("selected", "job", "selected", getSessionArtifactsRoot(selected));
		await completed("environment", "job", "environment");
		expect((await listPersistentShells(new Set(["selected"]), selected)).map((row) => row.sessionId)).toEqual([
			"selected",
		]);
		expect(await readPersistentShellOutput("selected", "job", selected)).toEqual({
			sessionId: "selected",
			shellId: "job",
			output: "selected",
		});
		await expect(readPersistentShellOutput("environment", "job", selected)).rejects.toThrow(
			"Persistent shell read unavailable",
		);
	});

	it("reads only the selected job even when another record has an unsafe output link", async () => {
		await completed("session", "selected", "selected");
		const other = await completed("session", "other", "other");
		await rm(join(other, "output"));
		await symlink(join(temp, "outside"), join(other, "output"));
		expect(await readPersistentShellOutput("session", "selected")).toEqual({
			sessionId: "session",
			shellId: "selected",
			output: "selected",
		});
	});

	it("honors the durable completion byte boundary, not trailing output bytes", async () => {
		const record = await completed("session", "job", "sealed");
		await appendFile(join(record, "output"), "not-completed");
		expect(await readPersistentShellOutput("session", "job")).toEqual({
			sessionId: "session",
			shellId: "job",
			output: "sealed",
		});
	});

	it.each(["wrong-owner", "truncated", "missing-result"])(
		"does not verify unavailable %s rows as orphans",
		async (damage) => {
			const record = await completed("session", "job", "sealed");
			if (damage === "wrong-owner")
				await writeFile(
					join(record, "result.json"),
					JSON.stringify({
						schemaVersion: 1,
						sessionId: "other",
						shellId: "job",
						exitCode: 0,
						duration: 0,
						outputBytes: 6,
					}),
				);
			if (damage === "truncated") await writeFile(join(record, "output"), "x");
			if (damage === "missing-result") await rm(join(record, "result.json"));
			expect(await listPersistentShells(new Set())).toEqual([
				{ sessionId: "session", shellId: "job", state: "unavailable", ownership: "unverified" },
			]);
			await expect(readPersistentShellOutput("session", "job")).rejects.toThrow("Persistent shell read unavailable");
		},
	);

	it.each(["../escape", "a/b", "a\\b", "", ".", "..", "a\0b"])(
		"rejects unsafe record identity %j",
		async (identity) => {
			await completed("session", "job", "secret");
			await expect(readPersistentShellOutput(identity, "job")).rejects.toThrow("Persistent shell read unavailable");
			await expect(readPersistentShellOutput("session", identity)).rejects.toThrow(
				"Persistent shell read unavailable",
			);
		},
	);

	it.each(["artifacts", "owner", "shell-root", "record", "output"])(
		"rejects a symlink at %s without reading outside the managed tree",
		async (target) => {
			const record = await completed("session", "job", "secret");
			const paths = {
				artifacts,
				owner: join(artifacts, "session"),
				"shell-root": join(artifacts, "session", "persistent-shells"),
				record,
				output: join(record, "output"),
			};
			const path = paths[target as keyof typeof paths];
			const outside = join(temp, "outside");
			await rename(path, outside);
			await symlink(outside, path);
			await expect(listPersistentShells(new Set())).rejects.toThrow("Persistent shell read unavailable");
			await expect(readPersistentShellOutput("session", "job")).rejects.toThrow("Persistent shell read unavailable");
		},
	);

	it("returns empty only for absent artifacts, and fails generically on scan and runner errors", async () => {
		expect(await listPersistentShells(new Set())).toEqual([]);
		await writeFile(artifacts, "not a directory");
		await expect(listPersistentShells(new Set())).rejects.toThrow("Persistent shell read unavailable");
		await rm(artifacts);
		await completed("session", "job", "secret");
		vi.stubEnv("PRIME_AGENT_KERNEL_PYTHON", resolve(temp, "private-missing-python"));
		await expect(listPersistentShells(new Set())).rejects.toThrow(/^Persistent shell read unavailable$/);
		await expect(readPersistentShellOutput("session", "job")).rejects.toThrow(/^Persistent shell read unavailable$/);
	});
});
