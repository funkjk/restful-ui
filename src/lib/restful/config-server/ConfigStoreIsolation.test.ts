import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Redis } from '@upstash/redis';
import type { ServerConfig } from './ServerSupport';

vi.mock('$env/static/private', () => ({
	STORE_TYPE: 'inmemory',
	KV_REST_API_URL: 'https://example.upstash.io',
	KV_REST_API_TOKEN: 'test-token',
}));

const mockQuery = vi.fn();
vi.mock('$lib/db/postgres', () => ({
	getPool: () => ({ query: mockQuery }),
}));

import { InMemoryConfigStore, clearInMemoryConfigs } from './InMemoryConfigStore';
import { createUpstashConfigStore } from './UpstashConfigStore';
import { PostgresConfigStore } from './PostgresConfigStore';
import { FsConfigStore } from './FsConfigStore';

function sampleConfig(serverName = 'demo-api'): ServerConfig {
	return {
		openApiUrl: 'https://api.example.com/openapi.yaml',
		serverName,
		serverVersion: '1.0.0',
		timeout: 10000,
		maxRetries: 3,
		requestSettings: {
			headers: [{ name: 'Authorization', value: 'Bearer secret-token' }],
			useProxy: false,
		},
	};
}

function createFakeRedis(): Redis {
	const kv = new Map<string, unknown>();
	const sets = new Map<string, Set<string>>();

	const fake = {
		async get<T>(key: string): Promise<T | null> {
			return (kv.get(key) as T | undefined) ?? null;
		},
		async mget<T>(...keys: string[]): Promise<T> {
			return keys.map((k) => kv.get(k) ?? null) as unknown as T;
		},
		async smembers<T>(key: string): Promise<T> {
			return Array.from(sets.get(key) ?? []) as unknown as T;
		},
		pipeline() {
			const ops: Array<() => void> = [];
			return {
				set(key: string, value: unknown) {
					ops.push(() => kv.set(key, structuredClone(value)));
					return this;
				},
				del(key: string) {
					ops.push(() => kv.delete(key));
					return this;
				},
				sadd(key: string, member: string) {
					ops.push(() => {
						const set = sets.get(key) ?? new Set<string>();
						set.add(member);
						sets.set(key, set);
					});
					return this;
				},
				srem(key: string, member: string) {
					ops.push(() => {
						sets.get(key)?.delete(member);
					});
					return this;
				},
				async exec() {
					for (const op of ops) {
						op();
					}
					return [];
				},
			};
		},
		_seedRaw(key: string, value: unknown, legacyIndexKey?: string, id?: string) {
			kv.set(key, value);
			if (legacyIndexKey && id) {
				const set = sets.get(legacyIndexKey) ?? new Set<string>();
				set.add(id);
				sets.set(legacyIndexKey, set);
			}
		},
	};

	return fake as unknown as Redis;
}

describe('InMemoryConfigStore user isolation', () => {
	beforeEach(() => {
		clearInMemoryConfigs();
	});

	it('returns empty list and null when userId is omitted', async () => {
		await InMemoryConfigStore.writeConfig('cfg-1', {
			config: sampleConfig('user-a-api'),
			userId: 'user-a',
		});

		expect(await InMemoryConfigStore.listConfigs()).toEqual([]);
		expect(await InMemoryConfigStore.listConfigs(undefined)).toEqual([]);
		expect(await InMemoryConfigStore.readConfig('cfg-1')).toBeNull();
	});

	it('isolates configs between different users and strips userId from responses', async () => {
		const savedA = await InMemoryConfigStore.writeConfig('cfg-a', {
			config: sampleConfig('api-a'),
			userId: 'user-a',
		});
		await InMemoryConfigStore.writeConfig('cfg-b', {
			config: sampleConfig('api-b'),
			userId: 'user-b',
		});

		expect('userId' in savedA).toBe(false);

		const listA = await InMemoryConfigStore.listConfigs('user-a');
		expect(listA.map((c) => c.configurationId)).toEqual(['cfg-a']);
		expect('userId' in listA[0]).toBe(false);

		expect(await InMemoryConfigStore.readConfig('cfg-a', 'user-b')).toBeNull();
		await expect(
			InMemoryConfigStore.writeConfig('cfg-a', {
				config: sampleConfig('hijacked'),
				userId: 'user-b',
			}),
		).rejects.toThrow(/access denied/i);
		await expect(InMemoryConfigStore.deleteConfig('cfg-a', 'user-b')).rejects.toThrow(/not found/i);
	});

	it('rejects write and delete without userId', async () => {
		await expect(
			InMemoryConfigStore.writeConfig('cfg-1', { config: sampleConfig() }),
		).rejects.toThrow(/userId is required/i);
		await expect(InMemoryConfigStore.deleteConfig('cfg-1')).rejects.toThrow(/userId is required/i);
	});
});

