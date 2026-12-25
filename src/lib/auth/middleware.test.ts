import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { getUserId, isAuthenticated, requireAuth, TEST_USER_ID } from './middleware';

function makeEvent(userId?: string): RequestEvent {
	return {
		locals: {
			user: userId
				? {
						id: userId,
						email: 'user@example.com',
						givenName: 'User',
						familyName: null,
						picture: null,
					}
				: null,
		},
	} as unknown as RequestEvent;
}

describe('auth middleware', () => {
	const originalNodeEnv = process.env.NODE_ENV;
	const originalE2e = process.env.E2E_TEST;

	beforeEach(() => {
		process.env.NODE_ENV = 'production';
		delete process.env.E2E_TEST;
	});

	afterEach(() => {
		process.env.NODE_ENV = originalNodeEnv;
		if (originalE2e === undefined) {
			delete process.env.E2E_TEST;
		} else {
			process.env.E2E_TEST = originalE2e;
		}
	});

	it('returns user ID when event.locals.user is set', () => {
		const event = makeEvent('kp_user_1');
		expect(requireAuth(event)).toBe('kp_user_1');
		expect(getUserId(event)).toBe('kp_user_1');
		expect(isAuthenticated(event)).toBe(true);
	});

	it('throws 401 and returns null when unauthenticated in production', () => {
		const event = makeEvent();
		expect(getUserId(event)).toBeNull();
		expect(isAuthenticated(event)).toBe(false);
		expect(() => requireAuth(event)).toThrow();
	});

	it('falls back to test user ID when E2E_TEST is true', () => {
		process.env.E2E_TEST = 'true';
		const event = makeEvent();
		expect(requireAuth(event)).toBe(TEST_USER_ID);
		expect(getUserId(event)).toBe(TEST_USER_ID);
	});
});
