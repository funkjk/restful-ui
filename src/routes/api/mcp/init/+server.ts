import { json } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { createOpenApiMcpServer } from '$lib/mcp/openapi-mcp-server';
import { createConfig } from '$lib/mcp/config';
import {
  setMcpServer,
  getMcpServer,
  getServerConfig,
  clearMcpServer,
  isServerInitialized,
  isHttpMcpEnabled,
} from '$lib/mcp/server-state';
import type { McpServerState, McpServerInitRequest } from '$lib/types/api-config';
import type { ServerConfig } from '$lib/restful/config-server/ServerSupport';
import { loadConfig } from '$lib/restful/config-server/ConfigStore';
import { requireAuth } from '$lib/auth/middleware';
import { assertSafeExternalUrl, SsrfBlockedError } from '$lib/server/ssrf';

function isUnauthorizedError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'status' in error && error.status === 401);
}

function mcpDisabledResponse() {
  return json(
    {
      success: false,
      error: 'HTTP MCP endpoint is disabled',
    },
    { status: 404 },
  );
}

export const POST = async (event: RequestEvent) => {
  if (!isHttpMcpEnabled()) {
    return mcpDisabledResponse();
  }

  let userId: string;
  try {
    userId = requireAuth(event);
  } catch (authError) {
    if (isUnauthorizedError(authError)) {
      return json(
        {
          success: false,
          error: 'Unauthorized: Authentication required',
        },
        { status: 401 },
      );
    }
    throw authError;
  }

  try {
    const { request } = event;
    let body: McpServerInitRequest;
    if (request.headers.get('Content-Type') === 'application/x-www-form-urlencoded') {
      const formData = await request.formData();
      body = Object.fromEntries(formData) as McpServerInitRequest;
    } else {
      body = (await request.json()) as McpServerInitRequest;
    }

    let config: ServerConfig;

    // If configurationId is specified, load the saved config owned by the authenticated user
    if ('configurationId' in body) {
      const configurationId = body.configurationId;
      try {
        const savedConfig = await loadConfig(configurationId, userId);
        if (!savedConfig) {
          return json(
            {
              success: false,
              error: `Config ${configurationId} not found`,
            },
            { status: 404 },
          );
        }
        config = await createConfig(savedConfig.config);
        console.log(
          `Loading MCP server from saved config: ${savedConfig.config.serverName} (${body.configurationId})`,
        );
      } catch (error) {
        return json(
          {
            success: false,
            error: `Failed to load saved config: ${error instanceof Error ? error.message : String(error)}`,
          },
          { status: 404 },
        );
      }
    } else {
      const { openApiUrl, serverName, serverVersion, timeout, maxRetries, requestSettings } = body;

      if (!openApiUrl) {
        return json(
          {
            success: false,
            error: 'OpenAPI URL or config ID is required',
          },
          { status: 400 },
        );
      }

      config = await createConfig({
        openApiUrl,
        serverName: serverName || 'openapi-mcp-server',
        serverVersion: serverVersion || '1.0.0',
        timeout: timeout || 30000,
        maxRetries: maxRetries || 3,
        requestSettings: requestSettings,
      });
    }

    try {
      if (!config.openApiUrl?.trim()) {
        return json(
          {
            success: false,
            error: 'MCP requires an OpenAPI URL; inline documents are not supported yet',
          },
          { status: 400 },
        );
      }

      await assertSafeExternalUrl(config.openApiUrl.trim());

      // Create MCP server and initialize scoped to the authenticated user
      const mcpServer = await createOpenApiMcpServer({
        ...config,
        openApiUrl: config.openApiUrl,
      });
      setMcpServer(userId, 'default', mcpServer, config);

      console.log('MCP server initialized via HTTP');

      return json({
        success: true,
        message: 'MCP server initialized successfully',
        config: {
          openApiUrl: config.openApiUrl,
          serverName: config.serverName,
          serverVersion: config.serverVersion,
        },
      });
    } catch (error) {
      if (error instanceof SsrfBlockedError) {
        return json(
          {
            success: false,
            error: error.message,
          },
          { status: 403 },
        );
      }
      console.error('Failed to initialize MCP server:', error);
      return json(
        {
          success: false,
          error: `Failed to initialize MCP server: ${error instanceof Error ? error.message : String(error)}`,
        },
        { status: 500 },
      );
    }
  } catch (error) {
    return json(
      {
        success: false,
        error: `Invalid request: ${error instanceof Error ? error.message : String(error)}`,
      },
      { status: 400 },
    );
  }
};

export const GET = async (event: RequestEvent) => {
  if (!isHttpMcpEnabled()) {
    return mcpDisabledResponse();
  }

  let userId: string;
  try {
    userId = requireAuth(event);
  } catch (authError) {
    if (isUnauthorizedError(authError)) {
      return json(
        {
          success: false,
          error: 'Unauthorized: Authentication required',
        },
        { status: 401 },
      );
    }
    throw authError;
  }

  const serverInstance = getMcpServer(userId, 'default');
  const serverState: McpServerState = {
    isRunning: isServerInitialized(userId, 'default'),
    openApiUrl: getServerConfig(userId, 'default')?.openApiUrl ?? '',
    serverName: getServerConfig(userId, 'default')?.serverName ?? '',
    serverVersion: getServerConfig(userId, 'default')?.serverVersion ?? '',
    availableTools: (await serverInstance?.getAvailableTools()) ?? [],
    availableResources: (await serverInstance?.getAvailableResources()) ?? [],
  };
  return json(serverState);
};

export const DELETE = async (event: RequestEvent) => {
  if (!isHttpMcpEnabled()) {
    return mcpDisabledResponse();
  }

  let userId: string;
  try {
    userId = requireAuth(event);
  } catch (authError) {
    if (isUnauthorizedError(authError)) {
      return json(
        {
          success: false,
          error: 'Unauthorized: Authentication required',
        },
        { status: 401 },
      );
    }
    throw authError;
  }

  clearMcpServer(userId, 'default');

  return json({
    success: true,
    message: 'MCP server stopped',
  });
};