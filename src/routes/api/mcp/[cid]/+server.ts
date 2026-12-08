import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getMcpRequest, postMcpRequest } from '$lib/mcp/server-http';
import { isHttpMcpEnabled } from '$lib/mcp/server-state';
import { requireAuth } from '$lib/auth/middleware';

function isUnauthorizedError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'status' in error && error.status === 401);
}

export const GET: RequestHandler = async (event) => {
  if (!isHttpMcpEnabled()) {
    return json({ success: false, error: 'HTTP MCP endpoint is disabled' }, { status: 404 });
  }
  try {
    const userId = requireAuth(event);
    return getMcpRequest(userId, event.params.cid, event.request);
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    throw error;
  }
};

export const POST: RequestHandler = async (event) => {
  if (!isHttpMcpEnabled()) {
    return json({ success: false, error: 'HTTP MCP endpoint is disabled' }, { status: 404 });
  }
  try {
    const userId = requireAuth(event);
    return postMcpRequest(userId, event.params.cid, event.request);
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    throw error;
  }
};