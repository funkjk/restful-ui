import { afterEach, describe, expect, it } from 'vitest';
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import {
	consumePostLoginRedirectCookie,
	createCookieSessionManager,
	DEFAULT_SESSION_MAX_AGE_SECONDS,
	hasKindeSessionCookie,
	isSecureRequest,
	KINDE_COOKIE_PREFIX,
	mapKindeUser,
	POST_LOGIN_REDIRECT_COOKIE,
	resolveKindeConfig,
	resolveSafePostLoginRedirectUrl,
	setPostLoginRedirectCookie,
} from './kinde';
import { getUserId, isAuthenticated, requireAuth, TEST_USER_ID } from './middleware';

function createMemoryCookies() {
	const store = new Map<string, { value: string; options: unknown }>();
	const cookies: Pick<Cookies, 'get' | 'set' | 'delete' | 'getAll'> = {
		get(name: string) {
			return store.get(name)?.value;
		},
		set(name: string, value: string, options: unknown) {
			store.set(name, { value, options });
		},
		delete(name: string) {
			store.delete(name);
		},
		getAll() {
			return Array.from(store.entries()).map(([name, entry]) => ({
				name,
				value: entry.value,
			}));
		},
	};
	return { cookies, store };
}

describe('resolveKindeConfig', () => {
	it('returns null when required Kinde credentials are missing', () => {
		expect(resolveKindeConfig({}, 'http://localhost:4210')).toBeNull();
		expect(
			resolveKindeConfig(
				{ KINDE_ISSUER_URL: 'https://demo.kinde.com', KINDE_CLIENT_ID: 'cid' },
				'http://localhost:4210',
			),
		).toBeNull();
	});

	it('derives redirect and logout URLs from origin and base path when omitted', () => {
		const config = resolveKindeConfig(
			{
				KINDE_ISSUER_URL: 'https://demo.kinde.com/',
				KINDE_CLIENT_ID: 'client-123',
				KINDE_CLIENT_SECRET: 'secret-456',
			},
			'http://localhost:4210',
			'/',
		);

		expect(config).toEqual({
			authDomain: 'https://demo.kinde.com',
			clientId: 'client-123',
			clientSecret: 'secret-456',
			redirectURL: 'http://localhost:4210/api/auth/kinde_callback',
			logoutRedirectURL: 'http://localhost:4210',
			audience: undefined,
			scope: undefined,
			cookieDomain: undefined,
			sessionMaxAgeSeconds: DEFAULT_SESSION_MAX_AGE_SECONDS,
		});
	});

	it('respects explicit override environment variables and custom basePath', () => {
		const config = resolveKindeConfig(
			{
				KINDE_ISSUER_URL: 'https://demo.kinde.com',
				KINDE_CLIENT_ID: 'client-123',
				KINDE_CLIENT_SECRET: 'secret-456',
				KINDE_REDIRECT_URL: 'https://app.example.com/custom/callback',
				KINDE_POST_LOGOUT_REDIRECT_URL: 'https://app.example.com/goodbye',
				KINDE_SESSION_MAX_AGE: '3600',
				KINDE_COOKIE_DOMAIN: '.example.com',
			},
			'http://localhost:4210',
			'/sub',
		);

		expect(config?.redirectURL).toBe('https://app.example.com/custom/callback');
		expect(config?.logoutRedirectURL).toBe('https://app.example.com/goodbye');
		expect(config?.sessionMaxAgeSeconds).toBe(3600);
		expect(config?.cookieDomain).toBe('.example.com');
	});
});

describe('createCookieSessionManager', () => {
	it('stores, reads, removes, and destroys only Kinde cookies', async () => {
		const { cookies, store } = createMemoryCookies();
		cookies.set('unrelated_cookie', 'keep-me', { path: '/' });

		const manager = createCookieSessionManager(cookies, {
			secure: true,
			maxAgeSeconds: 1800,
		});

		await manager.setSessionItem('access_token', 'tok-123');
		await manager.setSessionItem('user', { id: 'kp_1', email: 'a@example.com' });
		await manager.setSessionItem('ac-state-key', '012345');

		expect(hasKindeSessionCookie(cookies)).toBe(true);
		expect(await manager.getSessionItem('access_token')).toBe('tok-123');
		expect(await manager.getSessionItem('user')).toEqual({ id: 'kp_1', email: 'a@example.com' });
		// State values must remain raw strings, not parsed numbers
		expect(await manager.getSessionItem('ac-state-key')).toBe('012345');

		const storedToken = store.get(`${KINDE_COOKIE_PREFIX}access_token`);
		expect(storedToken?.options).toMatchObject({
			httpOnly: true,
			sameSite: 'lax',
			secure: true,
			path: '/',
			maxAge: 1800,
		});

		await manager.removeSessionItem('access_token');
		expect(await manager.getSessionItem('access_token')).toBeNull();

		await manager.destroySession();
		expect(await manager.getSessionItem('user')).toBeNull();
		expect(cookies.get('unrelated_cookie')).toBe('keep-me');
	});
});

