import type { ServerConfig } from "$lib/restful/config-server/ServerSupport";
import {
	isSensitiveHeaderName,
	toPersistedRequestSettings,
	type RequestSettings,
} from "$lib/types/request-config";

export const CLIENT_ENCRYPTED_PREFIX = "e2ee:v1:";
const SERVER_ENCRYPTED_PREFIX = "enc:v1:";
const DEFAULT_PBKDF2_ITERATIONS = 210_000;
const SALT_LENGTH = 16;
const IV_LENGTH = 12;

export interface ClientCryptoOptions {
	iterations?: number;
}

export function isClientEncryptedValue(value: string | undefined): boolean {
	return typeof value === "string" && value.startsWith(CLIENT_ENCRYPTED_PREFIX);
}

function isAlreadyEncrypted(value: string | undefined): boolean {
	return (
		typeof value === "string" &&
		(value.startsWith(CLIENT_ENCRYPTED_PREFIX) ||
			value.startsWith(SERVER_ENCRYPTED_PREFIX))
	);
}

function getWebCrypto(): Crypto {
	const webCrypto = globalThis.crypto;
	if (!webCrypto?.subtle) {
		throw new Error("Web Crypto API is not available in this environment");
	}
	return webCrypto;
}

function bytesToBase64(bytes: Uint8Array): string {
	let binary = "";
	for (let i = 0; i < bytes.length; i++) {
		binary += String.fromCharCode(bytes[i]);
	}
	return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
	const binary = atob(b64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

async function deriveAesKey(
	passphrase: string,
	salt: Uint8Array,
	iterations: number,
): Promise<CryptoKey> {
	const webCrypto = getWebCrypto();
	const encoded = new TextEncoder().encode(passphrase);
	const baseKey = await webCrypto.subtle.importKey(
		"raw",
		encoded,
		"PBKDF2",
		false,
		["deriveKey"],
	);
	return webCrypto.subtle.deriveKey(
		{
			name: "PBKDF2",
			salt: salt as BufferSource,
			iterations,
			hash: "SHA-256",
		},
		baseKey,
		{ name: "AES-GCM", length: 256 },
		false,
		["encrypt", "decrypt"],
	);
}

export async function encryptClientSecret(
	plaintext: string,
	passphrase: string,
	options?: ClientCryptoOptions,
): Promise<string> {
	if (!plaintext || isAlreadyEncrypted(plaintext)) {
		return plaintext;
	}
	if (!passphrase) {
		throw new Error("Encryption key is required");
	}

	const webCrypto = getWebCrypto();
	const salt = webCrypto.getRandomValues(new Uint8Array(SALT_LENGTH));
	const iv = webCrypto.getRandomValues(new Uint8Array(IV_LENGTH));
	const iterations = options?.iterations ?? DEFAULT_PBKDF2_ITERATIONS;
	const key = await deriveAesKey(passphrase, salt, iterations);
	const ciphertext = await webCrypto.subtle.encrypt(
		{ name: "AES-GCM", iv: iv as BufferSource },
		key,
		new TextEncoder().encode(plaintext),
	);

	return `${CLIENT_ENCRYPTED_PREFIX}${bytesToBase64(salt)}:${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(ciphertext))}`;
}

export async function decryptClientSecret(
	value: string,
	passphrase: string,
	options?: ClientCryptoOptions,
): Promise<string> {
	if (!isClientEncryptedValue(value)) {
		return value;
	}
	if (!passphrase) {
		throw new Error("Encryption key is required to decrypt secrets");
	}

	const payload = value.slice(CLIENT_ENCRYPTED_PREFIX.length);
	const parts = payload.split(":");
	if (parts.length !== 3) {
		throw new Error("Malformed encrypted secret payload");
	}

	const [saltB64, ivB64, cipherB64] = parts;
	let salt: Uint8Array;
	let iv: Uint8Array;
	let ciphertext: Uint8Array;
	try {
		salt = base64ToBytes(saltB64);
		iv = base64ToBytes(ivB64);
		ciphertext = base64ToBytes(cipherB64);
	} catch {
		throw new Error("Malformed encrypted secret payload");
	}

	const webCrypto = getWebCrypto();
	const iterations = options?.iterations ?? DEFAULT_PBKDF2_ITERATIONS;
	const key = await deriveAesKey(passphrase, salt, iterations);

	try {
		const decrypted = await webCrypto.subtle.decrypt(
			{ name: "AES-GCM", iv: iv as BufferSource },
			key,
			ciphertext as BufferSource,
		);
		return new TextDecoder().decode(decrypted);
	} catch {
		throw new Error("Invalid encryption key or corrupted secret");
	}
}

function collectSecretValues(settings: RequestSettings | undefined): string[] {
	if (!settings) {
		return [];
	}
	const values: string[] = [];
	for (const header of settings.headers ?? []) {
		if (isSensitiveHeaderName(header.name) && header.value?.trim()) {
			values.push(header.value);
		}
	}
	if (settings.security?.bearer?.token?.value?.trim()) {
		values.push(settings.security.bearer.token.value);
	}
	for (const secret of settings.security?.secrets ?? []) {
		if (secret.value?.trim()) {
			values.push(secret.value);
		}
	}
	if (settings.security?.oauth2Pkce?.refreshToken?.value?.trim()) {
		values.push(settings.security.oauth2Pkce.refreshToken.value);
	}
	for (const entry of settings.variables?.entries ?? []) {
		if (entry.expression?.trim()) {
			values.push(entry.expression);
		}
	}
	return values;
}

/** Returns true if requestSettings contains any unencrypted secret fields. */
export function hasPlaintextSecrets(settings: RequestSettings | undefined): boolean {
	return collectSecretValues(settings).some((value) => !isAlreadyEncrypted(value));
}

/** Returns true if requestSettings contains any client-side E2EE encrypted values. */
export function hasClientEncryptedSecrets(
	settings: RequestSettings | undefined,
): boolean {
	return collectSecretValues(settings).some((value) =>
		isClientEncryptedValue(value),
	);
}

/**
 * Returns true if persisting this RequestSettings to the server will retain
 * at least one plaintext secret that should be client-side encrypted first.
 */
export function hasPersistablePlaintextSecrets(
	settings: RequestSettings | undefined,
): boolean {
	if (!settings) {
		return false;
	}
	return hasPlaintextSecrets(toPersistedRequestSettings(settings));
}

async function transformRequestSettingsAsync(
	settings: RequestSettings,
	transform: (value: string) => Promise<string>,
): Promise<RequestSettings> {
	const nextHeaders = await Promise.all(
		(settings.headers ?? []).map(async (header) =>
			isSensitiveHeaderName(header.name) && header.value
				? { ...header, value: await transform(header.value) }
				: header,
		),
	);

	const nextVariables = settings.variables?.entries
		? {
				entries: await Promise.all(
					settings.variables.entries.map(async (entry) =>
						entry.expression
							? { ...entry, expression: await transform(entry.expression) }
							: entry,
					),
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
					value: await transform(settings.security.bearer.token.value),
				},
			};
		}
		if (settings.security.secrets) {
			nextSecurity.secrets = await Promise.all(
				settings.security.secrets.map(async (secret) =>
					secret.value
						? { ...secret, value: await transform(secret.value) }
						: secret,
				),
			);
		}
		if (settings.security.oauth2Pkce?.refreshToken?.value) {
			nextSecurity.oauth2Pkce = {
				...settings.security.oauth2Pkce,
				refreshToken: {
					...settings.security.oauth2Pkce.refreshToken,
					value: await transform(settings.security.oauth2Pkce.refreshToken.value),
				},
			};
		}
	}

	return {
		...settings,
		headers: nextHeaders,
		...(nextVariables ? { variables: nextVariables } : {}),
		...(nextSecurity ? { security: nextSecurity } : {}),
	};
}

