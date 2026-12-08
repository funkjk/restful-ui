import type { RequestHeader, RequestSettings } from "$lib/types/request-config";
import { normalizeBearerToken } from "./security/securitySchemes";

export type ProviderPresetId =
  | "vercel"
  | "supabase-management"
  | "supabase-postgrest";

export type SupabasePostgrestSpecSource = "postgrest" | "management";

export interface ProviderLaunchPayload {
  presetId: ProviderPresetId;
  label: string;
  openApiUrl: string;
  useProxyForSpec: boolean;
  documentHeaders?: Record<string, string>;
  requestSettingsPatch: Partial<RequestSettings>;
}

export const VERCEL_OPENAPI_URL = "https://openapi.vercel.sh/";
export const VERCEL_API_BASE_URL = "https://api.vercel.com";
export const SUPABASE_MANAGEMENT_OPENAPI_URL = "https://api.supabase.com/api/v1-json";
export const SUPABASE_MANAGEMENT_API_BASE_URL = "https://api.supabase.com";

export interface VercelPresetOptions {
  token?: string;
  teamId?: string;
  useProxy?: boolean;
}

export function buildVercelPreset(
  options: VercelPresetOptions = {},
): ProviderLaunchPayload {
  const token = normalizeBearerToken(options.token);
  const teamId = options.teamId?.trim() ?? "";
  const useProxy = options.useProxy ?? true;

  const requestSettingsPatch: Partial<RequestSettings> = {
    basePath: VERCEL_API_BASE_URL,
    useProxy,
    headers: [],
    additionalQueryParameter: teamId
      ? `teamId=${encodeURIComponent(teamId)}`
      : "",
    security: token
      ? { bearer: { token: { value: token, persist: false } } }
      : undefined,
  };

  return {
    presetId: "vercel",
    label: "Vercel REST API",
    openApiUrl: VERCEL_OPENAPI_URL,
    useProxyForSpec: useProxy,
    requestSettingsPatch,
  };
}

export interface SupabaseManagementPresetOptions {
  token?: string;
  useProxy?: boolean;
}

export function buildSupabaseManagementPreset(
  options: SupabaseManagementPresetOptions = {},
): ProviderLaunchPayload {
  const token = normalizeBearerToken(options.token);
  const useProxy = options.useProxy ?? true;

  const requestSettingsPatch: Partial<RequestSettings> = {
    basePath: SUPABASE_MANAGEMENT_API_BASE_URL,
    useProxy,
    headers: [],
    additionalQueryParameter: "",
    security: token
      ? { bearer: { token: { value: token, persist: false } } }
      : undefined,
  };

  return {
    presetId: "supabase-management",
    label: "Supabase Management API",
    openApiUrl: SUPABASE_MANAGEMENT_OPENAPI_URL,
    useProxyForSpec: useProxy,
    requestSettingsPatch,
  };
}

export type NormalizedSupabaseProject =
  | { projectUrl: string; projectRef?: string }
  | { error: string };

const PROJECT_REF_PATTERN = /^[a-z0-9-]{4,63}$/i;
const SUPABASE_HOST_PATTERN = /^([a-z0-9-]+)\.supabase\.(co|in|red)$/i;

/**
 * Normalize either a Supabase project ref (e.g. "abcdefghijkl")
 * or a project URL (e.g. "https://abcdefghijkl.supabase.co" or self-hosted URL).
 */
export function normalizeSupabaseProjectUrl(
  rawInput: string,
): NormalizedSupabaseProject {
  const trimmed = rawInput.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return { error: "Project ref or URL is required" };
  }

  if (!trimmed.includes("://") && !trimmed.includes(".") && !trimmed.includes(":")) {
    if (!PROJECT_REF_PATTERN.test(trimmed)) {
      return { error: "Invalid Supabase project ref" };
    }
    return {
      projectUrl: `https://${trimmed}.supabase.co`,
      projectRef: trimmed,
    };
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { error: "Invalid Supabase project URL" };
  }
  if (!parsed.hostname) {
    return { error: "Invalid Supabase project URL" };
  }

  const hostMatch = parsed.hostname.match(SUPABASE_HOST_PATTERN);
  return {
    projectUrl: parsed.origin,
    projectRef: hostMatch?.[1],
  };
}

