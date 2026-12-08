import { writeFile, readFile, readdir, unlink, mkdir } from 'fs/promises';
import type { ConfigStore } from './ConfigStore';
import type { ServerConfigResponse } from './ServerSupport';

const CONFIG_DIR = join(process.cwd(), 'mcp-configs');
const SAFE_CONFIG_ID_RE = /^[a-zA-Z0-9_-]+$/;

type StoredFsConfig = ServerConfigResponse & {
	userId?: string;
};

export const FsConfigStore: ConfigStore = {
	writeConfig: writeConfig,
	readConfig: readConfig,
	listConfigs: listConfigs,
	deleteConfig: deleteConfig,
};

function join(path: string, plusPath: string): string {
	return path + '/' + plusPath;
}

function assertSafeConfigId(configurationId: string): void {
	if (!SAFE_CONFIG_ID_RE.test(configurationId)) {
		throw new Error('Invalid configuration ID');
	}
}

function toConfigResponse(record: StoredFsConfig): ServerConfigResponse {
	return {
		configurationId: record.configurationId,
		createdAt: record.createdAt,
		updatedAt: record.updatedAt,
		config: record.config,
	};
}

async function readStoredConfig(configurationId: string): Promise<StoredFsConfig | null> {
	if (!SAFE_CONFIG_ID_RE.test(configurationId)) {
		return null;
	}
	const configPath = join(CONFIG_DIR, `${configurationId}.json`);
	try {
		const data = await readFile(configPath, 'utf8');
		const record = JSON.parse(data) as StoredFsConfig;
		record.updatedAt = record.updatedAt ? new Date(record.updatedAt) : new Date();
		record.createdAt = record.createdAt ? new Date(record.createdAt) : new Date();
		return record;
	} catch {
		return null;
	}
}

async function writeConfig(
	configurationId: string,
	config: Partial<ServerConfigResponse> & { userId?: string },
): Promise<ServerConfigResponse> {
	assertSafeConfigId(configurationId);
	if (!config.config) {
		throw new Error('ServerConfig is required');
	}
	if (!config.userId) {
		throw new Error('userId is required');
	}

	const existing = await readStoredConfig(configurationId);
	if (existing && existing.userId !== config.userId) {
		throw new Error(`Configuration ${configurationId} not found or access denied`);
	}

	const configPath = join(CONFIG_DIR, `${configurationId}.json`);
	try {
		await mkdir(CONFIG_DIR, { recursive: true });
	} catch {
		// Ignore if directory already exists
	}

	const now = new Date();
	const storedConfig: StoredFsConfig = {
		configurationId,
		userId: config.userId,
		config: config.config,
		createdAt: existing?.createdAt ?? config.createdAt ?? now,
		updatedAt: now,
	};

	await writeFile(configPath, JSON.stringify(storedConfig, null, 2));
	return toConfigResponse(storedConfig);
}

async function readConfig(
	configurationId: string,
	userId?: string,
): Promise<ServerConfigResponse | null> {
	if (!userId) {
		return null;
	}
	const record = await readStoredConfig(configurationId);
	if (!record || record.userId !== userId) {
		return null;
	}
	return toConfigResponse(record);
}

async function listConfigs(userId?: string): Promise<ServerConfigResponse[]> {
	if (!userId) {
		return [];
	}
	try {
		const files = await readdir(CONFIG_DIR);
		const configs: ServerConfigResponse[] = [];

		for (const file of files) {
			if (file.endsWith('.json')) {
				try {
					const id = file.replace('.json', '');
					const record = await readStoredConfig(id);
					if (record && record.userId === userId) {
						configs.push(toConfigResponse(record));
					}
				} catch (error) {
					console.warn(`Failed to load config ${file}:`, error);
				}
			}
		}

		return configs.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
	} catch (e) {
		console.error('Failed to list configs', e);
		return [];
	}
}

async function deleteConfig(configurationId: string, userId?: string): Promise<void> {
	assertSafeConfigId(configurationId);
	if (!userId) {
		throw new Error('userId is required');
	}
	const existing = await readStoredConfig(configurationId);
	if (!existing || existing.userId !== userId) {
		throw new Error(`Configuration ${configurationId} not found`);
	}
	const configPath = join(CONFIG_DIR, `${configurationId}.json`);
	await unlink(configPath);
}