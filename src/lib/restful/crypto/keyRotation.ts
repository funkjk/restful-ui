import type {
	ServerConfig,
	ServerConfigResponse,
} from "$lib/restful/config-server/ServerSupport";
import {
	decryptServerConfigForClient,
	hasClientEncryptedSecrets,
	reencryptServerConfigForClient,
	type ClientCryptoOptions,
} from "./clientConfigCrypto";

export interface KeyRotationProgress {
	phase: "fetching" | "reencrypting" | "saving" | "rolling_back";
	current: number;
	total: number;
	serverName?: string;
}

export interface KeyRotationFailure {
	configurationId: string;
	serverName: string;
	reason: string;
}

export interface SkippedRotationItem {
	configurationId: string;
	serverName: string;
	/** True when newPassphrase successfully decrypts this config (e.g. already rotated on another device). */
	matchesNewKey: boolean;
	reason: string;
}

export interface PreparedRotationItem {
	configurationId: string;
	serverName: string;
	originalConfig: ServerConfig;
	reencryptedConfig: ServerConfig;
}

export interface RotationPlan {
	rotatable: PreparedRotationItem[];
	skipped: SkippedRotationItem[];
	encryptedCount: number;
}

export interface RotateSavedConfigsOptions {
	oldPassphrase: string;
	newPassphrase: string;
	/** Base-path-resolved URL for the configs API (e.g. "/api/configs" or "/restful-ui/api/configs"). */
	configsEndpoint: string;
	fetchFn?: typeof fetch;
	cryptoOptions?: ClientCryptoOptions;
	onProgress?: (progress: KeyRotationProgress) => void;
}

export interface RotateSavedConfigsResult {
	status: "rotated" | "local_only" | "rolled_back" | "partial_failure";
	rotatedCount: number;
	skipped: SkippedRotationItem[];
	failedSaves: KeyRotationFailure[];
	rollbackFailures: KeyRotationFailure[];
	/** Names of configs left saved under the new key when rollback could not fully complete. */
	leftRotatedNames: string[];
}

function getConfigLabel(item: ServerConfigResponse): string {
	return item.config?.serverName?.trim() || item.configurationId;
}

async function extractErrorMessage(response: Response): Promise<string> {
	try {
		const body = await response.json();
		if (body && typeof body.error === "string" && body.error.trim()) {
			return body.error;
		}
	} catch {
		// Ignore non-JSON error bodies
	}
	return response.statusText || `HTTP ${response.status}`;
}

/**
 * Inspect saved configurations and prepare client-side re-encrypted payloads
 * for every config that can be decrypted with oldPassphrase.
 *
 * Configs that cannot be decrypted with oldPassphrase are classified as skipped,
 * and checked against newPassphrase to detect configs already rotated elsewhere.
 */
export async function prepareKeyRotationPlan(
	configs: ServerConfigResponse[],
	oldPassphrase: string,
	newPassphrase: string,
	options?: {
		cryptoOptions?: ClientCryptoOptions;
		onProgress?: (progress: KeyRotationProgress) => void;
	},
): Promise<RotationPlan> {
	const encryptedItems = configs.filter((item) =>
		hasClientEncryptedSecrets(item.config?.requestSettings),
	);

	const rotatable: PreparedRotationItem[] = [];
	const skipped: SkippedRotationItem[] = [];

	for (let i = 0; i < encryptedItems.length; i++) {
		const item = encryptedItems[i];
		const serverName = getConfigLabel(item);
		options?.onProgress?.({
			phase: "reencrypting",
			current: i + 1,
			total: encryptedItems.length,
			serverName,
		});

		try {
			const reencryptedConfig = await reencryptServerConfigForClient(
				item.config,
				oldPassphrase,
				newPassphrase,
				options?.cryptoOptions,
			);
			rotatable.push({
				configurationId: item.configurationId,
				serverName,
				originalConfig: item.config,
				reencryptedConfig,
			});
		} catch (error) {
			let matchesNewKey = false;
			try {
				await decryptServerConfigForClient(
					item.config,
					newPassphrase,
					options?.cryptoOptions,
				);
				matchesNewKey = true;
			} catch {
				matchesNewKey = false;
			}

			skipped.push({
				configurationId: item.configurationId,
				serverName,
				matchesNewKey,
				reason:
					error instanceof Error
						? error.message
						: "Failed to decrypt with current key",
			});
		}
	}

	return {
		rotatable,
		skipped,
		encryptedCount: encryptedItems.length,
	};
}

/**
 * Fetch the user's saved configs, re-encrypt all configs decryptable by oldPassphrase
 * with newPassphrase in memory first, then persist them to the server.
 *
 * If saving fails partway through, performs a best-effort rollback of already-updated
 * configs back to their original ciphertext so the caller can keep oldPassphrase intact.
 */
