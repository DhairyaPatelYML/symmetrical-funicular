#!/usr/bin/env node

/**
 * SIMPLIFIED MCP CLI SERVER - PLAIN JAVASCRIPT
 * 
 * Avoids TypeScript compilation issues and uses direct JSON-RPC handling
 * for reliable MCP protocol communication.
 */

import { spawn } from 'child_process';

// Simple JSON-RPC response writer
function writeResponse(response) {
  const jsonResponse = JSON.stringify(response);
  process.stdout.write(jsonResponse + '\n');
  process.stdout.write('\n');  // Extra newline for protocol separation
}

// Simple stderr logging
function log(level, message) {
  const timestamp = new Date().toISOString();
  process.stderr.write(`[${timestamp}] [${level}] ${message}\n`);
}

// Git command execution
async function executeGitCommand(args, cwd = '.') {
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


// Git workflow implementation
async function executeGitWorkflow(args) {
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
    const steps = [];
    let allOutput = '';

    try {
      // Initialize git repository if needed
      const isGitRepo = await executeGitCommand(['rev-parse', '--is-inside-work-tree'], repository);
      
      if (!isGitRepo.success) {
        const initResult = await executeGitCommand(['init'], repository);
        if (!initResult.success) {
          throw new Error(`Git init failed: ${initResult.error}`);
        }
        steps.push('✅ Initialized git repository');
        allOutput += `Git init: ${initResult.output}\n`;
      } else {
        steps.push('ℹ️  Git repository already initialized');
      }

      // Set remote URL if provided
      if (url) {
        const remoteCheck = await executeGitCommand(['remote', 'get-url', remote], repository);
        
        if (remoteCheck.success) {
          const setUrl = await executeGitCommand(['remote', 'set-url', remote, url], repository);
          if (!setUrl.success) {
            throw new Error(`Failed to update remote: ${setUrl.error}`);
          }
          steps.push(`✅ Updated remote '${remote}' URL to ${url}`);
        } else {
          const addRemote = await executeGitCommand(['remote', 'add', remote, url], repository);
          if (!addRemote.success) {
            throw new Error(`Failed to add remote: ${addRemote.error}`);
          }
          steps.push(`✅ Added remote '${remote}' with URL ${url}`);
        }
      }

      // Create/switch to branch
      const branchResult = await executeGitCommand(['checkout', '-B', branch], repository);
      if (!branchResult.success) {
        throw new Error(`Failed to create/switch branch: ${branchResult.error}`);
      }
      steps.push(`✅ Created/switched to branch '${branch}'`);
      allOutput += `Branch: ${branchResult.output}\n`;

      // Add files
      const addResult = await executeGitCommand(['add', '.'], repository);
      if (!addResult.success) {
        throw new Error(`Git add failed: ${addResult.error}`);
      }
      steps.push('✅ Added files to staging area');

      // Check for changes and commit
      const statusResult = await executeGitCommand(['status', '--porcelain'], repository);
      
      if (statusResult.success && statusResult.output.trim()) {
        const commitResult = await executeGitCommand(['commit', '-m', message], repository);
        if (!commitResult.success) {
          throw new Error(`Git commit failed: ${commitResult.error}`);
        }
        steps.push(`✅ Committed changes: "${message}"`);
        allOutput += `Commit: ${commitResult.output}\n`;
      } else {
        steps.push('ℹ️  No changes to commit - working tree clean');
      }

      // Push to remote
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
      const errorMsg = error.message || String(error);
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
    content: [{ type: "text", text: `Git operation '${operation}' not supported in simple server` }],
    isError: true
  };
}

// Simple JSON-RPC request handler
async function handleRequest(request) {
  log('DEBUG', `Received request: ${request.method}`);

  switch (request.method) {
    case 'initialize':
      log('INFO', 'Initialize request received');
      return {
        jsonrpc: '2.0',
        id: request.id,
        result: {
          capabilities: {
            tools: { listChanged: false }
          },
          serverInfo: {
            name: "mcp-cli-server",
            version: "1.0.0"
          },
          protocolVersion: "2024-11-05"
        }
      };

    case 'initialized':
      log('INFO', 'Initialized notification received');
      return null; // No response needed for notifications

    case 'tools/list':
      log('DEBUG', 'List tools request');
      return {
        jsonrpc: '2.0',
        id: request.id,
        result: {
          tools: [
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
            },
          ]
        }
      };

    case 'tools/call':
      log('INFO', `Executing tool: ${request.params.name}`);
      
      if (request.params.name === 'git_operations') {
        try {
          const result = await executeGitWorkflow(request.params.arguments);
          log('INFO', `Git tool completed: ${!result.isError ? 'success' : 'failed'}`);
          
          return {
            jsonrpc: '2.0',
            id: request.id,
            result: result
          };
        } catch (error) {
          const errorMsg = error.message || String(error);
          log('ERROR', `Tool execution failed: ${errorMsg}`);
          
          return {
            jsonrpc: '2.0',
            id: request.id,
            result: {
              content: [{ type: "text", text: `Tool execution failed: ${errorMsg}` }],
              isError: true
            }
          };
        }
      }

      return {
        jsonrpc: '2.0',
        id: request.id,
        result: {
          content: [{ type: "text", text: `Tool '${request.params.name}' not found` }],
          isError: true
        }
      };

    default:
      log('WARN', `Unhandled method: ${request.method}`);
      return {
        jsonrpc: '2.0',
        id: request.id,
        error: {
          code: -32601,
          message: `Method not found: ${request.method}`
        }
      };
  }
}

// Main server logic
async function main() {
  log('INFO', 'Starting simple MCP CLI server');
  log('INFO', 'Listening for JSON-RPC requests on stdin...');

  let buffer = '';

  process.stdin.on('data', async (chunk) => {
    buffer += chunk.toString();
    
    // Process complete JSON lines
    const lines = buffer.split('\n');
    buffer = lines.pop(); // Keep incomplete line in buffer

    for (const line of lines) {
      if (line.trim()) {
        try {
          const request = JSON.parse(line.trim());
          const response = await handleRequest(request);
          
          if (response) {
            writeResponse(response);
          }
        } catch (error) {
          log('ERROR', `Failed to process request: ${error.message}`);
          log('DEBUG', `Invalid JSON: ${line}`);
        }
      }
    }
  });

  process.stdin.on('end', () => {
    log('INFO', 'Input stream ended, shutting down');
    process.exit(0);
  });

  // Handle termination signals
  process.on('SIGTERM', () => {
    log('INFO', 'Received SIGTERM, shutting down');
    process.exit(0);
  });

  process.on('SIGINT', () => {
    log('INFO', 'Received SIGINT, shutting down');
    process.exit(0);
  });
}

// Start the server
main().catch((error) => {
  log('ERROR', `Server startup failed: ${error.message}`);
  process.exit(1);
});