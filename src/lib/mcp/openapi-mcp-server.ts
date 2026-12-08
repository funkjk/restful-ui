import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListResourceTemplatesRequestSchema,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { OpenAPI } from 'openapi-types';
import { ConsoleMessageLogger, LoggingRestfulPlugin } from '$lib/restful/BuiltInPlugins';
import { McpRequestSettingsPlugin } from './McpRequestSettingsPlugin';
import { SecurityApplyPlugin } from '$lib/restful/security/SecurityApplyPlugin';
import { loadOpenApiDocument } from '$lib/restful/openApiLoader';
import { normalizeBearerToken } from '$lib/restful/security/securitySchemes';
import type { RequestSettings } from '$lib/types/request-config';
import { defaultLogger } from '$lib/utils/logger';
import type { RestfulPlugin } from '$lib/restful/RestfulPlugin';
import { createTools, executeTool } from './setup/McpTool';
import { createResources, createResourceTemplates, readResource } from './setup/McpResrouce';
import type { ResourceInfo, ResourceTemplateInfo, ToolInfo } from '$lib/types/api-config';
import { assertSafeExternalUrl, SsrfBlockedError } from '$lib/server/ssrf';

export interface OpenApiMcpServerConfig {
  serverName: string;
  serverVersion: string;
  openApiUrl?: string;
  openApiDocumentRaw?: string;
  baseUrl?: string;
  requestSettings?: RequestSettings;
}

export interface ProgressCallback {
  (message: string, step?: string): void;
}

export interface SseEventSender {
  sendProgress: ProgressCallback;
  sendResult: (result: any) => void;
  sendError: (errorCode: number, errorMessage: string) => void;
}

export class OpenApiMcpServer {
  private server: Server;
  private openApiDoc: OpenAPI.Document | null = null;
  private config: OpenApiMcpServerConfig;
  private plugins: RestfulPlugin[] = [];

  constructor(config: OpenApiMcpServerConfig) {
    this.config = config;

    // Initialize request settings store
    const defaultSettings: RequestSettings = {
      headers: [],
      additionalQueryParameter: "",
      basePath: "",
      useProxy: false,
    };
    const requestSettings = config.requestSettings || defaultSettings;
    this.plugins = [
      new LoggingRestfulPlugin(new ConsoleMessageLogger()),
      new McpRequestSettingsPlugin(requestSettings),
      new SecurityApplyPlugin({
        storageKey: `mcp-${config.serverName}`,
        getSettings: () => requestSettings,
      }),
    ];

    this.server = new Server(
      {
        name: config.serverName,
        version: config.serverVersion,
      },
      {
        capabilities: {
          tools: {},
          resources: {},
        },
      }
    );

    this.setupHandlers();
  }


