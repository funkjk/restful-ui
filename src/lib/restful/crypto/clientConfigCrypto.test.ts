import { describe, expect, it } from "vitest";
import type { ServerConfig } from "$lib/restful/config-server/ServerSupport";
import {
	CLIENT_ENCRYPTED_PREFIX,
	decryptClientSecret,
	decryptServerConfigForClient,
	encryptClientSecret,
	encryptServerConfigForClient,
	hasClientEncryptedSecrets,
	hasPersistablePlaintextSecrets,
	hasPlaintextSecrets,
	isClientEncryptedValue,
	reencryptServerConfigForClient,
	stripAllSecretsFromRequestSettings,
} from "./clientConfigCrypto";

const FAST_OPTIONS = { iterations: 1000 };

function sampleConfig(): ServerConfig {
	return {
		openApiUrl: "https://api.example.com/oas.yaml",
		serverName: "my-api",
		serverVersion: "1.0.0",
		timeout: 10000,
		maxRetries: 3,
		requestSettings: {
			headers: [
				{ name: "Accept", value: "application/json" },
				{ name: "Authorization", value: "Bearer header-secret", persist: true },
				{ name: "X-API-Key", value: "ephemeral-secret" },
			],
			additionalQueryParameter: "",
			basePath: "https://api.example.com",
			useProxy: true,
			variables: {
				entries: [
					{ name: "hmacKey", expression: '"secret-expr"', persist: true },
					{ name: "temp", expression: '"drop-me"', persist: false },
				],
			},
			security: {
				bearer: { token: { value: "my-pat-token", persist: true } },
				secrets: [
					{ name: "apikey", value: "api-key-val", persist: true },
					{ name: "tempSecret", value: "temp-val", persist: false },
				],
				oauth2Pkce: {
					clientId: { value: "public-client-id", persist: true },
					refreshToken: { value: "rt-secret", persist: true },
				},
			},
		},
	};
}

