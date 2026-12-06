import { describe, expect, it } from "vitest";
import { getHttpMethodStyle, normalizeHttpMethod } from "./httpMethodStyle";

describe("httpMethodStyle", () => {
	it("normalizes HTTP method names", () => {
		expect(normalizeHttpMethod(" GET ")).toBe("get");
		expect(normalizeHttpMethod("Post")).toBe("post");
		expect(normalizeHttpMethod(undefined)).toBe("");
	});

	it("returns distinct semantic styles for core REST methods", () => {
		expect(getHttpMethodStyle("GET").badge).toContain("blue");
		expect(getHttpMethodStyle("POST").badge).toContain("emerald");
		expect(getHttpMethodStyle("PUT").badge).toContain("amber");
		expect(getHttpMethodStyle("PATCH").badge).toContain("violet");
		expect(getHttpMethodStyle("DELETE").badge).toContain("rose");
	});

	it("falls back to neutral style for unknown methods", () => {
		expect(getHttpMethodStyle("CUSTOM").badge).toContain("zinc");
		expect(getHttpMethodStyle(null).badge).toContain("zinc");
	});
});
