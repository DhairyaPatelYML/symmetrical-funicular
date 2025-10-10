#!/usr/bin/env tsx

/**
 * FIXED MCP CLI SERVER
 * 
 * Properly implements MCP JSON-RPC protocol without STDIO interference.
 * Key fixes:
 * - All logging goes to stderr, never stdout
 * - Proper JSON-RPC initialization sequence
 * - Clean STDIO handling for MCP protocol
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  InitializeRequestSchema,
  InitializedNotificationSchema,
} from "@modelcontextprotocol/sdk/types.js";

// Tool registry
import { toolRegistry } from './tools/index.js';

/**
 * Fixed MCP CLI Server with proper protocol handling
 */
class FixedMcpCliServer {
  private server: Server;

  constructor() {
    // Create MCP server
    this.server = new Server(
      {
        name: "mcp-cli-server",
        version: "1.0.0",
      },
      {
        capabilities: {
          tools: {
            listChanged: false,
          },
        },
      }
    );

    this.setupHandlers();
  }

  private setupHandlers(): void {
    // Initialize request handler
    this.server.setRequestHandler(InitializeRequestSchema, async (request) => {
      // Log to stderr only
      console.error(`[${new Date().toISOString()}] [INFO] MCP Initialize request received`);
      
      return {
        capabilities: {
          tools: {
            listChanged: false,
          },
        },
        serverInfo: {
          name: "mcp-cli-server",
          version: "1.0.0",
        },
        protocolVersion: "2024-11-05"
      };
    });

    // List tools handler
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      console.error(`[${new Date().toISOString()}] [DEBUG] List tools request`);
      
      try {
        const tools = toolRegistry.getToolsForMcp();
        console.error(`[${new Date().toISOString()}] [INFO] Listed ${tools.length} tools`);
        
        return { tools };
      } catch (error) {
        console.error(`[${new Date().toISOString()}] [ERROR] List tools failed:`, error);
        throw error;
      }
    });

    // Call tool handler
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      const startTime = Date.now();

      console.error(`[${new Date().toISOString()}] [INFO] Executing tool: ${name}`);

      try {
        const result = await toolRegistry.executeTool(name, args);
        
        const executionTime = Date.now() - startTime;
        console.error(`[${new Date().toISOString()}] [INFO] Tool ${name} completed in ${executionTime}ms`);

        // Return in MCP-compliant format
        return {
          content: result.content,
          isError: result.isError,
          _meta: result.metadata
        };
      } catch (error) {
        const executionTime = Date.now() - startTime;
        console.error(`[${new Date().toISOString()}] [ERROR] Tool ${name} failed in ${executionTime}ms:`, error);

        return {
          content: [
            {
              type: "text",
              text: `❌ Tool execution failed: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
          _meta: {
            executionTime,
            command: name,
          },
        };
      }
    });

    // Initialized notification handler
    this.server.setNotificationHandler(InitializedNotificationSchema, async () => {
      console.error(`[${new Date().toISOString()}] [INFO] MCP server initialized and ready`);
      
      const toolNames = toolRegistry.getToolNames();
      console.error(`[${new Date().toISOString()}] [INFO] Available tools: ${toolNames.join(', ')}`);
      
      // Check if git workflow tool is available
      const gitTool = toolRegistry.getTool('git_operations');
      if (gitTool) {
        const schema = gitTool.inputSchema;
        if (schema && schema.properties && schema.properties.operation && schema.properties.operation.enum) {
          const operations = schema.properties.operation.enum;
          const hasWorkflow = operations.includes('workflow_init_and_push');
          console.error(`[${new Date().toISOString()}] [INFO] Git workflow support: ${hasWorkflow ? 'YES' : 'NO'}`);
        }
      }
    });
  }

  public async start(): Promise<void> {
    try {
      console.error(`[${new Date().toISOString()}] [INFO] Starting MCP CLI Server`);

      // Create STDIO transport - this handles JSON-RPC over stdin/stdout
      const transport = new StdioServerTransport();
      
      // Connect server to transport
      await this.server.connect(transport);
      
      console.error(`[${new Date().toISOString()}] [INFO] MCP server connected via STDIO`);

    } catch (error) {
      console.error(`[${new Date().toISOString()}] [ERROR] Failed to start MCP server:`, error);
      process.exit(1);
    }
  }
}

/**
 * Main execution
 */
async function main() {
  const server = new FixedMcpCliServer();

  // Graceful shutdown handlers
  const gracefulShutdown = (signal: string) => {
    console.error(`[${new Date().toISOString()}] [INFO] Received ${signal}, shutting down gracefully`);
    process.exit(0);
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

  // Handle errors
  process.on('uncaughtException', (error) => {
    console.error(`[${new Date().toISOString()}] [ERROR] Uncaught exception:`, error);
    process.exit(1);
  });

  process.on('unhandledRejection', (reason, promise) => {
    console.error(`[${new Date().toISOString()}] [ERROR] Unhandled rejection:`, reason);
    process.exit(1);
  });

  // Start the server
  await server.start();
}

// Run if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(`[${new Date().toISOString()}] [ERROR] Server startup failed:`, error);
    process.exit(1);
  });
}