import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	readlinkSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { createServer as createHttpServer, type RequestListener } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DAEMON_UPDATE_RESTART_COORDINATOR_FLAG } from "../src/cli/daemon-update-restart.js";
import { getNativeUpdatePlan } from "../src/cli/native-update.js";
import { handlePublicCommand } from "../src/cli/public-command.js";
import { DaemonClient } from "../src/modes/daemon/daemon-client.js";
import { NATIVE_PLATFORMS } from "../src/utils/native-installation.js";
import { fakeFeed, taggedRelease } from "./fixtures/pi-release-feed.js";
import { archiveNativePlatform, hostNativePlatform } from "./installer-platform.js";

vi.mock("../src/config.js", async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	isBunBinary: true,
}));

const installer = resolve(__dirname, "../../../install.sh");
const piReleases = "https://github.com/SailorJoe6/prime-agent-pi/releases";
const assets = [
	"package.json",
	"install.sh",
	"prime-agent-runtime/pyproject.toml",
	"prime-agent-runtime/src/rlm/repl.py",
	"theme/prime.json",
	"export-html/template.html",
	"photon_rs_bg.wasm",
];
// Fixtures follow the installer's own selection so the suite also runs on musl
// and non-AVX2 hosts, where that is no longer `${process.platform}-${process.arch}`.
const platform = hostNativePlatform();
const testArchive = process.env.PRIME_AGENT_TEST_ARCHIVE;
const feed = new Map<string, Buffer>();
let beforeArchiveResponse: (() => void) | undefined;
let redirectToHttp = false;
let insecureRequestCount = 0;
let httpBase: string;
const serveFeed: RequestListener = (request, response) => {
	if (request.url?.endsWith(".tar.gz")) beforeArchiveResponse?.();
	const data = feed.get(request.url ?? "");
	response.writeHead(data ? 200 : 404);
	response.end(data ?? "not found");
};
let server: ReturnType<typeof createHttpsServer>;
let insecureServer: ReturnType<typeof createHttpServer>;
let root: string;
let home: string;
let base: string;
let certificate: string;

function publish(
	version: string,
	options: {
		broken?: boolean;
		missing?: boolean;
		link?: boolean;
		installer?: string;
		libstdcxx?: boolean;
		slow?: number;
	} = {},
) {
	const source = mkdtempSync(join(root, "archive-"));
	for (const asset of assets) {
		if (options.missing && asset === assets[2]) continue;
		mkdirSync(dirname(join(source, asset)), { recursive: true });
		writeFileSync(join(source, asset), "fixture\n");
	}
	writeFileSync(join(source, "package.json"), JSON.stringify({ version }));
	writeFileSync(join(source, "install.sh"), options.installer ?? readFileSync(installer));
	const startup = options.slow ? `sleep ${options.slow}\n` : "";
	// A musl host without libstdc++ fails in the loader, exactly as reproduced on Alpine.
	const missingLibstdcxx = `#!/bin/sh
printf 'Error loading shared library libstdc++.so.6: No such file or directory (needed by %s)\\n' "$0" >&2
printf 'Error relocating %s: _ZSt17__throw_bad_allocv: symbol not found\\n' "$0" >&2
printf 'Error relocating %s: __cxa_pure_virtual: symbol not found\\n' "$0" >&2
exit 1
`;
	writeFileSync(
		join(source, "prime-agent"),
		options.libstdcxx
			? missingLibstdcxx
			: options.broken
				? "#!/bin/sh\nexit 1\n"
				: `#!/bin/sh\n${startup}printf '%s\\n' '${version}'\n`,

		{ mode: 0o755 },
	);
	if (options.link) symlinkSync("/tmp", join(source, "outside"));
	const filename = `prime-agent-${version}-${platform}.tar.gz`;
	const archive = join(root, filename);
	execFileSync("tar", ["-czf", archive, "-C", source, "."]);
	const bytes = readFileSync(archive);
	const digest = createHash("sha256").update(bytes).digest("hex");
	feed.set(`/releases/v${version}/${filename}`, bytes);
	feed.set(`/releases/v${version}/SHA256SUMS`, Buffer.from(`${digest}  ${filename}\n`));

	return filename;
}

function publishNodePackage(version: string) {
	const filename = `prime-agent-${version}.tgz`;
	const bytes = Buffer.from(`node package ${version}\n`);
	const digest = createHash("sha256").update(bytes).digest("hex");
	feed.set(`/releases/v${version}/${filename}`, bytes);
	feed.set(`/releases/v${version}/SHA256SUMS`, Buffer.from(`${digest}  ${filename}\n`));
}

async function install(version: string, extra: NodeJS.ProcessEnv = {}, entrypoint = installer) {
	return run("sh", [entrypoint, version], extra);
}

async function run(executable: string, args: string[], extra: NodeJS.ProcessEnv = {}) {
	const child = spawn(executable, args, {
		cwd: home,
		env: {
			...process.env,
			HOME: home,
			TMPDIR: root,
			PATH: "/usr/bin:/bin",
			XDG_DATA_HOME: join(home, "data"),
			SHELL: "/bin/sh",
			PRIME_AGENT_INSTALL_METHOD: "binary",
			PRIME_AGENT_INSTALLER_NONINTERACTIVE: "1",
			PRIME_AGENT_INSTALLER_PLAIN: "1",
			PRIME_AGENT_BOOTSTRAP_KERNEL_ON_INSTALL: "0",
			PRIME_AGENT_DOWNLOAD_BASE_URL: base,
			PRIME_AGENT_CODING_AGENT_DIR: join(home, "agent"),
			DO_NOT_TRACK: "1",
			CURL_CA_BUNDLE: certificate,
			NODE_EXTRA_CA_CERTS: certificate,
			...extra,
		},
		stdio: ["ignore", "pipe", "pipe"],
	});
	let output = "";
	child.stdout.on("data", (chunk) => {
		output += chunk.toString();
	});
	child.stderr.on("data", (chunk) => {
		output += chunk.toString();
	});
	return await new Promise<{ code: number | null; output: string }>((done, reject) => {
		child.once("error", reject);
		child.once("close", (code) => done({ code, output }));
	});
}

function command() {
	return join(home, "data/prime-agent/bin/prime-agent");
}

function installationRoot() {
	return join(home, "data/prime-agent");
}

function releaseDirectories() {
	return readdirSync(join(installationRoot(), "releases"), { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => join(installationRoot(), "releases", entry.name));
}

// Stands in for the npm route so a test can prove whether the installer took it.
function nodeFallbackHarness() {
	const harness = join(home, "fallback-installer.sh");
	writeFileSync(
		harness,
		readFileSync(installer, "utf8").replace(
			/\nmain "\$@"\s*$/,
			() => `
prime_agent_install_node() {
 mkdir -p "$HOME/.local/bin" "$HOME/.local/lib/node_modules/prime-agent/dist/bundle"
 printf '%s\\n' "$1" > "$HOME/.local/lib/node_modules/prime-agent/dist/bundle/cli.js"
 if [ ! -L "$HOME/.local/bin/prime-agent" ]; then
  ln -s ../lib/node_modules/prime-agent/dist/bundle/cli.js "$HOME/.local/bin/prime-agent"
 fi
 printf 'node-route:%s\\n' "$1"
}
main "$@"
`,
		),
	);
	return harness;
}

function createLsofShim() {
	const shim = mkdtempSync(join(root, "lsof-"));
	writeFileSync(
		join(shim, "lsof"),
		'#!/bin/sh\nfor candidate in "$@"; do executable="$candidate"; done\nif [ -n "$LIVE_EXECUTABLE" ] && [ "$executable" = "$LIVE_EXECUTABLE" ]; then printf "p123\\n"; exit 0; fi\nif [ -n "$UNCERTAIN_EXECUTABLE" ] && [ "$executable" = "$UNCERTAIN_EXECUTABLE" ]; then printf "cannot inspect\\n" >&2; exit 2; fi\nexit 1\n',
		{ mode: 0o755 },
	);
	return shim;
}

function piArchive(
	version: string,
	damage?: "package version" | "embedded identity" | "release identity" | "old installer",
) {
	const script = readFileSync(installer, "utf8");
	const release = taggedRelease(
		version,
		damage === "old installer"
			? script.replace("# prime-agent-native-local-archive-v2", "# prime-agent-native-local-archive-v1")
			: script,
	);
	const { publicVersion, previewSequence, channel, packageVersion, sourceSha, catalogSha } = release.manifest;
	const identity = { publicVersion, previewSequence, channel, packageVersion, sourceSha, catalogSha, platform };
	const source = mkdtempSync(join(root, "public-pi-payload-"));
	const members = assets.filter((asset) => asset !== "install.sh");
	for (const asset of members) {
		if (asset === "package.json") continue;
		mkdirSync(dirname(join(source, asset)), { recursive: true });
		writeFileSync(join(source, asset), "fixture\n");
	}
	writeFileSync(
		join(source, "package.json"),
		JSON.stringify({
			version: damage === "package version" ? "9.9.9" : packageVersion,
			piRelease: damage === "embedded identity" ? { ...identity, sourceSha: "e".repeat(40) } : identity,
		}),
	);
	writeFileSync(
		join(source, "pi-release.json"),
		JSON.stringify(damage === "release identity" ? { ...identity, platform: "invalid-platform" } : identity),
	);
	const executable = `#!/bin/sh
case "$1" in
  --version) printf '%s\\n' '${version}' ;;
  --help) printf 'fixture help\\n' ;;
  *) exit 1 ;;
esac
`;
	writeFileSync(join(source, "prime-agent"), executable, { mode: 0o755 });
	const artifact = release.manifest.binaries.find((entry) => entry.platform === platform)!;
	const archive = join(home, artifact.file);
	execFileSync("tar", ["-czf", archive, "-C", source, "prime-agent", ...members, "pi-release.json"], {
		env: { ...process.env, COPYFILE_DISABLE: "1" },
	});
	artifact.sha256 = createHash("sha256").update(readFileSync(archive)).digest("hex");
	artifact.executableSha256 = createHash("sha256").update(executable).digest("hex");
	return { release, artifact, archive };
}

function mockPublicReleaseFeed(...releases: ReturnType<typeof taggedRelease>[]) {
	const { requests, fetcher } = fakeFeed(...releases);
	vi.stubGlobal("fetch", async (input: Parameters<typeof fetch>[0]) => {
		const url = String(input);
		for (const { listing, manifest } of releases) {
			if (url === `https://api.github.com/repos/SailorJoe6/prime-agent-pi/releases/tags/${manifest.tag}`) {
				requests.push(url);
				return Response.json(listing);
			}
		}
		return fetcher(input);
	});
	return requests;
}

// Shell downloads never reach the network. Only a named canonical release gets fixture bytes.
function mockInstallerDownloads(download?: ReturnType<typeof piArchive>) {
	const shim = mkdtempSync(join(root, "public-pi-curl-"));
	const log = join(shim, "curl.requests");
	writeFileSync(log, "");
	if (download) {
		writeFileSync(join(shim, "SHA256SUMS"), `${download.artifact.sha256}  ${download.artifact.file}\n`);
		writeFileSync(join(shim, download.artifact.file), readFileSync(download.archive));
	}
	writeFileSync(
		join(shim, "curl"),
		`#!/bin/sh
while [ "$#" -gt 0 ]; do
 case "$1" in
  https://*) url="$1" ;;
  -o) shift; output="$1" ;;
 esac
 shift
done
printf '%s\\n' "$url" >> "$0.requests"
${
	download
		? `case "$url" in
 '${download.release.base}/SHA256SUMS'|'${download.release.base}/${download.artifact.file}')
  exec cp "\${0%/*}/\${url##*/}" "$output" ;;
esac`
		: ""
}
exit 1
`,
		{ mode: 0o755 },
	);
	return { shim, requests: () => readFileSync(log, "utf8").trim().split("\n").filter(Boolean) };
}

