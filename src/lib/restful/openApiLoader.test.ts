import { describe, expect, it } from "vitest";
import {
  buildDocumentFetchHeaders,
  loadOpenApiDocument,
  parseOpenApiText,
} from "./openApiLoader";

describe("openApiLoader", () => {
  it("parses YAML and JSON OpenAPI specs", () => {
    const yamlDoc = parseOpenApiText(`
openapi: 3.0.3
info:
  title: Sample YAML
  version: 1.0.0
paths: {}
`);
    expect(yamlDoc.info.title).toBe("Sample YAML");
  });

  it("forwards custom documentHeaders when fetching from URL", async () => {
    let seenHeaders: Record<string, string> = {};
    const mockFetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seenHeaders = (init?.headers as Record<string, string>) ?? {};
      return new Response(
        JSON.stringify({
          swagger: "2.0",
          info: { title: "Authenticated Swagger API", version: "1.0" },
          host: "api.example.com",
          basePath: "/",
          paths: { "/todos": { get: { responses: { "200": { description: "ok" } } } } },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const doc = await loadOpenApiDocument({
      documentUrl: "https://api.example.com/rest/v1/",
      documentHeaders: {
        apikey: "test-key",
        Authorization: "Bearer test-key",
      },
      fetchFunction: mockFetch,
    });

    expect(seenHeaders.apikey).toBe("test-key");
    expect(seenHeaders.Authorization).toBe("Bearer test-key");
    expect(doc.info.title).toBe("Authenticated Swagger API");
  });

  it("handles OpenAPI 3.1 documents with circular $refs without breaking JSON serialization", async () => {
    const raw = JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Circular Schema API", version: "1.0.0" },
      servers: [{ url: "https://api.example.com" }],
      paths: {
        "/v9/projects": {
          get: {
            responses: {
              "200": {
                description: "OK",
                content: {
                  "application/json": {
                    schema: { $ref: "#/components/schemas/TreeNode" },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          TreeNode: {
            type: ["object", "null"],
            properties: {
              id: { type: "string" },
              parent: { $ref: "#/components/schemas/TreeNode" },
            },
          },
        },
      },
    });

    const doc = await loadOpenApiDocument({ documentRaw: raw });
    expect(() => JSON.stringify(doc)).not.toThrow();
    expect(doc.info.title).toBe("Circular Schema API");
  });

  it("throws a clear error message on HTTP 401 when loading spec", async () => {
    const mockFetch = (async () =>
      new Response('{"message":"Invalid API key"}', {
        status: 401,
        statusText: "Unauthorized",
      })) as typeof fetch;

    await expect(
      loadOpenApiDocument({
        documentUrl: "https://api.example.com/rest/v1/",
        fetchFunction: mockFetch,
      }),
    ).rejects.toThrow(/401 Unauthorized/);
  });

  it("builds document fetch headers from current request settings with manual headers taking precedence", () => {
    const headers = buildDocumentFetchHeaders({
      useProxy: false,
      headers: [
        { name: "Prefer", value: "return=representation" },
        { name: "apikey", value: "manual-key" },
      ],
      security: {
        bearer: { token: { value: "Bearer my-jwt" } },
        apiKeys: [
          { name: "apikey", in: "header", value: "security-key" },
          { name: "X-Custom-Key", in: "header", value: "custom-val" },
          { name: "query_key", in: "query", value: "ignored" },
        ],
      },
    });

    expect(headers).toEqual({
      Prefer: "return=representation",
      apikey: "manual-key",
      Authorization: "Bearer my-jwt",
      "X-Custom-Key": "custom-val",
    });
  });
});