  private setupHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      try {
        const tools = await createTools(this.openApiDoc!, this.plugins);
        return { tools };
      } catch (error) {
        defaultLogger.error("Failed to create tools", error)
        if (error instanceof McpError) {
          throw error;
        }
        throw new McpError(ErrorCode.InternalError, 'Failed to create tools');
      }
    });

    // List available resources
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      try {
        const resources = await createResources(this.openApiDoc!, this.config.serverName);
        defaultLogger.info("ListResourcesRequestSchema:"+this.config.serverName, resources)
        return { resources };
      } catch (error) {
        defaultLogger.error("Failed to create resources", error)
        if (error instanceof McpError) {
          throw error;
        }
        throw new McpError(ErrorCode.InternalError, 'Failed to create resources');
      }
    });

    // Read resource content
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      try {
        return await readResource(this.openApiDoc!, this.config.serverName, request.params.uri, this.plugins);
      } catch (error) {
        defaultLogger.error("Failed to read resource", error)
        if (error instanceof McpError) {
          throw error;
        }
        throw new McpError(ErrorCode.InternalError, 'Failed to read resource');
      }
    });

    // List resource templates
    this.server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => {
      try {
        const resourceTemplates = await createResourceTemplates(this.openApiDoc!, this.config.serverName);
        return { resourceTemplates };
      } catch (error) {
        defaultLogger.error("Failed to create resource templates", error)
        if (error instanceof McpError) {
          throw error;
        }
        throw new McpError(ErrorCode.InternalError, 'Failed to create resource templates');
      }
    });

    // Execute tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args, } = request.params;
      try {
        return await executeTool(this.openApiDoc!, this.plugins, name, args);
      } catch (error) {
        defaultLogger.error("Failed to execute tool", error)
        if (error instanceof McpError) {
          throw error;
        }
        throw new McpError(ErrorCode.InternalError, 'Failed to execute tool');
      }
    });
  }

  private _buildSpecFetchHeaders(): Record<string, string> | undefined {
    const settings = this.config.requestSettings;
    if (!settings) {
      return undefined;
    }
    const headers: Record<string, string> = {};
    for (const h of settings.headers ?? []) {
      if (h.name.trim() && h.value.trim()) {
        headers[h.name.trim()] = h.value.trim();
      }
    }
    const bearer = normalizeBearerToken(settings.security?.bearer?.token?.value);
    if (bearer && !Object.keys(headers).some((k) => k.toLowerCase() === 'authorization')) {
      headers.Authorization = `Bearer ${bearer}`;
    }
    for (const apiKey of settings.security?.apiKeys ?? []) {
      if (
        apiKey.in === 'header' &&
        apiKey.name.trim() &&
        apiKey.value.trim() &&
        !Object.keys(headers).some((k) => k.toLowerCase() === apiKey.name.trim().toLowerCase())
      ) {
        headers[apiKey.name.trim()] = apiKey.value.trim();
      }
    }
    return Object.keys(headers).length > 0 ? headers : undefined;
  }

  async loadOpenApiSpec(url?: string, raw?: string): Promise<void> {
    try {
      if (url?.trim()) {
        const trimmedUrl = url.trim();
        await assertSafeExternalUrl(trimmedUrl);
        this.openApiDoc = await loadOpenApiDocument({
          documentUrl: trimmedUrl,
          documentHeaders: this._buildSpecFetchHeaders(),
          allowExternalRefs: false,
        });
      } else if (raw?.trim()) {
        this.openApiDoc = await loadOpenApiDocument({
          documentRaw: raw,
          allowExternalRefs: false,
        });
      } else {
        throw new Error('OpenAPI URL or raw document is required');
      }
    } catch (error) {
      if (error instanceof SsrfBlockedError) {
        throw error;
      }
      throw new Error(`Failed to load OpenAPI spec from ${url || 'inline document'}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async start(): Promise<void> {
    defaultLogger.info("start MCP server", {
      serverName: this.config.serverName,
      serverVersion: this.config.serverVersion,
    });
    if (!this.openApiDoc) {
      await this.loadOpenApiSpec(this.config.openApiUrl, this.config.openApiDocumentRaw);
    }

    const transport = new StdioServerTransport();
    await this.server.connect(transport);
  }

  getOpenApiDoc(): OpenAPI.Document | null {
    return this.openApiDoc;
  }


  async getAvailableTools(progressCallback?: ProgressCallback) : Promise<ToolInfo[]> {
    if (!this.openApiDoc) {
      return [];
    }

    progressCallback?.('Loading available tools', 'start');

    const tools: ToolInfo[] = await createTools(this.openApiDoc!, this.plugins);
    progressCallback?.('Loading available tools', 'complete');
    return tools;
  }

  async getAvailableResources(progressCallback?: ProgressCallback) : Promise<ResourceInfo[]> {
    if (!this.openApiDoc) {
      return [];
    }

    progressCallback?.('Loading available resources', 'start');

    const resourcesResponse = await createResources(this.openApiDoc!, this.config.serverName);
    return resourcesResponse;
  }

  async getAvailableResourceTemplates(progressCallback?: ProgressCallback) : Promise<ResourceTemplateInfo[]> {
    if (!this.openApiDoc) {
      return [];
    }

    progressCallback?.('Loading available resource templates', 'start');
    const resourceTemplatesResponse = await createResourceTemplates(this.openApiDoc!, this.config.serverName);
    return resourceTemplatesResponse;
  }
  async executeResource(resourceName: string): Promise<any> {
    return readResource(this.openApiDoc!, this.config.serverName, resourceName, this.plugins)
  }

  async executeTool(toolName: string, parameters: any): Promise<any> {
    return executeTool(this.openApiDoc!, this.plugins, toolName, parameters)
  }

  // async executeToolWithProgress(toolName: string, parameters: any, eventSender?: SseEventSender): Promise<any> {
  //   if (!this.openApiDoc) {
  //     const error = 'OpenAPI document not loaded';
  //     eventSender?.sendError(-32603, error);
  //     throw new Error(error);
  //   }

  //   try {
  //     eventSender?.sendProgress(`Starting execution of tool: ${toolName}`, 'start');

  //     // Parse tool name to extract method and path
  //     const [method, ...pathParts] = toolName.split('_');
  //     eventSender?.sendProgress(`Parsing tool name: ${toolName}`, 'parse');

  //     // Find the actual path in the OpenAPI document
  //     let actualPath: string | null = null;
  //     const paths = this.openApiDoc.paths;

  //     if (paths) {
  //       for (const p of Object.keys(paths)) {
  //         if (p.replace(/[^a-zA-Z0-9]/g, '_') === pathParts.join('_')) {
  //           actualPath = p;
  //           break;
  //         }
  //       }
  //     }

  //     if (!actualPath) {
  //       const error = `Path not found for tool: ${toolName}`;
  //       eventSender?.sendError(-32602, error);
  //       throw new Error(error);
  //     }

  //     eventSender?.sendProgress(`Found API path: ${method.toUpperCase()} ${actualPath}`, 'validate');

  //     // Create URLSearchParams for RestfulOperation
  //     const searchParams = new URLSearchParams();
  //     searchParams.set('path', actualPath);
  //     searchParams.set('method', method);

  //     const plugins = this.createPlugins();

  //     // Create RestfulOperation
  //     const operation = createRestfulOperation(searchParams, this.openApiDoc, plugins);

  //     if (!operation.exist()) {
  //       const error = `Operation not found: ${method} ${actualPath}`;
  //       eventSender?.sendError(-32602, error);
  //       throw new Error(error);
  //     }

  //     eventSender?.sendProgress(`Preparing API request parameters`, 'prepare');

  //     // Execute the API call
  //     eventSender?.sendProgress(`Executing API call: ${method.toUpperCase()} ${actualPath}`, 'execute');
  //     const response = await operation.execute(parameters as InputRestParameters);

  //     eventSender?.sendProgress(`API call completed successfully`, 'success');

  //     const result = {
  //       url: response.url,
  //       status: response.status,
  //       ok: response.ok,
  //       headers: response.headers,
  //       body: response.responseBody,
  //       bodyType: response.responseBodyType,
  //     };

  //     eventSender?.sendResult({
  //       content: [
  //         {
  //           type: 'text',
  //           text: JSON.stringify(result, null, 2),
  //         },
  //       ],
  //     });

  //     eventSender?.sendProgress(`Tool execution completed`, 'complete');
  //     return result;
  //   } catch (error) {
  //     const errorMessage = error instanceof Error ? error.message : String(error);
  //     eventSender?.sendError(-32603, `Failed to execute tool ${toolName}: ${errorMessage}`);
  //     throw error;
  //   }
  // }
}

// Factory function to create and start MCP server
export async function createOpenApiMcpServer(config: OpenApiMcpServerConfig): Promise<OpenApiMcpServer> {
  const server = new OpenApiMcpServer(config);
  await server.loadOpenApiSpec(config.openApiUrl, config.openApiDocumentRaw);
  return server;
} 