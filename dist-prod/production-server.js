#!/usr/bin/env node
/**
 * Production MCP CLI Server - Clean Entry Point
 *
 * This is the production-ready entry point that only imports working components
 * and provides a stable, compiled MCP server with intelligent Git operations.
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema, InitializeRequestSchema, InitializedNotificationSchema, } from "@modelcontextprotocol/sdk/types.js";
// Import working tools
import { cliTool } from './tools/cli-tool.js';
import { gitTool } from './tools/git-tool.js';
import { EnhancedGitToolFixed } from './tools/enhanced-git-tool-fixed.js';
import { intelligentGitTool } from './tools/intelligent-git-tool.js';
import { fileSystemTool } from './tools/filesystem-tool.js';
import { processTool, systemInfoTool } from './tools/system-tools.js';
/**
 * Production MCP Server Class
 */
export class ProductionMcpServer {
    constructor() {
        this.tools = new Map();
        console.log('🚀 Initializing Production MCP CLI Server...');
        // Create MCP server
        this.server = new Server({
            name: "production-mcp-cli-server",
            version: "2.0.0",
        }, {
            capabilities: {
                tools: {
                    listChanged: true,
                },
                resources: {
                    subscribe: false,
                    listChanged: false,
                },
                prompts: {
                    listChanged: false,
                },
            }
        });
        // Register tools
        this.registerTools();
        // Setup MCP handlers
        this.setupHandlers();
        console.log(`✅ Production MCP CLI Server initialized with ${this.tools.size} tools`);
    }
    registerTools() {
        console.log('🔧 Registering production tools...');
        // Create instance of fixed enhanced Git tool
        const enhancedGitToolFixed = new EnhancedGitToolFixed();
        const toolsToRegister = [
            cliTool,
            gitTool,
            enhancedGitToolFixed, // Using FIXED version
            intelligentGitTool,
            fileSystemTool,
            processTool,
            systemInfoTool,
        ];
        for (const tool of toolsToRegister) {
            try {
                const mcpTool = {
                    name: tool.name,
                    description: tool.description,
                    inputSchema: tool.inputSchema,
                    handler: tool.execute.bind(tool),
                };
                this.tools.set(tool.name, mcpTool);
                console.log(`  ✅ Registered: ${tool.name}`);
            }
            catch (error) {
                console.error(`  ❌ Failed to register ${tool.name}:`, error);
            }
        }
    }
    setupHandlers() {
        // Initialize request handler
        this.server.setRequestHandler(InitializeRequestSchema, async (request) => {
            console.log('📡 Handling initialize request');
            return {
                capabilities: {
                    tools: {
                        listChanged: true,
                    },
                    resources: {
                        subscribe: false,
                        listChanged: false,
                    },
                    prompts: {
                        listChanged: false,
                    },
                },
                serverInfo: {
                    name: "production-mcp-cli-server",
                    version: "2.0.0",
                },
                protocolVersion: "2024-11-05"
            };
        });
        // Tool listing handler
        this.server.setRequestHandler(ListToolsRequestSchema, async () => {
            console.log('📋 Listing available tools');
            const tools = Array.from(this.tools.values()).map(tool => ({
                name: tool.name,
                description: tool.description,
                inputSchema: tool.inputSchema,
            }));
            return { tools };
        });
        // Tool execution handler
        this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
            const { name, arguments: args } = request.params;
            const startTime = Date.now();
            console.log(`🔨 Executing tool: ${name}`);
            try {
                const tool = this.tools.get(name);
                if (!tool) {
                    throw new Error(`Tool not found: ${name}`);
                }
                const result = await tool.handler(args || {});
                const executionTime = Date.now() - startTime;
                console.log(`✅ Tool completed: ${name} (${executionTime}ms)`);
                // Ensure the result matches the expected MCP format
                return {
                    content: result.content,
                    isError: result.isError || false,
                    _meta: result.metadata || {},
                };
            }
            catch (error) {
                const executionTime = Date.now() - startTime;
                console.error(`❌ Tool failed: ${name} (${executionTime}ms):`, error);
                return {
                    content: [{
                            type: "text",
                            text: `❌ Tool execution failed: ${error instanceof Error ? error.message : String(error)}`,
                        }],
                    isError: true,
                    _meta: {
                        executionTime,
                        command: name,
                    },
                };
            }
        });
        // Initialization handler
        this.server.setNotificationHandler(InitializedNotificationSchema, async () => {
            console.log('🎉 Production MCP CLI Server initialized and ready!');
            console.log('📊 Available tools:');
            for (const [name, tool] of this.tools) {
                console.log(`   • ${name} - ${tool.description}`);
            }
        });
    }
    async start() {
        try {
            console.log('🚀 Starting Production MCP CLI Server...');
            const transport = new StdioServerTransport();
            await this.server.connect(transport);
            console.log('✅ Production MCP CLI Server is running!');
            console.log('🔗 Connected via STDIO transport');
            console.log(`📊 Process ID: ${process.pid}`);
        }
        catch (error) {
            console.error('❌ Failed to start server:', error);
            process.exit(1);
        }
    }
}
// Start the server if this file is run directly
if (import.meta.url === `file://${process.argv[1]}`) {
    const server = new ProductionMcpServer();
    server.start().catch((error) => {
        console.error('❌ Server startup failed:', error);
        process.exit(1);
    });
}
export default ProductionMcpServer;