export interface SupabasePostgrestPresetOptions {
  projectInput: string;
  apiKey?: string;
  bearerToken?: string;
  schema?: string;
  preferRepresentation?: boolean;
  specSource?: SupabasePostgrestSpecSource;
  managementToken?: string;
  useProxy?: boolean;
}

export function buildSupabasePostgrestPreset(
  options: SupabasePostgrestPresetOptions,
): ProviderLaunchPayload | { error: string } {
  const normalized = normalizeSupabaseProjectUrl(options.projectInput);
  if ("error" in normalized) {
    return normalized;
  }

  const apiKey = options.apiKey?.trim() ?? "";
  const effectiveBearer = normalizeBearerToken(options.bearerToken) || apiKey;
  const schema = options.schema?.trim() || "public";
  const preferRepresentation = options.preferRepresentation ?? true;
  const specSource = options.specSource ?? "postgrest";
  const useProxy = options.useProxy ?? false;
  const restBaseUrl = `${normalized.projectUrl}/rest/v1`;

  let openApiUrl = `${restBaseUrl}/`;
  let useProxyForSpec = useProxy;
  let documentHeaders: Record<string, string> | undefined;

  if (specSource === "management") {
    const pat = normalizeBearerToken(options.managementToken);
    if (!normalized.projectRef) {
      return {
        error:
          "Fetching schema via Management API requires a hosted Supabase project ref",
      };
    }
    if (!pat) {
      return {
        error: "Supabase Personal Access Token is required to fetch schema via Management API",
      };
    }
    const query =
      schema && schema !== "public"
        ? `?schema=${encodeURIComponent(schema)}`
        : "";
    openApiUrl = `${SUPABASE_MANAGEMENT_API_BASE_URL}/v1/projects/${encodeURIComponent(normalized.projectRef)}/database/openapi${query}`;
    useProxyForSpec = true;
    documentHeaders = {
      Authorization: `Bearer ${pat}`,
    };
  } else {
    const headers: Record<string, string> = {};
    if (apiKey) {
      headers.apikey = apiKey;
    }
    if (effectiveBearer) {
      headers.Authorization = `Bearer ${effectiveBearer}`;
    }
    if (schema && schema !== "public") {
      headers["Accept-Profile"] = schema;
    }
    if (Object.keys(headers).length > 0) {
      documentHeaders = headers;
    }
  }

  const headers: RequestHeader[] = [];
  if (preferRepresentation) {
    headers.push({ name: "Prefer", value: "return=representation" });
  }
  if (schema && schema !== "public") {
    headers.push({ name: "Accept-Profile", value: schema });
    headers.push({ name: "Content-Profile", value: schema });
  }

  const security: RequestSettings["security"] = {};
  if (apiKey) {
    security.apiKeys = [
      {
        name: "apikey",
        in: "header",
        value: apiKey,
        persist: false,
      },
    ];
  }
  if (effectiveBearer) {
    security.bearer = {
      token: {
        value: effectiveBearer,
        persist: false,
      },
    };
  }

  return {
    presetId: "supabase-postgrest",
    label: normalized.projectRef
      ? `Supabase Data API (${normalized.projectRef})`
      : `Supabase Data API (${new URL(normalized.projectUrl).host})`,
    openApiUrl,
    useProxyForSpec,
    documentHeaders,
    requestSettingsPatch: {
      basePath: restBaseUrl,
      useProxy,
      headers,
      additionalQueryParameter: "",
      security: Object.keys(security).length > 0 ? security : undefined,
    },
  };
}

/**
 * Apply a provider preset patch cleanly without carrying over previous API headers or credentials.
 */
export function applyPresetToRequestSettings(
  current: RequestSettings,
  patch: Partial<RequestSettings>,
): RequestSettings {
  return {
    headers: patch.headers ?? [],
    additionalQueryParameter: patch.additionalQueryParameter ?? "",
    basePath: patch.basePath ?? "",
    useProxy: patch.useProxy ?? current.useProxy,
    proxyBaseUrl: patch.proxyBaseUrl ?? current.proxyBaseUrl,
    variables: undefined,
    security: patch.security,
  };
}
