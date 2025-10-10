#!/usr/bin/env tsx

/**
 * MODULAR MCP CLI SERVER
 * 
 * A properly structured, modular implementation of the Model Context Protocol (MCP) server
 * that follows enterprise patterns with proper separation of concerns, comprehensive tooling,
 * and production-ready architecture.
 * 
 * Architecture:
 * - Modular tool system with individual tool modules
 * - Centralized configuration management
 * - Structured logging and error handling
 * - Security-first command execution
 * - Resource and prompt management
 * - Full MCP protocol compliance
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  InitializeRequestSchema,
  InitializedNotificationSchema,
} from "@modelcontextprotocol/sdk/types.js";

// Configuration and utilities
import { validateEnvironment, getConfig } from './config/server-config.js';
import { logger, logServer } from './utils/logger.js';
import { commandExecutor } from './utils/command-executor.js';
import { healthChecker } from './utils/health-checker.js';

// Tool registry
import { toolRegistry } from './tools/index.js';

/**
 * Main MCP CLI Server Class
 */
export class ModularMcpCliServer {
  private server: Server;
  private isRunning = false;

  constructor() {
    // Validate environment
    validateEnvironment();

    // Initialize logging
    logServer('info', 'Initializing Modular MCP CLI Server');
    
    const config = getConfig();
    
    // Create MCP server with configuration
    this.server = new Server(
      {
        name: config.name,
        version: config.version,
      },
      {
        capabilities: config.capabilities
      }
    );

    // Setup MCP protocol handlers
    this.setupMcpHandlers();
    
    logServer('info', 'Modular MCP CLI Server initialized', {
      name: config.name,
      version: config.version,
      toolCount: toolRegistry.getToolNames().length
    });
  }

