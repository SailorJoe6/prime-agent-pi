import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileHidden } from "../../src/utils/child-process.js";

/** Prepare only the checkout-local runtime through its locked native project setup. */
export function persistentShellTestPython(): Promise<string> {
	const runtime = fileURLToPath(new URL("../../../../prime-agent-runtime", import.meta.url));
	return new Promise((resolvePython, reject) => {
		execFileHidden(
			"uv",
			["run", "--locked", "--project", runtime, "python", "-c", "import sys; print(sys.executable)"],
			{
				encoding: "utf8",
				env: { ...process.env, UV_PROJECT_ENVIRONMENT: join(runtime, ".venv") },
				timeout: 120_000,
			},
			(error, stdout) => {
				if (error) reject(error);
				else resolvePython(stdout.trim());
			},
		);
	});
}
