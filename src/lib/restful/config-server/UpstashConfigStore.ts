import { KV_REST_API_URL, KV_REST_API_TOKEN } from '$env/static/private';
import { Redis } from '@upstash/redis';
import type { ConfigStore } from './ConfigStore';
import type { ServerConfigResponse } from './ServerSupport';

const KEY_PREFIX = 'restful-ui:config:';
const LEGACY_INDEX_KEY = 'restful-ui:config:ids';
const USER_INDEX_PREFIX = 'restful-ui:user:';
const USER_INDEX_SUFFIX = ':config:ids';

type StoredUpstashConfig = ServerConfigResponse & {
	userId?: string;
};

let redis: Redis | undefined;

function getRedis(): Redis {
	if (!redis) {
		redis = new Redis({
			url: KV_REST_API_URL,
			token: KV_REST_API_TOKEN,
		});
	}
	return redis;
}

function configKey(configurationId: string): string {
	return `${KEY_PREFIX}${configurationId}`;
}

function userIndexKey(userId: string): string {
	return `${USER_INDEX_PREFIX}${userId}${USER_INDEX_SUFFIX}`;
}

function parseStoredConfig(raw: unknown): StoredUpstashConfig | null {
	if (!raw || typeof raw !== 'object') {
		return null;
	}
	const record = raw as StoredUpstashConfig;
	return {
		...record,
		createdAt: record.createdAt ? new Date(record.createdAt) : new Date(),
		updatedAt: record.updatedAt ? new Date(record.updatedAt) : new Date(),
	};
}

function toConfigResponse(record: StoredUpstashConfig): ServerConfigResponse {
	return {
		configurationId: record.configurationId,
		createdAt: record.createdAt,
		updatedAt: record.updatedAt,
		config: record.config,
	};
}

export function createUpstashConfigStore(client?: Redis): ConfigStore {
	const redisClient = client ?? getRedis();
	return {
		async writeConfig(
			configurationId: string,
			config: Partial<ServerConfigResponse> & { userId?: string },
		): Promise<ServerConfigResponse> {
			if (!config.config) {
				throw new Error('ServerConfig is required');
			}
			if (!config.userId) {
				throw new Error('userId is required');
			}

			const existingRaw = await redisClient.get<StoredUpstashConfig>(configKey(configurationId));
			const existing = parseStoredConfig(existingRaw);
			if (existing && existing.userId !== config.userId) {
				throw new Error(`Configuration ${configurationId} not found or access denied`);
			}

			const now = new Date();
			const storedConfig: StoredUpstashConfig = {
				configurationId,
				userId: config.userId,
				config: config.config,
				createdAt: existing?.createdAt ?? config.createdAt ?? now,
				updatedAt: now,
			};

			const pipeline = redisClient.pipeline();
			pipeline.set(configKey(configurationId), storedConfig);
			pipeline.sadd(userIndexKey(config.userId), configurationId);
			await pipeline.exec();

			return toConfigResponse(storedConfig);
		},

		async readConfig(configurationId: string, userId?: string): Promise<ServerConfigResponse | null> {
			if (!userId) {
				return null;
			}
			const raw = await redisClient.get<StoredUpstashConfig>(configKey(configurationId));
			const parsed = parseStoredConfig(raw);
			if (!parsed || parsed.userId !== userId) {
				return null;
			}
			return toConfigResponse(parsed);
		},

		async listConfigs(userId?: string): Promise<ServerConfigResponse[]> {
			if (!userId) {
				return [];
			}
			const ids = await redisClient.smembers<string[]>(userIndexKey(userId));
			if (!ids?.length) {
				return [];
			}

			const keys = ids.map(configKey);
			const values = await redisClient.mget<StoredUpstashConfig[]>(...keys);
			const configs: ServerConfigResponse[] = [];

			for (let i = 0; i < ids.length; i++) {
				const parsed = parseStoredConfig(values[i]);
				if (parsed && parsed.userId === userId) {
					configs.push(toConfigResponse(parsed));
				}
			}

			return configs.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
		},

		async deleteConfig(configurationId: string, userId?: string): Promise<void> {
			if (!userId) {
				throw new Error('userId is required');
			}
			const raw = await redisClient.get<StoredUpstashConfig>(configKey(configurationId));
			const existing = parseStoredConfig(raw);
			if (!existing || existing.userId !== userId) {
				throw new Error(`Configuration ${configurationId} not found`);
			}

			const pipeline = redisClient.pipeline();
			pipeline.del(configKey(configurationId));
			pipeline.srem(userIndexKey(userId), configurationId);
			pipeline.srem(LEGACY_INDEX_KEY, configurationId);
			await pipeline.exec();
		},
	};
}
