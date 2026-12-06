import { describe, expect, it } from "vitest";
import {
	extractDetailEntries,
	formatFieldPreview,
	isPlainRecord,
} from "./responseDetail";

describe("responseDetail helpers", () => {
	it("distinguishes plain objects from arrays and primitives", () => {
		expect(isPlainRecord({ id: 1 })).toBe(true);
		expect(isPlainRecord([])).toBe(false);
		expect(isPlainRecord(null)).toBe(false);
		expect(isPlainRecord("hello")).toBe(false);
	});

	it("extracts typed entries with readable previews", () => {
		const entries = extractDetailEntries({
			id: "prod-01",
			active: true,
			empty: null,
			tags: ["a", "b"],
			meta: { owner: "ops" },
		});

		expect(entries).toEqual([
			{ key: "id", value: "prod-01", kind: "primitive", preview: "prod-01" },
			{ key: "active", value: true, kind: "primitive", preview: "true" },
			{ key: "empty", value: null, kind: "null", preview: "null" },
			{ key: "tags", value: ["a", "b"], kind: "array", preview: "2 items" },
			{ key: "meta", value: { owner: "ops" }, kind: "object", preview: "1 field" },
		]);
	});

	it("formats singular and plural counts cleanly", () => {
		expect(formatFieldPreview([1])).toBe("1 item");
		expect(formatFieldPreview([1, 2])).toBe("2 items");
		expect(formatFieldPreview({ a: 1, b: 2 })).toBe("2 fields");
	});
});
