import { describe, expect, it } from 'vitest';
import {
	assertSafeOAuthEndpointUrl,
	buildAuthorizationUrl,
	exchangeAuthorizationCode,
} from './oauth2Pkce';

describe('OAuth2 endpoint URL scheme validation', () => {
	it('allows https endpoints and local loopback http endpoints', () => {
		expect(assertSafeOAuthEndpointUrl('https://auth.example.com/oauth/authorize').protocol).toBe(
			'https:',
		);
		expect(assertSafeOAuthEndpointUrl('http://localhost:8080/authorize').hostname).toBe('localhost');
		expect(assertSafeOAuthEndpointUrl('http://127.0.0.1:8080/token').hostname).toBe('127.0.0.1');
	});

	it('rejects javascript:, data:, and non-local http: URLs', async () => {
		expect(() =>
			buildAuthorizationUrl({
				authorizationUrl: 'javascript:alert(1)',
				clientId: 'app',
				redirectUri: 'https://app.example.com/api/security/callback',
				scopes: ['read'],
				codeChallenge: 'challenge',
				state: 'state',
				offlineAccess: false,
			}),
		).toThrow(/https:\/\//);

		expect(() => assertSafeOAuthEndpointUrl('data:text/html,<script>alert(1)</script>')).toThrow(
			/https:\/\//,
		);
		expect(() => assertSafeOAuthEndpointUrl('http://auth.example.com/authorize')).toThrow(
			/https:\/\//,
		);

		await expect(
			exchangeAuthorizationCode({
				tokenUrl: 'http://evil.example.com/token',
				clientId: 'app',
				code: 'code',
				codeVerifier: 'verifier',
				redirectUri: 'https://app.example.com/api/security/callback',
			}),
		).rejects.toThrow(/https:\/\//);
	});
});
