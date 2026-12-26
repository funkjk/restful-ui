import { afterEach, describe, expect, it, vi } from "vitest";
import type { OpenAPI } from "openapi-types";
import {
  createRestfulOperation,
  joinUrlPath,
  OperationParameter,
  resolvePrimarySchemaType,
} from "./RestfulOperation";
import {
  AbstractRequestSettingApplyPlugin,
  UseRestfulUIProxyPlugin,
  type RequestSetting,
} from "./BuiltInPlugins";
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

describe("RestfulOperation OpenAPI compatibility", () => {
  it("joins base URL and path without duplicate slashes", () => {
    expect(joinUrlPath("https://api.example.com/rest/v1/", "/todos")).toBe(
      "https://api.example.com/rest/v1/todos",
    );
    expect(joinUrlPath("/", "/todos")).toBe("/todos");
    expect(joinUrlPath("https://api.example.com", "/v9/projects")).toBe(
      "https://api.example.com/v9/projects",
    );
  });

  it("resolves OpenAPI 3.1 nullable array types", () => {
    expect(resolvePrimarySchemaType(["integer", "null"])).toBe("integer");
    expect(resolvePrimarySchemaType(["null", "boolean"])).toBe("boolean");
    expect(resolvePrimarySchemaType("string")).toBe("string");
  });

  it("handles Swagger 2.0 basePath override and header/query parameters", async () => {
    const swaggerDoc = {
      swagger: "2.0",
      info: { title: "Sample Swagger API", version: "1.0" },
      host: "api.example.com",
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
      swaggerDoc,
      [
        new StaticRequestSettingPlugin({
          headers: [],
          basePath: "https://api.example.com/rest/v1",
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
      "https://api.example.com/rest/v1/todos?select=id%2Ctitle&completed=false",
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

  describe("JSON body serialization through proxy plugin", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("serializes JSON request bodies as strings when sending via UseRestfulUIProxyPlugin", async () => {
      let capturedUrl = "";
      let capturedInit: RequestInit | undefined;
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          capturedUrl = String(input);
          capturedInit = init;
          return new Response(JSON.stringify({ statusCode: 100, message: "success" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }),
      );

      class StaticProxyPlugin extends UseRestfulUIProxyPlugin {
        getProxyUrl(): string {
          return "/api/proxy";
        }
      }

      const oasDoc = {
        openapi: "3.0.3",
        info: { title: "SwitchBot API", version: "1.1" },
        servers: [{ url: "https://api.switch-bot.com/v1.1" }],
        paths: {
          "/devices/{deviceId}/commands": {
            post: {
              parameters: [{ name: "deviceId", in: "path", required: true, schema: { type: "string" } }],
              requestBody: {
                required: true,
                content: {
                  "application/json": {
                    schema: {
                      type: "object",
                      properties: {
                        command: { type: "string" },
                        parameter: { type: "string" },
                        commandType: { type: "string" },
                      },
                    },
                  },
                },
              },
              responses: { "200": { description: "OK" } },
            },
          },
        },
      } as unknown as OpenAPI.Document;

      const op = createRestfulOperation(
        new OperationParameter("/devices/{deviceId}/commands", "post", []),
        oasDoc,
        [new StaticProxyPlugin()],
      );

      const response = await op.execute({
        deviceId: "01-test",
        requestBody: JSON.stringify({
          command: "turnOn",
          parameter: "default",
          commandType: "command",
        }),
      });

      expect(response.ok).toBe(true);
      expect(capturedUrl).toBe(
        "/api/proxy/" + encodeURIComponent("https://api.switch-bot.com/v1.1/devices/01-test/commands"),
      );
      expect(typeof capturedInit?.body).toBe("string");
      expect(JSON.parse(capturedInit?.body as string)).toEqual({
        command: "turnOn",
        parameter: "default",
        commandType: "command",
      });
    });
  });
});
