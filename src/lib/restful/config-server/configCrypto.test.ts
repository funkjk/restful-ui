import { describe, expect, it } from 'vitest';
import type { ServerConfig } from './ServerSupport';
import { toPersistedRequestSettings } from '$lib/types/request-config';
import {
	decryptServerConfigSecrets,
	encryptServerConfigSecrets,
	isEncryptedValue,
} from './configCrypto';

const TEST_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function sampleConfigWithSecrets(): ServerConfig {
	return {
		openApiUrl: 'https://api.example.com/oas.yaml',
		serverName: 'secret-api',
		serverVersion: '1.0.0',
		timeout: 10000,
		maxRetries: 3,
		requestSettings: {
			headers: [
				{ name: 'Accept', value: 'application/json' },
				{ name: 'Authorization', value: 'Bearer header-secret', persist: true },
				{ name: 'X-API-Key', value: 'unpersisted-default' },
			],
			useProxy: false,
			variables: {
				entries: [{ name: 'apiSecret', expression: '"my-hmac-key"', persist: true }],
			},
			security: {
				bearer: { token: { value: 'bearer-pat-token', persist: true } },
				apiKeys: [{ name: 'apikey', in: 'header', value: 'sb-key', persist: true }],
				oauth2Pkce: {
					clientId: { value: 'client-123', persist: true },
					refreshToken: { value: 'rt-secret-value', persist: true },
				},
			},
		},
	};
}

describe('Sensitive header persistence defaults', () => {
	it('excludes sensitive headers by default unless persist is explicitly true', () => {
		const persisted = toPersistedRequestSettings({
			headers: [
				{ name: 'Accept', value: 'application/json' },
				{ name: 'Authorization', value: 'Bearer should-drop' },
				{ name: 'X-API-Key', value: 'key-should-drop' },
				{ name: 'Cookie', value: 'session=drop' },
				{ name: 'X-Custom-Token', value: 'token-drop' },
				{ name: 'Authorization', value: 'Bearer keep-me', persist: true },
				{ name: 'X-Custom', value: 'drop-explicit', persist: false },
			],
			useProxy: false,
		});

		expect(persisted.headers).toEqual([
			{ name: 'Accept', value: 'application/json' },
			{ name: 'Authorization', value: 'Bearer keep-me', persist: true },
		]);
	});
});

describe('ConfigStore AES-256-GCM secret encryption', () => {
	it('encrypts sensitive fields and decrypts them back for the same user', () => {
		const sanitized: ServerConfig = {
			...sampleConfigWithSecrets(),
			requestSettings: toPersistedRequestSettings(sampleConfigWithSecrets().requestSettings),
		};

		const encrypted = encryptServerConfigSecrets(sanitized, 'user-a', {
			encryptionKey: TEST_KEY,
			isProduction: true,
		});

		// Non-sensitive fields remain readable
		expect(encrypted.requestSettings.headers[0]).toEqual({
			name: 'Accept',
			value: 'application/json',
		});
		expect(encrypted.requestSettings.security?.oauth2Pkce?.clientId?.value).toBe('client-123');

		// Sensitive fields are encrypted
		expect(isEncryptedValue(encrypted.requestSettings.headers[1].value)).toBe(true);
		expect(isEncryptedValue(encrypted.requestSettings.security?.bearer?.token?.value)).toBe(true);
		expect(isEncryptedValue(encrypted.requestSettings.security?.apiKeys?.[0].value)).toBe(true);
		expect(isEncryptedValue(encrypted.requestSettings.security?.oauth2Pkce?.refreshToken?.value)).toBe(
			true,
		);
		expect(isEncryptedValue(encrypted.requestSettings.variables?.entries[0].expression)).toBe(true);

		// Decrypts accurately for the owner
		const decrypted = decryptServerConfigSecrets(encrypted, 'user-a', {
			encryptionKey: TEST_KEY,
		});
		expect(decrypted).toEqual(sanitized);

		// AAD prevents decrypting a record under a different userId
		expect(() =>
			decryptServerConfigSecrets(encrypted, 'user-b', {
				encryptionKey: TEST_KEY,
			}),
		).toThrow();
	});

	it('refuses to persist sensitive secrets in production when CONFIG_ENCRYPTION_KEY is missing', () => {
		const sanitized: ServerConfig = {
			...sampleConfigWithSecrets(),
			requestSettings: toPersistedRequestSettings(sampleConfigWithSecrets().requestSettings),
		};

		expect(() =>
			encryptServerConfigSecrets(sanitized, 'user-a', {
				encryptionKey: '',
				isProduction: true,
			}),
		).toThrow(/CONFIG_ENCRYPTION_KEY/);
	});

	it('allows saving configs without secrets even when encryption key is unset in production', () => {
		const plainConfig: ServerConfig = {
			openApiUrl: 'https://api.example.com/oas.yaml',
			serverName: 'public-api',
			serverVersion: '1.0.0',
			timeout: 10000,
			maxRetries: 3,
			requestSettings: {
				headers: [{ name: 'Accept', value: 'application/json' }],
				useProxy: false,
			},
		};

		const result = encryptServerConfigSecrets(plainConfig, 'user-a', {
			encryptionKey: '',
			isProduction: true,
		});
		expect(result).toEqual(plainConfig);
	});

	it('passes through legacy plaintext values during decryption', () => {
		const legacy = sampleConfigWithSecrets();
		const decrypted = decryptServerConfigSecrets(legacy, 'user-a', {
			encryptionKey: TEST_KEY,
		});
		expect(decrypted).toEqual(legacy);
	});

	it('passes through client-side E2EE (e2ee:v1:) values without requiring CONFIG_ENCRYPTION_KEY in production', () => {
		const clientEncryptedConfig: ServerConfig = {
			openApiUrl: 'https://api.example.com/oas.yaml',
			serverName: 'e2ee-api',
			serverVersion: '1.0.0',
			timeout: 10000,
			maxRetries: 3,
			requestSettings: {
				headers: [
					{ name: 'Authorization', value: 'e2ee:v1:salt:iv:cipher', persist: true },
				],
				useProxy: false,
				security: {
					bearer: { token: { value: 'e2ee:v1:salt:iv:bearer', persist: true } },
					apiKeys: [{ name: 'apikey', in: 'header', value: 'e2ee:v1:salt:iv:key', persist: true }],
				},
			},
		};

		const stored = encryptServerConfigSecrets(clientEncryptedConfig, 'user-a', {
			encryptionKey: '',
			isProduction: true,
		});
		expect(stored).toEqual(clientEncryptedConfig);

		const loaded = decryptServerConfigSecrets(stored, 'user-a', {
			encryptionKey: TEST_KEY,
		});
		expect(loaded).toEqual(clientEncryptedConfig);
	});
});
