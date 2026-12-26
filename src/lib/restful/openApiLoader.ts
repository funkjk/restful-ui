import * as SwaggerParser from "@apidevtools/swagger-parser";
import yaml from "js-yaml";
import type { OpenAPI } from "openapi-types";
import type { RequestSettings } from "$lib/types/request-config";
import { buildSecretsMap, normalizeBearerToken } from "./security/securitySchemes";
import { interpolateKnownSecrets } from "./variables/interpolate";

export interface LoadOpenApiOptions {
  documentUrl?: string;
  documentRaw?: string;
  documentHeaders?: Record<string, string>;
  fetchFunction?: typeof fetch;
  /** Disable resolving external $ref URLs (recommended for server-side loading). */
  allowExternalRefs?: boolean;
}

/** Parse raw JSON or YAML OpenAPI text into a plain document object. */
export function parseOpenApiText(text: string): OpenAPI.Document {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error("OpenAPI document is empty");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    try {
      parsed = yaml.load(trimmed);
    } catch (yamlError) {
      const message = yamlError instanceof Error ? yamlError.message : String(yamlError);
      throw new Error(`Failed to parse OpenAPI document as JSON or YAML: ${message}`);
    }
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("OpenAPI document must be a JSON or YAML object");
  }

  const candidate = parsed as Record<string, unknown>;
  if (!("openapi" in candidate) && !("swagger" in candidate) && !("paths" in candidate)) {
    throw new Error("Document does not appear to be an OpenAPI or Swagger specification");
  }

  return parsed as OpenAPI.Document;
}

/**
 * Load and dereference an OpenAPI (2.0 / 3.0 / 3.1) document from a URL or raw string.
 * Supports custom request headers (for authenticated specs)
 * and safely ignores circular $ref cycles so large specs remain JSON-serializable.
 */
export async function loadOpenApiDocument(
  options: LoadOpenApiOptions,
): Promise<OpenAPI.Document> {
  const parser = new SwaggerParser.default();
  const allowExternalRefs = options.allowExternalRefs ?? true;
  const dereferenceOptions = {
    resolve: {
      file: false as const,
      external: allowExternalRefs,
    },
    dereference: {
      circular: "ignore" as const,
    },
  };

  if (options.documentUrl) {
    const fetchFn = options.fetchFunction ?? fetch;
    const headers: Record<string, string> = {
      Accept: "application/json, application/yaml, text/yaml, */*",
      ...(options.documentHeaders ?? {}),
    };
    const response = await fetchFn(options.documentUrl, { headers });
    const text = await response.text();
    if (!response.ok) {
      const snippet = text.trim().slice(0, 200);
      const detail = snippet ? `: ${snippet}` : "";
      throw new Error(
        `Failed to load OpenAPI spec (${response.status} ${response.statusText})${detail}`,
      );
    }

    const parsed = parseOpenApiText(text);
    try {
      return await parser.dereference(parsed as any, dereferenceOptions);
    } catch (error) {
      // Fallback to URL-based dereference when the document contains external relative $refs
      // and external refs are explicitly allowed with no custom authentication headers.
      if (
        allowExternalRefs &&
        (!options.documentHeaders || Object.keys(options.documentHeaders).length === 0)
      ) {
        return await parser.dereference(options.documentUrl, dereferenceOptions);
      }
      throw error;
    }
  }

  if (options.documentRaw) {
    const parsed = parseOpenApiText(options.documentRaw);
    return await parser.dereference(parsed as any, dereferenceOptions);
  }

  throw new Error("Either documentUrl or documentRaw must be provided");
}

/**
 * Build HTTP headers for fetching an OpenAPI document from current RequestSettings.
 * Manual headers (with `${secrets.<name>}` resolved) take precedence over Security Bearer token.
 */
export function buildDocumentFetchHeaders(
  requestSettings: RequestSettings | undefined,
  baseHeaders?: Record<string, string>,
): Record<string, string> | undefined {
  const headers: Record<string, string> = {};
  const secretsMap = buildSecretsMap(requestSettings);
  const hasHeader = (targetName: string): boolean => {
    const lower = targetName.toLowerCase();
    return Object.keys(headers).some((k) => k.toLowerCase() === lower);
  };

  for (const h of requestSettings?.headers ?? []) {
    const name = h.name.trim();
    const rawValue = h.value.trim();
    if (!name || !rawValue) {
      continue;
    }
    const resolvedValue = interpolateKnownSecrets(rawValue, secretsMap);
    if (resolvedValue.trim()) {
      headers[name] = resolvedValue;
    }
  }

  const bearer = normalizeBearerToken(requestSettings?.security?.bearer?.token?.value);
  if (bearer && !hasHeader("authorization")) {
    headers.Authorization = `Bearer ${bearer}`;
  }

  for (const [name, value] of Object.entries(baseHeaders ?? {})) {
    if (name.trim() && value.trim() && !hasHeader(name)) {
      headers[name.trim()] = value.trim();
    }
  }

  return Object.keys(headers).length > 0 ? headers : undefined;
}
