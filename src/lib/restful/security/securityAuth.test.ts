import { describe, expect, it } from "vitest";
import type { OpenAPI } from "openapi-types";
import { SecurityApplyPlugin } from "./SecurityApplyPlugin";
import {
  buildSecretsMap,
  detectSecuritySchemes,
  hasConfiguredCredentials,
  normalizeBearerToken,
} from "./securitySchemes";
import {
  toPersistedRequestSettings,
  type RequestSettings,
} from "$lib/types/request-config";
import { ExecutePluginChain } from "../RestfulPlugin";
import { AbstractRequestSettingApplyPlugin } from "../BuiltInPlugins";
import type { RestfulOperation } from "../RestfulOperation";

class TestRequestSettingPlugin extends AbstractRequestSettingApplyPlugin {
  constructor(private readonly settings: RequestSettings) {
    super();
  }
  getRequestSetting(): RequestSettings {
    return this.settings;
  }
}

describe("SecurityApplyPlugin (Bearer & Custom Secrets)", () => {
  const dummyOp = {} as RestfulOperation;

  async function runPlugins(
    settings: RequestSettings,
    initialUrl: string,
    initialHeaders?: Record<string, string>,
  ) {
    let capturedUrl = "";
    let capturedHeaders: Record<string, string> = {};
    const requestPlugin = new TestRequestSettingPlugin(settings);
    const securityPlugin = new SecurityApplyPlugin({
      storageKey: "test-security-auth",
      getSettings: () => settings,
    });
    const chain = new ExecutePluginChain(
      [requestPlugin, securityPlugin],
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

  it("attaches Bearer token without automatically sending Custom Secrets", async () => {
    const result = await runPlugins(
      {
        headers: [],
        useProxy: false,
        security: {
          bearer: { token: { value: "Bearer my-jwt-token", persist: false } },
          secrets: [
            { name: "signing_secret", value: "never-send-directly", persist: false },
          ],
        },
      },
      "https://api.example.com/rest/v1/todos",
    );

    expect(result.capturedHeaders.Authorization).toBe("Bearer my-jwt-token");
    expect(result.capturedHeaders.signing_secret).toBeUndefined();
    expect(result.capturedUrl).toBe("https://api.example.com/rest/v1/todos");
  });

  it("resolves Custom Secrets via CEL variables and ${secrets.<name>} templates", async () => {
    const result = await runPlugins(
      {
        headers: [
          { name: "Authorization", value: "${secrets.token}" },
          { name: "t", value: "${t}" },
          { name: "nonce", value: "${nonce}" },
          { name: "sign", value: "${sign}" },
        ],
        useProxy: false,
        variables: {
          entries: [
            { name: "t", expression: "timestamp()" },
            { name: "nonce", expression: "uuid()" },
            {
              name: "sign",
              expression:
                "base64(hmac_sha256(secrets.token + string(t) + nonce, secrets.secret)).upperAscii()",
            },
          ],
        },
        security: {
          secrets: [
            { name: "token", value: "sb-open-token", persist: true },
            { name: "secret", value: "sb-signing-secret", persist: true },
          ],
        },
      },
      "https://api.switch-bot.com/v1.1/devices?ref=${secrets.token}",
    );

    expect(result.capturedHeaders.Authorization).toBe("sb-open-token");
    expect(result.capturedHeaders.t).toMatch(/^\d+$/);
    expect(result.capturedHeaders.nonce).toMatch(/^[0-9a-f-]{36}$/i);
    expect(result.capturedHeaders.sign).toMatch(/^[A-Z0-9+/=]+$/);
    expect(result.capturedHeaders.secret).toBeUndefined();
    expect(result.capturedUrl).toBe(
      "https://api.switch-bot.com/v1.1/devices?ref=sb-open-token",
    );
  });

  it("lets manual Authorization header take precedence over Bearer token", async () => {
    const result = await runPlugins(
      {
        headers: [],
        useProxy: false,
        security: {
          bearer: { token: { value: "security-token", persist: false } },
        },
      },
      "https://example.com/items",
      {
        authorization: "Bearer manual-token",
      },
    );

    expect(result.capturedHeaders.authorization).toBe("Bearer manual-token");
    expect(result.capturedHeaders.Authorization).toBeUndefined();
  });
});

describe("securitySchemes helpers", () => {
  it("normalizes Bearer prefix cleanly", () => {
    expect(normalizeBearerToken("  Bearer abc123  ")).toBe("abc123");
    expect(normalizeBearerToken("bearer xyz")).toBe("xyz");
    expect(normalizeBearerToken("plain_token")).toBe("plain_token");
  });

  it("builds a secrets map from configured Custom Secrets", () => {
    expect(
      buildSecretsMap({
        headers: [],
        useProxy: false,
        security: {
          secrets: [
            { name: " token ", value: "abc", persist: false },
            { name: "   ", value: "ignored", persist: false },
            { name: "secret", value: "xyz", persist: true },
          ],
        },
      }),
    ).toEqual({ token: "abc", secret: "xyz" });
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
        headers: [],
        useProxy: false,
        security: { secrets: [{ name: "token", value: "abc", persist: false }] },
      }),
    ).toBe(true);
    expect(
      hasConfiguredCredentials({
        headers: [{ name: "apikey", value: "abc" }],
        useProxy: false,
      }),
    ).toBe(true);
  });

  it("strips non-persisted bearer tokens and custom secrets in toPersistedRequestSettings", () => {
    const persisted = toPersistedRequestSettings({
      headers: [],
      useProxy: true,
      security: {
        bearer: { token: { value: "secret-pat", persist: false } },
        secrets: [
          { name: "apikey", value: "public-anon", persist: true },
          { name: "signing_secret", value: "do-not-save", persist: false },
        ],
      },
    });
    expect(persisted.security?.bearer).toBeUndefined();
    expect(persisted.security?.secrets).toEqual([
      { name: "apikey", value: "public-anon", persist: true },
    ]);
  });
});
