import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
	DEFAULT_MAX_RETRIES,
	DEFAULT_SERVER_VERSION,
	DEFAULT_TIMEOUT_MS,
	MAX_CONFIG_UPLOAD_BYTES,
	parseUploadedServerConfig,
	validateConfigUploadFile,
} from "./configImport";
import { MAX_RAW_SPEC_BYTES, PASTED_SPEC_LABEL } from "./specSource";

describe("validateConfigUploadFile", () => {
	it("accepts valid json files within size limit", () => {
		expect(validateConfigUploadFile({ name: "serverConfig.json", size: 1024 })).toBeNull();
		expect(validateConfigUploadFile({ name: "MY-CONFIG.JSON", size: 2048 })).toBeNull();
	});

	it("rejects non-json files and oversized files", () => {
		expect(validateConfigUploadFile({ name: "config.yaml", size: 100 })).toMatch(/\.json/i);
		expect(
			validateConfigUploadFile({
				name: "huge.json",
				size: MAX_CONFIG_UPLOAD_BYTES + 1,
			}),
		).toMatch(/3MB/);
	});
});

describe("parseUploadedServerConfig", () => {
	it("parses downloaded ServerConfig JSON with defaults and migrations", () => {
		const json = JSON.stringify({
			openApiUrl: "https://api.example.com/oas.yaml",
			serverName: "My Workspace",
			useProxy: true,
			requestSettings: {
				basePath: "https://api.example.com",
				headers: [{ name: "Accept", value: "application/json" }],
				useProxy: true,
			},
			favorites: [{ path: "/items", method: "get", label: "Items" }],
		});

		const result = parseUploadedServerConfig(json, "serverConfig.json");
		expect("config" in result).toBe(true);
		if (!("config" in result)) return;

		expect(result.warnings).toEqual([]);
		expect(result.config.serverName).toBe("My Workspace");
		expect(result.config.serverVersion).toBe(DEFAULT_SERVER_VERSION);
		expect(result.config.timeout).toBe(DEFAULT_TIMEOUT_MS);
		expect(result.config.maxRetries).toBe(DEFAULT_MAX_RETRIES);
		expect(result.config.requestSettings.useProxy).toBe(true);
		expect(result.config.favorites?.length).toBe(1);
	});

	it("supports wrapped ServerConfigResponse shape and inline documents", () => {
		const json = JSON.stringify({
			configurationId: "old-id",
			config: {
				openApiDocumentRaw: '{"openapi":"3.0.0","paths":{}}',
				requestSettings: { headers: [], useProxy: false },
			},
		});

		const result = parseUploadedServerConfig(json, "my-api.json");
		expect("config" in result).toBe(true);
		if (!("config" in result)) return;

		expect(result.config.serverName).toBe("my-api");
		expect(result.config.openApiDocumentLabel).toBe(PASTED_SPEC_LABEL);
		expect(result.config.openApiUrl).toBeUndefined();
	});

	it("reports warnings when sensitive credentials will be stripped on save", () => {
		const json = JSON.stringify({
			serverName: "Secured API",
			openApiUrl: "https://api.example.com/oas.json",
			requestSettings: {
				headers: [{ name: "Authorization", value: "Bearer raw-token" }],
				useProxy: false,
				security: {
					bearer: { token: { value: "pat-123", persist: false } },
					apiKeys: [
						{ name: "apikey", in: "header", value: "k1", persist: false },
					],
				},
			},
		});

		const result = parseUploadedServerConfig(json);
		expect("config" in result).toBe(true);
		if (!("config" in result)) return;

		expect(result.warnings.length).toBe(3);
	});

	it("rejects invalid JSON, missing OpenAPI source, and oversized inline docs", () => {
		expect("error" in parseUploadedServerConfig("")).toBe(true);
		expect("error" in parseUploadedServerConfig("{not-json")).toBe(true);
		expect("error" in parseUploadedServerConfig("[]")).toBe(true);
		expect(
			"error" in parseUploadedServerConfig(JSON.stringify({ serverName: "Only Name" })),
		).toBe(true);
		expect(
			"error" in
				parseUploadedServerConfig(
					JSON.stringify({
						serverName: "Oversized",
						openApiDocumentRaw: "a".repeat(MAX_RAW_SPEC_BYTES + 1),
					}),
				),
		).toBe(true);
	});

	it.each([
		"vercel-rest-api.json",
		"supabase-management-api.json",
		"supabase-postgrest.json",
	])("parses bundled sample config template %s without errors or warnings", (fileName) => {
		const raw = readFileSync(
			resolve(process.cwd(), "static/configs", fileName),
			"utf-8",
		);
		const result = parseUploadedServerConfig(raw, fileName);
		expect("config" in result).toBe(true);
		if (!("config" in result)) return;
		expect(result.warnings).toEqual([]);
		expect(result.config.serverName.length).toBeGreaterThan(0);
		expect(result.config.openApiUrl).toBeTruthy();
	});
});
