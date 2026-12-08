import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';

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

import { clearAllMcpServers, setMcpServer } from '$lib/mcp/server-state';
import type { OpenApiMcpServer } from '$lib/mcp/openapi-mcp-server';
import { GET as mcpInitGet, POST as mcpInitPost, DELETE as mcpInitDel } from './init/+server';
import { GET as mcpRootGet, POST as mcpRootPost } from './+server';
import { GET as mcpCidGet, POST as mcpCidPost } from './[cid]/+server';

const originalEnableMcp = process.env.ENABLE_HTTP_MCP;
const originalE2e = process.env.E2E_TEST;

function makeEvent(options: {
	url?: string;
	method?: string;
	params?: Record<string, string>;
	jsonBody?: unknown;
}): RequestEvent {
	const url = new URL(options.url ?? 'https://app.example.com/api/mcp/init');
	const request = new Request(url, {
		method: options.method ?? 'GET',
		...(options.jsonBody !== undefined
			? {
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(options.jsonBody),
				}
			: {}),
	});
	return {
		request,
		url,
		params: options.params ?? {},
		locals: {},
		cookies: { getAll: () => [] },
	} as unknown as RequestEvent;
}

beforeEach(() => {
	clearAllMcpServers();
	currentUserId = null;
	delete process.env.ENABLE_HTTP_MCP;
	delete process.env.E2E_TEST;
});

afterEach(() => {
	if (originalEnableMcp === undefined) delete process.env.ENABLE_HTTP_MCP;
	else process.env.ENABLE_HTTP_MCP = originalEnableMcp;
	if (originalE2e === undefined) delete process.env.E2E_TEST;
	else process.env.E2E_TEST = originalE2e;
});

describe('HTTP MCP endpoint security', () => {
	it('disables all HTTP MCP routes by default when ENABLE_HTTP_MCP is not true', async () => {
		currentUserId = 'user-a';

		expect((await mcpInitGet(makeEvent({}))).status).toBe(404);
		expect((await mcpInitPost(makeEvent({ method: 'POST', jsonBody: {} }))).status).toBe(404);
		expect((await mcpInitDel(makeEvent({ method: 'DELETE' }))).status).toBe(404);
		expect((await mcpRootGet(makeEvent({ url: 'https://app.example.com/api/mcp' }) as never)).status).toBe(
			404,
		);
		expect(
			(
				await mcpRootPost(
					makeEvent({ url: 'https://app.example.com/api/mcp', method: 'POST', jsonBody: {} }) as never,
				)
			).status,
		).toBe(404);
		expect(
			(
				await mcpCidGet(
					makeEvent({ url: 'https://app.example.com/api/mcp/cid-1', params: { cid: 'cid-1' } }) as never,
				)
			).status,
		).toBe(404);
		expect(
			(
				await mcpCidPost(
					makeEvent({
						url: 'https://app.example.com/api/mcp/cid-1',
						method: 'POST',
						params: { cid: 'cid-1' },
						jsonBody: {},
					}) as never,
				)
			).status,
		).toBe(404);
	});

	it('requires authentication on all MCP routes when enabled', async () => {
		process.env.ENABLE_HTTP_MCP = 'true';
		currentUserId = null;

		expect((await mcpInitGet(makeEvent({}))).status).toBe(401);
		expect(
			(
				await mcpInitPost(
					makeEvent({ method: 'POST', jsonBody: { openApiUrl: 'https://example.com/oas.yaml' } }),
				)
			).status,
		).toBe(401);
		expect((await mcpInitDel(makeEvent({ method: 'DELETE' }))).status).toBe(401);
		expect((await mcpRootGet(makeEvent({ url: 'https://app.example.com/api/mcp' }) as never)).status).toBe(
			401,
		);
		expect(
			(
				await mcpCidGet(
					makeEvent({ url: 'https://app.example.com/api/mcp/cid-1', params: { cid: 'cid-1' } }) as never,
				)
			).status,
		).toBe(401);
	});

	it('blocks SSRF targets in POST /api/mcp/init', async () => {
		process.env.ENABLE_HTTP_MCP = 'true';
		currentUserId = 'user-a';

		const res = await mcpInitPost(
			makeEvent({
				method: 'POST',
				jsonBody: { openApiUrl: 'http://169.254.169.254/latest/meta-data' },
			}),
		);
		expect(res.status).toBe(403);
	});

	it('isolates initialized MCP server state per authenticated user', async () => {
		process.env.ENABLE_HTTP_MCP = 'true';

		const fakeServer = {
			getAvailableTools: async () => [],
			getAvailableResources: async () => [],
		} as unknown as OpenApiMcpServer;

		setMcpServer('user-a', 'default', fakeServer, {
			openApiUrl: 'https://api.example.com/oas.yaml',
			serverName: 'user-a-mcp',
			serverVersion: '1.0.0',
			timeout: 10000,
			maxRetries: 3,
			requestSettings: { headers: [], useProxy: false },
		});

		currentUserId = 'user-a';
		const stateA = await (await mcpInitGet(makeEvent({}))).json();
		expect(stateA.isRunning).toBe(true);
		expect(stateA.serverName).toBe('user-a-mcp');

		currentUserId = 'user-b';
		const stateB = await (await mcpInitGet(makeEvent({}))).json();
		expect(stateB.isRunning).toBe(false);
		expect(stateB.serverName).toBe('');
	});
});
