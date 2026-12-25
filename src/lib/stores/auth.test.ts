import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import {
	authState,
	buildLoginUrl,
	buildLogoutUrl,
	getUserDisplayName,
	getUserInitials,
	refreshAuth,
	resetAuthState,
} from './auth';

describe('auth store', () => {
	beforeEach(() => {
		resetAuthState();
	});

	it('populates auth state from /api/auth/me', async () => {
		const mockFetch = vi.fn(async () =>
			new Response(
				JSON.stringify({
					authenticated: true,
					authEnabled: true,
					user: {
						id: 'kp_1',
						email: 'ada@example.com',
						givenName: 'Ada',
						familyName: 'Lovelace',
						picture: null,
					},
				}),
				{ status: 200, headers: { 'Content-Type': 'application/json' } },
			),
		) as unknown as typeof fetch;

		const state = await refreshAuth(mockFetch);
		expect(state.initialized).toBe(true);
		expect(state.authEnabled).toBe(true);
		expect(state.user?.id).toBe('kp_1');
		expect(get(authState)).toEqual(state);
		expect(getUserDisplayName(state.user!)).toBe('Ada Lovelace');
		expect(getUserInitials(state.user!)).toBe('AL');
	});

	it('builds login and logout URLs with optional return target', () => {
		expect(buildLoginUrl('/cid/123/#?*page=top')).toBe(
			'/api/auth/login?post_login_redirect_url=%2Fcid%2F123%2F%23%3F*page%3Dtop',
		);
		expect(buildLogoutUrl()).toBe('/api/auth/logout');
	});
});
