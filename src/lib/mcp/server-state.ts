import { loadConfig } from '$lib/restful/config-server/ConfigStore';
import type { ServerConfig } from '$lib/restful/config-server/ServerSupport';
import { createOpenApiMcpServer, type OpenApiMcpServer } from './openapi-mcp-server';

type ServerState = {
  mcpServer: OpenApiMcpServer | null;
  serverConfig: ServerConfig | null;
};

// Scoped by `${userId}:${cid}` so authenticated users never share MCP instances or credentials
const mcpServerInstance: Map<string, ServerState> = new Map();

function scopedKey(userId: string, cid: string): string {
  return `${userId}:${cid}`;
}

export function isHttpMcpEnabled(): boolean {
  return process.env.ENABLE_HTTP_MCP === 'true';
}

export function setMcpServer(
  userId: string,
  cid: string,
  server: OpenApiMcpServer,
  config: ServerConfig,
) {
  mcpServerInstance.set(scopedKey(userId, cid), { mcpServer: server, serverConfig: config });
}

export function getMcpServer(userId: string, cid: string): OpenApiMcpServer | null {
  return mcpServerInstance.get(scopedKey(userId, cid))?.mcpServer ?? null;
}

export function getServerConfig(userId: string, cid: string): ServerConfig | null {
  return mcpServerInstance.get(scopedKey(userId, cid))?.serverConfig ?? null;
}

export function clearMcpServer(userId: string, cid: string) {
  mcpServerInstance.delete(scopedKey(userId, cid));
}

export function clearAllMcpServers() {
  mcpServerInstance.clear();
}

export function isServerInitialized(userId: string, cid: string): boolean {
  return mcpServerInstance.has(scopedKey(userId, cid));
}

export async function startInitializeMcpServer(userId: string, cid: string): Promise<boolean> {
  if (!userId) {
    return false;
  }
  if (isServerInitialized(userId, cid)) {
    return true;
  }
  const serverConfig = await loadConfig(cid, userId);
  if (serverConfig) {
    const mcpServer = await createOpenApiMcpServer(serverConfig.config);
    setMcpServer(userId, cid, mcpServer, serverConfig.config);
    return true;
  }
  return false;
}