describe('post-login redirect safety', () => {
	it('allows same-origin paths and rejects external URLs', () => {
		expect(
			resolveSafePostLoginRedirectUrl('/cid/abc-123/#?*page=setting', 'https://app.example.com'),
		).toBe('https://app.example.com/cid/abc-123/#?*page=setting');

		expect(
			resolveSafePostLoginRedirectUrl('https://evil.example/phish', 'https://app.example.com'),
		).toBe('https://app.example.com/');

		expect(resolveSafePostLoginRedirectUrl('//evil.example/phish', 'https://app.example.com')).toBe(
			'https://app.example.com/',
		);
	});

	it('stores and consumes post-login redirect cookie once', () => {
		const { cookies } = createMemoryCookies();
		setPostLoginRedirectCookie(cookies, '/cid/test-1/', 'https://app.example.com', {
			secure: true,
		});
		expect(cookies.get(POST_LOGIN_REDIRECT_COOKIE)).toBe('/cid/test-1/');

		const first = consumePostLoginRedirectCookie(cookies, 'https://app.example.com', {});
		expect(first).toBe('https://app.example.com/cid/test-1/');
		expect(cookies.get(POST_LOGIN_REDIRECT_COOKIE)).toBeUndefined();

		const second = consumePostLoginRedirectCookie(cookies, 'https://app.example.com', {});
		expect(second).toBe('https://app.example.com/');
	});
});

describe('helpers and middleware', () => {
	const originalNodeEnv = process.env.NODE_ENV;
	const originalE2e = process.env.E2E_TEST;

	afterEach(() => {
		process.env.NODE_ENV = originalNodeEnv;
		if (originalE2e === undefined) {
			delete process.env.E2E_TEST;
		} else {
			process.env.E2E_TEST = originalE2e;
		}
	});

	it('detects secure requests from protocol and X-Forwarded-Proto', () => {
		expect(
			isSecureRequest(new URL('https://app.example.com'), new Request('https://app.example.com')),
		).toBe(true);
		expect(
			isSecureRequest(new URL('http://localhost:4210'), new Request('http://localhost:4210')),
		).toBe(false);
		expect(
			isSecureRequest(
				new URL('http://internal.local'),
				new Request('http://internal.local', {
					headers: { 'x-forwarded-proto': 'https, http' },
				}),
			),
		).toBe(true);
	});

	it('maps Kinde user profile fields cleanly', () => {
		expect(
			mapKindeUser({
				id: 'kp_123',
				email: 'user@example.com',
				given_name: 'Kenji',
				family_name: 'Dev',
				picture: 'https://lh3.googleusercontent.com/avatar',
			}),
		).toEqual({
			id: 'kp_123',
			email: 'user@example.com',
			givenName: 'Kenji',
			familyName: 'Dev',
			picture: 'https://lh3.googleusercontent.com/avatar',
		});
	});

	it('enforces authentication in requireAuth and getUserId', () => {
		process.env.NODE_ENV = 'production';
		delete process.env.E2E_TEST;

		const anonEvent = { locals: { user: null } } as unknown as RequestEvent;
		expect(getUserId(anonEvent)).toBeNull();
		expect(isAuthenticated(anonEvent)).toBe(false);
		expect(() => requireAuth(anonEvent)).toThrow();

		const authedEvent = {
			locals: {
				user: {
					id: 'kp_user_1',
					email: 'u@example.com',
					givenName: 'U',
					familyName: null,
					picture: null,
				},
			},
		} as unknown as RequestEvent;
		expect(getUserId(authedEvent)).toBe('kp_user_1');
		expect(requireAuth(authedEvent)).toBe('kp_user_1');
		expect(isAuthenticated(authedEvent)).toBe(true);

		process.env.E2E_TEST = 'true';
		expect(requireAuth(anonEvent)).toBe(TEST_USER_ID);
		expect(getUserId(anonEvent)).toBe(TEST_USER_ID);
	});
});
