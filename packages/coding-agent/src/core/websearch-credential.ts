import type { AuthStorage } from "./auth-storage.js";
import { resolveConfigValue } from "./resolve-config-value.js";
import type { WebSearchProvider } from "./settings-manager.js";

// Credential slots shared by /login, bundled discovery and kernel setup.
export const WEBSEARCH_SKILL_NAME = "websearch";
export const SERPER_CREDENTIAL_ID = "serper";
export const SERPER_CREDENTIAL_NAME = "Serper (web search)";
export const SERPER_ENV_VAR = "SERPER_API_KEY";

export const ECO_CREDENTIAL_ID = "service:websearch:eco";
export const ECO_CREDENTIAL_NAME = "You.com Eco (web search)";
export const ECO_ENV_VAR = "YOU_API_KEY";
export const WEBSEARCH_PROVIDER_ENV_VAR = "PRIME_AGENT_WEBSEARCH_PROVIDER";

export function getWebsearchKeyEnvVar(provider: WebSearchProvider): string {
	return provider === "eco" ? ECO_ENV_VAR : SERPER_ENV_VAR;
}

export function resolveWebsearchApiKey(authStorage: AuthStorage, provider: WebSearchProvider): string | undefined {
	const ambientKey = process.env[getWebsearchKeyEnvVar(provider)]?.trim();
	if (ambientKey) {
		return ambientKey;
	}
	const credential = authStorage.get(provider === "eco" ? ECO_CREDENTIAL_ID : SERPER_CREDENTIAL_ID);
	if (credential?.type !== "api_key") {
		return undefined;
	}
	return resolveConfigValue(credential.key)?.trim() || undefined;
}
