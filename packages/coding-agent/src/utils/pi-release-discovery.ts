import { NATIVE_PLATFORMS } from "./native-installation.js";
import {
	PI_RELEASE_CHECKSUMS,
	PI_RELEASE_INSTALLER,
	PI_RELEASE_MANIFEST,
	type PiReleaseManifest,
	parsePiReleaseManifest,
	parsePiReleaseTag,
	record,
} from "./pi-release-manifest.js";
import { comparePiReleases, type PiReleaseChannel } from "./pi-release-version.js";

const repository = "SailorJoe6/prime-agent-pi";
const releaseList = `https://api.github.com/repos/${repository}/releases`;
const downloadRoot = `https://github.com/${repository}/releases/download`;
const pageSize = 100;
const releaseHeaders = { Accept: "application/vnd.github+json", "User-Agent": "prime-agent-pi" };

export interface DiscoveredPiRelease extends PiReleaseManifest {
	assetBaseUrl: string;
}

/** Read-only discovery. Callers must verify downloaded bytes before installation. */
export async function discoverPiRelease(
	options: { channel?: PiReleaseChannel; signal?: AbortSignal; fetcher?: typeof fetch } = {},
): Promise<DiscoveredPiRelease | undefined> {
	const request = options.fetcher ?? fetch;
	const signal = options.signal ?? AbortSignal.timeout(10_000);
	const candidates = [];
	for (let page = 1; ; page++) {
		const response = await request(`${releaseList}?per_page=${pageSize}&page=${page}`, {
			headers: releaseHeaders,
			signal,
		});
		if (!response.ok) return undefined;
		const releases: unknown = await response.json();
		if (!Array.isArray(releases)) return undefined;
		for (const value of releases) {
			const candidate = parseReleaseCandidate(value);
			if (candidate && (candidate.identity.previewSequence === undefined || options.channel === "preview")) {
				candidates.push(candidate);
			}
		}
		if (releases.length < pageSize) break;
	}
	candidates.sort((left, right) => comparePiReleases(right.identity, left.identity));
	for (const candidate of candidates) {
		const release = await fetchReleaseManifest(candidate, request, signal);
		if (release) return release;
	}
	return undefined;
}

/** Resolve one published Pi tag without listing channels or downloading any payloads. */
export async function discoverPiReleaseByTag(
	tag: string,
	options: { signal?: AbortSignal; fetcher?: typeof fetch } = {},
): Promise<DiscoveredPiRelease | undefined> {
	if (!parsePiReleaseTag(tag)) return undefined;
	const request = options.fetcher ?? fetch;
	const signal = options.signal ?? AbortSignal.timeout(10_000);
	const response = await request(`${releaseList}/tags/${tag}`, { headers: releaseHeaders, signal });
	if (!response.ok) return undefined;
	const release = parseReleaseCandidate(await readJson(response));
	if (release?.tag !== tag) return undefined;
	return fetchReleaseManifest(release, request, signal);
}

function parseReleaseCandidate(value: unknown) {
	const release = record(value);
	if (!release || release.draft !== false || typeof release.tag_name !== "string") return undefined;
	const tag = release.tag_name;
	const identity = parsePiReleaseTag(tag);
	if (!identity) return undefined;
	const preview = identity.previewSequence !== undefined;
	if (release.prerelease !== preview) return undefined;
	if (!Array.isArray(release.assets)) return undefined;
	const assetBaseUrl = `${downloadRoot}/${tag}`;
	const assets = new Map<string, Record<string, unknown> | null>();
	for (const value of release.assets) {
		const asset = record(value);
		if (typeof asset?.name !== "string" || asset.state !== "uploaded") continue;
		if (asset.browser_download_url !== `${assetBaseUrl}/${asset.name}`) continue;
		assets.set(asset.name, assets.has(asset.name) ? null : asset);
	}
	const expectedAssets = [
		PI_RELEASE_MANIFEST,
		PI_RELEASE_CHECKSUMS,
		PI_RELEASE_INSTALLER,
		...NATIVE_PLATFORMS.map((platform) => `prime-agent-pi-${tag.slice(4)}-${platform}.tar.gz`),
	];
	if (expectedAssets.some((file) => !assets.get(file))) return undefined;
	return { identity, tag, assetBaseUrl, assets };
}

async function readJson(response: Response): Promise<unknown> {
	return response.json().catch((error: unknown) => {
		if (error instanceof SyntaxError) return undefined;
		throw error;
	});
}

async function fetchReleaseManifest(
	{ tag, assetBaseUrl, assets }: NonNullable<ReturnType<typeof parseReleaseCandidate>>,
	request: typeof fetch,
	signal: AbortSignal,
): Promise<DiscoveredPiRelease | undefined> {
	const response = await request(`${assetBaseUrl}/${PI_RELEASE_MANIFEST}`, { signal });
	if (!response.ok) return undefined;
	const manifest = parsePiReleaseManifest(await readJson(response));
	if (manifest?.tag !== tag) return undefined;
	const payloads = [manifest.installer, ...manifest.binaries];
	if (
		payloads.some(({ file, sha256 }) => {
			const digest = assets.get(file)?.digest;
			if (typeof digest !== "string") return false;
			const normalized = digest.toLowerCase();
			return normalized.startsWith("sha256:") && normalized !== `sha256:${sha256}`;
		})
	)
		return undefined;
	return { ...manifest, assetBaseUrl };
}