describe('UpstashConfigStore user isolation', () => {
	it('isolates configs per user and blocks unauthenticated or legacy access', async () => {
		const fakeRedis = createFakeRedis() as Redis & {
			_seedRaw: (key: string, value: unknown, legacyIndexKey?: string, id?: string) => void;
		};
		// Seed a legacy config without userId
		fakeRedis._seedRaw(
			'restful-ui:config:legacy-1',
			{
				configurationId: 'legacy-1',
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
				config: sampleConfig('legacy-api'),
			},
			'restful-ui:config:ids',
			'legacy-1',
		);

		const store = createUpstashConfigStore(fakeRedis);

		await store.writeConfig('cfg-a', { config: sampleConfig('api-a'), userId: 'user-a' });
		await store.writeConfig('cfg-b', { config: sampleConfig('api-b'), userId: 'user-b' });

		// Unauthenticated callers see nothing
		expect(await store.listConfigs()).toEqual([]);
		expect(await store.readConfig('cfg-a')).toBeNull();
		expect(await store.readConfig('legacy-1')).toBeNull();

		// Legacy record without owner cannot be read, overwritten, or deleted by any user
		expect(await store.readConfig('legacy-1', 'user-a')).toBeNull();
		await expect(
			store.writeConfig('legacy-1', { config: sampleConfig('hijack'), userId: 'user-a' }),
		).rejects.toThrow(/access denied/i);
		await expect(store.deleteConfig('legacy-1', 'user-a')).rejects.toThrow(/not found/i);

		// Each user only sees their own configs
		const listA = await store.listConfigs('user-a');
		expect(listA.map((c) => c.configurationId)).toEqual(['cfg-a']);
		expect('userId' in listA[0]).toBe(false);

		const listB = await store.listConfigs('user-b');
		expect(listB.map((c) => c.configurationId)).toEqual(['cfg-b']);

		// Cross-user read/write/delete are blocked
		expect(await store.readConfig('cfg-a', 'user-b')).toBeNull();
		await expect(
			store.writeConfig('cfg-a', { config: sampleConfig('hijack'), userId: 'user-b' }),
		).rejects.toThrow(/access denied/i);
		await expect(store.deleteConfig('cfg-a', 'user-b')).rejects.toThrow(/not found/i);

		// Owner can update and delete
		const updated = await store.writeConfig('cfg-a', {
			config: sampleConfig('api-a-v2'),
			userId: 'user-a',
		});
		expect(updated.config.serverName).toBe('api-a-v2');
		await store.deleteConfig('cfg-a', 'user-a');
		expect(await store.listConfigs('user-a')).toEqual([]);
	});
});

describe('PostgresConfigStore user isolation', () => {
	beforeEach(() => {
		mockQuery.mockReset();
	});

	it('never queries database when userId is missing on read/list/delete', async () => {
		expect(await PostgresConfigStore.listConfigs()).toEqual([]);
		expect(await PostgresConfigStore.readConfig('cfg-1')).toBeNull();
		await expect(PostgresConfigStore.deleteConfig('cfg-1')).rejects.toThrow(/userId is required/i);
		expect(mockQuery).not.toHaveBeenCalled();
	});

	it('always scopes listConfigs and readConfig by user_id', async () => {
		mockQuery.mockResolvedValueOnce({ rows: [] });
		await PostgresConfigStore.listConfigs('user-a');
		expect(mockQuery).toHaveBeenCalledWith(
			expect.stringContaining('WHERE user_id = $1'),
			['user-a'],
		);

		mockQuery.mockResolvedValueOnce({ rows: [] });
		await PostgresConfigStore.readConfig('cfg-1', 'user-a');
		expect(mockQuery).toHaveBeenLastCalledWith(
			expect.stringContaining('WHERE configuration_id = $1 AND user_id = $2'),
			['cfg-1', 'user-a'],
		);
	});

	it('blocks overwriting another user configuration', async () => {
		mockQuery.mockResolvedValueOnce({
			rows: [{ configuration_id: 'cfg-1', user_id: 'user-a' }],
		});

		await expect(
			PostgresConfigStore.writeConfig('cfg-1', {
				config: sampleConfig('hijack'),
				userId: 'user-b',
			}),
		).rejects.toThrow(/access denied/i);
		expect(mockQuery).toHaveBeenCalledTimes(1);
	});
});

describe('FsConfigStore security guards', () => {
	it('returns empty/null when userId is missing and rejects unsafe configuration IDs', async () => {
		expect(await FsConfigStore.listConfigs()).toEqual([]);
		expect(await FsConfigStore.readConfig('cfg-1')).toBeNull();
		expect(await FsConfigStore.readConfig('../secret', 'user-a')).toBeNull();
		await expect(
			FsConfigStore.writeConfig('../evil', { config: sampleConfig(), userId: 'user-a' }),
		).rejects.toThrow(/Invalid configuration ID/i);
		await expect(FsConfigStore.deleteConfig('../evil', 'user-a')).rejects.toThrow(
			/Invalid configuration ID/i,
		);
	});
});