  /**
   * Setup MCP protocol request handlers
   */
  private setupMcpHandlers(): void {
    // Initialize request handler - CRITICAL for MCP handshake
    this.server.setRequestHandler(InitializeRequestSchema, async (request) => {
      logServer('info', 'Handling initialize request', { 
        params: request.params 
      });
      
      const config = getConfig();
      
      // Return server capabilities as per MCP specification
      return {
        capabilities: config.capabilities,
        serverInfo: {
          name: config.name,
          version: config.version,
        },
        protocolVersion: "2024-11-05"
      };
    });

    // Tool listing handler
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      logServer('debug', 'Handling list_tools request');
      
      try {
        const tools = toolRegistry.getToolsForMcp();
        
        logServer('info', `Listed ${tools.length} available tools`, {
          tools: tools.map(t => t.name)
        });
        
        return { tools };
        
      } catch (error) {
        logServer('error', 'Failed to list tools', undefined, error as Error);
        throw error;
      }
    });

    // Tool execution handler
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      const startTime = Date.now();

      logServer('info', `Executing tool: ${name}`, { args });

      try {
        // Execute tool through registry
        const result = await toolRegistry.executeTool(name, args);
        
        const executionTime = Date.now() - startTime;
        
        logServer('info', `Tool execution completed: ${name}`, {
          success: !result.isError,
          executionTime,
          hasMetadata: !!result.metadata
        });

        return result as any;

      } catch (error) {
        const executionTime = Date.now() - startTime;
        
        logServer('error', `Tool execution failed: ${name}`, { args, executionTime }, error as Error);

        return {
          content: [
            {
              type: "text",
              text: `❌ Tool execution failed: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
          metadata: {
            executionTime,
            command: name,
          },
        } as any;
      }
    });

    // Initialization handler
    this.server.setNotificationHandler(InitializedNotificationSchema, async () => {
      this.isRunning = true;
      
      const stats = toolRegistry.getStats();
      
      logServer('info', 'MCP CLI Server initialized and ready', {
        ...stats,
        pid: process.pid,
        platform: process.platform,
        nodeVersion: process.version
      });

      // Log tool categories for visibility
      Object.entries(stats.toolsByCategory).forEach(([category, tools]) => {
        logServer('debug', `${category} tools available`, { tools });
      });
    });
  }

  /**
   * Start the MCP server
   */
  public async start(): Promise<void> {
    try {
      logServer('info', 'Starting Modular MCP CLI Server');

      // Create STDIO transport
      const transport = new StdioServerTransport();
      
      // Connect server to transport
      await this.server.connect(transport);
      
      logServer('info', 'MCP CLI Server connected and running', {
        transport: 'STDIO',
        pid: process.pid
      });

    } catch (error) {
      logServer('error', 'Failed to start MCP CLI Server', undefined, error as Error);
      process.exit(1);
    }
  }

  /**
   * Stop the server gracefully
   */
  public async stop(): Promise<void> {
    if (!this.isRunning) return;

    logServer('info', 'Stopping MCP CLI Server gracefully');

    try {
      // Kill any running processes
      commandExecutor.killAllProcesses();
      
      // Flush logs
      await logger.flush();
      
      this.isRunning = false;
      
      logServer('info', 'MCP CLI Server stopped successfully');
      
    } catch (error) {
      logServer('error', 'Error during server shutdown', undefined, error as Error);
    }
  }

  /**
   * Get server status information
   */
  public getStatus() {
    const config = getConfig();
    const toolStats = toolRegistry.getStats();
    
    return {
      isRunning: this.isRunning,
      server: {
        name: config.name,
        version: config.version,
        pid: process.pid,
      },
      tools: toolStats,
      system: {
        platform: process.platform,
        nodeVersion: process.version,
        uptime: process.uptime(),
        memoryUsage: process.memoryUsage(),
      },
      configuration: {
        logLevel: config.logging.level,
        maxExecutionTime: config.security.maxExecutionTime,
        blockedCommandsCount: config.security.blockedCommands.length,
      }
    };
  }

  /**
   * Enhanced health check endpoint with tool functionality testing
   */
  public async healthCheck(): Promise<{ healthy: boolean; details: any }> {
    try {
      const [status, healthResult] = await Promise.all([
        Promise.resolve(this.getStatus()),
        healthChecker.performHealthCheck()
      ]);
      
      return {
        healthy: this.isRunning && healthResult.healthy,
        details: {
          server: status,
          health: healthResult,
          timestamp: new Date().toISOString(),
        }
      };
    } catch (error) {
      logServer('error', 'Health check failed', undefined, error as Error);
      return {
        healthy: false,
        details: {
          error: error instanceof Error ? error.message : String(error),
          timestamp: new Date().toISOString(),
        }
      };
    }
  }

  /**
   * Quick health check for monitoring endpoints
   */
  public async quickHealthCheck(): Promise<{ healthy: boolean; score: number }> {
    if (!this.isRunning) {
      return { healthy: false, score: 0 };
    }
    
    return healthChecker.quickHealthCheck();
  }
}

/**
 * Main execution when run directly
 * Fixed for tsx compatibility
 */
const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                   process.argv[1]?.includes('modular-mcp-server.ts');

if (isMainModule) {
  const server = new ModularMcpCliServer();

  // Graceful shutdown handlers
  const gracefulShutdown = async (signal: string) => {
    logServer('info', `Received ${signal}, initiating graceful shutdown`);
    await server.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

  // Handle uncaught exceptions and rejections
  process.on('uncaughtException', (error) => {
    logServer('error', 'Uncaught exception', undefined, error);
    process.exit(1);
  });

  process.on('unhandledRejection', (reason, promise) => {
    logServer('error', 'Unhandled rejection', { promise }, reason as Error);
    process.exit(1);
  });

  // Start the server
  server.start().catch((error) => {
    logServer('error', 'Failed to start server', undefined, error);
    process.exit(1);
  });
}

// Export the server class for testing and integration
export default ModularMcpCliServer;