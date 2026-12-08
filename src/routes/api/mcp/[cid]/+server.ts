import type { RequestHandler } from './$types';
import { getMcpRequest, postMcpRequest } from '$lib/mcp/server-http';
import { getUserId } from '$lib/auth/middleware';

export const GET: RequestHandler = async (event) => {
  const userId = getUserId(event) ?? undefined;
  return getMcpRequest(event.params.cid, event.request, userId);
};

export const POST: RequestHandler = async (event) => {
  const userId = getUserId(event) ?? undefined;
  return postMcpRequest(event.params.cid, event.request, userId);
};