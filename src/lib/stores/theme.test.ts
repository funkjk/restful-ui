import { describe, expect, it } from "vitest";
import {
	nextThemePreference,
	parseThemePreference,
	resolveTheme,
} from "./theme";

describe("theme store helpers", () => {
	it("parses valid preferences and defaults invalid values to system", () => {
		expect(parseThemePreference("light")).toBe("light");
		expect(parseThemePreference("dark")).toBe("dark");
		expect(parseThemePreference("system")).toBe("system");
		expect(parseThemePreference("unknown")).toBe("system");
		expect(parseThemePreference(null)).toBe("system");
	});

	it("resolves theme based on preference and system setting", () => {
		expect(resolveTheme("light", true)).toBe("light");
		expect(resolveTheme("dark", false)).toBe("dark");
		expect(resolveTheme("system", true)).toBe("dark");
		expect(resolveTheme("system", false)).toBe("light");
	});

	it("cycles theme preference cleanly", () => {
		expect(nextThemePreference("system")).toBe("light");
		expect(nextThemePreference("light")).toBe("dark");
		expect(nextThemePreference("dark")).toBe("system");
	});
});
