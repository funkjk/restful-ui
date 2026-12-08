import { json } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { loadConfig, saveConfig } from '$lib/restful/config-server/ConfigStore';
import { requireAuth } from '$lib/auth/middleware';
import { v4 as uuidv4 } from 'uuid';

// Copy configuration owned by the authenticated user
export const POST = async (event: RequestEvent) => {
  try {
    const userId = requireAuth(event);
    const body = await event.request.formData();
    const copyFromConfigurationId = body.get("configurationId") as string;
    const newName = body.get("newName") as string;

    if (!copyFromConfigurationId) {
      return json({
        success: false,
        error: 'configurationId is required',
      }, { status: 400 });
    }

    const config = await loadConfig(copyFromConfigurationId, userId);
    if (!config) {
      return json({
        success: false,
        error: `Config ${copyFromConfigurationId} not found`,
      }, { status: 404 });
    }
    if (newName) {
      config.config.serverName = newName;
    }
    const configurationId = uuidv4();
    await saveConfig(config.config, configurationId, userId);
    return json({
      configurationId,
    });
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === 401) {
      return json({
        success: false,
        error: 'Unauthorized: Authentication required',
      }, { status: 401 });
    }

    console.error('Failed to copy config:', error);
    return json({
      success: false,
      error: `Failed to copy config: ${error instanceof Error ? error.message : String(error)}`,
    }, { status: 500 });
  }
};