/**
 * Strip non-persisted entries and encrypt all remaining sensitive fields client-side
 * using the user's passphrase before sending to the server or exporting.
 */
export async function encryptServerConfigForClient(
	config: ServerConfig,
	passphrase: string,
	options?: ClientCryptoOptions,
): Promise<ServerConfig> {
	const persistedSettings = toPersistedRequestSettings(config.requestSettings);
	if (!hasPlaintextSecrets(persistedSettings)) {
		return {
			...config,
			requestSettings: persistedSettings,
		};
	}

	const encryptedSettings = await transformRequestSettingsAsync(
		persistedSettings,
		(value) => encryptClientSecret(value, passphrase, options),
	);

	return {
		...config,
		requestSettings: encryptedSettings,
	};
}

/**
 * Decrypt all client-side E2EE encrypted fields in a ServerConfig using the user's passphrase.
 */
export async function decryptServerConfigForClient(
	config: ServerConfig,
	passphrase: string,
	options?: ClientCryptoOptions,
): Promise<ServerConfig> {
	if (!hasClientEncryptedSecrets(config.requestSettings)) {
		return config;
	}

	const decryptedSettings = await transformRequestSettingsAsync(
		config.requestSettings,
		(value) => decryptClientSecret(value, passphrase, options),
	);

	return {
		...config,
		requestSettings: decryptedSettings,
	};
}

/**
 * Re-encrypt all client-side E2EE encrypted fields in a ServerConfig from
 * oldPassphrase to newPassphrase without altering non-E2EE fields or persist flags.
 */
export async function reencryptServerConfigForClient(
	config: ServerConfig,
	oldPassphrase: string,
	newPassphrase: string,
	options?: ClientCryptoOptions,
): Promise<ServerConfig> {
	if (!hasClientEncryptedSecrets(config.requestSettings)) {
		return config;
	}
	if (!oldPassphrase) {
		throw new Error("Current encryption key is required to re-encrypt secrets");
	}
	if (!newPassphrase) {
		throw new Error("New encryption key is required to re-encrypt secrets");
	}

	const reencryptedSettings = await transformRequestSettingsAsync(
		config.requestSettings,
		async (value) => {
			if (!isClientEncryptedValue(value)) {
				return value;
			}
			const plaintext = await decryptClientSecret(value, oldPassphrase, options);
			return encryptClientSecret(plaintext, newPassphrase, options);
		},
	);

	return {
		...config,
		requestSettings: reencryptedSettings,
	};
}

/**
 * Remove all sensitive credentials from a RequestSettings object (e.g. for sharing templates).
 */
export function stripAllSecretsFromRequestSettings(
	settings: RequestSettings,
): RequestSettings {
	const safeHeaders = (settings.headers ?? []).filter(
		(h) => !isSensitiveHeaderName(h.name),
	);

	let safeSecurity: RequestSettings["security"] = undefined;
	if (settings.security?.oauth2Pkce) {
		const { refreshToken: _ignored, ...restOAuth } = settings.security.oauth2Pkce;
		if (Object.keys(restOAuth).length > 0) {
			safeSecurity = { oauth2Pkce: restOAuth };
		}
	}

	return {
		...settings,
		headers: safeHeaders,
		variables: undefined,
		security: safeSecurity,
	};
}
