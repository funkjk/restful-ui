import { describe, expect, it, vi } from "vitest";
import type {
	ServerConfig,
	ServerConfigResponse,
} from "$lib/restful/config-server/ServerSupport";
import {
	decryptServerConfigForClient,
	encryptServerConfigForClient,
} from "./clientConfigCrypto";
import {
	prepareKeyRotationPlan,
	rotateSavedConfigsEncryptionKey,
	type KeyRotationProgress,
} from "./keyRotation";

const FAST_OPTIONS = { iterations: 1000 };

function makeConfig(serverName: string, secretValue?: string): ServerConfig {
	return {
		openApiUrl: `https://${serverName}.example.com/oas.yaml`,
		serverName,
		serverVersion: "1.0.0",
		timeout: 10000,
		maxRetries: 3,
		requestSettings: {
			headers: secretValue
				? [{ name: "Authorization", value: secretValue, persist: true }]
				: [{ name: "Accept", value: "application/json" }],
			useProxy: false,
		},
	};
}

function makeRecord(id: string, config: ServerConfig): ServerConfigResponse {
	return {
		configurationId: id,
		createdAt: new Date("2026-01-01T00:00:00Z"),
		updatedAt: new Date("2026-01-02T00:00:00Z"),
		config,
	};
}

describe("keyRotation", () => {
	it("rotates all configs encrypted with the current key and skips configs using another key", async () => {
		const cfg1 = await encryptServerConfigForClient(
			makeConfig("api-one", "Bearer secret-1"),
			"old-key",
			FAST_OPTIONS,
		);
		const cfg2 = await encryptServerConfigForClient(
			makeConfig("api-two", "Bearer secret-2"),
			"old-key",
			FAST_OPTIONS,
		);
		const cfgOther = await encryptServerConfigForClient(
			makeConfig("api-other", "Bearer other-secret"),
			"third-party-key",
			FAST_OPTIONS,
		);
		const cfgPublic = makeConfig("api-public");

		const store = new Map<string, ServerConfigResponse>([
			["c1", makeRecord("c1", cfg1)],
			["c2", makeRecord("c2", cfg2)],
			["c3", makeRecord("c3", cfgOther)],
			["c4", makeRecord("c4", cfgPublic)],
		]);

		const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			if (!init?.method || init.method === "GET") {
				return new Response(JSON.stringify(Array.from(store.values())), {
					status: 200,
					headers: { "Content-Type": "application/json" },
				});
			}
			if (init.method === "PUT") {
				const id = url.split("/").pop()!;
				const nextCfg = JSON.parse(String(init.body)) as ServerConfig;
				const existing = store.get(id)!;
				store.set(id, { ...existing, config: nextCfg });
				return new Response(JSON.stringify({ success: true }), {
					status: 200,
					headers: { "Content-Type": "application/json" },
				});
			}
			return new Response(null, { status: 405 });
		});

		const progressEvents: KeyRotationProgress[] = [];
		const result = await rotateSavedConfigsEncryptionKey({
			oldPassphrase: "old-key",
			newPassphrase: "new-key",
			configsEndpoint: "/api/configs",
			fetchFn: fetchMock as unknown as typeof fetch,
			cryptoOptions: FAST_OPTIONS,
			onProgress: (p) => progressEvents.push(p),
		});

		expect(result.status).toBe("rotated");
		expect(result.rotatedCount).toBe(2);
		expect(result.skipped).toHaveLength(1);
		expect(result.skipped[0]).toMatchObject({
			configurationId: "c3",
			serverName: "api-other",
			matchesNewKey: false,
		});
		expect(result.failedSaves).toHaveLength(0);

		// Rotated configs decrypt cleanly with the new key
		const dec1 = await decryptServerConfigForClient(
			store.get("c1")!.config,
			"new-key",
			FAST_OPTIONS,
		);
		const dec2 = await decryptServerConfigForClient(
			store.get("c2")!.config,
			"new-key",
			FAST_OPTIONS,
		);
		expect(dec1.requestSettings.headers[0].value).toBe("Bearer secret-1");
		expect(dec2.requestSettings.headers[0].value).toBe("Bearer secret-2");

		// Unrelated configs were not touched
		expect(store.get("c3")!.config).toEqual(cfgOther);
		expect(store.get("c4")!.config).toEqual(cfgPublic);

		// Progress reported fetching, reencrypting, and saving
		expect(progressEvents.some((p) => p.phase === "fetching")).toBe(true);
		expect(progressEvents.some((p) => p.phase === "reencrypting")).toBe(true);
		expect(progressEvents.some((p) => p.phase === "saving")).toBe(true);
	});

	it("returns local_only and detects matchesNewKey when configs were already rotated on another device", async () => {
		const alreadyRotated = await encryptServerConfigForClient(
			makeConfig("synced-api", "Bearer synced"),
			"new-key",
			FAST_OPTIONS,
		);

		const fetchMock = vi.fn(async () => {
			return new Response(JSON.stringify([makeRecord("c1", alreadyRotated)]), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		});

		const result = await rotateSavedConfigsEncryptionKey({
			oldPassphrase: "stale-old-key",
			newPassphrase: "new-key",
			configsEndpoint: "/api/configs",
			fetchFn: fetchMock as unknown as typeof fetch,
			cryptoOptions: FAST_OPTIONS,
		});

		expect(result.status).toBe("local_only");
		expect(result.rotatedCount).toBe(0);
		expect(result.skipped).toHaveLength(1);
		expect(result.skipped[0].matchesNewKey).toBe(true);
		// Only GET was invoked, no PUT calls
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("returns local_only when there are no encrypted configs or user is unauthenticated (401)", async () => {
		const fetch401 = vi.fn(async () => new Response(null, { status: 401 }));
		const res401 = await rotateSavedConfigsEncryptionKey({
			oldPassphrase: "old-key",
			newPassphrase: "new-key",
			configsEndpoint: "/api/configs",
			fetchFn: fetch401 as unknown as typeof fetch,
			cryptoOptions: FAST_OPTIONS,
		});
		expect(res401.status).toBe("local_only");
		expect(res401.rotatedCount).toBe(0);

		const fetchPublicOnly = vi.fn(
			async () =>
				new Response(JSON.stringify([makeRecord("c1", makeConfig("public"))]), {
					status: 200,
				}),
		);
		const resPublic = await rotateSavedConfigsEncryptionKey({
			oldPassphrase: "old-key",
			newPassphrase: "new-key",
			configsEndpoint: "/api/configs",
			fetchFn: fetchPublicOnly as unknown as typeof fetch,
			cryptoOptions: FAST_OPTIONS,
		});
		expect(resPublic.status).toBe("local_only");
		expect(resPublic.rotatedCount).toBe(0);
	});

	it("rolls back already-saved configs when a later PUT fails", async () => {
		const cfg1 = await encryptServerConfigForClient(
			makeConfig("api-1", "Bearer s1"),
			"old-key",
			FAST_OPTIONS,
		);
		const cfg2 = await encryptServerConfigForClient(
			makeConfig("api-2", "Bearer s2"),
			"old-key",
			FAST_OPTIONS,
		);

		const store = new Map<string, ServerConfigResponse>([
			["c1", makeRecord("c1", cfg1)],
			["c2", makeRecord("c2", cfg2)],
		]);

		let putCalls = 0;
		const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			if (!init?.method || init.method === "GET") {
				return new Response(JSON.stringify(Array.from(store.values())), {
					status: 200,
				});
			}
			putCalls += 1;
			const id = url.split("/").pop()!;
			// Fail on the 2nd PUT (c2), succeed on 1st PUT (c1) and rollback PUT (c1)
			if (putCalls === 2) {
				return new Response(JSON.stringify({ error: "Database unavailable" }), {
					status: 500,
				});
			}
			const nextCfg = JSON.parse(String(init.body)) as ServerConfig;
			store.set(id, { ...store.get(id)!, config: nextCfg });
			return new Response(JSON.stringify({ success: true }), { status: 200 });
		});

		const result = await rotateSavedConfigsEncryptionKey({
			oldPassphrase: "old-key",
			newPassphrase: "new-key",
			configsEndpoint: "/api/configs",
			fetchFn: fetchMock as unknown as typeof fetch,
			cryptoOptions: FAST_OPTIONS,
		});

		expect(result.status).toBe("rolled_back");
		expect(result.rotatedCount).toBe(0);
		expect(result.failedSaves).toEqual([
			{
				configurationId: "c2",
				serverName: "api-2",
				reason: "Database unavailable",
			},
		]);
		expect(result.rollbackFailures).toHaveLength(0);

		// c1 was restored back to the original old-key ciphertext
		const dec1Old = await decryptServerConfigForClient(
			store.get("c1")!.config,
			"old-key",
			FAST_OPTIONS,
		);
		expect(dec1Old.requestSettings.headers[0].value).toBe("Bearer s1");
	});

	it("reports partial_failure when rollback also fails", async () => {
		const cfg1 = await encryptServerConfigForClient(
			makeConfig("api-1", "Bearer s1"),
			"old-key",
			FAST_OPTIONS,
		);
		const cfg2 = await encryptServerConfigForClient(
			makeConfig("api-2", "Bearer s2"),
			"old-key",
			FAST_OPTIONS,
		);

		let putCalls = 0;
		const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
			if (!init?.method || init.method === "GET") {
				return new Response(
					JSON.stringify([makeRecord("c1", cfg1), makeRecord("c2", cfg2)]),
					{ status: 200 },
				);
			}
			putCalls += 1;
			if (putCalls === 1) {
				return new Response(JSON.stringify({ success: true }), { status: 200 });
			}
			// Both c2 save and c1 rollback fail
			throw new Error("Network offline");
		});

		const result = await rotateSavedConfigsEncryptionKey({
			oldPassphrase: "old-key",
			newPassphrase: "new-key",
			configsEndpoint: "/api/configs",
			fetchFn: fetchMock as unknown as typeof fetch,
			cryptoOptions: FAST_OPTIONS,
		});

		expect(result.status).toBe("partial_failure");
		expect(result.rotatedCount).toBe(1);
		expect(result.leftRotatedNames).toEqual(["api-1"]);
		expect(result.failedSaves).toHaveLength(1);
		expect(result.rollbackFailures).toHaveLength(1);
	});

	it("throws when fetching saved configs fails with a server error", async () => {
		const fetchMock = vi.fn(
			async () =>
				new Response(JSON.stringify({ error: "Internal failure" }), {
					status: 500,
				}),
		);

		await expect(
			rotateSavedConfigsEncryptionKey({
				oldPassphrase: "old-key",
				newPassphrase: "new-key",
				configsEndpoint: "/api/configs",
				fetchFn: fetchMock as unknown as typeof fetch,
				cryptoOptions: FAST_OPTIONS,
			}),
		).rejects.toThrow(/Failed to fetch saved configurations: Internal failure/);
	});

	it("prepares rotation plan accurately in isolation", async () => {
		const cfg1 = await encryptServerConfigForClient(
			makeConfig("api-1", "Bearer s1"),
			"old-key",
			FAST_OPTIONS,
		);
		const plan = await prepareKeyRotationPlan(
			[makeRecord("c1", cfg1)],
			"old-key",
			"new-key",
			{ cryptoOptions: FAST_OPTIONS },
		);
		expect(plan.encryptedCount).toBe(1);
		expect(plan.rotatable).toHaveLength(1);
		expect(plan.skipped).toHaveLength(0);
	});
});