async function publicUpdate(args: string[], shim: string, offline = false, interactiveChild = false) {
	const savedPath = process.execPath;
	const savedExitCode = process.exitCode;
	const errors = vi.spyOn(console, "error").mockImplementation(() => {});
	const messages = vi.spyOn(console, "log").mockImplementation(() => {});
	const env = {
		HOME: home,
		TMPDIR: root,
		PATH: `${shim}:/usr/bin:/bin`,
		XDG_DATA_HOME: join(home, "data"),
		PRIME_AGENT_CODING_AGENT_DIR: join(home, "agent"),
		PRIME_AGENT_INTERNAL_DAEMON_SUPERVISOR_SOCKET: daemonSocket(),
		PRIME_AGENT_INSTALL_DIR: installationRoot(),
		PRIME_AGENT_INSTALL_LINK: "0",
		PRIME_AGENT_INTERACTIVE_SELF_UPDATE: interactiveChild ? "1" : "",
		PI_OFFLINE: offline ? "1" : "",
		DO_NOT_TRACK: "1",
	};
	const savedEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
	try {
		Object.assign(process.env, env);
		process.execPath = realpathSync(command());
		process.exitCode = undefined;
		const result = await handlePublicCommand(["update", ...args]);
		expect(result.handled).toBe(true);
		return { code: process.exitCode ?? 0, output: [...errors.mock.calls, ...messages.mock.calls].flat().join("\n") };
	} finally {
		process.execPath = savedPath;
		process.exitCode = savedExitCode;
		for (const [key, value] of Object.entries(savedEnv)) {
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}
		errors.mockRestore();
		messages.mockRestore();
	}
}

function daemonSocket() {
	return join(root, `prime-agent-${process.getuid?.() ?? "user"}`, "daemon.sock");
}

async function daemonExecutable() {
	const client = new DaemonClient(daemonSocket());
	try {
		await client.connect();
		return (await client.waitForHello()).runtime?.executablePath;
	} finally {
		client.close();
	}
}

