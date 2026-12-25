export const prerender = "auto"
export const ssr = false;
export const trailingSlash = 'always';

// SSR is disabled; auth state is fetched from /api/auth/me on the client
// Authentication checks are still performed on the server side in API endpoints