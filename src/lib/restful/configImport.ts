import type { ServerConfig } from "$lib/restful/config-server/ServerSupport";
import { validateOpenApiSource } from "$lib/restful/config-server/ServerSupport";
import {
	MAX_RAW_SPEC_BYTES,
	PASTED_SPEC_LABEL,
} from "$lib/restful/specSource";
import { normalizeBearerToken } from "$lib/restful/security/securitySchemes";
import { migrateFavorites } from "$lib/restful/favorite";
import { migrateLinkMappings } from "$lib/restful/linkMapping";
import {
	isSensitiveHeaderName,
	type ApiKeyAuthSettings,
	type OAuth2PkceSettings,
	type RequestHeader,
	type RequestSettings,
	type RequestVariables,
	type SecuritySettings,
} from "$lib/types/request-config";
import { getDefaultProxyBaseUrl } from "$lib/utils/proxy";

export const DEFAULT_SERVER_VERSION = "1.0.0";
export const DEFAULT_TIMEOUT_MS = 10000;
export const DEFAULT_MAX_RETRIES = 3;
/** Allow inline OpenAPI documents up to 2MB plus config metadata overhead. */
export const MAX_CONFIG_UPLOAD_BYTES = MAX_RAW_SPEC_BYTES + 1024 * 1024;

export type ConfigUploadParseResult =
	| { config: ServerConfig; warnings: string[] }
	| { error: string };

