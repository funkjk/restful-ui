import type { ConfigStore } from './ConfigStore';
import type { ServerConfigResponse } from './ServerSupport';

type StoredInMemoryConfig = ServerConfigResponse & {
	userId?: string;
};

let configs: StoredInMemoryConfig[] = [];

export const InMemoryConfigStore: ConfigStore = {
	writeConfig: writeConfig,
	readConfig: readConfig,
	listConfigs: listConfigs,
	deleteConfig: deleteConfig,
};

export function clearInMemoryConfigs(): void {
	configs = [];
}

function toConfigResponse(record: StoredInMemoryConfig): ServerConfigResponse {
	return {
		configurationId: record.configurationId,
		createdAt: record.createdAt,
		updatedAt: record.updatedAt,
		config: record.config,
	};
}

async function writeConfig(
	configurationId: string,
	config: Partial<ServerConfigResponse> & { userId?: string },
): Promise<ServerConfigResponse> {
	if (!config.config) {
		throw new Error('ServerConfig is required');
	}
	if (!config.userId) {
		throw new Error('userId is required');
	}

	const existingIndex = configs.findIndex((c) => c.configurationId === configurationId);
	const existing = existingIndex >= 0 ? configs[existingIndex] : null;
	if (existing && existing.userId !== config.userId) {
		throw new Error(`Configuration ${configurationId} not found or access denied`);
	}

	const now = new Date();
	const storedConfig: StoredInMemoryConfig = {
		configurationId,
		userId: config.userId,
		config: config.config,
		createdAt: existing?.createdAt ?? config.createdAt ?? now,
		updatedAt: now,
	};

	if (existingIndex >= 0) {
		configs[existingIndex] = storedConfig;
	} else {
		configs.push(storedConfig);
	}
	return toConfigResponse(storedConfig);
}

async function readConfig(
	configurationId: string,
	userId?: string,
): Promise<ServerConfigResponse | null> {
	if (!userId) {
		return null;
	}
	const found = configs.find(
		(config) => config.configurationId === configurationId && config.userId === userId,
	);
	return found ? toConfigResponse(found) : null;
}

async function listConfigs(userId?: string): Promise<ServerConfigResponse[]> {
	if (!userId) {
		return [];
	}
	return configs
		.filter((config) => config.userId === userId)
		.map(toConfigResponse)
		.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

async function deleteConfig(configurationId: string, userId?: string): Promise<void> {
	if (!userId) {
		throw new Error('userId is required');
	}
	const targetIndex = configs.findIndex(
		(config) => config.configurationId === configurationId && config.userId === userId,
	);
	if (targetIndex < 0) {
		throw new Error(`Configuration ${configurationId} not found`);
	}
	configs = configs.filter((_, index) => index !== targetIndex);
}