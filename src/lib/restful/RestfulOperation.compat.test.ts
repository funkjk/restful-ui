import { describe, expect, it } from "vitest";
import type { OpenAPI } from "openapi-types";
import {
  createRestfulOperation,
  joinUrlPath,
  OperationParameter,
  resolvePrimarySchemaType,
} from "./RestfulOperation";
import { AbstractRequestSettingApplyPlugin, type RequestSetting } from "./BuiltInPlugins";
import { EmptyRestfulPlugin, type ExecutePluginChain } from "./RestfulPlugin";
import { parseToApiResponse } from "./apiFetch";

class StaticRequestSettingPlugin extends AbstractRequestSettingApplyPlugin {
  constructor(private readonly setting: RequestSetting) {
    super();
  }
  getRequestSetting(): RequestSetting {
    return this.setting;
  }
}

describe("RestfulOperation Vercel & Supabase compatibility", () => {
  it("joins base URL and path without duplicate slashes", () => {
    expect(joinUrlPath("https://proj.supabase.co/rest/v1/", "/todos")).toBe(
      "https://proj.supabase.co/rest/v1/todos",
    );
    expect(joinUrlPath("/", "/todos")).toBe("/todos");
    expect(joinUrlPath("https://api.vercel.com", "/v9/projects")).toBe(
      "https://api.vercel.com/v9/projects",
    );
  });

  it("resolves OpenAPI 3.1 nullable array types", () => {
    expect(resolvePrimarySchemaType(["integer", "null"])).toBe("integer");
    expect(resolvePrimarySchemaType(["null", "boolean"])).toBe("boolean");
    expect(resolvePrimarySchemaType("string")).toBe("string");
  });

  it("handles PostgREST Swagger 2.0 basePath override and header/query parameters", async () => {
    const postgrestDoc = {
      swagger: "2.0",
      info: { title: "PostgREST", version: "12" },
      host: "proj.supabase.co",
      basePath: "/",
      paths: {
        "/todos": {
          parameters: [
            { name: "Prefer", in: "header", type: "string" },
          ],
          get: {
            parameters: [
              { name: "select", in: "query", type: "string" },
              { name: "completed", in: "query", type: "boolean" },
            ],
            responses: { "200": { description: "OK" } },
          },
        },
      },
    } as unknown as OpenAPI.Document;

    let capturedUrl = "";
    let capturedHeaders: Record<string, string> = {};
    const capturePlugin = new (class extends EmptyRestfulPlugin {
      async doExecute(
        _op: any,
        _chain: ExecutePluginChain,
        _params: any,
        input: RequestInfo | URL,
        init?: RequestInit,
      ) {
        capturedUrl = String(input);
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        return { ok: true, status: 200, url: capturedUrl };
      }
    })();

    const op = createRestfulOperation(
      new OperationParameter("/todos", "get", []),
      postgrestDoc,
      [
        new StaticRequestSettingPlugin({
          headers: [],
          basePath: "https://proj.supabase.co/rest/v1",
          useProxy: false,
        }),
        capturePlugin,
      ],
    );

    expect(op.getParameters().map((p) => `${p.in}:${p.name}`)).toEqual([
      "header:Prefer",
      "query:select",
      "query:completed",
    ]);

    await op.execute({
      Prefer: "count=exact",
      select: "id,title",
      completed: false,
    });

    expect(capturedUrl).toBe(
      "https://proj.supabase.co/rest/v1/todos?select=id%2Ctitle&completed=false",
    );
    expect(capturedHeaders.Prefer).toBe("count=exact");
  });

  it("handles empty 204/201 JSON responses without throwing", async () => {
    const res = new Response("", {
      status: 201,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
    const parsed = await parseToApiResponse(res);
    expect(parsed.ok).toBe(true);
    expect(parsed.status).toBe(201);
    expect(parsed.responseBody).toBeNull();
  });
});
