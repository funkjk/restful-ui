import type { Cookies } from '@sveltejs/kit';
import {
	createKindeServerClient,
	GrantType,
	type SessionManager,
	type UserType,
} from '@kinde-oss/kinde-typescript-sdk';
import type { AuthUser } from './types';

export const KINDE_COOKIE_PREFIX = 'kinde_';
export const POST_LOGIN_REDIRECT_COOKIE = 'kinde_post_login_redirect';
export const DEFAULT_SESSION_MAX_AGE_SECONDS = 29 * 24 * 60 * 60;
const POST_LOGIN_REDIRECT_MAX_AGE_SECONDS = 10 * 60;

export interface KindeRuntimeConfig {
	authDomain: string;
	clientId: string;
	clientSecret: string;
	redirectURL: string;
	logoutRedirectURL: string;
	audience?: string;
	scope?: string;
	cookieDomain?: string;
	sessionMaxAgeSeconds: number;
}

export type KindeAuthClient = ReturnType<typeof createKindeAuthClient>;

function normalizeOriginBase(basePath: string): string {
	const trimmed = basePath.trim();
	if (!trimmed || trimmed === '/') {
		return '';
	}
	const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
	return withLeading.replace(/\/+$/, '');
}

/**
 * Resolve Kinde runtime configuration from environment variables and request origin.
 * Returns null when required Kinde credentials are not configured.
 */
export function resolveKindeConfig(
	envMap: Record<string, string | undefined>,
	origin: string,
	basePath = '',
): KindeRuntimeConfig | null {
	const authDomain = envMap.KINDE_ISSUER_URL?.trim().replace(/\/+$/, '');
	const clientId = envMap.KINDE_CLIENT_ID?.trim();
	const clientSecret = envMap.KINDE_CLIENT_SECRET?.trim();

	if (!authDomain || !clientId || !clientSecret) {
		return null;
	}

	const normalizedBase = normalizeOriginBase(basePath);
	const normalizedOrigin = origin.replace(/\/+$/, '');

	const redirectURL =
		envMap.KINDE_REDIRECT_URL?.trim() ||
		`${normalizedOrigin}${normalizedBase}/api/auth/kinde_callback`;
	const logoutRedirectURL =
		envMap.KINDE_POST_LOGOUT_REDIRECT_URL?.trim() || `${normalizedOrigin}${normalizedBase}`;

	const parsedMaxAge = Number(envMap.KINDE_SESSION_MAX_AGE);
	const sessionMaxAgeSeconds =
		Number.isFinite(parsedMaxAge) && parsedMaxAge > 0
			? Math.floor(parsedMaxAge)
			: DEFAULT_SESSION_MAX_AGE_SECONDS;

	const audience = envMap.KINDE_AUDIENCE?.trim() || undefined;
	const scope = envMap.KINDE_SCOPE?.trim() || undefined;
	const cookieDomain = envMap.KINDE_COOKIE_DOMAIN?.trim() || undefined;

	return {
		authDomain,
		clientId,
		clientSecret,
		redirectURL,
		logoutRedirectURL,
		audience,
		scope,
		cookieDomain,
		sessionMaxAgeSeconds,
	};
}

/** Create a Kinde authorization-code server client for the resolved configuration. */
export function createKindeAuthClient(config: KindeRuntimeConfig) {
	return createKindeServerClient(GrantType.AUTHORIZATION_CODE, {
		authDomain: config.authDomain,
		clientId: config.clientId,
		clientSecret: config.clientSecret,
		redirectURL: config.redirectURL,
		logoutRedirectURL: config.logoutRedirectURL,
		...(config.audience ? { audience: config.audience } : {}),
		...(config.scope ? { scope: config.scope } : {}),
	});
}

export interface CookieSessionOptions {
	secure: boolean;
	domain?: string;
	maxAgeSeconds?: number;
}

/** Return true if the request carries any Kinde token cookie worth validating. */
export function hasKindeSessionCookie(cookies: Pick<Cookies, 'get'>): boolean {
	return Boolean(
		cookies.get(`${KINDE_COOKIE_PREFIX}access_token`) ||
			cookies.get(`${KINDE_COOKIE_PREFIX}refresh_token`) ||
			cookies.get(`${KINDE_COOKIE_PREFIX}id_token`),
	);
}

