import type { RequestEvent } from '@sveltejs/kit';
import { buildClerkProps } from 'svelte-clerk/server';
import { getUserId } from './middleware';

/**
 * Get Clerk authentication props for the current request
 */
export async function getClerkProps(event: RequestEvent) {
    const auth = event.locals?.auth;
    const authObject = typeof auth === 'function' ? auth() : auth;
    return buildClerkProps(authObject as any);
}

/**
 * Check if the current user is authenticated
 */
export async function isAuthenticated(event: RequestEvent): Promise<boolean> {
    return getUserId(event) !== null;
}

