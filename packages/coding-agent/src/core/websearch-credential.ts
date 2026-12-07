import type { AuthStorage } from "./auth-storage.js";
import { resolveConfigValue } from "./resolve-config-value.js";

// Shared identifiers for the bundled websearch skill's Serper credential, used by
// the /login UI (auth.json key) and the kernel env injection.
export const WEBSEARCH_SKILL_NAME = "websearch";
export const SERPER_CREDENTIAL_ID = "serper";
export const SERPER_CREDENTIAL_NAME = "Serper (web search)";
export const SERPER_ENV_VAR = "SERPER_API_KEY";

export function resolveWebsearchApiKey(authStorage: AuthStorage): string | undefined {
	const ambientKey = process.env[SERPER_ENV_VAR]?.trim();
	if (ambientKey) {
		return ambientKey;
	}
	const credential = authStorage.get(SERPER_CREDENTIAL_ID);
	if (credential?.type !== "api_key") {
		return undefined;
	}
	return resolveConfigValue(credential.key)?.trim() || undefined;
}
