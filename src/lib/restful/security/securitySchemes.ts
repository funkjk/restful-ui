import type { OpenAPI, OpenAPIV2, OpenAPIV3 } from "openapi-types";
import type { RequestSettings } from "$lib/types/request-config";
import type { OAuth2Status } from "./SecurityApplyPlugin";

export type DetectedSecurityScheme =
  | {
      kind: "bearer";
      schemeName: string;
      bearerFormat?: string;
      description?: string;
    }
  | {
      kind: "apiKey";
      schemeName: string;
      name: string;
      in: "header" | "query";
      description?: string;
    }
  | {
      kind: "oauth2";
      schemeName: string;
      authorizationUrl: string;
      tokenUrl: string;
      scopes: Record<string, string>;
      description?: string;
    };

/** Remove a redundant leading "Bearer " prefix if pasted by the user. */
export function normalizeBearerToken(raw: string | undefined): string {
  if (!raw) {
    return "";
  }
  return raw.trim().replace(/^bearer\s+/i, "").trim();
}

/** Collect Bearer, API Key, and OAuth2 authorization code schemes from an OpenAPI document. */
export function detectSecuritySchemes(
  document: OpenAPI.Document | undefined,
): DetectedSecurityScheme[] {
  if (!document) {
    return [];
  }
  const schemes: DetectedSecurityScheme[] = [];

  if ("openapi" in document) {
    const definitions = (document as OpenAPIV3.Document).components?.securitySchemes ?? {};
    for (const [schemeName, scheme] of Object.entries(definitions)) {
      if (!scheme || "$ref" in scheme) {
        continue;
      }
      if (scheme.type === "http" && scheme.scheme?.toLowerCase() === "bearer") {
        schemes.push({
          kind: "bearer",
          schemeName,
          bearerFormat: scheme.bearerFormat,
          description: scheme.description,
        });
      } else if (
        scheme.type === "apiKey" &&
        (scheme.in === "header" || scheme.in === "query")
      ) {
        schemes.push({
          kind: "apiKey",
          schemeName,
          name: scheme.name,
          in: scheme.in,
          description: scheme.description,
        });
      } else if (scheme.type === "oauth2" && scheme.flows?.authorizationCode) {
        const flow = scheme.flows.authorizationCode;
        schemes.push({
          kind: "oauth2",
          schemeName,
          authorizationUrl: flow.authorizationUrl,
          tokenUrl: flow.tokenUrl,
          scopes: flow.scopes ?? {},
          description: scheme.description,
        });
      }
    }
    return schemes;
  }

  const swaggerDefs = (document as OpenAPIV2.Document).securityDefinitions ?? {};
  for (const [schemeName, scheme] of Object.entries(swaggerDefs)) {
    if (!scheme) {
      continue;
    }
    if (
      scheme.type === "apiKey" &&
      (scheme.in === "header" || scheme.in === "query")
    ) {
      schemes.push({
        kind: "apiKey",
        schemeName,
        name: scheme.name,
        in: scheme.in,
        description: scheme.description,
      });
    } else if (scheme.type === "oauth2" && scheme.flow === "accessCode") {
      schemes.push({
        kind: "oauth2",
        schemeName,
        authorizationUrl: scheme.authorizationUrl,
        tokenUrl: scheme.tokenUrl,
        scopes: scheme.scopes ?? {},
        description: scheme.description,
      });
    }
  }
  return schemes;
}

const AUTH_HEADER_NAMES = new Set(["authorization", "apikey", "x-api-key"]);

/** Build a name -> value map of configured Custom Secrets for CEL and template evaluation. */
export function buildSecretsMap(
  settings: RequestSettings | undefined,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const entry of settings?.security?.secrets ?? []) {
    const name = entry.name.trim();
    if (!name) {
      continue;
    }
    result[name] = entry.value;
  }
  return result;
}

/** Convert a secrets map into template interpolation keys ("secrets.<name>"). */
export function buildSecretTemplateVariables(
  secrets: Record<string, string>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [name, value] of Object.entries(secrets)) {
    result[`secrets.${name}`] = value;
  }
  return result;
}

/** Return true if any credential (Bearer, Custom Secret, OAuth2, or manual auth header) is configured. */
export function hasConfiguredCredentials(
  settings: RequestSettings | undefined,
  oauthStatus?: OAuth2Status,
): boolean {
  if (oauthStatus === "connected") {
    return true;
  }
  if (!settings) {
    return false;
  }
  if (normalizeBearerToken(settings.security?.bearer?.token?.value)) {
    return true;
  }
  if (
    settings.security?.secrets?.some(
      (entry) => entry.name.trim().length > 0 && entry.value.trim().length > 0,
    )
  ) {
    return true;
  }
  return (settings.headers ?? []).some(
    (h) =>
      AUTH_HEADER_NAMES.has(h.name.trim().toLowerCase()) &&
      h.value.trim().length > 0,
  );
}
