import { afterEach, describe, expect, it } from 'vitest';
import { buildCorsHeaders, isOriginAllowed } from './cors';

const originalAllowedOrigins = process.env.CORS_ALLOWED_ORIGINS;

afterEach(() => {
	if (originalAllowedOrigins === undefined) {
		delete process.env.CORS_ALLOWED_ORIGINS;
	} else {
		process.env.CORS_ALLOWED_ORIGINS = originalAllowedOrigins;
	}
});

describe('CORS headers for /api/configs', () => {
	it('does not grant credentialed cross-origin access when CORS_ALLOWED_ORIGINS is unset', () => {
		delete process.env.CORS_ALLOWED_ORIGINS;
		const req = new Request('https://app.example.com/api/configs', {
			headers: { Origin: 'https://evil.example.com' },
		});

		const headers = buildCorsHeaders(req);
		expect(headers.get('Access-Control-Allow-Origin')).toBeNull();
		expect(headers.get('Access-Control-Allow-Credentials')).toBeNull();
		// Proxy helper continues to treat unset allowlist as unrestricted for non-credentialed proxy
		expect(isOriginAllowed('https://any.example.com')).toBe(true);
	});

	it('grants credentialed CORS headers only to explicitly allowed origins', () => {
		process.env.CORS_ALLOWED_ORIGINS = 'https://trusted.example.com, http://localhost:4210';

		const allowedReq = new Request('https://app.example.com/api/configs', {
			headers: { Origin: 'https://trusted.example.com' },
		});
		const allowedHeaders = buildCorsHeaders(allowedReq);
		expect(allowedHeaders.get('Access-Control-Allow-Origin')).toBe('https://trusted.example.com');
		expect(allowedHeaders.get('Access-Control-Allow-Credentials')).toBe('true');
		expect(allowedHeaders.get('Vary')).toBe('Origin');

		const blockedReq = new Request('https://app.example.com/api/configs', {
			headers: { Origin: 'https://evil.example.com' },
		});
		const blockedHeaders = buildCorsHeaders(blockedReq);
		expect(blockedHeaders.get('Access-Control-Allow-Origin')).toBeNull();
		expect(blockedHeaders.get('Access-Control-Allow-Credentials')).toBeNull();
	});
});
