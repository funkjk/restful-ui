import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import {
	assertSafeExternalUrl,
	isBlockedHostname,
	isPrivateOrReservedIp,
	SsrfBlockedError,
} from './ssrf';
import { handleCorsAnywhereProxy } from './cors-anywhere-proxy';

const originalE2e = process.env.E2E_TEST;
const originalAllowPrivate = process.env.ALLOW_PRIVATE_PROXY_TARGETS;

afterEach(() => {
	vi.restoreAllMocks();
	if (originalE2e === undefined) delete process.env.E2E_TEST;
	else process.env.E2E_TEST = originalE2e;
	if (originalAllowPrivate === undefined) delete process.env.ALLOW_PRIVATE_PROXY_TARGETS;
	else process.env.ALLOW_PRIVATE_PROXY_TARGETS = originalAllowPrivate;
});

describe('SSRF IP and host guards', () => {
	it('identifies private, loopback, link-local, and metadata IPs', () => {
		expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
		expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true);
		expect(isPrivateOrReservedIp('172.16.0.1')).toBe(true);
		expect(isPrivateOrReservedIp('192.168.1.10')).toBe(true);
		expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
		expect(isPrivateOrReservedIp('100.64.0.1')).toBe(true);
		expect(isPrivateOrReservedIp('::1')).toBe(true);
		expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
		expect(isPrivateOrReservedIp('fc00::1')).toBe(true);
		expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
		expect(isPrivateOrReservedIp('::ffff:169.254.169.254')).toBe(true);

		// Public IPs
		expect(isPrivateOrReservedIp('8.8.8.8')).toBe(false);
		expect(isPrivateOrReservedIp('1.1.1.1')).toBe(false);
		expect(isPrivateOrReservedIp('2606:4700:4700::1111')).toBe(false);
	});

	it('blocks internal hostnames', () => {
		expect(isBlockedHostname('localhost')).toBe(true);
		expect(isBlockedHostname('api.localhost')).toBe(true);
		expect(isBlockedHostname('metadata.google.internal')).toBe(true);
		expect(isBlockedHostname('printer.local')).toBe(true);
		expect(isBlockedHostname('api.example.com')).toBe(false);
	});

	it('rejects non-http protocols, private IPs, and DNS records pointing to private IPs', async () => {
		delete process.env.E2E_TEST;
		delete process.env.ALLOW_PRIVATE_PROXY_TARGETS;

		await expect(assertSafeExternalUrl('file:///etc/passwd')).rejects.toThrow(SsrfBlockedError);
		await expect(assertSafeExternalUrl('http://169.254.169.254/latest/meta-data')).rejects.toThrow(
			SsrfBlockedError,
		);
		await expect(assertSafeExternalUrl('http://127.0.0.1:4210/api/configs')).rejects.toThrow(
			SsrfBlockedError,
		);
		await expect(
			assertSafeExternalUrl('https://rebind.example.com/api', {
				lookup: async () => [
					{ address: '93.184.216.34', family: 4 },
					{ address: '10.0.0.1', family: 4 },
				],
			}),
		).rejects.toThrow(SsrfBlockedError);

		const ok = await assertSafeExternalUrl('https://api.example.com/v1', {
			lookup: async () => [{ address: '93.184.216.34', family: 4 }],
		});
		expect(ok.hostname).toBe('api.example.com');
	});
});

describe('CORS proxy security controls', () => {
	it('returns 403 for SSRF targets like metadata IP or loopback', async () => {
		delete process.env.E2E_TEST;
		delete process.env.ALLOW_PRIVATE_PROXY_TARGETS;

		const request = new Request(
			'https://app.example.com/api/proxy/http%3A%2F%2F169.254.169.254%2Flatest%2Fmeta-data',
			{ method: 'GET' },
		);
		const event = {
			request,
			url: new URL(request.url),
			params: { path: 'http%3A%2F%2F169.254.169.254%2Flatest%2Fmeta-data' },
		} as unknown as RequestEvent;

		const res = await handleCorsAnywhereProxy(event);
		expect(res.status).toBe(403);
	});

	it('strips Cookie header before forwarding requests to upstream targets', async () => {
		delete process.env.E2E_TEST;
		delete process.env.ALLOW_PRIVATE_PROXY_TARGETS;

		let forwardedHeaders: Headers | undefined;
		vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
			forwardedHeaders = new Headers(init?.headers);
			return new Response(JSON.stringify({ ok: true }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' },
			});
		});

		const request = new Request('https://app.example.com/api/proxy/https%3A%2F%2F1.1.1.1%2Ftest', {
			method: 'GET',
			headers: {
				Cookie: 'kinde_access_token=secret-jwt',
				Authorization: 'Bearer api-token',
			},
		});
		const event = {
			request,
			url: new URL(request.url),
			params: { path: 'https%3A%2F%2F1.1.1.1%2Ftest' },
		} as unknown as RequestEvent;

		const res = await handleCorsAnywhereProxy(event);
		expect(res.status).toBe(200);
		expect(forwardedHeaders?.get('cookie')).toBeNull();
		expect(forwardedHeaders?.get('authorization')).toBe('Bearer api-token');
	});
});
