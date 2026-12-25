import { error, redirect } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import {
	consumePostLoginRedirectCookie,
	createCookieSessionManager,
	createKindeAuthClient,
	isSecureRequest,
	resolveKindeConfig,
	setPostLoginRedirectCookie,
} from '$lib/auth/kinde';
import { getAppBasePath, withAppBase } from '$lib/utils/app-base';

export const GET = async (event: RequestEvent) => {
	const action = event.params.kindeAuth;
	const config = resolveKindeConfig(env, event.url.origin, getAppBasePath());
	if (!config) {
		throw error(503, 'Authentication is not configured');
	}

	const secure = isSecureRequest(event.url, event.request);
	const sessionManager =
		event.locals.kindeSessionManager ??
		createCookieSessionManager(event.cookies, {
			secure,
			domain: config.cookieDomain,
			maxAgeSeconds: config.sessionMaxAgeSeconds,
		});
	const client = createKindeAuthClient(config);
	const fallbackPath = withAppBase('/');

	switch (action) {
		case 'login': {
			setPostLoginRedirectCookie(
				event.cookies,
				event.url.searchParams.get('post_login_redirect_url'),
				event.url.origin,
				{ secure, domain: config.cookieDomain, fallbackPath },
			);
			const loginUrl = await client.login(sessionManager);
			redirect(302, loginUrl.toString());
		}

		case 'register': {
			setPostLoginRedirectCookie(
				event.cookies,
				event.url.searchParams.get('post_login_redirect_url'),
				event.url.origin,
				{ secure, domain: config.cookieDomain, fallbackPath },
			);
			const registerUrl = await client.register(sessionManager);
			redirect(302, registerUrl.toString());
		}

		case 'kinde_callback': {
			const oauthError = event.url.searchParams.get('error');
			const redirectTarget = consumePostLoginRedirectCookie(event.cookies, event.url.origin, {
				domain: config.cookieDomain,
				fallbackPath,
			});

			if (oauthError) {
				const targetUrl = new URL(redirectTarget);
				targetUrl.searchParams.set('auth_error', oauthError);
				redirect(302, targetUrl.toString());
			}

			try {
				await client.handleRedirectToApp(sessionManager, event.url);
			} catch (err) {
				console.error('Kinde callback failed:', err);
				const targetUrl = new URL(redirectTarget);
				targetUrl.searchParams.set('auth_error', 'callback_failed');
				redirect(302, targetUrl.toString());
			}

			redirect(302, redirectTarget);
		}

		case 'logout': {
			const logoutUrl = await client.logout(sessionManager);
			redirect(302, logoutUrl.toString());
		}

		default:
			throw error(404, 'Not Found');
	}
};
