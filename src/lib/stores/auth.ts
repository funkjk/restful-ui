import { writable } from "svelte/store";
import type { AuthMeResponse, AuthUser } from "$lib/auth/types";
import { isServerBuildMode } from "$lib/utils/build-mode";
import { withAppBase } from "$lib/utils/app-base";

export interface AuthState {
	initialized: boolean;
	loading: boolean;
	authEnabled: boolean;
	user: AuthUser | null;
}

const initialState: AuthState = {
	initialized: false,
	loading: false,
	authEnabled: false,
	user: null,
};

const store = writable<AuthState>(initialState);
let inflightRefresh: Promise<AuthState> | null = null;

export const authState = {
	subscribe: store.subscribe,
};

export function resetAuthState(): void {
	inflightRefresh = null;
	store.set(initialState);
}

/** Fetch the current authentication state from /api/auth/me. */
export async function refreshAuth(fetchFn: typeof fetch = fetch): Promise<AuthState> {
	if (!isServerBuildMode()) {
		const staticState: AuthState = {
			initialized: true,
			loading: false,
			authEnabled: false,
			user: null,
		};
		store.set(staticState);
		return staticState;
	}

	if (inflightRefresh) {
		return inflightRefresh;
	}

	store.update((current) => ({ ...current, loading: true }));

	inflightRefresh = (async () => {
		try {
			const response = await fetchFn(withAppBase("/api/auth/me"), {
				credentials: "same-origin",
			});
			if (!response.ok) {
				const failed: AuthState = {
					initialized: true,
					loading: false,
					authEnabled: false,
					user: null,
				};
				store.set(failed);
				return failed;
			}
			const data = (await response.json()) as Partial<AuthMeResponse>;
			const next: AuthState = {
				initialized: true,
				loading: false,
				authEnabled: Boolean(data.authEnabled),
				user: data.user ?? null,
			};
			store.set(next);
			return next;
		} catch {
			const errored: AuthState = {
				initialized: true,
				loading: false,
				authEnabled: false,
				user: null,
			};
			store.set(errored);
			return errored;
		} finally {
			inflightRefresh = null;
		}
	})();

	return inflightRefresh;
}

/** Initialize client auth state on mount. */
export function initAuth(): Promise<AuthState> {
	return refreshAuth();
}

/** Build the login endpoint URL with a relative post-login return path. */
export function buildLoginUrl(returnTo?: string): string {
	const loginPath = withAppBase("/api/auth/login");
	const target =
		returnTo ??
		(typeof window !== "undefined"
			? `${window.location.pathname}${window.location.search}${window.location.hash}`
			: "/");
	if (!target) {
		return loginPath;
	}
	return `${loginPath}?post_login_redirect_url=${encodeURIComponent(target)}`;
}

/** Build the logout endpoint URL. */
export function buildLogoutUrl(): string {
	return withAppBase("/api/auth/logout");
}

/** Build a human-readable display name for the signed-in user. */
export function getUserDisplayName(user: AuthUser): string {
	const fullName = [user.givenName, user.familyName].filter(Boolean).join(" ").trim();
	return fullName || user.email || user.id;
}

/** Build up to 2 uppercase initials for an avatar fallback. */
export function getUserInitials(user: AuthUser): string {
	const nameParts = [user.givenName, user.familyName]
		.map((part) => part?.trim())
		.filter((part): part is string => Boolean(part));
	if (nameParts.length >= 2) {
		return `${nameParts[0][0]}${nameParts[1][0]}`.toUpperCase();
	}
	const source = nameParts[0] || user.email || user.id;
	return source.slice(0, 2).toUpperCase();
}
