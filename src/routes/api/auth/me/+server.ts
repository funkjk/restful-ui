import { json } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { resolveKindeConfig } from '$lib/auth/kinde';
import { TEST_AUTH_USER } from '$lib/auth/middleware';
import type { AuthMeResponse } from '$lib/auth/types';
import { getAppBasePath } from '$lib/utils/app-base';

export const GET = async (event: RequestEvent) => {
	const isE2e = process.env.E2E_TEST === 'true';
	const user = isE2e ? (event.locals.user ?? TEST_AUTH_USER) : (event.locals.user ?? null);
	const authEnabled =
		isE2e || Boolean(resolveKindeConfig(env, event.url.origin, getAppBasePath()));

	const payload: AuthMeResponse = {
		authenticated: Boolean(user),
		authEnabled,
		user,
	};

	return json(payload, {
		headers: {
			'Cache-Control': 'no-store',
		},
	});
};
