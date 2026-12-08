import { json } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { deleteConfig, loadConfig, updateConfig } from '$lib/restful/config-server/ConfigStore';
import type { ServerConfig } from '$lib/restful/config-server/ServerSupport';
import { requireAuth } from '$lib/auth/middleware';
import { defaultLogger as logger } from '$lib/utils/logger';

function isUnauthorizedError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'status' in error && error.status === 401);
}

// Load a specific configuration owned by the authenticated user
export const GET = async (event: RequestEvent) => {
  try {
    // Require authentication and enforce ownership isolation (FR-008)
    const userId = requireAuth(event);

    const { id } = event.params;
    if (!id) {
      return json({
        success: false,
        error: 'Config ID is required',
      }, { status: 400 });
    }

    const config = await loadConfig(id, userId);

    if (!config) {
      return json({
        success: false,
        error: 'Config not found',
      }, { status: 404 });
    }

    return json(config);
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return json({
        success: false,
        error: 'Unauthorized: Authentication required',
      }, { status: 401 });
    }

    console.error('Failed to load config:', error);
    return json({
      success: false,
      error: `Failed to load config: ${error instanceof Error ? error.message : String(error)}`,
    }, { status: error instanceof Error && error.message.includes('ENOENT') ? 404 : 500 });
  }
};

export const DELETE = async (event: RequestEvent) => {
  try {
    // Require authentication for DELETE (FR-001, FR-005)
    // event.locals.auth is set by withClerkHandler in hooks.server.ts
    const userId = requireAuth(event);

    const { id } = event.params;
    await deleteConfig(id!, userId);

    logger.info('Configuration deleted', { configurationId: id, userId });

    return json({
      success: true,
    });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return json({
        success: false,
        error: 'Unauthorized: Authentication required',
      }, { status: 401 });
    }

    console.error('Failed to delete config:', error);
    const message = error instanceof Error ? error.message : String(error);
    const isNotFound = message.includes('ENOENT') || message.includes('not found');
    return json({
      success: false,
      error: `Failed to delete config: ${message}`,
    }, { status: isNotFound ? 404 : 500 });
  }
};

export const PUT = async (event: RequestEvent) => {
  try {
    // Require authentication for PUT (FR-001, FR-005)
    // event.locals.auth is set by withClerkHandler in hooks.server.ts
    const userId = requireAuth(event);

    const { id } = event.params;
    const config = await event.request.json() as ServerConfig;
    await updateConfig(id!, config, userId);

    logger.info('Configuration updated', { configurationId: id, userId, serverName: config.serverName });

    return json({
      success: true,
    });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return json({
        success: false,
        error: 'Unauthorized: Authentication required',
      }, { status: 401 });
    }

    console.error('Failed to update config:', error);
    const message = error instanceof Error ? error.message : String(error);
    const isNotFound = message.includes('not found');
    return json({
      success: false,
      error: `Failed to update config: ${message}`,
    }, { status: isNotFound ? 404 : 500 });
  }
};
