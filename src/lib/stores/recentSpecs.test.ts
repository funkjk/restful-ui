import { describe, expect, it } from "vitest";
import { addRecentSpecEntry, inferSpecLabelFromUrl } from "./recentSpecs";

describe("recentSpecs helpers", () => {
	it("infers a readable label from a spec URL", () => {
		expect(
			inferSpecLabelFromUrl("https://petstore.swagger.io/v2/swagger.json"),
		).toBe("petstore.swagger.io / swagger.json");
	});

	it("deduplicates by URL and caps entries to 8", () => {
		let list = addRecentSpecEntry([], {
			url: "https://example.com/a.yaml",
			useProxy: false,
		});
		list = addRecentSpecEntry(list, {
			url: "https://example.com/b.yaml",
			useProxy: true,
		});
		list = addRecentSpecEntry(list, {
			url: "https://example.com/a.yaml",
			useProxy: true,
		});

		expect(list).toHaveLength(2);
		expect(list[0].url).toBe("https://example.com/a.yaml");
		expect(list[0].useProxy).toBe(true);

		for (let i = 0; i < 10; i++) {
			list = addRecentSpecEntry(list, {
				url: `https://example.com/spec-${i}.json`,
				useProxy: false,
			});
		}
		expect(list).toHaveLength(8);
	});
});