describe.skipIf(process.platform === "win32")("managed compiled installer", () => {
	beforeAll(async () => {
		root = realpathSync(mkdtempSync(join(process.platform === "darwin" ? "/tmp" : tmpdir(), "native-installer-")));
		const key = join(root, "localhost.key");
		certificate = join(root, "localhost.crt");
		execFileSync(
			"openssl",
			[
				"req",
				"-x509",
				"-newkey",
				"rsa:2048",
				"-nodes",
				"-keyout",
				key,
				"-out",
				certificate,
				"-days",
				"1",
				"-subj",
				"/CN=127.0.0.1",
				"-addext",
				"subjectAltName=IP:127.0.0.1",
			],
			{ stdio: "ignore" },
		);
		insecureServer = createHttpServer((request, response) => {
			insecureRequestCount += 1;
			serveFeed(request, response);
		});
		await new Promise<void>((done) => insecureServer.listen(0, "127.0.0.1", done));
		const insecureAddress = insecureServer.address();
		if (!insecureAddress || typeof insecureAddress === "string") throw new Error("missing insecure server address");
		httpBase = `http://127.0.0.1:${insecureAddress.port}`;
		server = createHttpsServer({ cert: readFileSync(certificate), key: readFileSync(key) }, (request, response) => {
			if (redirectToHttp) {
				response.writeHead(302, { location: `${httpBase}${request.url ?? ""}` });
				response.end();
				return;
			}
			serveFeed(request, response);
		});
		await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
		const address = server.address();
		if (!address || typeof address === "string") throw new Error("missing server address");
		base = `https://127.0.0.1:${address.port}`;
	});
	beforeEach(() => {
		home = mkdtempSync(join(root, "home with spaces-"));
		feed.clear();
		beforeArchiveResponse = undefined;
		redirectToHttp = false;
		insecureRequestCount = 0;
		vi.stubGlobal("fetch", fakeFeed().fetcher);
		vi.stubEnv("PI_OFFLINE", "");
		vi.stubEnv("PI_SKIP_VERSION_CHECK", "");
		vi.stubEnv("PRIME_AGENT_DOWNLOAD_BASE_URL", "");
	});
	afterEach(async () => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
		if (!existsSync(daemonSocket())) return;
		const client = new DaemonClient(daemonSocket());
		try {
			await client.connect();
			const hello = await client.waitForHello();
			await client.request({ type: "shutdown", force: true });
			if (hello.supervisorPid)
				await expect
					.poll(
						() => {
							try {
								process.kill(hello.supervisorPid!, 0);
								return false;
							} catch {
								return true;
							}
						},
						{ timeout: 10000 },
					)
					.toBe(true);
		} finally {
			client.close();
		}
	});
	afterAll(async () => {
		await new Promise<void>((done) => server.close(() => done()));
		await new Promise<void>((done) => insecureServer.close(() => done()));
		rmSync(root, { recursive: true, force: true });
	});

	it.each(["binary", "node"])("rejects an HTTP download base in %s mode", async (method) => {
		const result = await install("1.0.0", {
			PRIME_AGENT_DOWNLOAD_BASE_URL: httpBase,
			PRIME_AGENT_INSTALL_METHOD: method,
		});
		expect(result.code).not.toBe(0);
		expect(result.output).toContain("downloads require an HTTPS base URL");
		expect(insecureRequestCount).toBe(0);
	});

	it("does not let the test opt-in enable HTTP for a non-loopback origin", async () => {
		const result = await install("1.0.0", {
			PRIME_AGENT_ALLOW_INSECURE_HTTP_FOR_TESTS: "1",
			PRIME_AGENT_DOWNLOAD_BASE_URL: "http://example.invalid",
		});
		expect(result.code).not.toBe(0);
		expect(result.output).toContain("downloads require an HTTPS base URL");
	});

	it("rejects an HTTPS-to-HTTP redirect before downloading a native release", async () => {
		publish("1.0.0");
		redirectToHttp = true;
		const result = await install("1.0.0");
		expect(result.code).not.toBe(0);
		expect(insecureRequestCount).toBe(0);
		expect(existsSync(command())).toBe(false);
	});

	it("downloads the Node package and checksum inventory over HTTPS", async () => {
		publishNodePackage("1.0.0");
		const harness = join(home, "node-download.sh");
		writeFileSync(
			harness,
			readFileSync(installer, "utf8").replace(
				/\nmain "\$@"\s*$/,
				() => `
prime_agent_validate_download_base_url
download_prime_agent_package "$1" "$prime_agent_base_url/releases/v$1/$prime_agent_package-$1.tgz" "$HOME/$prime_agent_package-$1.tgz"
`,
			),
		);
		const result = await install("1.0.0", {}, harness);
		expect(result.code, result.output).toBe(0);
		expect(readFileSync(join(home, "prime-agent-1.0.0.tgz"), "utf8")).toBe("node package 1.0.0\n");
	});

	it("rejects an HTTPS-to-HTTP redirect for the Node package route", async () => {
		publishNodePackage("1.0.0");
		redirectToHttp = true;
		const harness = join(home, "node-download.sh");
		writeFileSync(
			harness,
			readFileSync(installer, "utf8").replace(
				/\nmain "\$@"\s*$/,
				() => `
prime_agent_validate_download_base_url
download_prime_agent_package "$1" "$prime_agent_base_url/releases/v$1/$prime_agent_package-$1.tgz" "$HOME/$prime_agent_package-$1.tgz"
`,
			),
		);
		const result = await install("1.0.0", {}, harness);
		expect(result.code).not.toBe(0);
		expect(insecureRequestCount).toBe(0);
		expect(existsSync(join(home, "prime-agent-1.0.0.tgz"))).toBe(false);
	});

	it("defaults to a verified executable without Node, preserves user data, and retains the previous release", async () => {
		publish("1.0.0");
		publish("1.0.1");
		mkdirSync(join(home, ".prime/agent"), { recursive: true });
		writeFileSync(join(home, ".prime/agent/auth.json"), "keep credentials");
		const first = await install("1.0.0", { PRIME_AGENT_INSTALL_METHOD: "auto" });
		expect(first.code, first.output).toBe(0);
		expect(execFileSync(join(home, ".local/bin/prime-agent"), ["--version"], { encoding: "utf8" })).toBe("1.0.0\n");
		const previous = readlinkSync(command());
		const second = await install("1.0.1");
		expect(second.code, second.output).toBe(0);
		expect(readlinkSync(join(dirname(command()), "previous"))).toBe(previous);
		expect(readFileSync(join(home, ".prime/agent/auth.json"), "utf8")).toBe("keep credentials");
		expect(existsSync(join(home, "data/prime-agent/.install-lock"))).toBe(false);
	});

	it.each(["checksum", "missing", "broken", "link", "duplicate"])(
		"leaves the current command working after %s validation fails",
		async (failure) => {
			publish("1.0.0");
			const first = await install("1.0.0");
			expect(first.code, first.output).toBe(0);
			const target = readlinkSync(command());
			const filename = publish("1.0.1", {
				missing: failure === "missing",
				broken: failure === "broken",
				link: failure === "link",
			});
			if (failure === "checksum") feed.set(`/releases/v1.0.1/${filename}`, Buffer.from("corrupt"));
			if (failure === "duplicate")
				feed.set(
					"/releases/v1.0.1/SHA256SUMS",
					Buffer.concat([feed.get("/releases/v1.0.1/SHA256SUMS")!, feed.get("/releases/v1.0.1/SHA256SUMS")!]),
				);
			const result = await install("1.0.1");
			expect(result.code, result.output).not.toBe(0);
			expect(readlinkSync(command())).toBe(target);
			expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe("1.0.0\n");
			expect(existsSync(join(home, "data/prime-agent/.install-lock"))).toBe(false);
		},
	);

	it("plans verified updates and restores the previous release offline", async () => {
		publish("1.0.0");
		expect((await install("1.0.0")).code).toBe(0);
		const executable = realpathSync(command());
		const plan = (force = false, rollback = false) => getNativeUpdatePlan({ force, rollback, executable });
		vi.stubGlobal("fetch", fakeFeed(taggedRelease("1.0.0")).fetcher);
		expect((await plan()).command).toBeUndefined();
		expect((await plan(true)).command?.prepare).toBeDefined();
		await expect(plan(false, true)).rejects.toThrow("No valid previous");
		publish("1.0.1");
		const next = taggedRelease("1.0.1");
		vi.stubGlobal("fetch", fakeFeed(next).fetcher);
		const update = await plan();
		expect(update.targetVersion).toBe("1.0.1");
		const prepared = await update.command?.prepare?.();
		try {
			expect(prepared?.args).toContain(`PRIME_AGENT_EXPECTED_CURRENT=${readlinkSync(command())}`);
			expect(prepared?.args).toContain(`PRIME_AGENT_EXPECTED_SHA256=${next.manifest.binaries[0].sha256}`);
		} finally {
			prepared?.cleanup?.();
		}
		const result = await install("1.0.1");
		expect(result.code, result.output).toBe(0);
		const current = readlinkSync(command());
		feed.clear();
		vi.stubEnv("PI_OFFLINE", "1");
		const rollback = await plan(false, true);
		expect(rollback.targetVersion).toBe("1.0.0");
		expect(rollback.command?.args.at(-1)).toBe("--rollback");
		const restored = await install("--rollback");
		expect(restored.code, restored.output).toBe(0);
		expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe("1.0.0\n");
		expect(readlinkSync(join(dirname(command()), "previous"))).toBe(current);
	});

	it.each([
		{ damage: "missing asset", file: "theme/prime.json" },
		{ damage: "missing installer", file: "install.sh" },
		{ damage: "missing executable", file: "prime-agent" },
		{ damage: "missing metadata", file: "package.json" },
		{ damage: "broken executable", file: "prime-agent" },
	])("repairs a $damage while preserving the healthy previous release", async ({ damage, file }) => {
		for (const rollback of [true, false]) {
			publish("1.0.0");
			expect((await install("1.0.0")).code).toBe(0);
			const retained = realpathSync(command());
			publish("1.0.1");
			expect((await install("1.0.1")).code).toBe(0);
			const current = realpathSync(command());
			const previous = readlinkSync(join(dirname(command()), "previous"));
			if (damage === "broken executable") writeFileSync(current, "#!/bin/sh\nexit 1\n");
			else rmSync(join(dirname(current), file));
			let result: Awaited<ReturnType<typeof run>>;
			if (rollback) {
				feed.clear();
				const plan = await getNativeUpdatePlan({ force: false, rollback: true, executable: retained });
				expect(plan.command?.args).toContain(`PRIME_AGENT_EXPECTED_CURRENT=${readlinkSync(command())}`);
				result = await run(plan.command!.command, plan.command!.args);
			} else {
				result = await install("1.0.1", { PRIME_AGENT_EXPECTED_CURRENT: readlinkSync(command()) });
			}
			expect(result.code, result.output).toBe(0);
			expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe(rollback ? "1.0.0\n" : "1.0.1\n");
			expect(readlinkSync(join(dirname(command()), "previous"))).toBe(previous);
			expect(existsSync(join(installationRoot(), ".activation-state"))).toBe(false);
			rmSync(installationRoot(), { recursive: true });
		}
	});

	it.each(["no rollback handler", "no damaged-release recovery"])(
		"uses published-installer repair when the retained installer has %s",
		async (capability) => {
			let oldInstaller = readFileSync(installer, "utf8").replace("# prime-agent-native-recovery-v1\n", "");
			if (capability === "no rollback handler")
				oldInstaller = oldInstaller.replace(/\tif \[ "\$\{1:-\}" = --rollback \]; then[\s\S]*?\tfi\n/, "");
			publish("1.0.0", { installer: oldInstaller });
			expect((await install("1.0.0")).code).toBe(0);
			const retained = realpathSync(command());
			publish("1.0.1");
			expect((await install("1.0.1")).code).toBe(0);
			const current = readlinkSync(command());
			const previous = readlinkSync(join(dirname(command()), "previous"));
			rmSync(join(dirname(realpathSync(command())), "install.sh"));
			await expect(getNativeUpdatePlan({ force: true, rollback: true, executable: retained })).rejects.toThrow(
				"https://github.com/SailorJoe6/prime-agent-pi/releases",
			);
			vi.stubGlobal("fetch", fakeFeed(taggedRelease("1.0.1")).fetcher);
			const plan = await getNativeUpdatePlan({ force: true, rollback: false, executable: retained });
			expect(plan.command?.prepare).toBeDefined();
			expect(readlinkSync(command())).toBe(current);
			expect(readlinkSync(join(dirname(command()), "previous"))).toBe(previous);
			const repaired = await install("1.0.1");
			expect(repaired.code, repaired.output).toBe(0);
			expect(readlinkSync(command())).not.toBe(current);
			expect(readlinkSync(join(dirname(command()), "previous"))).toBe(previous);
		},
	);

	it("requires the published installer when neither retained release can supply repair assets", async () => {
		publish("1.0.0");
		expect((await install("1.0.0")).code).toBe(0);
		const executable = realpathSync(command());
		rmSync(join(dirname(executable), "theme/prime.json"));
		for (const rollback of [true, false]) {
			await expect(getNativeUpdatePlan({ force: true, rollback, executable })).rejects.toThrow(
				"https://github.com/SailorJoe6/prime-agent-pi/releases",
			);
		}
	});

	it("does not treat an unmanaged current link as a damaged release to repair", async () => {
		publish("1.0.0");
		expect((await install("1.0.0")).code).toBe(0);
		const executable = realpathSync(command());
		rmSync(command());
		symlinkSync(executable, command());
		await expect(getNativeUpdatePlan({ force: true, rollback: false, executable })).rejects.toThrow("not owned");
		expect(readlinkSync(command())).toBe(executable);
	});

	it.each(["HUP", "TERM", "KILL"])("keeps releases recoverable when %s interrupts rollback", async (signal) => {
		publish("1.0.0");
		expect((await install("1.0.0")).code).toBe(0);
		const restored = readlinkSync(command());
		publish("1.0.1");
		expect((await install("1.0.1")).code).toBe(0);
		const replaced = readlinkSync(command());
		const previous = join(dirname(command()), "previous");
		const shim = mkdtempSync(join(root, "interrupt-rollback-"));
		writeFileSync(
			join(shim, "mv"),
			'#!/bin/sh\n/bin/mv "$@" || exit $?\nfor destination in "$@"; do :; done\ncase "$destination" in "$INTERRUPT_BIN/prime-agent"|"$INTERRUPT_BIN/previous") if [ ! -f "$0.sent" ]; then touch "$0.sent"; kill -"$INTERRUPT_SIGNAL" "$PPID"; fi ;; esac\n',
			{ mode: 0o755 },
		);
		const result = await install("--rollback", {
			PATH: `${shim}:/usr/bin:/bin`,
			INTERRUPT_BIN: realpathSync(dirname(command())),
			INTERRUPT_SIGNAL: signal,
		});
		expect(result.code, result.output).not.toBe(0);
		expect(readlinkSync(command())).toBe(restored);
		expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe("1.0.0\n");
		if (signal === "KILL") {
			expect(readlinkSync(previous)).toBe(restored);
			expect(existsSync(resolve(dirname(command()), replaced))).toBe(true);
			expect((await install("--rollback")).code).not.toBe(0);
			rmSync(join(home, "data/prime-agent/.install-lock"), { recursive: true });
		} else {
			expect(readlinkSync(previous)).toBe(replaced);
			expect(existsSync(join(home, "data/prime-agent/.install-lock"))).toBe(false);
		}
		feed.clear();
		const plan = await getNativeUpdatePlan({ force: false, rollback: true, executable: realpathSync(command()) });
		expect(plan.targetVersion).toBe("1.0.1");
		const recovery = await run(plan.command!.command, plan.command!.args);
		expect(recovery.code, recovery.output).toBe(0);
		expect(readlinkSync(command())).toBe(replaced);
	});

	it.each(["valid", "wrong digest", "multi-line digest", "wrong version", "stale current"])(
		"PAPI-52 handles a local Pi archive with %s without downloading payload bytes",
		async (scenario) => {
			for (const version of ["1.0.0", "1.0.1"]) {
				publish(version);
				const installed = await install(version);
				expect(installed.code, installed.output).toBe(0);
			}
			const current = readlinkSync(command());
			const previousPath = join(dirname(command()), "previous");
			const previous = readlinkSync(previousPath);
			const source = mkdtempSync(join(root, "local-pi-"));
			const archive = join(root, "local candidate.tar.gz");
			execFileSync("tar", ["-xzf", join(root, publish("1.0.2")), "-C", source]);
			rmSync(join(source, "install.sh"));
			writeFileSync(join(source, "pi-release.json"), JSON.stringify({ packageVersion: "1.0.2", platform }));
			const probe = join(source, "candidate-was-probed");
			const version = scenario === "wrong version" ? "1.0.3" : "1.0.2";
			writeFileSync(join(source, "prime-agent"), `#!/bin/sh\ntouch "$CANDIDATE_PROBE"\necho '${version}'\n`, {
				mode: 0o755,
			});
			execFileSync("tar", ["-czf", archive, "-C", source, "."]);
			const digest = createHash("sha256").update(readFileSync(archive)).digest("hex");
			const shim = mkdtempSync(join(root, "no-download-"));
			const download = join(shim, "download-attempted");
			writeFileSync(join(shim, "curl"), '#!/bin/sh\ntouch "$DOWNLOAD_ATTEMPT"\nexit 1\n', { mode: 0o755 });
			const result = await run("sh", [installer, "--local-archive", archive, "1.0.2"], {
				PATH: `${shim}:/usr/bin:/bin`,
				DOWNLOAD_ATTEMPT: download,
				CANDIDATE_PROBE: probe,
				PRIME_AGENT_PI_TAG: "pi-v1.0.2",
				PRIME_AGENT_EXPECTED_CURRENT: scenario === "stale current" ? previous : current,
				PRIME_AGENT_EXPECTED_PLATFORM: platform,
				PRIME_AGENT_EXPECTED_SHA256:
					scenario === "wrong digest" ? "0".repeat(64) : scenario === "multi-line digest" ? `${digest}\n` : digest,
			});
			expect(existsSync(download)).toBe(false);
			if (scenario !== "valid") {
				if (scenario === "multi-line digest")
					expect(result.output).toContain("needs an exact tag, manifest digest");
				expect(result.code, result.output).not.toBe(0);
				expect(existsSync(probe)).toBe(scenario === "wrong version");
				expect(readlinkSync(command())).toBe(current);
				expect(readlinkSync(previousPath)).toBe(previous);
				return;
			}
			expect(result.code, result.output).toBe(0);
			expect(existsSync(probe)).toBe(true);
			const release = dirname(realpathSync(command()));
			expect(basename(release)).toBe(`1.0.2-${platform}-${digest}`);
			expect(readFileSync(join(release, ".install-source"), "utf8").trim()).toBe(
				"https://github.com/SailorJoe6/prime-agent-pi",
			);
			expect(readlinkSync(previousPath)).toBe(current);
			const rollback = await run("sh", [join(release, "install.sh"), "--rollback"]);
			expect(rollback.code, rollback.output).toBe(0);
			expect(readlinkSync(command())).toBe(current);
		},
	);

	async function installPublicArchiveBaseline() {
		for (const version of ["1.0.0", "1.0.1"]) {
			publish(version);
			const result = await install(version);
			expect(result.code, result.output).toBe(0);
		}
	}

	it.each([false, true])("PAPI-52 keeps PAPI-51 check metadata-only (interactive child: %s)", async (child) => {
		await installPublicArchiveBaseline();
		const settings = join(home, "agent/settings.json");
		mkdirSync(dirname(settings), { recursive: true });
		const saved = '{"updateChannel":"stable"}\n';
		writeFileSync(settings, saved);
		const prior = readlinkSync(command());
		const previous = join(dirname(command()), "previous");
		const priorPrevious = readlinkSync(previous);
		const stable = taggedRelease("1.0.3");
		const preview = taggedRelease("1.0.4-preview.1");
		const fetches = mockPublicReleaseFeed(preview, stable);
		const downloads = mockInstallerDownloads();

		const result = await publicUpdate(["--check", "--preview"], downloads.shim, false, child);
		expect(result.code, result.output).toBe(0);
		expect(result.output).toMatch(/channel: preview; latest: 1\.0\.4-preview\.1/);
		expect(fetches).toContain(`${preview.base}/pi-release-manifest.json`);
		expect(
			fetches.every((url) => url.includes("/api.github.com/") || url.endsWith("/pi-release-manifest.json")),
		).toBe(true);
		expect(downloads.requests()).toEqual([]);
		expect(readlinkSync(command())).toBe(prior);
		expect(readlinkSync(previous)).toBe(priorPrevious);
		expect(readFileSync(settings, "utf8")).toBe(saved);
	});

	it.each(
		[
			[DAEMON_UPDATE_RESTART_COORDINATOR_FLAG],
			["--archive", "/missing/prime-agent.tar.gz"],
			["--source", piReleases],
			["--archive", "/missing/prime-agent.tar.gz", "--source", piReleases],
		].flatMap((flags) => [{ args: ["--check", ...flags] }, { args: [...flags, "--check"] }]),
	)("PAPI-52 rejects mixed check arguments $args without changing the managed install", async ({ args }) => {
		await installPublicArchiveBaseline();
		const prior = readlinkSync(command());
		const previous = join(dirname(command()), "previous");
		const priorPrevious = readlinkSync(previous);
		const releases = readdirSync(join(installationRoot(), "releases"));
		const fetches = mockPublicReleaseFeed(taggedRelease("1.0.3"));
		const downloads = mockInstallerDownloads();

		const result = await publicUpdate(args, downloads.shim);
		expect(result.code, result.output).toBe(1);
		expect(result.output).toMatch(/update --check/);
		expect(fetches).toEqual([]);
		expect(downloads.requests()).toEqual([]);
		expect(readlinkSync(command())).toBe(prior);
		expect(readlinkSync(previous)).toBe(priorPrevious);
		expect(readdirSync(join(installationRoot(), "releases"))).toEqual(releases);
	});

	it.each(["1.0.2.2", "1.0.2.2-preview.3"])(
		"PAPI-67 installs encoded Pi package %s, rolls back offline, and still follows stable",
		async (version) => {
			await installPublicArchiveBaseline();
			const prior = readlinkSync(command());
			const previousPath = join(dirname(command()), "previous");
			const publicPath = join(home, ".local/bin/prime-agent");
			const publicLink = readlinkSync(publicPath);
			const settings = join(home, "agent/settings.json");
			mkdirSync(dirname(settings), { recursive: true });
			writeFileSync(settings, '{"updateChannel":"stable"}\n');
			const local = piArchive(version);
			const stable = piArchive("1.0.3");
			const newestPreview = taggedRelease("1.0.4-preview.1");
			const fetches = mockPublicReleaseFeed(newestPreview, stable.release, local.release);
			const downloads = mockInstallerDownloads(stable);

			const result = await publicUpdate(["--archive", local.archive, "--source", piReleases], downloads.shim);
			expect(result.code, result.output).toBe(0);
			const localTarget = readlinkSync(command());
			expect(basename(dirname(realpathSync(command())))).toBe(`${version}-${platform}-${local.artifact.sha256}`);
			expect(JSON.parse(readFileSync(join(dirname(realpathSync(command())), "package.json"), "utf8")).version).toBe(
				local.release.manifest.packageVersion,
			);
			expect(execFileSync(publicPath, ["--version"], { encoding: "utf8" })).toBe(`${version}\n`);
			expect(readlinkSync(previousPath)).toBe(prior);
			expect(readlinkSync(publicPath)).toBe(publicLink);
			expect(readFileSync(join(dirname(realpathSync(command())), ".install-source"), "utf8").trim()).toBe(
				piReleases.slice(0, -"/releases".length),
			);
			expect(fetches).toContain(`${local.release.base}/pi-release-manifest.json`);
			expect(fetches).toContain(`${local.release.base}/install-pi.sh`);
			expect(fetches.filter((url) => url.endsWith(".tar.gz") || url.endsWith("/SHA256SUMS"))).toEqual([]);
			expect(downloads.requests()).toEqual([]);
			expect(JSON.parse(readFileSync(settings, "utf8"))).toEqual({ updateChannel: "stable" });

			fetches.length = 0;
			const rollback = await publicUpdate(["--rollback"], downloads.shim, true);
			expect(rollback.code, rollback.output).toBe(0);
			expect(readlinkSync(command())).toBe(prior);
			expect(readlinkSync(previousPath)).toBe(localTarget);
			const restoreArchive = await publicUpdate(["--rollback"], downloads.shim, true);
			expect(restoreArchive.code, restoreArchive.output).toBe(0);
			expect(readlinkSync(command())).toBe(localTarget);
			expect(fetches).toEqual([]);
			expect(downloads.requests()).toEqual([]);

			const update = await publicUpdate([], downloads.shim);
			expect(update.code, update.output).toBe(0);
			expect(execFileSync(publicPath, ["--version"], { encoding: "utf8" })).toBe("1.0.3\n");
			expect(readlinkSync(previousPath)).toBe(localTarget);
			expect(fetches).toContain(`${stable.release.base}/install-pi.sh`);
			expect(downloads.requests()).toEqual([
				`${stable.release.base}/SHA256SUMS`,
				`${stable.release.base}/${stable.artifact.file}`,
			]);
		},
	);

	it.each([
		"package version",
		"embedded identity",
		"release identity",
		"old installer",
		"invalid manifest",
		"platform mismatch",
	] as const)("PAPI-52 refuses a local archive on %s failure without changing the managed release", async (damage) => {
		await installPublicArchiveBaseline();
		const previousPath = join(dirname(command()), "previous");
		const publicPath = join(home, ".local/bin/prime-agent");
		const links = [command(), previousPath, publicPath];
		const original = links.map((path) => readlinkSync(path));
		const retained = releaseDirectories().sort();
		const local = piArchive(
			"1.0.2.1-preview.2",
			damage === "invalid manifest" || damage === "platform mismatch" ? undefined : damage,
		);
		if (damage === "invalid manifest") local.artifact.sha256 = "not-a-sha256";
		const fetches = mockPublicReleaseFeed(local.release);
		const downloads = mockInstallerDownloads();
		if (damage === "platform mismatch") {
			const architecture = platform === "darwin-arm64" ? "x86_64" : "arm64";
			writeFileSync(
				join(downloads.shim, "uname"),
				`#!/bin/sh
case "$1" in
 -s) echo Darwin ;;
 -m) echo ${architecture} ;;
 *) exec /usr/bin/uname "$@" ;;
esac
`,
				{ mode: 0o755 },
			);
			writeFileSync(join(downloads.shim, "sw_vers"), "#!/bin/sh\necho 13.0\n", { mode: 0o755 });
		}

		const result = await publicUpdate(["--archive", local.archive, "--source", piReleases], downloads.shim);
		expect(result.code, result.output).not.toBe(0);
		if (damage === "invalid manifest") {
			expect(result.output).toMatch(/could not verify Pi release/i);
			expect(fetches).not.toContain(`${local.release.base}/install-pi.sh`);
		} else if (damage === "platform mismatch") {
			expect(fetches).toContain(`${local.release.base}/install-pi.sh`);
		} else {
			expect(result.output).toMatch(
				damage === "old installer" ? /does not support platform-checked local archives/i : /metadata/i,
			);
		}
		expect(fetches).toContain(`${local.release.base}/pi-release-manifest.json`);
		expect(fetches.filter((url) => url.endsWith(".tar.gz") || url.endsWith("/SHA256SUMS"))).toEqual([]);
		expect(downloads.requests()).toEqual([]);
		expect(links.map((path) => readlinkSync(path))).toEqual(original);
		expect(releaseDirectories().sort()).toEqual(retained);
		expect(execFileSync(publicPath, ["--version"], { encoding: "utf8" })).toBe("1.0.1\n");
	});

	it.each([
		{ name: "missing archive operand", options: ["--archive"] },
		{ name: "missing source operand", options: ["--archive", "ARCHIVE", "--source"] },
		{ name: "unsupported source", options: ["--archive", "ARCHIVE", "--source", "https://example.invalid/releases"] },
		{ name: "rollback", options: ["--archive", "ARCHIVE", "--source", piReleases, "--rollback"] },
		{ name: "channel", options: ["--archive", "ARCHIVE", "--source", piReleases, "--preview"] },
		{ name: "positional target", options: ["--archive", "ARCHIVE", "--source", piReleases, "some-package"] },
		{ name: "extension target", options: ["--archive", "ARCHIVE", "--source", piReleases, "--extensions"] },
	])("PAPI-52 rejects $name before contacting a release endpoint or running an installer", async ({ options }) => {
		await installPublicArchiveBaseline();
		const activeDirectory = dirname(realpathSync(command()));
		const retainedInstaller = join(activeDirectory, "install.sh");
		const invocation = join(activeDirectory, "installer-invoked");
		writeFileSync(
			retainedInstaller,
			readFileSync(retainedInstaller, "utf8").replace(
				"#!/bin/sh\n",
				`#!/bin/sh\ntouch "\${0%/*}/installer-invoked"\n`,
			),
		);
		const links = [command(), join(dirname(command()), "previous"), join(home, ".local/bin/prime-agent")];
		const original = links.map((path) => readlinkSync(path));
		const local = piArchive("1.0.2");
		const fetches = mockPublicReleaseFeed(local.release);
		const downloads = mockInstallerDownloads();
		const result = await publicUpdate(
			options.map((arg) => (arg === "ARCHIVE" ? local.archive : arg)),
			downloads.shim,
		);
		expect(result.code, result.output).not.toBe(0);
		expect(fetches).toEqual([]);
		expect(downloads.requests()).toEqual([]);
		expect(existsSync(invocation)).toBe(false);
		expect(links.map((path) => readlinkSync(path))).toEqual(original);
	});

	it.each(["missing", "checksum", "duplicate", "path"])(
		"rejects a %s compiled manifest without changing the installation",
		async (failure) => {
			publish("1.0.0");
			expect((await install("1.0.0")).code).toBe(0);
			const current = readlinkSync(command());
			const next = taggedRelease("1.0.1");
			const artifact = next.manifest.binaries.find((item) => item.platform === platform)!;
			if (failure === "checksum") artifact.sha256 = "bad";
			if (failure === "path") artifact.file = "../outside.tar.gz";
			if (failure === "duplicate") next.manifest.binaries.push({ ...artifact });
			if (failure === "missing") next.manifest.binaries = [];
			vi.stubGlobal("fetch", fakeFeed(next).fetcher);
			await expect(
				getNativeUpdatePlan({ force: false, rollback: false, executable: realpathSync(command()) }),
			).rejects.toThrow();
			expect(readlinkSync(command())).toBe(current);
		},
	);

	it("PAPI-61 selects a Pi preview only when preview is explicitly selected for legacy beta", async () => {
		publish("1.0.0-beta.1");
		expect((await install("1.0.0-beta.1")).code).toBe(0);
		vi.stubGlobal("fetch", fakeFeed(taggedRelease("1.0.1-preview.2"), taggedRelease("1.0.0")).fetcher);
		const options = { force: false, rollback: false, executable: realpathSync(command()) };
		expect((await getNativeUpdatePlan(options)).targetVersion).toBe("1.0.0");
		expect((await getNativeUpdatePlan({ ...options, channel: "preview" })).targetVersion).toBe("1.0.1-preview.2");
	});

	it.each(["stale", "checksum", "rollback"])(
		"keeps the active release when %s update validation fails",
		async (failure) => {
			publish("1.0.0");
			expect((await install("1.0.0")).code).toBe(0);
			const current = readlinkSync(command());
			publish("1.0.1");
			const result = await install(
				failure === "rollback" ? "--rollback" : "1.0.1",
				failure === "stale"
					? { PRIME_AGENT_EXPECTED_CURRENT: "an older release" }
					: { PRIME_AGENT_EXPECTED_SHA256: "0".repeat(64) },
			);
			expect(result.code, result.output).not.toBe(0);
			expect(readlinkSync(command())).toBe(current);
		},
	);

	it("refuses self-update of an unmanaged executable", async () => {
		await expect(getNativeUpdatePlan({ force: true, rollback: false, executable: process.execPath })).rejects.toThrow(
			"not owned",
		);
	});

	it.each([
		"changed previous",
		"missing asset",
		"checksum marker",
		"package version",
		"executable version",
		"source symlink",
		"asset parent symlink",
	])("preserves the active release when rollback finds a %s", async (failure) => {
		publish("1.0.0");
		expect((await install("1.0.0")).code).toBe(0);
		const previousDir = dirname(realpathSync(command()));
		publish("1.0.1");
		expect((await install("1.0.1")).code).toBe(0);
		const current = readlinkSync(command());
		const previous = readlinkSync(join(dirname(command()), "previous"));
		if (failure === "missing asset") rmSync(join(previousDir, "theme/prime.json"));
		if (failure === "checksum marker") writeFileSync(join(previousDir, ".archive-sha256"), `${"b".repeat(64)}\n`);
		if (failure === "package version") writeFileSync(join(previousDir, "package.json"), '{"version":"9.9.9"}\n');
		if (failure === "executable version")
			writeFileSync(join(previousDir, "prime-agent"), "#!/bin/sh\nprintf '9.9.9\\n'\n", { mode: 0o755 });
		if (failure === "source symlink") {
			const source = join(root, "outside-install-source");
			writeFileSync(source, "https://example.com\n");
			rmSync(join(previousDir, ".install-source"));
			symlinkSync(source, join(previousDir, ".install-source"));
		}
		if (failure === "asset parent symlink") {
			const theme = join(root, "outside-theme");
			mkdirSync(theme);
			writeFileSync(join(theme, "prime.json"), "fixture\n");
			rmSync(join(previousDir, "theme"), { recursive: true });
			symlinkSync(theme, join(previousDir, "theme"), "dir");
		}
		if (failure !== "changed previous") {
			await expect(
				getNativeUpdatePlan({ force: false, rollback: true, executable: realpathSync(command()) }),
			).rejects.toThrow();
		}
		const result = await install(
			"--rollback",
			failure === "changed previous" ? { PRIME_AGENT_EXPECTED_PREVIOUS: "an older release" } : {},
		);
		expect(result.code, result.output).not.toBe(0);
		expect(readlinkSync(command())).toBe(current);
		expect(readlinkSync(join(dirname(command()), "previous"))).toBe(previous);
		expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe("1.0.1\n");
	});

	it.each(["1.0.0", "1.0.1"])("retries the Node fallback when reinstalling or upgrading to %s", async (version) => {
		publish("1.0.0", { broken: true });
		publish("1.0.1", { broken: true });
		const harness = nodeFallbackHarness();
		const first = await install("1.0.0", { PRIME_AGENT_INSTALL_METHOD: "auto" }, harness);
		expect(first.code, first.output).toBe(0);
		expect(first.output).toContain("node-route:1.0.0");
		const publicCommand = join(home, ".local/bin/prime-agent");
		const npmLink = readlinkSync(publicCommand);
		const second = await install(version, { PRIME_AGENT_INSTALL_METHOD: "auto" }, harness);
		expect(second.code, second.output).toBe(0);
		expect(second.output).toContain(`node-route:${version}`);
		expect(readlinkSync(publicCommand)).toBe(npmLink);
		expect(readFileSync(publicCommand, "utf8")).toBe(`${version}\n`);
		expect(existsSync(command())).toBe(false);
		expect(existsSync(join(home, "data/prime-agent/.install-lock"))).toBe(false);

		// A runnable archive still cannot take over the npm-owned public command.
		publish("1.0.2");
		const compiled = await install("1.0.2", { PRIME_AGENT_INSTALL_METHOD: "auto" }, harness);
		expect(compiled.code, compiled.output).not.toBe(0);
		expect(compiled.output).toContain("refusing to replace existing command");
		expect(compiled.output).not.toContain("node-route:");
		expect(readlinkSync(publicCommand)).toBe(npmLink);
		expect(readFileSync(publicCommand, "utf8")).toBe(`${version}\n`);
		expect(existsSync(command())).toBe(false);
	});

	it.each(["auto", "binary"])(
		"names the missing libstdc++ package instead of falling back to Node with method=%s",
		async (method) => {
			publish("1.0.0", { libstdcxx: true });
			const harness = nodeFallbackHarness();
			const result = await install("1.0.0", { PRIME_AGENT_INSTALL_METHOD: method }, harness);
			expect(result.code, result.output).not.toBe(0);
			expect(result.output).toContain("needs the libstdc++ runtime library");
			expect(result.output).toContain("apk add --no-cache libstdc++");
			expect(result.output).toContain("PRIME_AGENT_INSTALL_METHOD=node");
			// Sixty relocation errors and the false "cannot run" claim stay out of the terminal.
			expect(result.output).not.toContain("Error relocating");
			expect(result.output).not.toContain("cannot run");
			expect(result.output).not.toContain("node-route:");
			expect(existsSync(join(home, ".local/bin/prime-agent"))).toBe(false);
			expect(existsSync(installationRoot())).toBe(false);
		},
	);

	it("gives back an installation root it adopted when no release is ever activated", async () => {
		publish("1.0.0", { broken: true });
		const failed = await install("1.0.0");
		expect(failed.code, failed.output).not.toBe(0);
		expect(existsSync(installationRoot())).toBe(false);
		// The next run must still be able to install into the same place.
		publish("1.0.1");
		const installed = await install("1.0.1");
		expect(installed.code, installed.output).toBe(0);
		expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe("1.0.1\n");
		// A root an earlier install legitimately owns survives a later failure.
		publish("1.0.2", { broken: true });
		const later = await install("1.0.2");
		expect(later.code, later.output).not.toBe(0);
		expect(readFileSync(join(installationRoot(), ".managed"), "utf8")).toBe("prime-agent-native-v1\n");
		expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe("1.0.1\n");
	});

	it("refuses to replace an unrelated public command", async () => {
		publish("1.0.0");
		mkdirSync(join(home, ".local/bin"), { recursive: true });
		writeFileSync(join(home, ".local/bin/prime-agent"), "owned by another installer");
		const result = await install("1.0.0");
		expect(result.code).not.toBe(0);
		expect(result.output).toContain("refusing to replace existing command");
		expect(existsSync(command())).toBe(false);
	});

	it.each(["../outside", "/tmp/outside", ".", ".."])("rejects a command name containing a path: %s", async (name) => {
		publish("1.0.0");
		const result = await install("1.0.0", { PRIME_AGENT_CMD: name });
		expect(result.code).not.toBe(0);
		expect(result.output).toContain("command name must be a basename");
		expect(existsSync(command())).toBe(false);
		expect(existsSync(join(home, ".local/outside"))).toBe(false);
	});

	it("preserves a public command replaced by another installer during download", async () => {
		publish("1.0.0");
		expect((await install("1.0.0")).code).toBe(0);
		const current = readlinkSync(command());
		const publicCommand = join(home, ".local/bin/prime-agent");
		publish("1.0.1");
		beforeArchiveResponse = () => {
			rmSync(publicCommand);
			writeFileSync(publicCommand, "owned by another installer");
		};
		const result = await install("1.0.1");
		expect(result.code, result.output).not.toBe(0);
		expect(result.output).toContain("refusing to replace existing command");
		expect(readFileSync(publicCommand, "utf8")).toBe("owned by another installer");
		expect(readlinkSync(command())).toBe(current);
	});

	it.each(["", "../releases/an-earlier-install/prime-agent"])(
		"rejects a stale migration expectation (%s)",
		async (expected) => {
			publish("1.0.1");
			publish("1.0.0");
			expect((await install("1.0.1")).code).toBe(0);
			const active = readlinkSync(command());
			const result = await install("1.0.0", { PRIME_AGENT_EXPECTED_CURRENT: expected });
			expect(result.code, result.output).not.toBe(0);
			expect(readlinkSync(command())).toBe(active);
		},
	);

	it("does not overwrite a command created at the public-link handoff", async () => {
		publish("1.0.0");
		expect((await install("1.0.0")).code).toBe(0);
		const current = readlinkSync(command());
		const publicCommand = join(home, ".local/bin/prime-agent");
		rmSync(publicCommand);
		const shim = join(root, "link-shim");
		mkdirSync(shim);
		writeFileSync(
			join(shim, "ln"),
			'#!/bin/sh\nif [ "$3" = "$RACE_COMMAND" ]; then printf "concurrent command" > "$RACE_COMMAND"; fi\nexec /bin/ln "$@"\n',
			{ mode: 0o755 },
		);
		publish("1.0.1");
		const result = await install("1.0.1", { PATH: `${shim}:/usr/bin:/bin`, RACE_COMMAND: publicCommand });
		expect(result.code, result.output).not.toBe(0);
		expect(readFileSync(publicCommand, "utf8")).toBe("concurrent command");
		expect(readlinkSync(command())).toBe(current);
	});

	it.each([
		["before", "mv", "FAIL"],
		["before", "mv", "HUP"],
		["before", "mv", "TERM"],
		["before", "mv", "KILL"],
		["after", "mv", "HUP"],
		["after", "mv", "TERM"],
		["after", "mv", "KILL"],
		["after", "ln", "HUP"],
		["after", "ln", "TERM"],
		["after", "ln", "KILL"],
	])("keeps fresh installation retryable when %s %s receives %s", async (point, operation, signal) => {
		publish("1.0.0");
		const publicCommand = join(home, ".local/bin/prime-agent");
		const shim = mkdtempSync(join(root, "fresh-activation-"));
		writeFileSync(
			join(shim, operation),
			`#!/bin/sh
interrupt() {
 if [ "$INTERRUPT_SIGNAL" = FAIL ]; then exit 73; fi
 kill -"$INTERRUPT_SIGNAL" "$PPID"
 exit 74
}
for destination in "$@"; do :; done
if [ "$destination" = "$INTERRUPT_COMMAND" ] && [ "$INTERRUPT_POINT" = before ]; then interrupt; fi
/bin/${operation} "$@" || exit $?
if [ "$destination" = "$INTERRUPT_COMMAND" ] && [ "$INTERRUPT_POINT" = after ]; then interrupt; fi
`,
			{ mode: 0o755 },
		);
		mkdirSync(join(home, ".prime/agent"), { recursive: true });
		const userData = join(home, ".prime/agent/auth.json");
		writeFileSync(userData, "keep credentials");
		const result = await install("1.0.0", {
			PATH: `${shim}:/usr/bin:/bin`,
			INTERRUPT_COMMAND:
				operation === "mv" ? join(realpathSync(home), "data/prime-agent/bin/prime-agent") : publicCommand,
			INTERRUPT_POINT: point,
			INTERRUPT_SIGNAL: signal,
		});
		expect(result.code, result.output).not.toBe(0);
		if (lstatSync(publicCommand, { throwIfNoEntry: false })) {
			expect(existsSync(publicCommand), "public command must never be a dangling symlink").toBe(true);
			expect(execFileSync(publicCommand, ["--version"], { encoding: "utf8" })).toBe("1.0.0\n");
		}
		expect(readFileSync(userData, "utf8")).toBe("keep credentials");
		const lock = join(home, "data/prime-agent/.install-lock");
		expect(existsSync(lock)).toBe(signal === "KILL");
		// SIGKILL cannot run cleanup; recover the lock after the installer has exited.
		if (signal === "KILL") rmSync(lock, { recursive: true });
		const retry = await install("1.0.0");
		expect(retry.code, retry.output).toBe(0);
		expect(execFileSync(publicCommand, ["--version"], { encoding: "utf8" })).toBe("1.0.0\n");
		expect(readFileSync(userData, "utf8")).toBe("keep credentials");
		expect(existsSync(lock)).toBe(false);
	});

	it("repairs missing assets on reinstall without replacing files used by an existing process", async () => {
		publish("1.0.0");
		expect((await install("1.0.0")).code).toBe(0);
		const previous = readlinkSync(command());
		const oldRelease = dirname(realpathSync(command()));
		rmSync(join(oldRelease, "theme/prime.json"));
		const result = await install("1.0.0");
		expect(result.code, result.output).toBe(0);
		expect(readlinkSync(command())).not.toBe(previous);
		expect(readFileSync(join(dirname(realpathSync(command())), "theme/prime.json"), "utf8")).toBe("fixture\n");
		expect(existsSync(join(oldRelease, "theme/prime.json"))).toBe(false);
		expect(existsSync(join(dirname(command()), "previous"))).toBe(false);
	});

	it.each(["HUP", "TERM"])("retains a rollback target after %s interrupts activation", async (signal) => {
		for (const version of ["1.0.0", "1.0.1", "1.0.2"]) publish(version);
		expect((await install("1.0.0")).code).toBe(0);
		const retained = readlinkSync(command());
		expect((await install("1.0.1")).code).toBe(0);
		const replaced = readlinkSync(command());
		const shim = mkdtempSync(join(root, "interrupt-activation-"));
		writeFileSync(
			join(shim, "mv"),
			'#!/bin/sh\n/bin/mv "$@" || exit $?\nfor destination in "$@"; do :; done\ncase "$destination" in "$INTERRUPT_BIN/prime-agent"|"$INTERRUPT_BIN/previous") if [ ! -f "$0.sent" ]; then touch "$0.sent"; kill -"$INTERRUPT_SIGNAL" "$PPID"; fi ;; esac\n',
			{ mode: 0o755 },
		);
		const result = await install("1.0.2", {
			PATH: `${shim}:/usr/bin:/bin`,
			INTERRUPT_BIN: realpathSync(dirname(command())),
			INTERRUPT_SIGNAL: signal,
		});
		expect(result.code, result.output).not.toBe(0);
		expect(readlinkSync(join(dirname(command()), "previous"))).toBe(replaced);
		expect(readlinkSync(command())).not.toBe(retained);
		expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe("1.0.2\n");
		expect(existsSync(join(home, "data/prime-agent/.install-lock"))).toBe(false);
		expect(existsSync(join(installationRoot(), ".activation-state"))).toBe(false);
	});

	it.each([
		["first update", ["1.0.0"], "1.0.0"],
		["subsequent update", ["1.0.0", "1.0.1"], "1.0.1"],
	] as const)(
		"recovers the exact replaced release after SIGKILL during a %s",
		async (_label, installed, replacedVersion) => {
			for (const version of ["1.0.0", "1.0.1", "1.0.2"]) publish(version);
			for (const version of installed) expect((await install(version)).code).toBe(0);
			const shim = mkdtempSync(join(root, "kill-activation-"));
			writeFileSync(
				join(shim, "mv"),
				'#!/bin/sh\n/bin/mv "$@" || exit $?\nfor destination in "$@"; do :; done\nif [ "$destination" = "$INTERRUPT_BIN/prime-agent" ]; then kill -KILL "$PPID"; fi\n',
				{ mode: 0o755 },
			);
			const killed = await install("1.0.2", {
				PATH: `${shim}:/usr/bin:/bin`,
				INTERRUPT_BIN: realpathSync(dirname(command())),
			});
			expect(killed.code, killed.output).not.toBe(0);
			expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe("1.0.2\n");
			expect(existsSync(join(installationRoot(), ".activation-state"))).toBe(true);
			expect(readdirSync(installationRoot()).some((entry) => entry.startsWith(".install."))).toBe(true);
			rmSync(join(installationRoot(), ".install-lock"), { recursive: true });
			feed.clear();
			const plan = await getNativeUpdatePlan({ force: false, rollback: true, executable: realpathSync(command()) });
			expect(plan.targetVersion).toBe(replacedVersion);
			const rollback = await run(plan.command!.command, plan.command!.args);
			expect(rollback.code, rollback.output).toBe(0);
			expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe(`${replacedVersion}\n`);
			expect(existsSync(join(installationRoot(), ".activation-state"))).toBe(false);
			expect(readdirSync(installationRoot()).some((entry) => entry.startsWith(".install."))).toBe(false);
		},
	);

	it.each(["ln", "mv", "rmdir", "rm"])("keeps recovery retryable when %s fails during recovery", async (operation) => {
		publish("1.0.0");
		publish("1.0.1");
		expect((await install("1.0.0")).code).toBe(0);
		const previous = readlinkSync(command());
		expect((await install("1.0.1")).code).toBe(0);
		const current = readlinkSync(command());
		rmSync(join(dirname(command()), "previous"));
		const state = join(installationRoot(), ".activation-state");
		writeFileSync(state, `${current}\n${previous}\n`);
		const shim = mkdtempSync(join(root, "fail-recovery-"));
		writeFileSync(
			join(shim, operation),
			`#!/bin/sh
for destination in "$@"; do :; done
case "$destination" in
 */link.??????/link|*/link.??????|"$FAIL_PREVIOUS"|"$FAIL_STATE") exit 73 ;;
esac
exec /bin/${operation} "$@"
`,
			{ mode: 0o755 },
		);
		const failed = await install("--rollback", {
			PATH: `${shim}:/usr/bin:/bin`,
			FAIL_PREVIOUS: join(dirname(command()), "previous"),
			FAIL_STATE: state,
		});
		expect(failed.code, failed.output).not.toBe(0);
		expect(readlinkSync(command())).toBe(current);
		if (operation === "rmdir") {
			// The link already changed; exit cleanup can finish the recorded recovery.
			expect(readlinkSync(join(dirname(command()), "previous"))).toBe(previous);
		} else {
			expect(readFileSync(state, "utf8")).toBe(`${current}\n${previous}\n`);
		}
		const retry = await install("--rollback");
		expect(retry.code, retry.output).toBe(0);
		expect(readlinkSync(command())).toBe(previous);
		expect(existsSync(state)).toBe(false);
	});

	it("recovers a completed previous-link rename after SIGKILL", async () => {
		for (const version of ["1.0.0", "1.0.1", "1.0.2"]) publish(version);
		expect((await install("1.0.0")).code).toBe(0);
		expect((await install("1.0.1")).code).toBe(0);
		const shim = mkdtempSync(join(root, "kill-after-previous-"));
		writeFileSync(
			join(shim, "mv"),
			'#!/bin/sh\n/bin/mv "$@" || exit $?\nfor destination in "$@"; do :; done\nif [ "$destination" = "$INTERRUPT_BIN/previous" ]; then kill -KILL "$PPID"; fi\n',
			{ mode: 0o755 },
		);
		const killed = await install("1.0.2", {
			PATH: `${shim}:/usr/bin:/bin`,
			INTERRUPT_BIN: realpathSync(dirname(command())),
		});
		expect(killed.code, killed.output).not.toBe(0);
		expect(existsSync(join(installationRoot(), ".activation-state"))).toBe(true);
		rmSync(join(installationRoot(), ".install-lock"), { recursive: true });
		feed.clear();
		const plan = await getNativeUpdatePlan({ force: false, rollback: true, executable: realpathSync(command()) });
		expect(plan.targetVersion).toBe("1.0.1");
		const rollback = await run(plan.command!.command, plan.command!.args);
		expect(rollback.code, rollback.output).toBe(0);
		expect(execFileSync(command(), ["--version"], { encoding: "utf8" })).toBe("1.0.1\n");
	});

	it("refuses ambiguous activation recovery without changing either launcher", async () => {
		for (const version of ["1.0.0", "1.0.1", "1.0.2"]) publish(version);
		const lsof = createLsofShim();
		const environment = { PATH: `${lsof}:/usr/bin:/bin` };
		expect((await install("1.0.0", environment)).code).toBe(0);
		const oldest = readlinkSync(command());
		expect((await install("1.0.1", { ...environment, LIVE_EXECUTABLE: realpathSync(command()) })).code).toBe(0);
		const middle = readlinkSync(command());
		expect(
			(await install("1.0.2", { ...environment, LIVE_EXECUTABLE: resolve(dirname(command()), oldest) })).code,
		).toBe(0);
		const current = readlinkSync(command());
		const previous = readlinkSync(join(dirname(command()), "previous"));
		writeFileSync(join(installationRoot(), ".activation-state"), `${middle}\n${oldest}\n`);
		await expect(
			getNativeUpdatePlan({ force: false, rollback: true, executable: realpathSync(command()) }),
		).rejects.toThrow("ambiguous activation recovery");
		const result = await install("--rollback", environment);
		expect(result.code, result.output).not.toBe(0);
		expect(result.output).toContain("activation recovery is ambiguous");
		expect(readlinkSync(command())).toBe(current);
		expect(readlinkSync(join(dirname(command()), "previous"))).toBe(previous);
		expect(readFileSync(join(installationRoot(), ".activation-state"), "utf8")).toBe(`${middle}\n${oldest}\n`);
	});

	it("prunes only inactive managed releases and safe orphan staging directories", async () => {
		for (const version of ["1.0.0", "1.0.1", "1.0.2", "1.0.3"]) publish(version);
		const lsof = createLsofShim();
		const environment = { PATH: `${lsof}:/usr/bin:/bin` };
		expect((await install("1.0.0", environment)).code).toBe(0);
		const liveRelease = dirname(realpathSync(command()));
		const orphan = join(installationRoot(), ".install.A1b2C3");
		mkdirSync(orphan);
		writeFileSync(join(orphan, "partial"), "fixture");
		const uncertainStage = join(installationRoot(), ".install.keep");
		mkdirSync(uncertainStage);
		const outside = join(root, "outside-stage");
		mkdirSync(outside);
		const stagingLink = join(installationRoot(), ".install.Z9z9Z9");
		symlinkSync(outside, stagingLink, "dir");
		expect((await install("1.0.1", environment)).code).toBe(0);
		expect(existsSync(orphan)).toBe(false);
		expect(existsSync(uncertainStage)).toBe(true);
		expect(lstatSync(stagingLink).isSymbolicLink()).toBe(true);
		const uncertainRelease = dirname(realpathSync(command()));
		const unknownRelease = join(installationRoot(), "releases/user-files");
		mkdirSync(unknownRelease);
		writeFileSync(join(unknownRelease, "keep"), "user data");
		expect((await install("1.0.2", { ...environment, LIVE_EXECUTABLE: join(liveRelease, "prime-agent") })).code).toBe(
			0,
		);
		expect(existsSync(liveRelease)).toBe(true);
		expect(releaseDirectories()).toHaveLength(4);
		expect(
			(
				await install("1.0.3", {
					...environment,
					LIVE_EXECUTABLE: join(liveRelease, "prime-agent"),
					UNCERTAIN_EXECUTABLE: join(uncertainRelease, "prime-agent"),
				})
			).code,
		).toBe(0);
		expect(existsSync(liveRelease)).toBe(true);
		expect(existsSync(uncertainRelease)).toBe(true);
		expect(readFileSync(join(unknownRelease, "keep"), "utf8")).toBe("user data");
		expect(releaseDirectories()).toHaveLength(5);
		expect((await install("1.0.3", environment)).code).toBe(0);
		expect(releaseDirectories()).toHaveLength(3);
		expect(readFileSync(join(unknownRelease, "keep"), "utf8")).toBe("user data");
	});

	it("does not steal another installation's lock", async () => {
		publish("1.0.0");
		const first = await install("1.0.0");
		expect(first.code, first.output).toBe(0);
		const lock = join(home, "data/prime-agent/.install-lock");
		mkdirSync(lock);
		writeFileSync(join(lock, "pid"), `${process.pid}\n`);
		const result = await install("1.0.0");
		expect(result.code).not.toBe(0);
		expect(result.output).toContain("installation is locked");
		expect(readFileSync(join(lock, "pid"), "utf8")).toBe(`${process.pid}\n`);
	});

	it("releases its installation lock after a terminal hangup", async () => {
		const harness = join(root, "hangup.sh");
		writeFileSync(
			harness,
			readFileSync(installer, "utf8").replace(
				/\nmain "\$@"\s*$/,
				() => '\nprime_agent_install_traps\nprime_agent_native_prepare_root\nkill -HUP "$$"\n',
			),
		);
		const result = await install("", {}, harness);
		expect(result.code, result.output).toBe(129);
		expect(existsSync(join(home, "data/prime-agent/.install-lock"))).toBe(false);
	});

	it("reports a slow first run as a timeout and installs it within a larger budget", async () => {
		publish("1.0.0", { slow: 5 });
		const impatient = await install("1.0.0", { PRIME_AGENT_PROBE_TIMEOUT_SECONDS: "2" });
		expect(impatient.code, impatient.output).not.toBe(0);
		expect(impatient.output).toContain("probe timed out after 2 seconds");
		expect(impatient.output).toContain("did not answer within 2 seconds");
		expect(impatient.output).not.toContain("cannot run on this machine");
		expect(existsSync(command())).toBe(false);
		const patient = await install("1.0.0", { PRIME_AGENT_PROBE_TIMEOUT_SECONDS: "60" });
		expect(patient.code, patient.output).toBe(0);
		expect(existsSync(command())).toBe(true);
	}, 90000);

	it("reads a leading-zero probe timeout override as decimal, not octal", async () => {
		const harness = join(root, "probe-timeout.sh");
		writeFileSync(
			harness,
			readFileSync(installer, "utf8").replace(
				/\nmain "\$@"\s*$/,
				() =>
					'\nfor value in 010 08 09 000 600 601 ""; do\n' +
					'\tPRIME_AGENT_PROBE_TIMEOUT_SECONDS="$value"\n' +
					"\tnative_probe_timeout=$(prime_agent_native_probe_timeout)\n" +
					"\tnative_probe_deadline=$(($(date +%s) + native_probe_timeout))\n" +
					"\tprintf '%s\\n' \"$native_probe_timeout\"\n" +
					"done\n",
			),
		);
		const result = await install("", {}, harness);
		expect(result.code, result.output).toBe(0);
		expect(result.output.trim().split("\n")).toEqual(["10", "8", "9", "60", "600", "60", "60"]);
	});

	it("installs a slow first run within a leading-zero timeout budget read as decimal", async () => {
		publish("1.0.0", { slow: 5 });
		// "09" previously aborted the deadline arithmetic under set -eu; as a
		// decimal 9-second budget it must cover a 5-second first run.
		const result = await install("1.0.0", { PRIME_AGENT_PROBE_TIMEOUT_SECONDS: "09" });
		expect(result.code, result.output).toBe(0);
		expect(result.output).not.toContain("probe timed out");
		expect(existsSync(command())).toBe(true);
	}, 90000);

	it("reports the supported native platform without installation or release discovery", async () => {
		const result = await install("--native-platform", { PRIME_AGENT_DOWNLOAD_BASE_URL: "http://127.0.0.1:1" });
		expect(result).toEqual({ code: 0, output: platform });
		expect(existsSync(join(home, "data/prime-agent"))).toBe(false);
	});

	// The installer downloads the archive for the platform it selects, so an archive
	// built for another platform (a baseline or musl cross-build) cannot be installed here.
	// test-policy: allow conditional-or-disabled-test -- CI supplies a matching compiled archive on the native standalone runner
	it.skipIf(!testArchive || archiveNativePlatform(testArchive) !== platform)(
		"PAPI-61 installs actual legacy compiled releases and rolls back offline without Node",
		async () => {
			const archive = testArchive!;
			const name = basename(archive);
			const version = name.slice("prime-agent-".length, -`-${platform}.tar.gz`.length);
			feed.set(`/releases/v${version}/${name}`, readFileSync(archive));
			feed.set(`/releases/v${version}/SHA256SUMS`, readFileSync(join(dirname(archive), "SHA256SUMS")));
			const result = await install(version);
			expect(result.code, result.output).toBe(0);
			expect(
				execFileSync(command(), ["--version"], { encoding: "utf8", env: { HOME: home, PATH: "/usr/bin:/bin" } }),
			).toBe(`${version}\n`);
			const previous = readlinkSync(command());
			// Explicit legacy reinstall gives us two independently retained real executables.
			const reinstalled = await install(version);
			expect(reinstalled.code, reinstalled.output).toBe(0);
			const active = readlinkSync(command());
			const previousPath = join(dirname(command()), "previous");
			expect(active).not.toBe(previous);
			expect(active).toMatch(/\.[A-Za-z0-9]{6}\/prime-agent$/);
			expect(readlinkSync(previousPath)).toBe(previous);
			mkdirSync(join(home, "agent"), { recursive: true });
			writeFileSync(join(home, "agent/auth.json"), "{}\n");
			writeFileSync(
				join(home, "extension.ts"),
				readFileSync(resolve(__dirname, "fixtures/compiled-artifact-extension.ts")),
			);
			const session = await run(command(), [
				"--offline",
				"--no-context-files",
				"--no-extensions",
				"-e",
				join(home, "extension.ts"),
				"--provider",
				"artifact-faux",
				"--model",
				"artifact",
				"--no-tools",
				"-p",
				"test rollback",
			]);
			expect(session.code, session.output).toBe(0);
			expect(session.output).toContain("artifact-ok:");
			expect(await daemonExecutable()).toBe(realpathSync(command()));
			feed.clear();
			const refused = await run(command(), ["update", "--force"], { PI_OFFLINE: "1" });
			expect(refused.code, refused.output).not.toBe(0);
			expect(readlinkSync(command())).toBe(active);
			expect(readlinkSync(previousPath)).toBe(previous);
			const restored = await run(command(), ["update", "--rollback"], { PI_OFFLINE: "1" });
			expect(restored.code, restored.output).toBe(0);
			expect(restored.output).not.toContain("Warning:");
			expect(readlinkSync(command())).toBe(previous);
			expect(readlinkSync(previousPath)).toBe(active);
			expect(await daemonExecutable()).toBe(realpathSync(command()));
			expect((await run(command(), ["--version"])).output).toBe(`${version}\n`);
			expect(readFileSync(join(home, "agent/auth.json"), "utf8")).toBe("{}\n");
		},
		120000,
	);
});

