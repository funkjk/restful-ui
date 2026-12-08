import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import type { ServerConfig } from '$lib/restful/config-server/ServerSupport';

let currentUserId: string | null = null;

vi.mock('$env/static/private', () => ({
	STORE_TYPE: 'inmemory',
	KV_REST_API_URL: 'https://example.upstash.io',
	KV_REST_API_TOKEN: 'test-token',
}));

vi.mock('$lib/auth/middleware', () => ({
	getUserId: () => currentUserId,
	requireAuth: () => {
		if (!currentUserId) {
			throw { status: 401, body: { message: 'Unauthorized: Authentication required' } };
		}
		return currentUserId;
	},
}));

import { clearInMemoryConfigs } from '$lib/restful/config-server/InMemoryConfigStore';
import { GET as listConfigsGet, POST as saveConfigPost } from './+server';
import { GET as getConfigById, PUT as updateConfigPut, DELETE as deleteConfigDel } from './[id]/+server';
import { POST as copyConfigPost } from './copy/+server';
import { GET as customConfigsGet } from '../custom/configs/+server';

function sampleConfig(serverName = 'demo-api'): ServerConfig {
	return {
		openApiUrl: 'https://api.example.com/openapi.yaml',
		serverName,
		serverVersion: '1.0.0',
		timeout: 10000,
		maxRetries: 3,
		requestSettings: {
			headers: [{ name: 'Authorization', value: 'Bearer secret' }],
			useProxy: false,
		},
	};
}

function makeEvent(options: {
	url?: string;
	method?: string;
	params?: Record<string, string>;
	jsonBody?: unknown;
	formBody?: Record<string, string>;
}): RequestEvent {
	const url = new URL(options.url ?? 'https://app.example.com/api/configs');
	let request: Request;
	if (options.formBody) {
		const params = new URLSearchParams(options.formBody);
		request = new Request(url, {
			method: options.method ?? 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: params.toString(),
		});
	} else if (options.jsonBody !== undefined) {
		request = new Request(url, {
			method: options.method ?? 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(options.jsonBody),
		});
	} else {
		request = new Request(url, { method: options.method ?? 'GET' });
	}

	return {
		request,
		url,
		params: options.params ?? {},
		locals: {},
		cookies: { getAll: () => [] },
	} as unknown as RequestEvent;
}

describe('/api/configs authentication and authorization', () => {
	beforeEach(() => {
		clearInMemoryConfigs();
		currentUserId = null;
	});

	it('returns empty list for unauthenticated users and isolates lists per user', async () => {
		currentUserId = 'user-a';
		const saveResA = await saveConfigPost(makeEvent({ jsonBody: sampleConfig('api-a') }));
		expect(saveResA.status).toBe(200);
		const { configurationId: idA } = await saveResA.json();

		currentUserId = 'user-b';
		const saveResB = await saveConfigPost(makeEvent({ jsonBody: sampleConfig('api-b') }));
		expect(saveResB.status).toBe(200);

		// Unauthenticated GET /api/configs and /api/custom/configs return empty list
		currentUserId = null;
		const unauthList = await listConfigsGet(makeEvent({}));
		expect(unauthList.status).toBe(200);
		expect(await unauthList.json()).toEqual([]);

		const unauthCustom = await customConfigsGet(makeEvent({ url: 'https://app.example.com/api/custom/configs' }));
		expect(unauthCustom.status).toBe(200);
		expect(await unauthCustom.json()).toEqual([]);

		// Authenticated user-a sees only their own config
		currentUserId = 'user-a';
		const listA = await listConfigsGet(makeEvent({}));
		const itemsA = await listA.json();
		expect(itemsA).toHaveLength(1);
		expect(itemsA[0].configurationId).toBe(idA);
	});

	it('blocks unauthenticated and cross-user access on /api/configs/[id]', async () => {
		currentUserId = 'user-a';
		const saveRes = await saveConfigPost(makeEvent({ jsonBody: sampleConfig('api-a') }));
		const { configurationId } = await saveRes.json();

		// Unauthenticated -> 401
		currentUserId = null;
		expect((await getConfigById(makeEvent({ params: { id: configurationId } }))).status).toBe(401);
		expect(
			(
				await updateConfigPut(
					makeEvent({ method: 'PUT', params: { id: configurationId }, jsonBody: sampleConfig('x') }),
				)
			).status,
		).toBe(401);
		expect(
			(await deleteConfigDel(makeEvent({ method: 'DELETE', params: { id: configurationId } }))).status,
		).toBe(401);

		// Another user -> 404
		currentUserId = 'user-b';
		expect((await getConfigById(makeEvent({ params: { id: configurationId } }))).status).toBe(404);
		expect(
			(
				await updateConfigPut(
					makeEvent({ method: 'PUT', params: { id: configurationId }, jsonBody: sampleConfig('hijack') }),
				)
			).status,
		).toBe(404);
		expect(
			(await deleteConfigDel(makeEvent({ method: 'DELETE', params: { id: configurationId } }))).status,
		).toBe(404);

		// Owner -> 200
		currentUserId = 'user-a';
		const okRes = await getConfigById(makeEvent({ params: { id: configurationId } }));
		expect(okRes.status).toBe(200);
		const body = await okRes.json();
		expect(body.configurationId).toBe(configurationId);
	});

	it('requires auth and ownership on POST /api/configs/copy', async () => {
		currentUserId = 'user-a';
		const saveRes = await saveConfigPost(makeEvent({ jsonBody: sampleConfig('api-a') }));
		const { configurationId } = await saveRes.json();

		// Unauthenticated -> 401
		currentUserId = null;
		const unauthCopy = await copyConfigPost(
			makeEvent({ url: 'https://app.example.com/api/configs/copy', formBody: { configurationId } }),
		);
		expect(unauthCopy.status).toBe(401);

		// Another user -> 404
		currentUserId = 'user-b';
		const crossCopy = await copyConfigPost(
			makeEvent({ url: 'https://app.example.com/api/configs/copy', formBody: { configurationId } }),
		);
		expect(crossCopy.status).toBe(404);

		// Owner -> 200 and new config belongs to owner
		currentUserId = 'user-a';
		const okCopy = await copyConfigPost(
			makeEvent({
				url: 'https://app.example.com/api/configs/copy',
				formBody: { configurationId, newName: 'api-a-copy' },
			}),
		);
		expect(okCopy.status).toBe(200);
		const { configurationId: copiedId } = await okCopy.json();
		expect(copiedId).not.toBe(configurationId);

		const listA = await (await listConfigsGet(makeEvent({}))).json();
		expect(listA.map((c: { configurationId: string }) => c.configurationId).sort()).toEqual(
			[configurationId, copiedId].sort(),
		);
	});
});
