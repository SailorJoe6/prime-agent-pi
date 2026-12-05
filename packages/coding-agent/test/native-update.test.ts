import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readlinkSync,
	realpathSync,
	rmSync,
	symlinkSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getNativeUpdatePlan } from "../src/cli/native-update.js";
import {
	NATIVE_RELEASE_ASSETS,
	readNativeInstallation,
	readNativeRollbackInstallation,
} from "../src/utils/native-installation.js";
import { fakeFeed, listingUrl, taggedRelease } from "./fixtures/pi-release-feed.js";

describe("native Pi update", () => {
	let root: string;
	let executable: string;
	let target: string;
	const baseUrl = "https://releases.example";

	function installedRelease(version: string, link: string, legacy = false): string {
		const checksum = (link === "prime-agent" ? "a" : "b").repeat(64);
		const releaseName = `${version}-linux-x64-${checksum}`;
		const releaseDir = join(root, "releases", releaseName);
		mkdirSync(releaseDir, { recursive: true });
		for (const asset of NATIVE_RELEASE_ASSETS) {
			mkdirSync(dirname(join(releaseDir, asset)), { recursive: true });
			writeFileSync(join(releaseDir, asset), "fixture\n");
		}
		writeFileSync(join(releaseDir, ".archive-sha256"), checksum);
		writeFileSync(
			join(releaseDir, ".install-source"),
			legacy ? baseUrl : "https://github.com/SailorJoe6/prime-agent-pi\n",
		);
		if (legacy) {
			writeFileSync(join(releaseDir, "package.json"), JSON.stringify({ version }));
		} else {
			const {
				binaries: _binaries,
				installer: _installer,
				schemaVersion: _schema,
				tag: _tag,
				...identity
			} = taggedRelease(version).manifest;
			const piRelease = { ...identity, platform: "linux-x64" };
			writeFileSync(
				join(releaseDir, "package.json"),
				JSON.stringify({ version: piRelease.packageVersion, piRelease }),
			);
			writeFileSync(join(releaseDir, "pi-release.json"), JSON.stringify(piRelease));
		}
		writeFileSync(join(releaseDir, "install.sh"), "# prime-agent-native-recovery-v1\n");
		const binary = join(releaseDir, "prime-agent");
		writeFileSync(binary, `#!/bin/sh\nif [ "$1" = --version ]; then printf '%s\\n' '${version}'; fi\n`);
		chmodSync(binary, 0o755);
		symlinkSync(`../releases/${releaseName}/prime-agent`, join(root, "bin", link));
		return binary;
	}

	beforeEach(() => {
		vi.stubEnv("PI_SKIP_VERSION_CHECK", "");
		vi.stubEnv("PI_OFFLINE", "");
		vi.stubEnv("PRIME_AGENT_DOWNLOAD_BASE_URL", baseUrl);
		root = realpathSync(mkdtempSync(join(tmpdir(), "prime-native-metadata-")));
		mkdirSync(join(root, "bin"));
		writeFileSync(join(root, ".managed"), "prime-agent-native-v1\n");
		executable = installedRelease("1.2.3.2", "prime-agent");
		target = readlinkSync(join(root, "bin", "prime-agent"));
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
		rmSync(root, { recursive: true, force: true });
	});

	it("PAPI-61 refuses incomplete tagged releases without downloading an installer", async () => {
		const release = taggedRelease("1.2.3.10");
		release.listing.assets.pop();
		const feed = fakeFeed(release);
		vi.stubGlobal("fetch", feed.fetcher);
		await expect(getNativeUpdatePlan({ force: true, rollback: false, executable })).rejects.toThrow(
			"installed version was kept",
		);
		expect(feed.requests).toEqual([listingUrl]);
		expect(readlinkSync(join(root, "bin", "prime-agent"))).toBe(target);
	});

	it("PAPI-61 prepares only the byte-verified installer for a pinned archive after update planning", async () => {
		const release = taggedRelease("1.2.3.10");
		const feed = fakeFeed(release);
		vi.stubGlobal("fetch", feed.fetcher);
		const plan = await getNativeUpdatePlan({ force: false, rollback: false, executable });
		expect(plan.targetVersion).toBe("1.2.3.10");
		expect(feed.requests).toEqual([listingUrl, `${release.base}/pi-release-manifest.json`]);
		if (!plan.command?.prepare) throw new Error("Missing update preparation");
		const prepared = await plan.command.prepare();
		const installer = prepared.args.at(-2);
		if (!installer) throw new Error("Missing installer path");
		try {
			expect(readFileSync(installer, "utf8")).toBe(release.script);
			expect(prepared.args).toContain(`PRIME_AGENT_PI_TAG=${release.manifest.tag}`);
			expect(prepared.args).toContain(`PRIME_AGENT_EXPECTED_SHA256=${"c".repeat(64)}`);
			expect(prepared.args).toContain(`PRIME_AGENT_EXPECTED_CURRENT=${target}`);
			expect(prepared.args.at(-1)).toBe("1.2.3.10");
		} finally {
			prepared.cleanup();
		}
		expect(existsSync(installer)).toBe(false);
	});

	it("PAPI-61 rejects installer byte mismatch without altering the active launcher", async () => {
		const release = taggedRelease("1.2.3.10");
		release.script += "# modified transport bytes\n";
		const feed = fakeFeed(release);
		vi.stubGlobal("fetch", feed.fetcher);
		const plan = await getNativeUpdatePlan({ force: false, rollback: false, executable });
		if (!plan.command?.prepare) throw new Error("Missing update preparation");
		await expect(plan.command.prepare()).rejects.toThrow("Pi installer checksum mismatch");
		expect(readlinkSync(join(root, "bin", "prime-agent"))).toBe(target);
	});

	it("PAPI-61 refuses to install an older public revision even with --force", async () => {
		vi.stubGlobal("fetch", fakeFeed(taggedRelease("1.2.3.1")).fetcher);
		await expect(getNativeUpdatePlan({ force: true, rollback: false, executable })).resolves.toEqual({
			targetVersion: "1.2.3.2",
			refusedDowngradeTo: "1.2.3.1",
		});
	});

	it.each([
		{ file: "package.json", damage: "missing" },
		{ file: "pi-release.json", damage: "missing" },
		{ file: "pi-release.json", damage: "a directory" },
		{ file: "pi-release.json", damage: "a symlink" },
	])("PAPI-61 selects same-tag repair without force when $file is $damage", async ({ file, damage }) => {
		const previous = `1.2.3-linux-x64-${"b".repeat(64)}`;
		const previousDir = join(root, "releases", previous);
		mkdirSync(previousDir, { recursive: true });
		for (const asset of NATIVE_RELEASE_ASSETS) {
			const destination = join(previousDir, asset);
			mkdirSync(dirname(destination), { recursive: true });
			writeFileSync(destination, readFileSync(join(dirname(executable), asset)));
		}
		writeFileSync(join(previousDir, ".archive-sha256"), "b".repeat(64));
		writeFileSync(join(previousDir, "package.json"), JSON.stringify({ version: "1.2.3" }));
		writeFileSync(join(previousDir, ".install-source"), baseUrl);
		symlinkSync(`../releases/${previous}/prime-agent`, join(root, "bin", "previous"));
		const release = taggedRelease("1.2.3.2");
		const options = { force: false, rollback: false, executable };
		vi.stubGlobal("fetch", fakeFeed(release).fetcher);
		const asset = join(dirname(executable), file);
		await expect(getNativeUpdatePlan(options)).resolves.toEqual({ targetVersion: "1.2.3.2" });
		unlinkSync(asset);
		if (damage === "a directory") mkdirSync(asset);
		if (damage === "a symlink") symlinkSync("package.json", asset);
		const plan = await getNativeUpdatePlan(options);
		expect(plan.targetVersion).toBe("1.2.3.2");
		if (!plan.command?.prepare) throw new Error("Missing same-tag repair command");
		const prepared = await plan.command.prepare();
		try {
			expect(prepared.args).toContain(`PRIME_AGENT_PI_TAG=${release.manifest.tag}`);
			expect(prepared.args).toContain(`PRIME_AGENT_EXPECTED_CURRENT=${target}`);
			expect(prepared.args.at(-1)).toBe("1.2.3.2");
			expect(readlinkSync(join(root, "bin", "prime-agent"))).toBe(target);
		} finally {
			prepared.cleanup();
		}
	});
	it.each(["1.2.4", "1.2.3.10", "1.2.4-preview.3", "1.2.3.10-preview.3"])(
		"PAPI-67 validates installed and rollback npm metadata while probing public %s",
		async (version) => {
			const previous = installedRelease(version, "previous");
			expect(readNativeInstallation(root)).toMatchObject({ version: "1.2.3.2" });
			expect(readNativeRollbackInstallation(root)).toMatchObject({ version });
			const plan = await getNativeUpdatePlan({ force: false, rollback: true, executable });
			expect(plan.targetVersion).toBe(version);
			if (!plan.command) throw new Error("Missing rollback command");
			expect(plan.command.args).toContain(
				`PRIME_AGENT_EXPECTED_PREVIOUS=${readlinkSync(join(root, "bin", "previous"))}`,
			);
			expect(readlinkSync(join(root, "bin", "prime-agent"))).toBe(target);
			const pkg = JSON.parse(readFileSync(join(dirname(previous), "package.json"), "utf8"));
			pkg.version = "9.9.9+pi.1";
			writeFileSync(join(dirname(previous), "package.json"), JSON.stringify(pkg));
			expect(readNativeRollbackInstallation(root)).toBeUndefined();
		},
	);

	it("PAPI-67 preserves legacy downstream rollback and its public executable probe", async () => {
		installedRelease("1.2.3-downstream.4", "previous", true);
		const plan = await getNativeUpdatePlan({ force: false, rollback: true, executable });
		expect(plan.targetVersion).toBe("1.2.3-downstream.4");
		if (!plan.command) throw new Error("Missing rollback command");
		expect(plan.command.args.at(-1)).toBe("--rollback");
	});

	it("PAPI-67 rejects an encoded npm version reported by the rollback executable", async () => {
		const previous = installedRelease("1.2.3.1", "previous");
		writeFileSync(previous, "#!/bin/sh\nprintf '%s\\n' '1.2.3+pi.1'\n");
		await expect(getNativeUpdatePlan({ force: false, rollback: true, executable })).rejects.toThrow(
			"reports a different version",
		);
	});

	it.each(["package version", "public version", "preview sequence", "encoded identity"])(
		"PAPI-67 rejects installed Pi metadata with mismatched %s",
		(damage) => {
			const file = join(dirname(executable), "package.json");
			const pkg = JSON.parse(readFileSync(file, "utf8"));
			if (damage === "package version") pkg.version = "1.2.3.2";
			if (damage === "public version") pkg.piRelease.publicVersion = "1.2.3.3";
			if (damage === "preview sequence") pkg.piRelease.previewSequence = 3;
			if (damage === "encoded identity") {
				pkg.version = "1.2.3+pi.3";
				pkg.piRelease.packageVersion = pkg.version;
			}
			writeFileSync(file, JSON.stringify(pkg));
			expect(readNativeInstallation(root)).toBeUndefined();
		},
	);

	it.each([
		{ version: "1.2.4", damage: "none" },
		{ version: "1.2.3.10", damage: "none" },
		{ version: "1.2.4-preview.3", damage: "none" },
		{ version: "1.2.3.10-preview.3", damage: "none" },
		{ version: "1.2.3.10", damage: "package version" },
		{ version: "1.2.3.10", damage: "embedded metadata" },
		{ version: "1.2.3.10", damage: "sidecar" },
	])("PAPI-67 prepares local $version using encoded npm metadata ($damage)", async ({ version, damage }) => {
		const release = taggedRelease(version, "#!/bin/sh\n# prime-agent-native-local-archive-v2\nexit 0\n");
		const {
			binaries: _binaries,
			installer: _installer,
			schemaVersion: _schema,
			tag: _tag,
			...identity
		} = release.manifest;
		const piRelease = { ...identity, platform: "linux-x64" };
		const pkg = { version: piRelease.packageVersion, piRelease: { ...piRelease } };
		const sidecar = { ...piRelease };
		if (damage === "package version") pkg.version = version;
		if (damage === "embedded metadata") pkg.piRelease.sourceSha = "e".repeat(40);
		if (damage === "sidecar") sidecar.catalogSha = "e".repeat(40);
		const contents = join(root, "archive-contents");
		mkdirSync(contents);
		writeFileSync(join(contents, "package.json"), JSON.stringify(pkg));
		writeFileSync(join(contents, "pi-release.json"), JSON.stringify(sidecar));
		const artifact = release.manifest.binaries.find(({ platform }) => platform === "linux-x64");
		if (!artifact) throw new Error("Missing fixture platform");
		const archive = join(root, artifact.file);
		execFileSync("tar", ["-czf", archive, "-C", contents, "package.json", "pi-release.json"]);
		artifact.sha256 = createHash("sha256").update(readFileSync(archive)).digest("hex");
		const feed = fakeFeed(release);
		vi.stubGlobal("fetch", async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
			if (
				String(input) ===
				`https://api.github.com/repos/SailorJoe6/prime-agent-pi/releases/tags/${release.manifest.tag}`
			)
				return Response.json(release.listing);
			return feed.fetcher(input, init);
		});
		const plan = await getNativeUpdatePlan({ force: false, rollback: false, executable, archive });
		expect(plan.targetVersion).toBe(version);
		if (!plan.command?.prepare) throw new Error("Missing local update preparation");
		if (damage !== "none") {
			const preparation = plan.command.prepare();
			try {
				await expect(preparation).rejects.toThrow("does not match the tagged manifest");
			} finally {
				await preparation.then(
					(prepared) => prepared.cleanup(),
					() => {},
				);
			}
		} else {
			const prepared = await plan.command.prepare();
			try {
				expect(prepared.args.at(-1)).toBe(version);
				expect(prepared.args).toContain(`PRIME_AGENT_PI_TAG=${release.manifest.tag}`);
				const staged = prepared.args[prepared.args.indexOf("--local-archive") + 1];
				expect(readFileSync(staged)).toEqual(readFileSync(archive));
			} finally {
				prepared.cleanup();
			}
		}
		expect(readlinkSync(join(root, "bin", "prime-agent"))).toBe(target);
	});
});
