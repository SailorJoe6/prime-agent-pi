import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileHidden } from "../../src/utils/child-process.js";

/** Use an explicit interpreter, or prepare the checkout-local locked runtime. */
export function persistentShellTestPython(explicitPython?: string): Promise<string> {
	if (explicitPython !== undefined) {
		if (!explicitPython || !isAbsolute(explicitPython)) {
			return Promise.reject(new Error("Explicit persistent shell Python must be a non-empty absolute path"));
		}
		return new Promise((resolvePython, reject) => {
			execFileHidden(
				explicitPython,
				["-c", "import sys; print(sys.executable)"],
				{ encoding: "utf8", timeout: 120_000 },
				(error, stdout) => {
					if (error) reject(error);
					else resolvePython(stdout.trim());
				},
			);
		});
	}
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
