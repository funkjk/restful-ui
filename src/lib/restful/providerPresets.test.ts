import { describe, expect, it } from "vitest";
import {
  applyPresetToRequestSettings,
  buildSupabaseManagementPreset,
  buildSupabasePostgrestPreset,
  buildVercelPreset,
  normalizeSupabaseProjectUrl,
  SUPABASE_MANAGEMENT_API_BASE_URL,
  SUPABASE_MANAGEMENT_OPENAPI_URL,
  VERCEL_API_BASE_URL,
  VERCEL_OPENAPI_URL,
} from "./providerPresets";

describe("providerPresets", () => {
  it("builds Vercel REST API preset with PAT and teamId", () => {
    const preset = buildVercelPreset({
      token: "Bearer vercel_pat_123",
      teamId: "team_abc",
    });
    expect(preset.openApiUrl).toBe(VERCEL_OPENAPI_URL);
    expect(preset.useProxyForSpec).toBe(true);
    expect(preset.requestSettingsPatch.basePath).toBe(VERCEL_API_BASE_URL);
    expect(preset.requestSettingsPatch.useProxy).toBe(true);
    expect(preset.requestSettingsPatch.additionalQueryParameter).toBe("teamId=team_abc");
    expect(preset.requestSettingsPatch.security?.bearer?.token).toEqual({
      value: "vercel_pat_123",
      persist: false,
    });
  });

  it("builds Supabase Management API preset", () => {
    const preset = buildSupabaseManagementPreset({ token: "sbp_test_token" });
    expect(preset.openApiUrl).toBe(SUPABASE_MANAGEMENT_OPENAPI_URL);
    expect(preset.useProxyForSpec).toBe(true);
    expect(preset.requestSettingsPatch.basePath).toBe(SUPABASE_MANAGEMENT_API_BASE_URL);
    expect(preset.requestSettingsPatch.security?.bearer?.token).toEqual({
      value: "sbp_test_token",
      persist: false,
    });
  });

  describe("normalizeSupabaseProjectUrl", () => {
    it("accepts a bare project ref", () => {
      expect(normalizeSupabaseProjectUrl("abcdefghijkl")).toEqual({
        projectUrl: "https://abcdefghijkl.supabase.co",
        projectRef: "abcdefghijkl",
      });
    });

    it("accepts a hosted supabase URL with path suffix", () => {
      expect(
        normalizeSupabaseProjectUrl("https://myproj1234.supabase.co/rest/v1/"),
      ).toEqual({
        projectUrl: "https://myproj1234.supabase.co",
        projectRef: "myproj1234",
      });
    });

    it("accepts a self-hosted supabase URL without projectRef", () => {
      expect(normalizeSupabaseProjectUrl("http://localhost:54321")).toEqual({
        projectUrl: "http://localhost:54321",
        projectRef: undefined,
      });
    });

    it("rejects empty or invalid input", () => {
      expect("error" in normalizeSupabaseProjectUrl("")).toBe(true);
      expect("error" in normalizeSupabaseProjectUrl("ab")).toBe(true);
    });
  });

  describe("buildSupabasePostgrestPreset", () => {
    it("builds direct PostgREST preset with apikey, default bearer, Prefer, and custom schema", () => {
      const result = buildSupabasePostgrestPreset({
        projectInput: "abcdefghijkl",
        apiKey: "anon-key-123",
        schema: "app_schema",
        preferRepresentation: true,
      });
      expect("error" in result).toBe(false);
      if ("error" in result) return;

      expect(result.openApiUrl).toBe("https://abcdefghijkl.supabase.co/rest/v1/");
      expect(result.useProxyForSpec).toBe(false);
      expect(result.documentHeaders).toEqual({
        apikey: "anon-key-123",
        Authorization: "Bearer anon-key-123",
        "Accept-Profile": "app_schema",
      });
      expect(result.requestSettingsPatch.basePath).toBe(
        "https://abcdefghijkl.supabase.co/rest/v1",
      );
      expect(result.requestSettingsPatch.headers).toEqual([
        { name: "Prefer", value: "return=representation" },
        { name: "Accept-Profile", value: "app_schema" },
        { name: "Content-Profile", value: "app_schema" },
      ]);
      expect(result.requestSettingsPatch.security).toEqual({
        apiKeys: [{ name: "apikey", in: "header", value: "anon-key-123", persist: false }],
        bearer: { token: { value: "anon-key-123", persist: false } },
      });
    });

    it("uses user JWT for Bearer while keeping apikey header", () => {
      const result = buildSupabasePostgrestPreset({
        projectInput: "abcdefghijkl",
        apiKey: "anon-key-123",
        bearerToken: "user-jwt-456",
      });
      expect("error" in result).toBe(false);
      if ("error" in result) return;

      expect(result.requestSettingsPatch.security?.bearer?.token?.value).toBe("user-jwt-456");
      expect(result.requestSettingsPatch.security?.apiKeys?.[0]?.value).toBe("anon-key-123");
    });

    it("supports fetching database OpenAPI spec via Supabase Management API", () => {
      const result = buildSupabasePostgrestPreset({
        projectInput: "abcdefghijkl",
        apiKey: "anon-key-123",
        specSource: "management",
        managementToken: "sbp_pat_999",
        schema: "analytics",
      });
      expect("error" in result).toBe(false);
      if ("error" in result) return;

      expect(result.openApiUrl).toBe(
        "https://api.supabase.com/v1/projects/abcdefghijkl/database/openapi?schema=analytics",
      );
      expect(result.useProxyForSpec).toBe(true);
      expect(result.documentHeaders).toEqual({ Authorization: "Bearer sbp_pat_999" });
      expect(result.requestSettingsPatch.basePath).toBe(
        "https://abcdefghijkl.supabase.co/rest/v1",
      );
    });

    it("returns error when Management API schema source lacks PAT", () => {
      const result = buildSupabasePostgrestPreset({
        projectInput: "abcdefghijkl",
        apiKey: "anon-key-123",
        specSource: "management",
      });
      expect("error" in result).toBe(true);
    });
  });

  it("resets previous API headers and credentials when applying a new preset", () => {
    const merged = applyPresetToRequestSettings(
      {
        headers: [{ name: "X-Old", value: "1" }],
        additionalQueryParameter: "old=1",
        basePath: "https://old.example.com",
        useProxy: false,
        proxyBaseUrl: "https://proxy.example.com",
        security: {
          bearer: { token: { value: "old-token", persist: false } },
        },
      },
      buildVercelPreset({ token: "new-token" }).requestSettingsPatch,
    );

    expect(merged.proxyBaseUrl).toBe("https://proxy.example.com");
    expect(merged.headers).toEqual([]);
    expect(merged.additionalQueryParameter).toBe("");
    expect(merged.basePath).toBe(VERCEL_API_BASE_URL);
    expect(merged.security?.bearer?.token?.value).toBe("new-token");
  });
});
