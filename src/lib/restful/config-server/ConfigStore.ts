import { v4 as uuidv4 } from 'uuid';
import type { ServerConfig, ServerConfigResponse } from './ServerSupport';
import { validateOpenApiSource } from './ServerSupport';
import { InMemoryConfigStore } from './InMemoryConfigStore';
import { getConfigStore } from './getConfigStore';
import { toPersistedRequestSettings } from '$lib/types/request-config';
import { decryptServerConfigSecrets, encryptServerConfigSecrets } from './configCrypto';

export interface ConfigStore {
    writeConfig(configurationId: string, config: Partial<ServerConfigResponse> & { userId?: string }): Promise<ServerConfigResponse>
    readConfig(configurationId: string, userId?: string): Promise<ServerConfigResponse | null>
    listConfigs(userId?: string): Promise<ServerConfigResponse[]>
    deleteConfig(configurationId: string, userId?: string): Promise<void>
}

let configStore: ConfigStore | null = null;

async function getResolvedConfigStore(): Promise<ConfigStore> {
    if (configStore) {
        return configStore;
    }
    if (process.env.E2E_TEST === 'true') {
        configStore = InMemoryConfigStore;
    } else {
        configStore = getConfigStore();
    }
    return configStore;
}

function prepareConfigForStorage(config: ServerConfig, userId: string): ServerConfig {
    const sanitized: ServerConfig = {
        ...config,
        requestSettings: toPersistedRequestSettings(config.requestSettings),
    };
    return encryptServerConfigSecrets(sanitized, userId);
}

function hydrateStoredResponse(
    response: ServerConfigResponse,
    userId: string,
): ServerConfigResponse {
    return {
        ...response,
        config: decryptServerConfigSecrets(response.config, userId),
    };
}

export async function saveConfig(
    config: ServerConfig,
    configurationId?: string,
    userId?: string,
): Promise<string> {
    if (!userId) {
        throw new Error('userId is required');
    }
    validateConfig(config);
    configurationId = configurationId ?? uuidv4();
    const prepared = prepareConfigForStorage(config, userId);

    await (await getResolvedConfigStore()).writeConfig(configurationId, {
        config: prepared,
        userId,
    });
    return configurationId;
}

export async function loadConfig(id: string, userId?: string): Promise<ServerConfigResponse | null> {
    if (!userId) {
        return null;
    }
    const stored = await (await getResolvedConfigStore()).readConfig(id, userId);
    return stored ? hydrateStoredResponse(stored, userId) : null;
}

export async function deleteConfig(id: string, userId?: string): Promise<void> {
    if (!userId) {
        throw new Error('userId is required');
    }
    await (await getResolvedConfigStore()).deleteConfig(id, userId);
}

export async function updateConfig(id: string, config: ServerConfig, userId?: string): Promise<void> {
    if (!userId) {
        throw new Error('userId is required');
    }
    validateConfig(config);
    const existing = await loadConfig(id, userId);
    if (!existing) {
        throw new Error(`Config ${id} not found`);
    }
    const prepared = prepareConfigForStorage(config, userId);
    await (await getResolvedConfigStore()).writeConfig(id, {
        config: prepared,
        userId,
    });
}

export async function listConfigs(userId?: string): Promise<ServerConfigResponse[]> {
    if (!userId) {
        return [];
    }
    const items = await (await getResolvedConfigStore()).listConfigs(userId);
    return items.map((item) => hydrateStoredResponse(item, userId));
}

function validateConfig(config: ServerConfig): void {
    validateOpenApiSource(config);
    if (!config.serverName) {
        throw new Error('Server name is required in config');
    }
    if (!config.serverVersion) {
        throw new Error('Server version is required in config');
    }
    if (!config.timeout) {
        throw new Error('Timeout is required in config');
    }
    if (!config.maxRetries) {
        throw new Error('Max retries is required in config');
    }
}