export function validateConfigUploadFile(file: {
	name: string;
	size: number;
}): string | null {
	if (!file.name.toLowerCase().endsWith(".json")) {
		return "Only .json configuration files are supported";
	}
	if (file.size > MAX_CONFIG_UPLOAD_BYTES) {
		return "Configuration file exceeds 3MB limit";
	}
	return null;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function deriveFallbackServerName(
	fileName?: string,
	openApiUrl?: string,
	openApiDocumentLabel?: string,
): string {
	if (fileName) {
		const stripped = fileName.trim().replace(/\.json$/i, "");
		if (stripped) {
			return stripped;
		}
	}
	if (openApiDocumentLabel?.trim()) {
		return openApiDocumentLabel.trim();
	}
	if (openApiUrl?.trim()) {
		try {
			return new URL(openApiUrl.trim()).hostname || "Imported API";
		} catch {
			return "Imported API";
		}
	}
	return "";
}

function normalizeHeaders(raw: unknown): RequestHeader[] {
	if (!Array.isArray(raw)) {
		return [];
	}
	const result: RequestHeader[] = [];
	for (const item of raw) {
		if (!isPlainRecord(item) || typeof item.name !== "string") {
			continue;
		}
		const name = item.name.trim();
		if (!name) {
			continue;
		}
		const value = typeof item.value === "string" ? item.value : "";
		result.push({
			name,
			value,
			...(typeof item.persist === "boolean" ? { persist: item.persist } : {}),
		});
	}
	return result;
}

function normalizeVariables(raw: unknown): RequestVariables | undefined {
	if (!isPlainRecord(raw) || !Array.isArray(raw.entries)) {
		return undefined;
	}
	const entries = raw.entries
		.filter(
			(entry): entry is Record<string, unknown> =>
				isPlainRecord(entry) &&
				typeof entry.name === "string" &&
				typeof entry.expression === "string" &&
				entry.name.trim().length > 0,
		)
		.map((entry) => ({
			name: (entry.name as string).trim(),
			expression: entry.expression as string,
			...(typeof entry.persist === "boolean" ? { persist: entry.persist } : {}),
		}));
	return entries.length > 0 ? { entries } : undefined;
}

function normalizeSecurity(raw: unknown): SecuritySettings | undefined {
	if (!isPlainRecord(raw)) {
		return undefined;
	}
	const security: SecuritySettings = {};

	if (isPlainRecord(raw.bearer) && isPlainRecord(raw.bearer.token)) {
		const tokenVal =
			typeof raw.bearer.token.value === "string"
				? normalizeBearerToken(raw.bearer.token.value)
				: "";
		if (tokenVal) {
			security.bearer = {
				token: {
					value: tokenVal,
					...(typeof raw.bearer.token.persist === "boolean"
						? { persist: raw.bearer.token.persist }
						: {}),
				},
			};
		}
	}

	if (Array.isArray(raw.apiKeys)) {
		const apiKeys: ApiKeyAuthSettings[] = [];
		for (const item of raw.apiKeys) {
			if (
				!isPlainRecord(item) ||
				typeof item.name !== "string" ||
				typeof item.value !== "string"
			) {
				continue;
			}
			const name = item.name.trim();
			const value = item.value.trim();
			if (!name || !value) {
				continue;
			}
			apiKeys.push({
				name,
				in: item.in === "query" ? "query" : "header",
				value,
				...(typeof item.persist === "boolean" ? { persist: item.persist } : {}),
			});
		}
		if (apiKeys.length > 0) {
			security.apiKeys = apiKeys;
		}
	}

	if (isPlainRecord(raw.oauth2Pkce)) {
		security.oauth2Pkce = raw.oauth2Pkce as OAuth2PkceSettings;
	}

	return Object.keys(security).length > 0 ? security : undefined;
}

function collectPersistenceWarnings(settings: RequestSettings): string[] {
	const warnings: string[] = [];

	const unpersistedSensitiveHeaders = settings.headers.filter(
		(h) =>
			h.value.trim().length > 0 &&
			isSensitiveHeaderName(h.name) &&
			h.persist !== true,
	);
	if (unpersistedSensitiveHeaders.length > 0) {
		const names = unpersistedSensitiveHeaders.map((h) => h.name).join(", ");
		warnings.push(
			`Sensitive headers without persist: true (${names}) will be stripped when saved to the server.`,
		);
	}

	if (
		settings.security?.bearer?.token?.value?.trim() &&
		settings.security.bearer.token.persist === false
	) {
		warnings.push(
			"Bearer token has persist: false and will be stripped when saved to the server.",
		);
	}

	const unpersistedApiKeys = (settings.security?.apiKeys ?? []).filter(
		(k) => k.persist === false,
	);
	if (unpersistedApiKeys.length > 0) {
		const names = unpersistedApiKeys.map((k) => k.name).join(", ");
		warnings.push(
			`API keys with persist: false (${names}) will be stripped when saved to the server.`,
		);
	}

	return warnings;
}

/**
 * Parse and normalize an uploaded ServerConfig JSON document (or wrapped ServerConfigResponse).
 */
export function parseUploadedServerConfig(
	rawText: string,
	fileName?: string,
): ConfigUploadParseResult {
	const trimmed = rawText.trim();
	if (!trimmed) {
		return { error: "Configuration JSON is empty" };
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(trimmed);
	} catch (e) {
		const detail = e instanceof Error ? e.message : String(e);
		return { error: `Invalid JSON: ${detail}` };
	}

	if (!isPlainRecord(parsed)) {
		return { error: "Configuration JSON must be an object" };
	}

	// Support both raw ServerConfig and wrapped ServerConfigResponse ({ config: ServerConfig })
	const candidate = isPlainRecord(parsed.config) ? parsed.config : parsed;

	const openApiUrl =
		typeof candidate.openApiUrl === "string"
			? candidate.openApiUrl.trim()
			: "";
	const openApiDocumentRaw =
		typeof candidate.openApiDocumentRaw === "string"
			? candidate.openApiDocumentRaw
			: "";
	const openApiDocumentLabel =
		typeof candidate.openApiDocumentLabel === "string"
			? candidate.openApiDocumentLabel.trim()
			: "";

	const rawRequestSettings = isPlainRecord(candidate.requestSettings)
		? candidate.requestSettings
		: {};

	const useProxy =
		typeof rawRequestSettings.useProxy === "boolean"
			? rawRequestSettings.useProxy
			: typeof candidate.useProxy === "boolean"
				? candidate.useProxy
				: false;

	const proxyBaseUrl =
		typeof rawRequestSettings.proxyBaseUrl === "string" &&
		rawRequestSettings.proxyBaseUrl.trim()
			? rawRequestSettings.proxyBaseUrl.trim()
			: getDefaultProxyBaseUrl();

	const headers = normalizeHeaders(rawRequestSettings.headers);
	const variables = normalizeVariables(rawRequestSettings.variables);
	const security = normalizeSecurity(rawRequestSettings.security);

	const requestSettings: RequestSettings = {
		headers,
		additionalQueryParameter:
			typeof rawRequestSettings.additionalQueryParameter === "string"
				? rawRequestSettings.additionalQueryParameter
				: "",
		basePath:
			typeof rawRequestSettings.basePath === "string"
				? rawRequestSettings.basePath.trim()
				: "",
		useProxy,
		proxyBaseUrl,
		...(variables ? { variables } : {}),
		...(security ? { security } : {}),
	};

	const serverName =
		typeof candidate.serverName === "string" && candidate.serverName.trim()
			? candidate.serverName.trim()
			: deriveFallbackServerName(fileName, openApiUrl, openApiDocumentLabel);

	const serverVersion =
		typeof candidate.serverVersion === "string" &&
		candidate.serverVersion.trim()
			? candidate.serverVersion.trim()
			: DEFAULT_SERVER_VERSION;

	const timeout =
		typeof candidate.timeout === "number" &&
		Number.isFinite(candidate.timeout) &&
		candidate.timeout > 0
			? Math.floor(candidate.timeout)
			: DEFAULT_TIMEOUT_MS;

	const maxRetries =
		typeof candidate.maxRetries === "number" &&
		Number.isFinite(candidate.maxRetries) &&
		candidate.maxRetries > 0
			? Math.floor(candidate.maxRetries)
			: DEFAULT_MAX_RETRIES;

	const linkMappings = Array.isArray(candidate.linkMappings)
		? migrateLinkMappings(candidate.linkMappings)
		: [];
	const favorites = Array.isArray(candidate.favorites)
		? migrateFavorites(candidate.favorites)
		: [];

	const config: ServerConfig = {
		...(openApiUrl ? { openApiUrl } : {}),
		...(openApiDocumentRaw.trim()
			? {
					openApiDocumentRaw,
					openApiDocumentLabel: openApiDocumentLabel || PASTED_SPEC_LABEL,
				}
			: {}),
		useProxy: openApiUrl ? useProxy : false,
		serverName,
		serverVersion,
		timeout,
		maxRetries,
		requestSettings,
		linkMappings,
		favorites,
	};

	try {
		validateOpenApiSource(config);
	} catch (e) {
		return {
			error: e instanceof Error ? e.message : String(e),
		};
	}

	const warnings = collectPersistenceWarnings(requestSettings);
	return { config, warnings };
}
