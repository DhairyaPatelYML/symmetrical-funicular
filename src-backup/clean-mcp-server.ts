#!/usr/bin/env tsx

/**
 * CLEAN MCP CLI SERVER
 * 
 * Minimal, clean implementation with NO external logging dependencies
 * Ensures ONLY JSON-RPC goes to stdout, debug info goes to stderr
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  InitializeRequestSchema,
  InitializedNotificationSchema,
} from "@modelcontextprotocol/sdk/types.js";

// Import just the tool registry, nothing else
import { toolRegistry } from './tools/index.js';

/**
 * Simple stderr-only logging function
 */
function log(level: string, message: string, data?: any): void {
  const timestamp = new Date().toISOString();
  let logMessage = `[${timestamp}] [${level}] ${message}`;
  
  if (data) {
    logMessage += ` | Data: ${JSON.stringify(data)}`;
  }
  
  // CRITICAL: Use stderr for all debug output, never stdout
  process.stderr.write(logMessage + '\n');
}

/**
 * Clean MCP CLI Server
 */
class CleanMcpCliServer {
  private server: Server;

  constructor() {
    log('INFO', 'Creating MCP server instance');
    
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
    log('INFO', 'Setting up MCP handlers');

    // Initialize request handler
    this.server.setRequestHandler(InitializeRequestSchema, async (request) => {
      log('INFO', 'MCP Initialize request received', { clientInfo: request.params.clientInfo });
      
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
      log('DEBUG', 'List tools request received');
      
      try {
        const tools = toolRegistry.getToolsForMcp();
        log('INFO', 'Tools listed successfully', { count: tools.length });
        
        return { tools };
      } catch (error) {
        log('ERROR', 'List tools failed', { error: error instanceof Error ? error.message : String(error) });
        throw error;
      }
    });

    // Call tool handler
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      const startTime = Date.now();

      log('INFO', 'Tool execution started', { tool: name });

      try {
        const result = await toolRegistry.executeTool(name, args);
        
        const executionTime = Date.now() - startTime;
        log('INFO', 'Tool execution completed', { 
          tool: name, 
          success: !result.isError, 
          executionTime 
        });

        // Return in MCP format
        return {
          content: result.content,
          isError: result.isError,
          _meta: result.metadata
        };
      } catch (error) {
        const executionTime = Date.now() - startTime;
        const errorMessage = error instanceof Error ? error.message : String(error);
        
        log('ERROR', 'Tool execution failed', { 
          tool: name, 
          executionTime, 
          error: errorMessage 
        });

        return {
          content: [
            {
              type: "text",
              text: `❌ Tool execution failed: ${errorMessage}`,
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
      log('INFO', 'MCP server initialized and ready');
      
      const toolNames = toolRegistry.getToolNames();
      log('INFO', 'Available tools', { tools: toolNames });
      
      // Check for git workflow tool
      const gitTool = toolRegistry.getTool('git_operations');
      if (gitTool && gitTool.inputSchema?.properties?.operation?.enum) {
        const operations = gitTool.inputSchema.properties.operation.enum;
        const hasWorkflow = operations.includes('workflow_init_and_push');
        log('INFO', 'Git workflow support', { 
          hasWorkflow, 
          operationCount: operations.length 
        });
      }
    });
  }

  public async start(): Promise<void> {
    try {
      log('INFO', 'Starting MCP CLI Server');

      // Create STDIO transport
      const transport = new StdioServerTransport();
      
      // Connect server to transport
      await this.server.connect(transport);
      
      log('INFO', 'MCP server connected and listening on STDIO');

    } catch (error) {
      log('ERROR', 'Failed to start MCP server', { 
        error: error instanceof Error ? error.message : String(error) 
      });
      process.exit(1);
    }
  }
}

/**
 * Main execution
 */
async function main() {
  log('INFO', 'Starting Clean MCP CLI Server');

  // Initialize tool registry first (this might have its own logging)
  log('INFO', 'Initializing tool registry');

  const server = new CleanMcpCliServer();

  // Graceful shutdown
  const shutdown = (signal: string) => {
    log('INFO', `Received ${signal}, shutting down`);
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  // Error handling
  process.on('uncaughtException', (error) => {
    log('ERROR', 'Uncaught exception', { error: error.message, stack: error.stack });
    process.exit(1);
  });

  process.on('unhandledRejection', (reason) => {
    log('ERROR', 'Unhandled rejection', { reason: String(reason) });
    process.exit(1);
  });

  // Start server
  await server.start();
  log('INFO', 'Clean MCP server startup complete');
}

// Run if main module
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    log('ERROR', 'Server startup failed', { error: error.message });
    process.exit(1);
  });
}