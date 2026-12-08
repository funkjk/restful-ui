import { json } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { listConfigs, saveConfig } from '$lib/restful/config-server/ConfigStore';
import type { ServerConfig } from '$lib/restful/config-server/ServerSupport';
import { requireAuth, getUserId } from '$lib/auth/middleware';
import { defaultLogger as logger } from '$lib/utils/logger';

// List configurations for the authenticated user
export const GET = async (event: RequestEvent) => {
  try {
    // Return empty list for unauthenticated users (FR-016)
    // event.locals.auth is set by withClerkHandler in hooks.server.ts
    const userId = getUserId(event);
    if (!userId) {
      return json([]);
    }

    const configs = await listConfigs(userId);
    const filter = event.url.searchParams.get("filter");
    if (filter) {
      return json(configs.filter((config) => config.config.serverName.includes(filter)));
    } else {
      return json(configs);
    }
  } catch (error) {
    console.error('Failed to list configs:', error);
    return json({
      success: false,
      error: `Failed to list configs: ${error instanceof Error ? error.message : String(error)}`,
    }, { status: 500 });
  }
};

// Save configuration for the authenticated user
export const POST = async (event: RequestEvent) => {
  try {
    // Require authentication for POST (FR-001, FR-005)
    // event.locals.auth is set by withClerkHandler in hooks.server.ts
    const userId = requireAuth(event);

    const config = await event.request.json() as ServerConfig;

    const configId = await saveConfig(config, undefined, userId);

    logger.info('Configuration saved', { configurationId: configId, userId, serverName: config.serverName });

    return json({
      configurationId: configId,
    });
  } catch (error) {
    // Handle authentication errors
    if (error && typeof error === 'object' && 'status' in error && error.status === 401) {
      return json({
        success: false,
        error: 'Unauthorized: Authentication required',
      }, { status: 401 });
    }
    
    console.error('Failed to save config:', error);
    const message = error instanceof Error ? error.message : String(error);
    const isValidation =
      message.includes('required') ||
      message.includes('exceeds 2MB') ||
      message.includes('OpenAPI');
    return json({
      success: false,
      error: `Failed to save config: ${message}`,
    }, { status: isValidation ? 400 : 500 });
  }
};