describe.skipIf(process.platform === "win32")("installer platform selection", () => {
	let sandbox: string;
	let harness: string;
	let shims: string;

	function sysroot(name: string, contents: { cpuinfo?: string; muslLoader?: string }): string {
		const directory = join(sandbox, name);
		if (contents.cpuinfo !== undefined) {
			mkdirSync(join(directory, "proc"), { recursive: true });
			writeFileSync(join(directory, "proc/cpuinfo"), contents.cpuinfo);
		}
		if (contents.muslLoader) {
			mkdirSync(join(directory, "lib"), { recursive: true });
			writeFileSync(join(directory, "lib", contents.muslLoader), "");
		}
		mkdirSync(directory, { recursive: true });
		return directory;
	}

	function detect(host: { os: string; arch: string; glibc?: string; ldd?: string; root: string }) {
		return execFileSync("sh", [harness], {
			encoding: "utf8",
			env: {
				PATH: `${shims}:/usr/bin:/bin`,
				FAKE_OS: host.os,
				FAKE_ARCH: host.arch,
				FAKE_GLIBC: host.glibc ?? "",
				FAKE_LDD: host.ldd ?? "ldd: missing file arguments",
				PRIME_AGENT_NATIVE_SYSROOT_FOR_TESTS: host.root,
			},
		});
	}

	beforeAll(() => {
		sandbox = mkdtempSync(join(tmpdir(), "installer-platform-"));
		harness = join(sandbox, "detect.sh");
		writeFileSync(
			harness,
			readFileSync(installer, "utf8").replace(/\nmain "\$@"\s*$/, () => "\nprime_agent_native_platform\n"),
		);
		shims = join(sandbox, "shims");
		mkdirSync(shims);
		writeFileSync(
			join(shims, "uname"),
			'#!/bin/sh\ncase "$1" in -s) printf \'%s\\n\' "$FAKE_OS" ;; -m) printf \'%s\\n\' "$FAKE_ARCH" ;; esac\n',
			{ mode: 0o755 },
		);
		writeFileSync(
			join(shims, "getconf"),
			'#!/bin/sh\n[ -n "$FAKE_GLIBC" ] || exit 1\nprintf \'glibc %s\\n\' "$FAKE_GLIBC"\n',
			{ mode: 0o755 },
		);
		writeFileSync(join(shims, "ldd"), "#!/bin/sh\nprintf '%s\\n' \"$FAKE_LDD\" >&2\nexit 1\n", { mode: 0o755 });
		writeFileSync(join(shims, "sw_vers"), "#!/bin/sh\nprintf '%s\\n' \"$FAKE_OS_VERSION\"\n", { mode: 0o755 });
	});
	afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

	const avx2 = "processor\t: 0\nflags\t\t: fpu vme de avx avx2 bmi2\n";
	const withoutAvx2 = "processor\t: 0\nflags\t\t: fpu vme de sse4_2 avx\n";

	it("selects the AVX2 build only when the CPU advertises avx2", () => {
		expect(
			detect({ os: "Linux", arch: "x86_64", glibc: "2.39", root: sysroot("glibc-avx2", { cpuinfo: avx2 }) }),
		).toBe("linux-x64");
		expect(
			detect({ os: "Linux", arch: "x86_64", glibc: "2.39", root: sysroot("glibc-plain", { cpuinfo: withoutAvx2 }) }),
		).toBe("linux-x64-baseline");
		// An unreadable CPU inventory must select the build that runs on every x86-64 CPU.
		expect(detect({ os: "Linux", arch: "x86_64", glibc: "2.39", root: sysroot("glibc-bare", {}) })).toBe(
			"linux-x64-baseline",
		);
	});

	it("selects musl builds from the musl loader or the ldd banner", () => {
		const loader = sysroot("musl-x64", { cpuinfo: avx2, muslLoader: "ld-musl-x86_64.so.1" });
		expect(detect({ os: "Linux", arch: "x86_64", root: loader })).toBe("linux-x64-musl");
		expect(
			detect({
				os: "Linux",
				arch: "x86_64",
				root: sysroot("musl-x64-plain", { cpuinfo: withoutAvx2, muslLoader: "ld-musl-x86_64.so.1" }),
			}),
		).toBe("linux-x64-musl-baseline");
		expect(
			detect({ os: "Linux", arch: "aarch64", root: sysroot("musl-arm64", { muslLoader: "ld-musl-aarch64.so.1" }) }),
		).toBe("linux-arm64-musl");
		expect(
			detect({
				os: "Linux",
				arch: "x86_64",
				ldd: "musl libc (x86_64)",
				root: sysroot("stripped", { cpuinfo: avx2 }),
			}),
		).toBe("linux-x64-musl");
	});

	it("keeps glibc ahead of musl and leaves arm64 glibc unsuffixed", () => {
		const both = sysroot("glibc-and-musl", { cpuinfo: avx2, muslLoader: "ld-musl-x86_64.so.1" });
		expect(detect({ os: "Linux", arch: "x86_64", glibc: "2.39", ldd: "musl libc", root: both })).toBe("linux-x64");
		expect(detect({ os: "Linux", arch: "aarch64", glibc: "2.39", root: both })).toBe("linux-arm64");
	});

	it.each([
		["glibc older than 2.17", { os: "Linux", arch: "x86_64", glibc: "2.12" }],
		["no recognisable libc", { os: "Linux", arch: "x86_64" }],
		["an unsupported architecture", { os: "Linux", arch: "riscv64", glibc: "2.39" }],
		["an unsupported operating system", { os: "FreeBSD", arch: "x86_64", glibc: "2.39" }],
	])("reports no compiled platform for %s", (_label, host) => {
		const root = sysroot("unsupported", { cpuinfo: avx2 });
		expect(() => detect({ ...host, root })).toThrow();
	});

	it.each(NATIVE_PLATFORMS)("parses the %s release directory name without confusing platform suffixes", (target) => {
		const parser = join(sandbox, "parse.sh");
		writeFileSync(
			parser,
			readFileSync(installer, "utf8").replace(
				/\nmain "\$@"\s*$/,
				() =>
					'\nnative_root=/tmp\nprime_agent_native_parse_target "$1"\nprintf \'%s %s\\n\' "$native_parsed_version" "$native_parsed_platform"\n',
			),
		);
		const digest = "a".repeat(64);
		const parsed = execFileSync("sh", [parser, `../releases/1.2.3-beta.4-${target}-${digest}/prime-agent`], {
			encoding: "utf8",
		});
		expect(parsed).toBe(`1.2.3-beta.4 ${target}\n`);
	});
});
