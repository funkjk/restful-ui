import { json } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { listConfigs } from '$lib/restful/config-server/ConfigStore';
import { getUserId } from '$lib/auth/middleware';

export const GET = async (event: RequestEvent) => {
  try {
    const userId = getUserId(event);
    if (!userId) {
      return json([]);
    }
    const configs = await listConfigs(userId);
    return json(configs.map((config) => ({
      id: config.configurationId,
      name: config.config.serverName,
    })));
  } catch (error) {
    console.error('Failed to list configs:', error);
    return json({
      success: false,
      error: `Failed to list configs: ${error instanceof Error ? error.message : String(error)}`,
    }, { status: 500 });
  }
};