describe("clientConfigCrypto (WebCrypto E2EE)", () => {
	it("encrypts and decrypts a secret with PBKDF2 + AES-256-GCM", async () => {
		const cipher = await encryptClientSecret("super-secret", "my-passphrase", FAST_OPTIONS);
		expect(isClientEncryptedValue(cipher)).toBe(true);
		expect(cipher.startsWith(CLIENT_ENCRYPTED_PREFIX)).toBe(true);
		expect(cipher).not.toContain("super-secret");

		const plain = await decryptClientSecret(cipher, "my-passphrase", FAST_OPTIONS);
		expect(plain).toBe("super-secret");

		await expect(
			decryptClientSecret(cipher, "wrong-passphrase", FAST_OPTIONS),
		).rejects.toThrow(/Invalid encryption key/);
	});

	it("encrypts only persisted secrets and decrypts back cleanly", async () => {
		const cfg = sampleConfig();
		expect(hasPlaintextSecrets(cfg.requestSettings)).toBe(true);
		expect(hasPersistablePlaintextSecrets(cfg.requestSettings)).toBe(true);
		expect(hasClientEncryptedSecrets(cfg.requestSettings)).toBe(false);

		const encrypted = await encryptServerConfigForClient(cfg, "vault-pass", FAST_OPTIONS);
		expect(hasClientEncryptedSecrets(encrypted.requestSettings)).toBe(true);
		expect(hasPlaintextSecrets(encrypted.requestSettings)).toBe(false);

		// Non-sensitive values stay readable
		expect(encrypted.requestSettings.headers[0]).toEqual({
			name: "Accept",
			value: "application/json",
		});
		expect(encrypted.requestSettings.security?.oauth2Pkce?.clientId?.value).toBe(
			"public-client-id",
		);
		// All request headers are persisted; non-persisted security/variables entries were stripped
		expect(encrypted.requestSettings.headers).toHaveLength(3);
		expect(encrypted.requestSettings.security?.secrets).toHaveLength(1);
		expect(encrypted.requestSettings.variables?.entries).toHaveLength(1);

		// Sensitive persisted values are encrypted
		expect(isClientEncryptedValue(encrypted.requestSettings.headers[1].value)).toBe(true);
		expect(isClientEncryptedValue(encrypted.requestSettings.headers[2].value)).toBe(true);
		expect(
			isClientEncryptedValue(encrypted.requestSettings.security?.bearer?.token?.value),
		).toBe(true);
		expect(
			isClientEncryptedValue(encrypted.requestSettings.security?.secrets?.[0].value),
		).toBe(true);
		expect(
			isClientEncryptedValue(
				encrypted.requestSettings.security?.oauth2Pkce?.refreshToken?.value,
			),
		).toBe(true);
		expect(
			isClientEncryptedValue(encrypted.requestSettings.variables?.entries[0].expression),
		).toBe(true);

		// Re-encrypting an already encrypted config does not double-encrypt
		const reEncrypted = await encryptServerConfigForClient(
			encrypted,
			"vault-pass",
			FAST_OPTIONS,
		);
		expect(reEncrypted).toEqual(encrypted);

		// Decrypts back to exact persisted plaintext values
		const decrypted = await decryptServerConfigForClient(
			encrypted,
			"vault-pass",
			FAST_OPTIONS,
		);
		expect(hasClientEncryptedSecrets(decrypted.requestSettings)).toBe(false);
		expect(decrypted.requestSettings.headers[1].value).toBe("Bearer header-secret");
		expect(decrypted.requestSettings.headers[2].value).toBe("ephemeral-secret");
		expect(decrypted.requestSettings.security?.bearer?.token?.value).toBe("my-pat-token");
		expect(decrypted.requestSettings.security?.secrets?.[0].value).toBe("api-key-val");
		expect(decrypted.requestSettings.security?.oauth2Pkce?.refreshToken?.value).toBe(
			"rt-secret",
		);
		expect(decrypted.requestSettings.variables?.entries[0].expression).toBe('"secret-expr"');
	});

	it("does not require passphrase when config has no persisted secrets", async () => {
		const publicCfg: ServerConfig = {
			openApiUrl: "https://api.example.com/oas.yaml",
			serverName: "public",
			serverVersion: "1.0.0",
			timeout: 10000,
			maxRetries: 3,
			requestSettings: {
				headers: [{ name: "Accept", value: "application/json" }],
				useProxy: false,
				security: {
					bearer: { token: { value: "ephemeral-only", persist: false } },
				},
			},
		};
		expect(hasPersistablePlaintextSecrets(publicCfg.requestSettings)).toBe(false);
		const result = await encryptServerConfigForClient(publicCfg, "", FAST_OPTIONS);
		expect(result.requestSettings.security).toBeUndefined();
	});

	it("strips all secrets cleanly while preserving non-sensitive settings", () => {
		const stripped = stripAllSecretsFromRequestSettings(sampleConfig().requestSettings);
		expect(stripped.headers).toEqual([{ name: "Accept", value: "application/json" }]);
		expect(stripped.variables).toBeUndefined();
		expect(stripped.security).toEqual({
			oauth2Pkce: {
				clientId: { value: "public-client-id", persist: true },
			},
		});
	});

	it("re-encrypts client-encrypted secrets to a new passphrase while preserving non-E2EE fields", async () => {
		const cfg = sampleConfig();
		const encryptedWithOld = await encryptServerConfigForClient(cfg, "old-pass", FAST_OPTIONS);
		// Simulate a legacy server-encrypted field alongside client-encrypted ones
		encryptedWithOld.requestSettings.headers.push({
			name: "X-Auth-Token",
			value: "enc:v1:server-managed-cipher",
		});

		const rotated = await reencryptServerConfigForClient(
			encryptedWithOld,
			"old-pass",
			"new-pass",
			FAST_OPTIONS,
		);

		// Old passphrase can no longer decrypt
		await expect(
			decryptServerConfigForClient(rotated, "old-pass", FAST_OPTIONS),
		).rejects.toThrow(/Invalid encryption key/);

		// New passphrase decrypts all client-encrypted fields accurately
		const decrypted = await decryptServerConfigForClient(rotated, "new-pass", FAST_OPTIONS);
		expect(decrypted.requestSettings.headers[0]).toEqual({
			name: "Accept",
			value: "application/json",
		});
		expect(decrypted.requestSettings.headers[1].value).toBe("Bearer header-secret");
		expect(decrypted.requestSettings.headers[2].value).toBe("ephemeral-secret");
		expect(decrypted.requestSettings.headers[3]).toEqual({
			name: "X-Auth-Token",
			value: "enc:v1:server-managed-cipher",
		});
		expect(decrypted.requestSettings.security?.bearer?.token?.value).toBe("my-pat-token");
		expect(decrypted.requestSettings.security?.secrets?.[0].value).toBe("api-key-val");
		expect(decrypted.requestSettings.security?.oauth2Pkce?.refreshToken?.value).toBe(
			"rt-secret",
		);
		expect(decrypted.requestSettings.variables?.entries[0].expression).toBe('"secret-expr"');
	});
});
