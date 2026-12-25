import { error } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import type { AuthUser } from './types';

export const TEST_USER_ID = 'test-user-id';

export const TEST_AUTH_USER: AuthUser = {
	id: TEST_USER_ID,
	email: 'test@example.com',
	givenName: 'Test',
	familyName: 'User',
	picture: null,
};

/**
 * Require authentication for a request.
 * Throws a 401 error if the user is not authenticated.
 * @returns The authenticated user's ID.
 */
export function requireAuth(event: RequestEvent): string {
	if (process.env.E2E_TEST === 'true') {
		return event.locals?.user?.id ?? TEST_USER_ID;
	}

	const userId = event.locals?.user?.id;
	if (!userId) {
		throw error(401, {
			message: 'Unauthorized: Authentication required',
		});
	}

	return userId;
}

/**
 * Get the current user ID if authenticated, or null if not.
 * Does not throw an error for unauthenticated users.
 *
 * In test environments (NODE_ENV=test or E2E_TEST=true), falls back to a dummy user ID.
 */
export function getUserId(event: RequestEvent): string | null {
	const nodeEnv = process.env.NODE_ENV;
	const e2eTest = process.env.E2E_TEST;
	const skipAuth = nodeEnv === 'test' || e2eTest === 'true' || e2eTest === '1';

	const userId = event.locals?.user?.id ?? null;
	if (skipAuth) {
		return userId ?? TEST_USER_ID;
	}

	return userId;
}

/** Check whether the current request is authenticated. */
export function isAuthenticated(event: RequestEvent): boolean {
	return getUserId(event) !== null;
}
