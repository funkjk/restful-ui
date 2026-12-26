import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { ServerConfig } from './ServerSupport';
import { isSensitiveHeaderName, type RequestSettings } from '$lib/types/request-config';

const ENCRYPTED_PREFIX = 'enc:v1:';
const CLIENT_ENCRYPTED_PREFIX = 'e2ee:v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

export function isEncryptedValue(value: string | undefined): boolean {
	return typeof value === 'string' && value.startsWith(ENCRYPTED_PREFIX);
}

export function isClientEncryptedValue(value: string | undefined): boolean {
	return typeof value === 'string' && value.startsWith(CLIENT_ENCRYPTED_PREFIX);
}

function deriveKey(rawKey: string): Buffer {
	const trimmed = rawKey.trim();
	if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
		return Buffer.from(trimmed, 'hex');
	}
	try {
		const decoded = Buffer.from(trimmed, 'base64');
		if (decoded.length === 32 && decoded.toString('base64').replace(/=+$/, '') === trimmed.replace(/=+$/, '')) {
			return decoded;
		}
	} catch {
		// Fall through to SHA-256 derivation
	}
	return createHash('sha256').update(trimmed, 'utf8').digest();
}

function resolveEncryptionKey(explicitKey?: string): Buffer | null {
	const raw = explicitKey ?? process.env.CONFIG_ENCRYPTION_KEY;
	if (!raw?.trim()) {
		return null;
	}
	return deriveKey(raw);
}

export function encryptSecret(plaintext: string, key: Buffer, aad?: string): string {
	if (!plaintext || isEncryptedValue(plaintext) || isClientEncryptedValue(plaintext)) {
		return plaintext;
	}
	const iv = randomBytes(IV_LENGTH);
	const cipher = createCipheriv(ALGORITHM, key, iv);
	if (aad) {
		cipher.setAAD(Buffer.from(aad, 'utf8'));
	}
	const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
	const authTag = cipher.getAuthTag();
	return `${ENCRYPTED_PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${ciphertext.toString('base64')}`;
}

export function decryptSecret(value: string, key: Buffer, aad?: string): string {
	if (!isEncryptedValue(value)) {
		return value;
	}
	const payload = value.slice(ENCRYPTED_PREFIX.length);
	const parts = payload.split(':');
	if (parts.length !== 3) {
		throw new Error('Malformed encrypted secret payload');
	}
	const [ivB64, tagB64, cipherB64] = parts;
	const iv = Buffer.from(ivB64, 'base64');
	const authTag = Buffer.from(tagB64, 'base64');
	const ciphertext = Buffer.from(cipherB64, 'base64');

	const decipher = createDecipheriv(ALGORITHM, key, iv);
	if (aad) {
		decipher.setAAD(Buffer.from(aad, 'utf8'));
	}
	decipher.setAuthTag(authTag);
	const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
	return plaintext.toString('utf8');
}

function isPlaintextSecretValue(value: string | undefined): boolean {
	return Boolean(value?.trim()) && !isEncryptedValue(value) && !isClientEncryptedValue(value);
}

export function hasSensitiveSecrets(settings: RequestSettings | undefined): boolean {
	if (!settings) {
		return false;
	}
	if (settings.headers?.some((h) => isSensitiveHeaderName(h.name) && isPlaintextSecretValue(h.value))) {
		return true;
	}
	if (isPlaintextSecretValue(settings.security?.bearer?.token?.value)) {
		return true;
	}
	if (settings.security?.secrets?.some((s) => isPlaintextSecretValue(s.value))) {
		return true;
	}
	if (isPlaintextSecretValue(settings.security?.oauth2Pkce?.refreshToken?.value)) {
		return true;
	}
	if (settings.variables?.entries?.some((e) => isPlaintextSecretValue(e.expression))) {
		return true;
	}
	return false;
}

function transformRequestSettings(
	settings: RequestSettings,
	transform: (value: string) => string,
): RequestSettings {
	const nextHeaders = settings.headers?.map((header) =>
		isSensitiveHeaderName(header.name) && header.value
			? { ...header, value: transform(header.value) }
			: header,
	);

	const nextVariables = settings.variables?.entries
		? {
				entries: settings.variables.entries.map((entry) =>
					entry.expression ? { ...entry, expression: transform(entry.expression) } : entry,
				),
			}
		: undefined;

	let nextSecurity = settings.security;
	if (settings.security) {
		nextSecurity = { ...settings.security };
		if (settings.security.bearer?.token?.value) {
			nextSecurity.bearer = {
				token: {
					...settings.security.bearer.token,
					value: transform(settings.security.bearer.token.value),
				},
			};
		}
		if (settings.security.secrets) {
			nextSecurity.secrets = settings.security.secrets.map((secret) =>
				secret.value ? { ...secret, value: transform(secret.value) } : secret,
			);
		}
		if (settings.security.oauth2Pkce?.refreshToken?.value) {
			nextSecurity.oauth2Pkce = {
				...settings.security.oauth2Pkce,
				refreshToken: {
					...settings.security.oauth2Pkce.refreshToken,
					value: transform(settings.security.oauth2Pkce.refreshToken.value),
				},
			};
		}
	}

	return {
		...settings,
		headers: nextHeaders ?? [],
		...(nextVariables ? { variables: nextVariables } : {}),
		...(nextSecurity ? { security: nextSecurity } : {}),
	};
}

/**
 * Encrypt sensitive fields in a ServerConfig before persisting to a ConfigStore.
 * In production (VERCEL_ENV=production), refuses to persist sensitive credentials
 * without CONFIG_ENCRYPTION_KEY configured.
 */
export function encryptServerConfigSecrets(
	config: ServerConfig,
	userId: string,
	options?: { encryptionKey?: string; isProduction?: boolean },
): ServerConfig {
	if (!hasSensitiveSecrets(config.requestSettings)) {
		return config;
	}

	const key = resolveEncryptionKey(options?.encryptionKey);
	const isProduction = options?.isProduction ?? process.env.VERCEL_ENV === 'production';

	if (!key) {
		if (isProduction) {
			throw new Error(
				'CONFIG_ENCRYPTION_KEY must be set to persist sensitive credentials in production',
			);
		}
		console.warn(
			'CONFIG_ENCRYPTION_KEY is not set; persisting configuration secrets without encryption in non-production environment.',
		);
		return config;
	}

	return {
		...config,
		requestSettings: transformRequestSettings(config.requestSettings, (value) =>
			encryptSecret(value, key, userId),
		),
	};
}

/**
 * Decrypt encrypted secret fields in a ServerConfig after loading from a ConfigStore.
 * Plaintext legacy values (without the enc:v1: prefix) pass through unchanged.
 */
export function decryptServerConfigSecrets(
	config: ServerConfig,
	userId: string,
	options?: { encryptionKey?: string },
): ServerConfig {
	if (!config.requestSettings) {
		return config;
	}

	const key = resolveEncryptionKey(options?.encryptionKey);
	if (!key) {
		return config;
	}

	return {
		...config,
		requestSettings: transformRequestSettings(config.requestSettings, (value) =>
			decryptSecret(value, key, userId),
		),
	};
}
