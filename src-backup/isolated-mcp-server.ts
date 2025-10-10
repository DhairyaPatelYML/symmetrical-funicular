#!/usr/bin/env tsx

/**
 * ISOLATED MCP CLI SERVER
 * 
 * Completely isolated implementation that doesn't rely on external logging
 * or tool registry that might interfere with JSON-RPC protocol.
 * 
 * This server directly implements the git workflow tool inline.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  InitializeRequestSchema,
  InitializedNotificationSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { spawn } from 'child_process';
import { promises as fs } from 'fs';

// Fix Windows stdio issues
process.stdin.setEncoding('utf8');
process.stdout.setEncoding('utf8');
process.stderr.setEncoding('utf8');

// Prevent stdio buffering issues
if (process.stdout.isTTY === false) {
  process.stdout._flush = function() {};
}
if (process.stderr.isTTY === false) {
  process.stderr._flush = function() {};
}

/**
 * Simple stderr-only logging with immediate flush
 */
function log(level: string, message: string): void {
  const logMessage = `[${new Date().toISOString()}] [${level}] ${message}\n`;
  process.stderr.write(logMessage);
  // Force flush on Windows
  if (typeof process.stderr._flush === 'function') {
    process.stderr._flush();
  }
}

/**
 * Execute git command
 */
async function executeGitCommand(args: string[], cwd: string): Promise<{success: boolean, output: string, error: string, exitCode: number}> {
  return new Promise((resolve) => {
    const child = spawn('git', args, { cwd, shell: true });
    
    let output = '';
    let error = '';
    
    child.stdout?.on('data', (data) => output += data.toString());
    child.stderr?.on('data', (data) => error += data.toString());
    
    child.on('close', (exitCode) => {
      resolve({
        success: exitCode === 0,
        output: output.trim(),
        error: error.trim(),
        exitCode: exitCode || 0
      });
    });
  });
}

/**
 * Git workflow tool implementation
 */
async function executeGitWorkflow(args: any): Promise<any> {
  const {
    operation,
    repository = '.',
    message = 'First version',
    branch = 'MCP-A',
    remote = 'origin',
    url
  } = args;

  log('INFO', `Git workflow: ${operation}`);

  if (operation === 'workflow_init_and_push') {
    const steps: string[] = [];
    let allOutput = '';

    try {
      // Step 1: Check if git repo exists
      const isGitRepo = await executeGitCommand(['rev-parse', '--is-inside-work-tree'], repository);
      
      if (!isGitRepo.success) {
        // Initialize git repository
        const initResult = await executeGitCommand(['init'], repository);
        if (!initResult.success) {
          throw new Error(`Git init failed: ${initResult.error}`);
        }
        steps.push('✅ Initialized git repository');
        allOutput += `Git init: ${initResult.output}\n`;
      } else {
        steps.push('ℹ️  Git repository already initialized');
      }

      // Step 2: Set remote URL if provided
      if (url) {
        const remoteCheck = await executeGitCommand(['remote', 'get-url', remote], repository);
        
        if (remoteCheck.success) {
          // Update existing remote
          const setUrl = await executeGitCommand(['remote', 'set-url', remote, url], repository);
          if (!setUrl.success) {
            throw new Error(`Failed to update remote: ${setUrl.error}`);
          }
          steps.push(`✅ Updated remote '${remote}' URL to ${url}`);
        } else {
          // Add new remote
          const addRemote = await executeGitCommand(['remote', 'add', remote, url], repository);
          if (!addRemote.success) {
            throw new Error(`Failed to add remote: ${addRemote.error}`);
          }
          steps.push(`✅ Added remote '${remote}' with URL ${url}`);
        }
      }

      // Step 3: Create/switch to branch
      const branchResult = await executeGitCommand(['checkout', '-B', branch], repository);
      if (!branchResult.success) {
        throw new Error(`Failed to create/switch branch: ${branchResult.error}`);
      }
      steps.push(`✅ Created/switched to branch '${branch}'`);
      allOutput += `Branch: ${branchResult.output}\n`;

      // Step 4: Add files
      const addResult = await executeGitCommand(['add', '.'], repository);
      if (!addResult.success) {
        throw new Error(`Git add failed: ${addResult.error}`);
      }
      steps.push('✅ Added files to staging area');

      // Step 5: Check for changes and commit
      const statusResult = await executeGitCommand(['status', '--porcelain'], repository);
      
      if (statusResult.success && statusResult.output.trim()) {
        // There are changes to commit
        const commitResult = await executeGitCommand(['commit', '-m', message], repository);
        if (!commitResult.success) {
          throw new Error(`Git commit failed: ${commitResult.error}`);
        }
        steps.push(`✅ Committed changes: "${message}"`);
        allOutput += `Commit: ${commitResult.output}\n`;
      } else {
        steps.push('ℹ️  No changes to commit - working tree clean');
      }

      // Step 6: Push to remote
      if (url) {
        const pushResult = await executeGitCommand(['push', '-u', remote, branch], repository);
        if (!pushResult.success) {
          throw new Error(`Git push failed: ${pushResult.error}`);
        }
        steps.push(`✅ Pushed to ${remote}/${branch}`);
        allOutput += `Push: ${pushResult.output}\n`;
      }

      // Format success response
      let response = `✅ Success - Git Workflow Complete\n`;
      response += `📁 Repository: ${repository}\n`;
      response += `🌿 Branch: ${branch}\n`;
      response += `🔗 Remote: ${remote}\n`;
      if (url) response += `📡 URL: ${url}\n`;
      response += `💬 Message: ${message}\n\n`;
      response += '📋 Steps Completed:\n';
      steps.forEach(step => {
        response += `   ${step}\n`;
      });
      
      if (allOutput.trim()) {
        response += '\n📤 Git Output:\n```\n';
        response += allOutput.trim();
        response += '\n```\n';
      }

      return {
        content: [{ type: "text", text: response }],
        isError: false
      };

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      log('ERROR', `Git workflow failed: ${errorMsg}`);
      
      let response = `❌ Failed - Git Workflow Error\n`;
      response += `📁 Repository: ${repository}\n`;
      response += `🌿 Target Branch: ${branch}\n`;
      response += `🚨 Error: ${errorMsg}\n\n`;
      response += '📋 Steps Completed:\n';
      steps.forEach(step => {
        response += `   ${step}\n`;
      });

      return {
        content: [{ type: "text", text: response }],
        isError: true
      };
    }
  }

  // Handle other git operations
  return {
    content: [{ type: "text", text: `Git operation '${operation}' not supported in isolated server` }],
    isError: true
  };
}

