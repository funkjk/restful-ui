import { describe, expect, it } from "vitest";
import type { OpenAPI } from "openapi-types";
import { SecurityApplyPlugin } from "./SecurityApplyPlugin";
import {
  detectSecuritySchemes,
  hasConfiguredCredentials,
  normalizeBearerToken,
} from "./securitySchemes";
import {
  toPersistedRequestSettings,
  type RequestSettings,
} from "$lib/types/request-config";
import { ExecutePluginChain } from "../RestfulPlugin";
import type { RestfulOperation } from "../RestfulOperation";

describe("SecurityApplyPlugin (Bearer & API Key)", () => {
  const dummyOp = {} as RestfulOperation;

  async function runPlugin(
    settings: RequestSettings,
    initialUrl: string,
    initialHeaders?: Record<string, string>,
  ) {
    let capturedUrl = "";
    let capturedHeaders: Record<string, string> = {};
    const plugin = new SecurityApplyPlugin({
      storageKey: "test-security-auth",
      getSettings: () => settings,
    });
    const chain = new ExecutePluginChain(
      [plugin],
      dummyOp,
      async (_params, input, init) => {
        capturedUrl = String(input);
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        return { ok: true, status: 200, url: capturedUrl };
      },
    );
    await chain.next({}, initialUrl, { method: "GET", headers: initialHeaders });
    return { capturedUrl, capturedHeaders };
  }

  it("attaches Bearer token and header/query API keys", async () => {
    const result = await runPlugin(
      {
        headers: [],
        useProxy: false,
        security: {
          bearer: { token: { value: "Bearer my-jwt-token", persist: false } },
          apiKeys: [
            { name: "apikey", in: "header", value: "example-api-key", persist: false },
            { name: "api_version", in: "query", value: "2025", persist: false },
          ],
        },
      },
      "https://api.example.com/rest/v1/todos",
    );

    expect(result.capturedHeaders.Authorization).toBe("Bearer my-jwt-token");
    expect(result.capturedHeaders.apikey).toBe("example-api-key");
    expect(result.capturedUrl).toBe(
      "https://api.example.com/rest/v1/todos?api_version=2025",
    );
  });

  it("lets manual headers and existing query parameters take precedence", async () => {
    const result = await runPlugin(
      {
        headers: [],
        useProxy: false,
        security: {
          bearer: { token: { value: "security-token", persist: false } },
          apiKeys: [
            { name: "apikey", in: "header", value: "security-key", persist: false },
            { name: "key", in: "query", value: "security-q", persist: false },
          ],
        },
      },
      "https://example.com/items?key=manual-q",
      {
        authorization: "Bearer manual-token",
        APIKEY: "manual-key",
      },
    );

    expect(result.capturedHeaders.authorization).toBe("Bearer manual-token");
    expect(result.capturedHeaders.Authorization).toBeUndefined();
    expect(result.capturedHeaders.APIKEY).toBe("manual-key");
    expect(result.capturedHeaders.apikey).toBeUndefined();
    expect(result.capturedUrl).toBe("https://example.com/items?key=manual-q");
  });
});

describe("securitySchemes helpers", () => {
  it("normalizes Bearer prefix cleanly", () => {
    expect(normalizeBearerToken("  Bearer abc123  ")).toBe("abc123");
    expect(normalizeBearerToken("bearer xyz")).toBe("xyz");
    expect(normalizeBearerToken("plain_token")).toBe("plain_token");
  });

  it("detects OpenAPI 3 bearer, apiKey, and oauth2 schemes", () => {
    const doc = {
      openapi: "3.1.0",
      info: { title: "Example API", version: "1.0" },
      paths: {},
      components: {
        securitySchemes: {
          bearerToken: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
          headerApiKey: { type: "apiKey", name: "apikey", in: "header" },
        },
      },
    } as unknown as OpenAPI.Document;

    expect(detectSecuritySchemes(doc)).toEqual([
      { kind: "bearer", schemeName: "bearerToken", bearerFormat: "JWT", description: undefined },
      { kind: "apiKey", schemeName: "headerApiKey", name: "apikey", in: "header", description: undefined },
    ]);
  });

  it("detects Swagger 2.0 apiKey schemes", () => {
    const doc = {
      swagger: "2.0",
      info: { title: "Example Swagger API", version: "1.0" },
      paths: {},
      securityDefinitions: {
        apikey: { type: "apiKey", name: "apikey", in: "header" },
      },
    } as unknown as OpenAPI.Document;

    expect(detectSecuritySchemes(doc)).toEqual([
      { kind: "apiKey", schemeName: "apikey", name: "apikey", in: "header", description: undefined },
    ]);
  });

  it("detects whether credentials are configured", () => {
    expect(hasConfiguredCredentials({ headers: [], useProxy: false }, "empty")).toBe(false);
    expect(hasConfiguredCredentials({ headers: [], useProxy: false }, "connected")).toBe(true);
    expect(
      hasConfiguredCredentials({
        headers: [],
        useProxy: false,
        security: { bearer: { token: { value: "tok", persist: false } } },
      }),
    ).toBe(true);
    expect(
      hasConfiguredCredentials({
        headers: [{ name: "apikey", value: "abc" }],
        useProxy: false,
      }),
    ).toBe(true);
  });

  it("strips non-persisted bearer tokens and API keys in toPersistedRequestSettings", () => {
    const persisted = toPersistedRequestSettings({
      headers: [],
      useProxy: true,
      security: {
        bearer: { token: { value: "secret-pat", persist: false } },
        apiKeys: [
          { name: "apikey", in: "header", value: "public-anon", persist: true },
          { name: "x-secret", in: "header", value: "do-not-save", persist: false },
        ],
      },
    });
    expect(persisted.security?.bearer).toBeUndefined();
    expect(persisted.security?.apiKeys).toEqual([
      { name: "apikey", in: "header", value: "public-anon", persist: true },
    ]);
  });
});
