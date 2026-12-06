export type ResponseFieldKind = "primitive" | "null" | "array" | "object";

export interface ResponseFieldEntry {
	key: string;
	value: unknown;
	kind: ResponseFieldKind;
	preview: string;
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function formatFieldPreview(value: unknown): string {
	if (value === null) {
		return "null";
	}
	if (value === undefined) {
		return "";
	}
	if (Array.isArray(value)) {
		return `${value.length} ${value.length === 1 ? "item" : "items"}`;
	}
	if (typeof value === "object") {
		const count = Object.keys(value as Record<string, unknown>).length;
		return `${count} ${count === 1 ? "field" : "fields"}`;
	}
	return String(value);
}

export function extractDetailEntries(
	record: Record<string, unknown>,
): ResponseFieldEntry[] {
	return Object.entries(record).map(([key, value]) => {
		let kind: ResponseFieldKind = "primitive";
		if (value === null || value === undefined) {
			kind = "null";
		} else if (Array.isArray(value)) {
			kind = "array";
		} else if (typeof value === "object") {
			kind = "object";
		}
		return {
			key,
			value,
			kind,
			preview: formatFieldPreview(value),
		};
	});
}