/**
 * Isolated MCP CLI Server
 */
class IsolatedMcpCliServer {
  private server: Server;

  constructor() {
    log('INFO', 'Creating isolated MCP server');
    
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

    // Initialize
    this.server.setRequestHandler(InitializeRequestSchema, async (request) => {
      log('INFO', 'Initialize request received');
      log('DEBUG', `Initialize request details: ${JSON.stringify(request)}`);
      
      const response = {
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: {
          name: "mcp-cli-server",
          version: "1.0.0",
        },
        protocolVersion: "2024-11-05"
      };
      
      log('INFO', 'Sending initialize response');
      log('DEBUG', `Initialize response: ${JSON.stringify(response)}`);
      
      return response;
    });

    // List tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      log('DEBUG', 'List tools request');
      
      const tools = [
        {
          name: "git_operations",
          description: "Git version control operations with workflow support",
          inputSchema: {
            type: "object",
            properties: {
              operation: {
                type: "string",
                enum: ["workflow_init_and_push", "status", "add", "commit", "push"],
                description: "Git operation to perform"
              },
              repository: {
                type: "string",
                description: "Repository path"
              },
              message: {
                type: "string", 
                description: "Commit message"
              },
              branch: {
                type: "string",
                description: "Branch name"
              },
              remote: {
                type: "string",
                description: "Remote name"
              },
              url: {
                type: "string",
                description: "Repository URL"
              }
            },
            required: ["operation"]
          }
        }
      ];
      
      log('INFO', `Listed ${tools.length} tools`);
      return { tools };
    });

    // Call tool
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      
      log('INFO', `Executing tool: ${name}`);

      try {
        if (name === 'git_operations') {
          // Add timeout wrapper for git operations
          const result = await Promise.race([
            executeGitWorkflow(args),
            new Promise((_, reject) => 
              setTimeout(() => reject(new Error('Git operation timeout after 60 seconds')), 60000)
            )
          ]);
          
          log('INFO', `Git tool completed: ${!result.isError ? 'success' : 'failed'}`);
          return result;
        }

        return {
          content: [{ type: "text", text: `Tool '${name}' not found` }],
          isError: true
        };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        log('ERROR', `Tool execution failed: ${errorMsg}`);
        
        return {
          content: [{ type: "text", text: `Tool execution failed: ${errorMsg}` }],
          isError: true
        };
      }
    });

    // Initialized
    this.server.setNotificationHandler(InitializedNotificationSchema, async () => {
      log('INFO', 'MCP server initialized and ready');
      log('INFO', 'Git workflow tool available with operation: workflow_init_and_push');
    });
  }

  public async start(): Promise<void> {
    try {
      log('INFO', 'Starting isolated MCP server');
      
      const transport = new StdioServerTransport();
      await this.server.connect(transport);
      
      log('INFO', 'MCP server connected and ready');
      log('INFO', 'Server will now listen for MCP requests...');
      
      // The server stays alive naturally after connecting to transport

    } catch (error) {
      log('ERROR', `Failed to start: ${error}`);
      process.exit(1);
    }
  }
}

// Main execution
async function main() {
  const server = new IsolatedMcpCliServer();
  await server.start();
}

// Execute main function - tsx handles the module execution
main().catch((error) => {
  log('ERROR', `Startup failed: ${error}`);
  process.exit(1);
});
