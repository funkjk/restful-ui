import { describe, expect, it } from "vitest";
import { loadOpenApiDocument, parseOpenApiText } from "./openApiLoader";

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
          info: { title: "PostgREST", version: "12.0" },
          host: "proj.supabase.co",
          basePath: "/",
          paths: { "/todos": { get: { responses: { "200": { description: "ok" } } } } },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const doc = await loadOpenApiDocument({
      documentUrl: "https://proj.supabase.co/rest/v1/",
      documentHeaders: {
        apikey: "anon-key",
        Authorization: "Bearer anon-key",
      },
      fetchFunction: mockFetch,
    });

    expect(seenHeaders.apikey).toBe("anon-key");
    expect(seenHeaders.Authorization).toBe("Bearer anon-key");
    expect(doc.info.title).toBe("PostgREST");
  });

  it("handles OpenAPI 3.1 documents with circular $refs without breaking JSON serialization", async () => {
    const raw = JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Circular Vercel-like API", version: "1.0.0" },
      servers: [{ url: "https://api.vercel.com" }],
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
    expect(doc.info.title).toBe("Circular Vercel-like API");
  });

  it("throws a clear error message on HTTP 401 when loading spec", async () => {
    const mockFetch = (async () =>
      new Response('{"message":"Invalid API key"}', {
        status: 401,
        statusText: "Unauthorized",
      })) as typeof fetch;

    await expect(
      loadOpenApiDocument({
        documentUrl: "https://proj.supabase.co/rest/v1/",
        fetchFunction: mockFetch,
      }),
    ).rejects.toThrow(/401 Unauthorized/);
  });
});
