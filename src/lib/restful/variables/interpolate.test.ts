import { describe, expect, it } from "vitest";
import {
	interpolate,
	interpolateHeaders,
	interpolateKnownSecrets,
} from "./interpolate";

describe("interpolate", () => {
	it("replaces placeholders including secrets.<name>", () => {
		expect(
			interpolate("nonce=${nonce}&t=${ts}&token=${secrets.token}", {
				nonce: "abc",
				ts: "123",
				"secrets.token": "tok-val",
			}),
		).toBe("nonce=abc&t=123&token=tok-val");
	});

	it("throws on unknown variable or secret", () => {
		expect(() => interpolate("x=${missing}", {})).toThrow(
			/Unknown variable/,
		);
		expect(() => interpolate("x=${secrets.missing}", {})).toThrow(
			/Unknown variable/,
		);
	});

	it("interpolates header map", () => {
		expect(
			interpolateHeaders(
				{ Authorization: "${secrets.token}", sign: "${sign}" },
				{ "secrets.token": "tok", sign: "SIG" },
			),
		).toEqual({ Authorization: "tok", sign: "SIG" });
	});

	it("replaces only known secrets in interpolateKnownSecrets", () => {
		expect(
			interpolateKnownSecrets(
				"${secrets.apikey}:${secrets.unknown}:${sign}",
				{ apikey: "sb-key" },
			),
		).toBe("sb-key:${secrets.unknown}:${sign}");
	});
});
