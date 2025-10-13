#!/usr/bin/env tsx

/**
 * REAL MCP HTTP SERVER
 * 
 * This is a proper network server that listens on HTTP/WebSocket ports
 * instead of using STDIO communication. This eliminates all the process
 * management and STDIO hanging issues.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { 
  CallToolRequestSchema,
  ListToolsRequestSchema,
  InitializedNotificationSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { createServer, IncomingMessage, ServerResponse } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import { spawn } from 'child_process';

// Import the same tools from the STDIO version
import { 
  GitOperationsSchema,
  PackageManagerSchema,
  RunOperationsSchema,
  DockerOperationsSchema,
  ExecuteCommandSchema,
  SystemInfoSchema
} from './index.js';

interface HttpMcpServer {
  httpServer: any;
  wsServer: WebSocketServer;
  mcpServer: Server;
  port: number;
  clients: Set<WebSocket>;
}

class RealMcpServer {
  private server: HttpMcpServer;
  private tools: Map<string, any> = new Map();
  
  constructor(port: number = 3001) {
    console.log(`🌐 Creating REAL MCP Server on port ${port}`);
    
    // Create the MCP server instance
    const mcpServer = new Server(
      {
        name: "real-mcp-server",
        version: "1.0.0",
      },
      {
        capabilities: {
          tools: {
            listChanged: true,
          },
        },
      }
    );
    
    // Create HTTP server
    const httpServer = createServer(this.handleHttpRequest.bind(this));
    
    // Create WebSocket server
    const wsServer = new WebSocketServer({ 
      server: httpServer,
      path: '/mcp'
    });
    
    this.server = {
      httpServer,
      wsServer,
      mcpServer,
      port,
      clients: new Set()
    };
    
    this.setupMcpHandlers();
    this.setupWebSocketHandlers();
    this.setupTools();
  }
  
  private setupMcpHandlers() {
    const { mcpServer } = this.server;
    
    // List available tools
    mcpServer.setRequestHandler(ListToolsRequestSchema, async () => {
      console.log(`[HTTP-MCP] Listing ${this.tools.size} available tools`);
      
      return {
        tools: Array.from(this.tools.entries()).map(([name, config]) => ({
          name,
          description: config.description,
          inputSchema: config.schema
        }))
      };
    });
    
    // Handle tool calls
    mcpServer.setRequestHandler(CallToolRequestSchema, async (request) => {
      const startTime = Date.now();
      const toolName = request.params.name;
      
      console.log(`[HTTP-MCP] Tool call: ${toolName}`);
      
      try {
        const toolConfig = this.tools.get(toolName);
        if (!toolConfig) {
          return {
            content: [{ 
              type: "text", 
              text: `❌ Unknown tool: '${toolName}'\\n\\n📋 Available tools:\\n${Array.from(this.tools.keys()).map(t => `• ${t}`).join('\\n')}` 
            }],
            isError: true,
          };
        }
        
        // Execute the tool
        const result = await toolConfig.handler(request.params.arguments || {});
        const duration = Date.now() - startTime;
        
        console.log(`[HTTP-MCP] Tool ${toolName} completed in ${duration}ms`);
        return result;
        
      } catch (error) {
        const duration = Date.now() - startTime;
        console.error(`[HTTP-MCP] Tool ${toolName} failed after ${duration}ms:`, error);
        
        return {
          content: [{
            type: "text",
            text: `❌ Tool execution failed: ${error instanceof Error ? error.message : String(error)}`
          }],
          isError: true,
        };
      }
    });
    
    // Handle initialization
    mcpServer.setNotificationHandler(InitializedNotificationSchema, async () => {
      console.log("🎉 Real MCP Server initialized via HTTP/WebSocket");
    });
  }
  
  private setupWebSocketHandlers() {
    const { wsServer, mcpServer } = this.server;
    
    wsServer.on('connection', (ws: WebSocket, request: IncomingMessage) => {
      console.log(`🔗 New WebSocket connection from ${request.socket.remoteAddress}`);
      this.server.clients.add(ws);
      
      // Create a custom transport for this WebSocket connection
      const transport = {
        start: () => Promise.resolve(),
        send: (message: any) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(message));
          }
        },
        close: () => ws.close()
      };
      
      // Handle incoming messages
      ws.on('message', async (data: Buffer) => {
        try {
          const message = JSON.parse(data.toString());
          console.log(`[WS] Received message: ${message.method || 'notification'}`);
          
          // Process the message through MCP server
          // Note: This is simplified - in a real implementation you'd need
          // to properly integrate with the MCP SDK's message handling
          
          if (message.method === 'tools/list') {
            const response = await mcpServer.request(
              { method: 'tools/list', params: message.params },
              ListToolsRequestSchema
            );
            
            ws.send(JSON.stringify({
              jsonrpc: '2.0',
              id: message.id,
              result: response
            }));
          } else if (message.method === 'tools/call') {
            const response = await mcpServer.request(
              { method: 'tools/call', params: message.params },
              CallToolRequestSchema
            );
            
            ws.send(JSON.stringify({
              jsonrpc: '2.0',
              id: message.id,
              result: response
            }));
          }
          
        } catch (error) {
          console.error('[WS] Message processing error:', error);
          ws.send(JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            error: {
              code: -32700,
              message: 'Parse error',
              data: error instanceof Error ? error.message : String(error)
            }
          }));
        }
      });
      
      ws.on('close', () => {
        console.log('🔌 WebSocket connection closed');
        this.server.clients.delete(ws);
      });
      
      ws.on('error', (error) => {
        console.error('❌ WebSocket error:', error);
        this.server.clients.delete(ws);
      });
    });
  }
  
  private async handleHttpRequest(req: IncomingMessage, res: ServerResponse) {
    // Set CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    
    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      return;
    }
    
    const url = new URL(req.url || '/', `http://${req.headers.host}`);
    
    // Health check endpoint
    if (url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        status: 'healthy',
        server: 'Real MCP Server',
        version: '1.0.0',
        uptime: process.uptime(),
        tools: Array.from(this.tools.keys()),
        connections: this.server.clients.size
      }));
      return;
    }
    
    // Tools listing endpoint
    if (url.pathname === '/tools' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        tools: Array.from(this.tools.entries()).map(([name, config]) => ({
          name,
          description: config.description,
          schema: config.schema
        }))
      }));
      return;
    }
    
    // Tool execution endpoint
    if (url.pathname === '/tools/call' && req.method === 'POST') {
      let body = '';
      
      req.on('data', (chunk) => {
        body += chunk.toString();
      });
      
      req.on('end', async () => {
        try {
          const request = JSON.parse(body);
          const toolName = request.name;
          const args = request.arguments || {};
          
          console.log(`[HTTP] Tool call: ${toolName}`);
          
          const toolConfig = this.tools.get(toolName);
          if (!toolConfig) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              error: `Unknown tool: ${toolName}`,
              availableTools: Array.from(this.tools.keys())
            }));
            return;
          }
          
          const result = await toolConfig.handler(args);
          
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result));
          
        } catch (error) {
          console.error('[HTTP] Request processing error:', error);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            error: error instanceof Error ? error.message : String(error)
          }));
        }
      });
      return;
    }
    
    // Server info endpoint
    if (url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Real MCP Server</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 40px; background: #f5f5f5; }
            .container { background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
            h1 { color: #2c3e50; }
            .status { color: #27ae60; font-weight: bold; }
            .endpoint { background: #ecf0f1; padding: 15px; margin: 10px 0; border-radius: 5px; }
            .method { color: #e74c3c; font-weight: bold; }
            ul { list-style-type: none; padding: 0; }
            li { background: #3498db; color: white; padding: 8px; margin: 5px 0; border-radius: 4px; }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>🌐 Real MCP Server</h1>
            <p class="status">✅ Server is running and healthy!</p>
            
            <h2>📡 Available Endpoints</h2>
            <div class="endpoint">
              <strong class="method">GET</strong> <code>/health</code> - Server health check
            </div>
            <div class="endpoint">
              <strong class="method">GET</strong> <code>/tools</code> - List available tools
            </div>
            <div class="endpoint">
              <strong class="method">POST</strong> <code>/tools/call</code> - Execute a tool
            </div>
            <div class="endpoint">
              <strong class="method">WebSocket</strong> <code>/mcp</code> - Real-time MCP communication
            </div>
            
            <h2>🔧 Available Tools</h2>
            <ul>
              ${Array.from(this.tools.keys()).map(tool => `<li>${tool}</li>`).join('')}
            </ul>
            
            <h2>📊 Server Status</h2>
            <p><strong>Port:</strong> ${this.server.port}</p>
            <p><strong>Active Connections:</strong> ${this.server.clients.size}</p>
            <p><strong>Uptime:</strong> ${Math.round(process.uptime())} seconds</p>
            
            <h2>🚀 Usage Examples</h2>
            <p><strong>List tools:</strong></p>
            <code>curl http://localhost:${this.server.port}/tools</code>
            
            <p><strong>Execute Git status:</strong></p>
            <code>curl -X POST http://localhost:${this.server.port}/tools/call -H "Content-Type: application/json" -d '{"name":"git_operations","arguments":{"operation":"status"}}'</code>
          </div>
        </body>
        </html>
      `);
      return;
    }
    
    // 404 for unknown endpoints
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  }
  
  private setupTools() {
    console.log('🔧 Setting up tools for Real MCP Server...');
    
    // Git Operations Tool
    this.tools.set('git_operations', {
      description: 'Execute Git operations (status, add, commit, push, pull, etc.)',
      schema: GitOperationsSchema,
      handler: async (args: any) => {
        // Import the actual git handler from the STDIO version
        // For now, we'll implement a basic version
        return await this.executeGitOperation(args);
      }
    });
    
    // System Info Tool
    this.tools.set('system_info', {
      description: 'Get system information',
      schema: SystemInfoSchema,
      handler: async (args: any) => {
        return {
          content: [{
            type: 'text',
            text: `🖥️ System Information:\\n\\nPlatform: ${process.platform}\\nNode.js: ${process.version}\\nArchitecture: ${process.arch}\\nUptime: ${process.uptime()}s\\nMemory: ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`
          }],
          isError: false
        };
      }
    });
    
    // Execute Command Tool
    this.tools.set('execute_command', {
      description: 'Execute system commands safely',
      schema: ExecuteCommandSchema,
      handler: async (args: any) => {
        return await this.executeCommand(args);
      }
    });
    
    console.log(`✅ Set up ${this.tools.size} tools`);
  }
  
  private async executeGitOperation(args: any) {
    const { operation, repo_path = '.', options = {} } = args;
    
    return new Promise((resolve) => {
      const gitArgs = this.buildGitArgs(operation, options);
      const child = spawn('git', gitArgs, {
        cwd: repo_path,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          GIT_ASKPASS: 'true'
        }
      });
      
      let stdout = '';
      let stderr = '';
      
      child.stdout?.on('data', (data) => {
        stdout += data.toString();
      });
      
      child.stderr?.on('data', (data) => {
        stderr += data.toString();
      });
      
      child.on('close', (code) => {
        const success = code === 0;
        resolve({
          content: [{
            type: 'text',
            text: `${success ? '✅' : '❌'} Git ${operation}\\nExit code: ${code}\\n\\n${success ? 'Output:' : 'Error:'}\\n${stdout || stderr}`
          }],
          isError: !success
        });
      });
      
      // Timeout after 30 seconds
      setTimeout(() => {
        child.kill();
        resolve({
          content: [{
            type: 'text',
            text: `❌ Git ${operation} timed out after 30 seconds`
          }],
          isError: true
        });
      }, 30000);
    });
  }
  
  private buildGitArgs(operation: string, options: any): string[] {
    const args = ['-c', 'core.editor=true', '-c', 'advice.detachedHead=false'];
    
    switch (operation) {
      case 'status':
        return [...args, 'status', '--porcelain'];
      case 'add':
        return [...args, 'add', options.file || '.'];
      case 'commit':
        return [...args, 'commit', '-m', options.message || 'Automated commit'];
      case 'push':
        return [...args, 'push'];
      case 'pull':
        return [...args, 'pull'];
      case 'fetch':
        return [...args, 'fetch'];
      case 'remote':
        if (options.subcommand) {
          return [...args, 'remote', options.subcommand, ...(options.args || [])];
        }
        return [...args, 'remote', '-v'];
      default:
        return [...args, operation];
    }
  }
  
  private async executeCommand(args: any) {
    const { command, args: cmdArgs = [], workingDirectory = '.' } = args;
    
    // Basic security check
    const dangerousCommands = ['rm', 'del', 'format', 'shutdown'];
    if (dangerousCommands.some(cmd => command.toLowerCase().includes(cmd))) {
      return {
        content: [{
          type: 'text',
          text: `❌ Command '${command}' is blocked for security reasons`
        }],
        isError: true
      };
    }
    
    return new Promise((resolve) => {
      const child = spawn(command, cmdArgs, {
        cwd: workingDirectory,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      
      let stdout = '';
      let stderr = '';
      
      child.stdout?.on('data', (data) => {
        stdout += data.toString();
      });
      
      child.stderr?.on('data', (data) => {
        stderr += data.toString();
      });
      
      child.on('close', (code) => {
        const success = code === 0;
        resolve({
          content: [{
            type: 'text',
            text: `${success ? '✅' : '❌'} Command: ${command}\\nExit code: ${code}\\n\\n${success ? 'Output:' : 'Error:'}\\n${stdout || stderr}`
          }],
          isError: !success
        });
      });
      
      // Timeout after 60 seconds
      setTimeout(() => {
        child.kill();
        resolve({
          content: [{
            type: 'text',
            text: `❌ Command '${command}' timed out after 60 seconds`
          }],
          isError: true
        });
      }, 60000);
    });
  }
  
  async start() {
    return new Promise<void>((resolve, reject) => {
      this.server.httpServer.listen(this.server.port, '0.0.0.0', () => {
        console.log(`🎉 Real MCP Server started successfully!`);
        console.log(`🌐 HTTP Server: http://localhost:${this.server.port}`);
        console.log(`🔌 WebSocket: ws://localhost:${this.server.port}/mcp`);
        console.log(`🏥 Health Check: http://localhost:${this.server.port}/health`);
        console.log(`🔧 Tools API: http://localhost:${this.server.port}/tools`);
        resolve();
      });
      
      this.server.httpServer.on('error', (error: any) => {
        console.error('❌ Failed to start Real MCP Server:', error);
        reject(error);
      });
    });
  }
  
  async stop() {
    console.log('🛑 Stopping Real MCP Server...');
    
    // Close all WebSocket connections
    this.server.clients.forEach(ws => ws.close());
    
    // Close servers
    this.server.wsServer.close();
    this.server.httpServer.close();
    
    console.log('✅ Real MCP Server stopped');
  }
}

// Start the server if run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = parseInt(process.env.PORT || '3001');
  const server = new RealMcpServer(port);
  
  // Graceful shutdown
  process.on('SIGINT', async () => {
    console.log('\\n🛑 Received SIGINT, shutting down gracefully...');
    await server.stop();
    process.exit(0);
  });
  
  process.on('SIGTERM', async () => {
    console.log('\\n🛑 Received SIGTERM, shutting down gracefully...');
    await server.stop();
    process.exit(0);
  });
  
  server.start().catch((error) => {
    console.error('💥 Failed to start server:', error);
    process.exit(1);
  });
}

export { RealMcpServer };