/** Cookie-backed Kinde SessionManager for SvelteKit request events. */
export function createCookieSessionManager(
	cookies: Pick<Cookies, 'get' | 'set' | 'delete' | 'getAll'>,
	options: CookieSessionOptions,
): SessionManager {
	const maxAge = options.maxAgeSeconds ?? DEFAULT_SESSION_MAX_AGE_SECONDS;
	const baseCookieOptions = {
		path: '/',
		httpOnly: true,
		sameSite: 'lax' as const,
		secure: options.secure,
		...(options.domain ? { domain: options.domain } : {}),
	};

	return {
		async getSessionItem<T = unknown>(itemKey: string): Promise<T | unknown | null> {
			const raw = cookies.get(`${KINDE_COOKIE_PREFIX}${itemKey}`);
			if (raw === undefined) {
				return null;
			}
			if (/state/.test(itemKey)) {
				return raw;
			}
			try {
				return JSON.parse(raw) as T;
			} catch {
				return raw;
			}
		},

		async setSessionItem<T = unknown>(itemKey: string, itemValue: T): Promise<void> {
			const serialized =
				typeof itemValue === 'string' ? itemValue : JSON.stringify(itemValue);
			cookies.set(`${KINDE_COOKIE_PREFIX}${itemKey}`, serialized, {
				...baseCookieOptions,
				maxAge,
			});
		},

		async removeSessionItem(itemKey: string): Promise<void> {
			cookies.delete(`${KINDE_COOKIE_PREFIX}${itemKey}`, {
				path: '/',
				...(options.domain ? { domain: options.domain } : {}),
			});
		},

		async destroySession(): Promise<void> {
			for (const cookie of cookies.getAll()) {
				if (cookie.name.startsWith(KINDE_COOKIE_PREFIX)) {
					cookies.delete(cookie.name, {
						path: '/',
						...(options.domain ? { domain: options.domain } : {}),
					});
				}
			}
		},
	};
}

/** Resolve a post-login redirect URL while enforcing same-origin safety. */
export function resolveSafePostLoginRedirectUrl(
	rawUrl: string | null | undefined,
	origin: string,
	fallbackPath = '/',
): string {
	const fallback = new URL(fallbackPath || '/', origin);
	if (!rawUrl) {
		return fallback.toString();
	}
	const trimmed = rawUrl.trim();
	if (!trimmed || trimmed.startsWith('//')) {
		return fallback.toString();
	}
	try {
		const parsed = new URL(trimmed, origin);
		if (parsed.origin === fallback.origin) {
			return parsed.toString();
		}
	} catch {
		// Fall back to default URL
	}
	return fallback.toString();
}

export function setPostLoginRedirectCookie(
	cookies: Pick<Cookies, 'set'>,
	rawUrl: string | null | undefined,
	origin: string,
	options: { secure: boolean; domain?: string; fallbackPath?: string },
): void {
	if (!rawUrl) {
		return;
	}
	const safeUrl = resolveSafePostLoginRedirectUrl(rawUrl, origin, options.fallbackPath);
	const parsed = new URL(safeUrl);
	const relativeTarget = `${parsed.pathname}${parsed.search}${parsed.hash}`;
	cookies.set(POST_LOGIN_REDIRECT_COOKIE, relativeTarget, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: options.secure,
		maxAge: POST_LOGIN_REDIRECT_MAX_AGE_SECONDS,
		...(options.domain ? { domain: options.domain } : {}),
	});
}

export function consumePostLoginRedirectCookie(
	cookies: Pick<Cookies, 'get' | 'delete'>,
	origin: string,
	options: { domain?: string; fallbackPath?: string },
): string {
	const raw = cookies.get(POST_LOGIN_REDIRECT_COOKIE);
	if (raw !== undefined) {
		cookies.delete(POST_LOGIN_REDIRECT_COOKIE, {
			path: '/',
			...(options.domain ? { domain: options.domain } : {}),
		});
	}
	return resolveSafePostLoginRedirectUrl(raw, origin, options.fallbackPath);
}

/** Map a Kinde SDK user object to the app's AuthUser representation. */
export function mapKindeUser(
	user: Pick<UserType, 'id' | 'email' | 'given_name' | 'family_name' | 'picture'>,
): AuthUser {
	return {
		id: user.id,
		email: user.email || null,
		givenName: user.given_name || null,
		familyName: user.family_name || null,
		picture: user.picture || null,
	};
}

/**
 * Determine whether session cookies should carry the Secure attribute.
 * Respects HTTPS request URLs and reverse proxy X-Forwarded-Proto headers.
 */
export function isSecureRequest(url: URL, request: Request): boolean {
	if (url.protocol === 'https:') {
		return true;
	}
	const forwardedProto = request.headers.get('x-forwarded-proto');
	if (!forwardedProto) {
		return false;
	}
	return forwardedProto.split(',')[0]?.trim().toLowerCase() === 'https';
}
