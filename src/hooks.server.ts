import type { Handle } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import {
	createCookieSessionManager,
	createKindeAuthClient,
	hasKindeSessionCookie,
	isSecureRequest,
	mapKindeUser,
	resolveKindeConfig,
} from '$lib/auth/kinde';
import { TEST_AUTH_USER } from '$lib/auth/middleware';
import { applyCorsHeaders, buildCorsHeaders, isConfigsApiPath } from '$lib/server/cors';
import { getAppBasePath } from '$lib/utils/app-base';

function isE2eTestMode(): boolean {
	return process.env.E2E_TEST === 'true';
}

function isStaticBuildMode(): boolean {
	return process.env.BUILD_MODE === 'static';
}

function withConfigsApiCors(request: Request, response: Response): Response {
	const headers = new Headers(response.headers);
	applyCorsHeaders(request, headers);
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}

export const handle: Handle = async ({ event, resolve }) => {
	if (isConfigsApiPath(event.url.pathname) && event.request.method === 'OPTIONS') {
		return new Response(null, {
			status: 204,
			headers: buildCorsHeaders(event.request),
		});
	}

	if (isE2eTestMode()) {
		event.locals.user = TEST_AUTH_USER;
	} else if (!isStaticBuildMode()) {
		event.locals.user = null;
		const config = resolveKindeConfig(env, event.url.origin, getAppBasePath());
		if (config) {
			const sessionManager = createCookieSessionManager(event.cookies, {
				secure: isSecureRequest(event.url, event.request),
				domain: config.cookieDomain,
				maxAgeSeconds: config.sessionMaxAgeSeconds,
			});
			event.locals.kindeSessionManager = sessionManager;

			if (hasKindeSessionCookie(event.cookies)) {
				try {
					const client = createKindeAuthClient(config);
					const kindeUser = await client.getUser(sessionManager);
					event.locals.user = mapKindeUser(kindeUser);
				} catch {
					event.locals.user = null;
				}
			}
		}
	}

	const response = await resolve(event);

	if (isConfigsApiPath(event.url.pathname)) {
		return withConfigsApiCors(event.request, response);
	}

	return response;
};