export async function rotateSavedConfigsEncryptionKey(
	options: RotateSavedConfigsOptions,
): Promise<RotateSavedConfigsResult> {
	const {
		oldPassphrase,
		newPassphrase,
		configsEndpoint,
		fetchFn = fetch,
		cryptoOptions,
		onProgress,
	} = options;

	if (!oldPassphrase || !newPassphrase) {
		throw new Error("Both current and new encryption keys are required");
	}
	if (oldPassphrase === newPassphrase) {
		return {
			status: "local_only",
			rotatedCount: 0,
			skipped: [],
			failedSaves: [],
			rollbackFailures: [],
			leftRotatedNames: [],
		};
	}

	const normalizedBase = configsEndpoint.replace(/\/+$/, "");

	onProgress?.({
		phase: "fetching",
		current: 0,
		total: 0,
	});

	const listResponse = await fetchFn(normalizedBase, {
		credentials: "same-origin",
	});
	if (listResponse.status === 401) {
		return {
			status: "local_only",
			rotatedCount: 0,
			skipped: [],
			failedSaves: [],
			rollbackFailures: [],
			leftRotatedNames: [],
		};
	}
	if (!listResponse.ok) {
		const message = await extractErrorMessage(listResponse);
		throw new Error(`Failed to fetch saved configurations: ${message}`);
	}

	const rawConfigs = await listResponse.json();
	if (!Array.isArray(rawConfigs) || rawConfigs.length === 0) {
		return {
			status: "local_only",
			rotatedCount: 0,
			skipped: [],
			failedSaves: [],
			rollbackFailures: [],
			leftRotatedNames: [],
		};
	}

	const plan = await prepareKeyRotationPlan(
		rawConfigs as ServerConfigResponse[],
		oldPassphrase,
		newPassphrase,
		{ cryptoOptions, onProgress },
	);

	if (plan.rotatable.length === 0) {
		return {
			status: "local_only",
			rotatedCount: 0,
			skipped: plan.skipped,
			failedSaves: [],
			rollbackFailures: [],
			leftRotatedNames: [],
		};
	}

	const savedItems: PreparedRotationItem[] = [];
	const failedSaves: KeyRotationFailure[] = [];

	for (let i = 0; i < plan.rotatable.length; i++) {
		const item = plan.rotatable[i];
		onProgress?.({
			phase: "saving",
			current: i + 1,
			total: plan.rotatable.length,
			serverName: item.serverName,
		});

		try {
			const putResponse = await fetchFn(
				`${normalizedBase}/${encodeURIComponent(item.configurationId)}`,
				{
					method: "PUT",
					credentials: "same-origin",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(item.reencryptedConfig),
				},
			);
			if (!putResponse.ok) {
				const reason = await extractErrorMessage(putResponse);
				failedSaves.push({
					configurationId: item.configurationId,
					serverName: item.serverName,
					reason,
				});
				break;
			}
			savedItems.push(item);
		} catch (error) {
			failedSaves.push({
				configurationId: item.configurationId,
				serverName: item.serverName,
				reason: error instanceof Error ? error.message : String(error),
			});
			break;
		}
	}

	if (failedSaves.length === 0) {
		return {
			status: "rotated",
			rotatedCount: savedItems.length,
			skipped: plan.skipped,
			failedSaves: [],
			rollbackFailures: [],
			leftRotatedNames: [],
		};
	}

	// Best-effort rollback of configs that were already overwritten with the new key
	const rollbackFailures: KeyRotationFailure[] = [];
	const leftRotatedNames: string[] = [];

	for (let i = 0; i < savedItems.length; i++) {
		const item = savedItems[i];
		onProgress?.({
			phase: "rolling_back",
			current: i + 1,
			total: savedItems.length,
			serverName: item.serverName,
		});

		try {
			const rollbackResponse = await fetchFn(
				`${normalizedBase}/${encodeURIComponent(item.configurationId)}`,
				{
					method: "PUT",
					credentials: "same-origin",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(item.originalConfig),
				},
			);
			if (!rollbackResponse.ok) {
				const reason = await extractErrorMessage(rollbackResponse);
				rollbackFailures.push({
					configurationId: item.configurationId,
					serverName: item.serverName,
					reason,
				});
				leftRotatedNames.push(item.serverName);
			}
		} catch (error) {
			rollbackFailures.push({
				configurationId: item.configurationId,
				serverName: item.serverName,
				reason: error instanceof Error ? error.message : String(error),
			});
			leftRotatedNames.push(item.serverName);
		}
	}

	if (rollbackFailures.length === 0) {
		return {
			status: "rolled_back",
			rotatedCount: 0,
			skipped: plan.skipped,
			failedSaves,
			rollbackFailures: [],
			leftRotatedNames: [],
		};
	}

	return {
		status: "partial_failure",
		rotatedCount: leftRotatedNames.length,
		skipped: plan.skipped,
		failedSaves,
		rollbackFailures,
		leftRotatedNames,
	};
}
