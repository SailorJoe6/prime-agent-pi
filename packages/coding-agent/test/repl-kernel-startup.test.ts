import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReplKernelManager } from "../src/core/kernel/index.js";

let tempDir = "";

// Failing-start tests settle well inside the 30s ready timeout.
const START_FAILURE_TIMEOUT_MS = 15_000;

/** A fake kernel runtime (usually one that dies before ready) at the manager's python path. */
function fakeRuntime(...lines: string[]): string {
	const python = join(tempDir, "python");
	writeFileSync(python, lines.join("\n"));
	chmodSync(python, 0o755);
	return python;
}

/** Runs a manager against a fake runtime with console noise muted, then always shuts it down. */
async function withManager(
	python: string,
	body: (manager: ReplKernelManager) => Promise<void>,
	stderrLogPath?: string,
): Promise<void> {
	const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
	const manager = new ReplKernelManager({ python, cwd: tempDir, stderrLogPath });
	try {
		await body(manager);
	} finally {
		errorSpy.mockRestore();
		await manager.shutdown({ snapshot: true, drainHostRequests: true });
	}
}

describe("ReplKernelManager startup", () => {
	beforeEach(() => {
		tempDir = mkdtempSync(join(tmpdir(), "prime-agent-repl-startup-"));
	});

	afterEach(() => {
		if (tempDir) {
			rmSync(tempDir, { recursive: true, force: true });
			tempDir = "";
		}
	});

	it.each([true, false])(
		"PAPI-24: advertises bash completion availability as %s to the kernel process",
		async (available) => {
			const inherited = available ? "0" : "1";
			vi.stubEnv("PRIME_AGENT_BASH_COMPLETION_NOTICES", inherited);
			const python = fakeRuntime(
				"#!/bin/sh",
				'echo "completion-notices=$PRIME_AGENT_BASH_COMPLETION_NOTICES" >&2',
				"exit 42",
			);
			const manager = new ReplKernelManager({
				python,
				cwd: tempDir,
				env: { PRIME_AGENT_BASH_COMPLETION_NOTICES: inherited },
				...(available ? { hostHandlers: { "bash.completed": async () => ({}) } } : {}),
			});
			try {
				await expect(manager.start()).rejects.toThrow(`completion-notices=${available ? "1" : "0"}`);
			} finally {
				await manager.shutdown();
				vi.unstubAllEnvs();
			}
		},
	);

	it.each([false, true])(
		"PAPI-66 requests recent Factory runs once only when the kernel supports them (%s)",
		async (recent) => {
			const requests = join(tempDir, "factory-requests.jsonl");
			const capabilities = recent ? ["factory_runs", "factory_recent_runs"] : ["factory_runs"];
			const python = fakeRuntime(
				"#!/bin/sh",
				`echo '${JSON.stringify({ event: "ready", protocol: 3, python: "3.13.0", capabilities })}'`,
				"while IFS= read -r line; do",
				`  printf '%s\\n' "$line" >> '${requests}'`,
				`  id=$(printf '%s' "$line" | sed -n 's/.*"id":"\\([^"]*\\)".*/\\1/p')`,
				`  case "$line" in *factory_runs*) printf '{"event":"done","id":"%s","status":"ok","runs":[]}\\n' "$id";; *shutdown*) exit 0;; esac`,
				"done",
			);
			await withManager(python, async (manager) => {
				await manager.start();
				await expect(manager.readFactoryRuns({ includeRecent: true })).resolves.toEqual({ status: "ok", runs: [] });
				await expect(manager.readFactoryRuns()).resolves.toEqual({ status: "ok", runs: [] });
				const lines = readFileSync(requests, "utf8")
					.trim()
					.split("\n")
					.map((line) => JSON.parse(line));
				expect(lines).toEqual([
					{ type: "factory_runs", id: expect.any(String), ...(recent ? { include_recent: true } : {}) },
					{ type: "factory_runs", id: expect.any(String) },
				]);
			});
		},
	);

	it("surfaces kernels that exit before ready with the stderr tail", async () => {
		const python = fakeRuntime("#!/bin/sh", 'echo "fake runtime died before ready" >&2', "exit 42");
		await withManager(python, async (manager) => {
			await expect(manager.execute("print(1)")).rejects.toThrow(
				/Kernel exited before ready[\s\S]*fake runtime died before ready/,
			);
		});
	});

	it(
		"completes teardown while an inherited grandchild keeps writing stderr",
		async () => {
			// A busy writer inherits fd 2 and survives the kernel: its stream never
			// goes quiet and never EOFs.
			const python = fakeRuntime("#!/bin/sh", "sh -c 'while :; do echo post-mortem noise; done' >&2 &", "exit 42");
			const stderrLogPath = join(tempDir, "artifacts", "kernel-stderr.log");
			await withManager(
				python,
				async (manager) => {
					// Well under the ready timeout: teardown must not wait for the
					// grandchild (destroying the pipe kills it with SIGPIPE).
					await expect(manager.execute("print(1)")).rejects.toThrow(/Kernel exited before ready/);
					expect(statSync(stderrLogPath).mode & 0o777).toBe(0o600);
					expect(statSync(join(tempDir, "artifacts")).mode & 0o777).toBe(0o700);
				},
				stderrLogPath,
			);
		},
		START_FAILURE_TIMEOUT_MS,
	);

	it(
		"tightens a rotated kernel stderr log that was world-readable",
		async () => {
			const stderrLogPath = join(tempDir, "kernel-stderr.log");
			writeFileSync(stderrLogPath, Buffer.alloc(5 * 1024 * 1024 + 1), { mode: 0o644 });
			const python = fakeRuntime("#!/bin/sh", "exit 42");
			await withManager(
				python,
				async (manager) => {
					await expect(manager.execute("print(1)")).rejects.toThrow(/Kernel exited before ready/);
					// The rotated file holds the historical exception payloads.
					expect(statSync(`${stderrLogPath}.old`).mode & 0o777).toBe(0o600);
					expect(statSync(stderrLogPath).mode & 0o777).toBe(0o600);
				},
				stderrLogPath,
			);
		},
		START_FAILURE_TIMEOUT_MS,
	);

	it("fails a runtime announcing an unexpected protocol version", async () => {
		const python = fakeRuntime(
			"#!/bin/sh",
			`echo '{"event":"ready","protocol":1,"python":"3.13.0"}'`,
			"exec sleep 60",
		);
		await withManager(python, async (manager) => {
			await expect(manager.execute("print(1)")).rejects.toThrow(/speaks protocol 1, expected 3/);
		});
	});

	it("rejects promptly when the kernel process fails to spawn", async () => {
		// Without prompt rejection this would ride out the 30s ready timeout.
		await withManager(join(tempDir, "does-not-exist"), async (manager) => {
			await expect(manager.start()).rejects.toThrow(/ENOENT/);
		});
	});

	it("times out a runtime that never sends ready", async () => {
		vi.useFakeTimers();
		try {
			await withManager(fakeRuntime("#!/bin/sh", "exec sleep 120"), async (manager) => {
				const startPromise = manager.start();
				const expectation = expect(startPromise).rejects.toThrow(/did not become ready within 30000ms/);
				await vi.advanceTimersByTimeAsync(30_000);
				// The failure path runs a graceful shutdown bounded by its own deadline.
				await vi.advanceTimersByTimeAsync(5_000);
				await expectation;
			});
		} finally {
			vi.useRealTimers();
		}
	});
});
