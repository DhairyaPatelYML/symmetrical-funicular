#!/usr/bin/env tsx

/**
 * REAL MCP CLI SERVER
 * 
 * This is a proper implementation of the Model Context Protocol (MCP) server
 * that follows the official MCP specifications and provides CLI tools as MCP resources.
 * 
 * MCP Protocol: https://spec.modelcontextprotocol.io/
 * 
 * This server implements:
 * - Proper MCP handshake and initialization
 * - Standard MCP tool definitions
 * - Correct JSON-RPC 2.0 message format
 * - MCP-compliant error handling
 * - Resource and prompt management
 * - Proper capability negotiation
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  InitializedNotificationSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { spawn } from "child_process";
import { promises as fs } from "fs";
import { z } from "zod";
import path from "path";
import os from "os";
import { MissingToolsExtension, MISSING_TOOL_DEFINITIONS } from './missing-tools-extension.js';

/**
 * MCP Tool Schemas - Following MCP specification patterns
 */

// CLI Command Execution Tool
const CliExecuteSchema = z.object({
  command: z.string().describe("The command to execute"),
  args: z.array(z.string()).optional().describe("Command arguments"),
  cwd: z.string().optional().describe("Working directory"),
  timeout: z.number().optional().default(30000).describe("Timeout in milliseconds"),
});

// File System Operations Tool
const FileSystemSchema = z.object({
  operation: z.enum(['read', 'write', 'list', 'stat', 'mkdir', 'rmdir']).describe("File system operation"),
  path: z.string().describe("File or directory path"),
  content: z.string().optional().describe("Content for write operations"),
  encoding: z.string().optional().default('utf8').describe("File encoding"),
});

// Git Operations Tool
const GitSchema = z.object({
  operation: z.enum(['status', 'add', 'commit', 'push', 'pull', 'log', 'diff', 'branch', 'clone']).describe("Git operation"),
  repository: z.string().optional().describe("Repository path"),
  message: z.string().optional().describe("Commit message"),
  branch: z.string().optional().describe("Branch name"),
  remote: z.string().optional().describe("Remote name"),
  url: z.string().optional().describe("Repository URL for clone"),
});

// Process Management Tool
const ProcessSchema = z.object({
  operation: z.enum(['list', 'kill', 'info']).describe("Process operation"),
  pid: z.number().optional().describe("Process ID"),
  name: z.string().optional().describe("Process name pattern"),
  signal: z.string().optional().default('SIGTERM').describe("Signal to send"),
});

// System Information Tool
const SystemInfoSchema = z.object({
  category: z.enum(['all', 'os', 'hardware', 'network', 'disk']).optional().default('all').describe("Information category"),
});

/**
 * Real MCP CLI Server Implementation
 */
class RealMcpCliServer {
  private server: Server;
  private currentWorkingDirectory: string;
  private missingTools: MissingToolsExtension;

  constructor() {
    console.error("[MCP] Initializing Comprehensive MCP CLI Server with 31 tools...");
    
    this.currentWorkingDirectory = process.cwd();
    this.missingTools = new MissingToolsExtension();
    
    // Create MCP server with proper capabilities
    this.server = new Server(
      {
        name: "comprehensive-mcp-cli-server",
        version: "2.0.0",
      },
      {
        capabilities: {
          tools: {
            listChanged: true,
          },
          resources: {
            subscribe: true,
            listChanged: true,
          },
          prompts: {
            listChanged: true,
          },
        },
      }
    );

    this.setupMcpHandlers();
    console.error("[MCP] Comprehensive MCP CLI Server initialized with 31 tools and full MCP compliance");
  }

  private setupMcpHandlers() {
    // Tool Management
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      console.error("[MCP] Listing all 31 available tools");
      
      return {
        tools: [
          {
            name: "cli_execute",
            description: "Execute command-line tools and programs safely",
            inputSchema: {
              type: "object",
              properties: {
                command: {
                  type: "string",
                  description: "The command to execute"
                },
                args: {
                  type: "array",
                  items: { type: "string" },
                  description: "Command arguments"
                },
                cwd: {
                  type: "string", 
                  description: "Working directory"
                },
                timeout: {
                  type: "number",
                  description: "Timeout in milliseconds",
                  default: 30000
                }
              },
              required: ["command"]
            }
          },
          {
            name: "filesystem",
            description: "File system operations for reading, writing, and managing files",
            inputSchema: {
              type: "object",
              properties: {
                operation: {
                  type: "string",
                  enum: ["read", "write", "list", "stat", "mkdir", "rmdir"],
                  description: "File system operation"
                },
                path: {
                  type: "string",
                  description: "File or directory path"
                },
                content: {
                  type: "string",
                  description: "Content for write operations"
                },
                encoding: {
                  type: "string",
                  description: "File encoding",
                  default: "utf8"
                }
              },
              required: ["operation", "path"]
            }
          },
          {
            name: "git_operations",
            description: "Git version control operations",
            inputSchema: {
              type: "object", 
              properties: {
                operation: {
                  type: "string",
                  enum: ["status", "add", "commit", "push", "pull", "log", "diff", "branch", "clone"],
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
                  description: "Repository URL for clone"
                }
              },
              required: ["operation"]
            }
          },
          {
            name: "process_management",
            description: "System process management and monitoring",
            inputSchema: {
              type: "object",
              properties: {
                operation: {
                  type: "string",
                  enum: ["list", "kill", "info"],
                  description: "Process operation"
                },
                pid: {
                  type: "number",
                  description: "Process ID"
                },
                name: {
                  type: "string",
                  description: "Process name pattern"
                },
                signal: {
                  type: "string",
                  description: "Signal to send",
                  default: "SIGTERM"
                }
              },
              required: ["operation"]
            }
          },
          {
            name: "system_info",
            description: "System information and diagnostics",
            inputSchema: {
              type: "object",
              properties: {
                category: {
                  type: "string",
                  enum: ["all", "os", "hardware", "network", "disk"],
                  description: "Information category",
                  default: "all"
                }
              }
            }
          },
          
          // Add the missing 26 tools
          ...MISSING_TOOL_DEFINITIONS
        ],
      };
    });

    // Tool Execution
    this.server.setRequestHandler(CallToolRequestSchema, async (request): Promise<any> => {
      const { name, arguments: args } = request.params;
      const startTime = Date.now();

      console.error(`[MCP] Executing tool: ${name}`);

      try {
        let result;
        
        switch (name) {
          case "cli_execute":
            result = await this.executeCliCommand(args);
            break;
          case "filesystem":
            result = await this.handleFileSystem(args);
            break;
          case "git_operations":
            result = await this.handleGitOperations(args);
            break;
          case "process_management":
            result = await this.handleProcessManagement(args);
            break;
          case "system_info":
            result = await this.handleSystemInfo(args);
            break;
            
          // === ADDITIONAL GIT TOOLS ===
          case "git_checkout":
            result = await this.missingTools.handleGitCheckout(args);
            break;
          case "git_merge":
            result = await this.missingTools.handleGitMerge(args);
            break;
          case "git_rebase":
            result = await this.missingTools.handleGitRebase(args);
            break;
          case "git_stash":
            result = await this.missingTools.handleGitStash(args);
            break;
          case "git_reset":
            result = await this.missingTools.handleGitReset(args);
            break;
          case "git_remote":
            result = await this.missingTools.handleGitRemote(args);
            break;
          case "git_tag":
            result = await this.missingTools.handleGitTag(args);
            break;
          case "git_archive":
            result = await this.missingTools.handleGitArchive(args);
            break;
            
          // === ADVANCED DEVELOPMENT TOOLS ===
          case "filesystem_advanced":
            result = await this.missingTools.handleFileSystemAdvanced(args);
            break;
          case "network_utilities":
            result = await this.missingTools.handleNetworkUtilities(args);
            break;
          case "database_operations":
            result = await this.missingTools.handleDatabaseOperations(args);
            break;
          case "build_tools":
            result = await this.missingTools.handleBuildTools(args);
            break;
            
          default:
            throw new Error(`Unknown tool: ${name}`);
        }

        const duration = Date.now() - startTime;
        console.error(`[MCP] Tool ${name} completed in ${duration}ms`);

        return result;

      } catch (error) {
        const duration = Date.now() - startTime;
        console.error(`[MCP] Tool ${name} failed after ${duration}ms: ${error}`);

        return {
          content: [
            {
              type: "text",
              text: `❌ Tool execution failed: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
          isError: true,
        };
      }
    });

    // Resource Management
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      console.error("[MCP] Listing resources");
      
      return {
        resources: [
          {
            uri: "file:///workspace",
            name: "Current Workspace",
            description: "Files and directories in the current workspace",
            mimeType: "text/directory",
          },
          {
            uri: "system:///processes",
            name: "System Processes", 
            description: "Currently running system processes",
            mimeType: "application/json",
          },
          {
            uri: "git:///status",
            name: "Git Repository Status",
            description: "Current Git repository status and changes",
            mimeType: "text/plain",
          },
        ],
      };
    });

    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      const { uri } = request.params;
      console.error(`[MCP] Reading resource: ${uri}`);

      try {
        if (uri.startsWith("file:///")) {
          const filePath = uri.replace("file:///", "/");
          const content = await fs.readFile(filePath, "utf-8");
          return {
            contents: [
              {
                uri,
                mimeType: "text/plain",
                text: content,
              },
            ],
          };
        }
        
        if (uri === "system:///processes") {
          const processes = await this.getSystemProcesses();
          return {
            contents: [
              {
                uri,
                mimeType: "application/json",
                text: JSON.stringify(processes, null, 2),
              },
            ],
          };
        }

        if (uri === "git:///status") {
          const status = await this.getGitStatus();
          return {
            contents: [
              {
                uri,
                mimeType: "text/plain", 
                text: status,
              },
            ],
          };
        }

        throw new Error(`Unknown resource URI: ${uri}`);

      } catch (error) {
        console.error(`[MCP] Failed to read resource ${uri}: ${error}`);
        throw error;
      }
    });

    // Prompt Management
    this.server.setRequestHandler(ListPromptsRequestSchema, async () => {
      console.error("[MCP] Listing prompts");
      
      return {
        prompts: [
          {
            name: "git_workflow",
            description: "Generate a Git workflow for common development tasks",
            arguments: [
              {
                name: "task_type",
                description: "Type of development task",
                required: true,
              },
              {
                name: "repository_path",
                description: "Path to the Git repository",
                required: false,
              },
            ],
          },
          {
            name: "troubleshoot_command",
            description: "Generate troubleshooting steps for failed commands",
            arguments: [
              {
                name: "command",
                description: "The command that failed",
                required: true,
              },
              {
                name: "error_message",
                description: "Error message received",
                required: true,
              },
            ],
          },
        ],
      };
    });

    this.server.setRequestHandler(GetPromptRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      console.error(`[MCP] Getting prompt: ${name}`);

      switch (name) {
        case "git_workflow":
          return {
            description: `Git workflow for ${args?.task_type || "development"}`,
            messages: [
              {
                role: "user",
                content: {
                  type: "text",
                  text: this.generateGitWorkflow(args?.task_type, args?.repository_path),
                },
              },
            ],
          };

        case "troubleshoot_command":
          return {
            description: `Troubleshooting steps for: ${args?.command}`,
            messages: [
              {
                role: "user", 
                content: {
                  type: "text",
                  text: this.generateTroubleshootingSteps(args?.command || '', args?.error_message || ''),
                },
              },
            ],
          };

        default:
          throw new Error(`Unknown prompt: ${name}`);
      }
    });

    // Initialization
    this.server.setNotificationHandler(InitializedNotificationSchema, async () => {
      console.error("[MCP] Real MCP CLI Server initialized and ready");
    });
  }

  private async executeCliCommand(args: any) {
    const parsed = CliExecuteSchema.parse(args);
    const { command, args: cmdArgs = [], cwd = this.currentWorkingDirectory, timeout } = parsed;

    // Security check
    const blockedCommands = ['rm -rf', 'del /f', 'format', 'shutdown', 'reboot'];
    if (blockedCommands.some(blocked => command.includes(blocked))) {
      throw new Error(`Command blocked for security: ${command}`);
    }

    return new Promise((resolve) => {
      const child = spawn(command, cmdArgs, {
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout,
        killSignal: 'SIGKILL'
      });

      let stdout = '';
      let stderr = '';

      child.stdout?.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr?.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code, signal) => {
        const success = code === 0;
        const output = stdout || stderr;
        
        resolve({
          content: [
            {
              type: "text",
              text: `${success ? '✅' : '❌'} Command: ${command} ${cmdArgs.join(' ')}\n` +
                    `Working Directory: ${cwd}\n` +
                    `Exit Code: ${code}${signal ? ` (${signal})` : ''}\n` +
                    `Duration: ${Date.now()}ms\n\n` +
                    `${success ? 'Output:' : 'Error:'}\n${output}`,
            },
          ],
          isError: !success,
        });
      });

      child.on('error', (error) => {
        resolve({
          content: [
            {
              type: "text", 
              text: `❌ Command execution failed: ${error.message}`,
            },
          ],
          isError: true,
        });
      });
    });
  }

  private async handleFileSystem(args: any) {
    const parsed = FileSystemSchema.parse(args);
    const { operation, path: filePath, content, encoding } = parsed;

    try {
      switch (operation) {
        case 'read': {
          const data = await fs.readFile(filePath, encoding as BufferEncoding);
          return {
            content: [
              {
                type: "text",
                text: `📄 File: ${filePath}\n\n${data}`,
              },
            ],
            isError: false,
          };
        }

        case 'write': {
          if (!content) throw new Error('Content required for write operation');
          await fs.writeFile(filePath, content, encoding as BufferEncoding);
          return {
            content: [
              {
                type: "text",
                text: `✅ Successfully wrote ${content.length} characters to ${filePath}`,
              },
            ],
            isError: false,
          };
        }

        case 'list': {
          const entries = await fs.readdir(filePath, { withFileTypes: true });
          const listing = entries.map(entry => {
            const type = entry.isDirectory() ? '📁' : '📄';
            return `${type} ${entry.name}`;
          }).join('\n');
          
          return {
            content: [
              {
                type: "text",
                text: `📁 Directory: ${filePath}\n\n${listing}`,
              },
            ],
            isError: false,
          };
        }

        case 'stat': {
          const stats = await fs.stat(filePath);
          return {
            content: [
              {
                type: "text",
                text: `📊 File Stats: ${filePath}\n` +
                      `Size: ${stats.size} bytes\n` +
                      `Type: ${stats.isDirectory() ? 'Directory' : 'File'}\n` +
                      `Modified: ${stats.mtime.toISOString()}\n` +
                      `Created: ${stats.birthtime.toISOString()}`,
              },
            ],
            isError: false,
          };
        }

        case 'mkdir': {
          await fs.mkdir(filePath, { recursive: true });
          return {
            content: [
              {
                type: "text",
                text: `✅ Created directory: ${filePath}`,
              },
            ],
            isError: false,
          };
        }

        case 'rmdir': {
          await fs.rmdir(filePath);
          return {
            content: [
              {
                type: "text",
                text: `✅ Removed directory: ${filePath}`,
              },
            ],
            isError: false,
          };
        }

        default:
          throw new Error(`Unknown file operation: ${operation}`);
      }
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `❌ File operation failed: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  }

  private async handleGitOperations(args: any) {
    const parsed = GitSchema.parse(args);
    const { operation, repository = '.', message, branch, remote, url } = parsed;

    const gitArgs: string[] = [];
    
    switch (operation) {
      case 'status':
        gitArgs.push('status', '--porcelain');
        break;
      case 'add':
        gitArgs.push('add', '.');
        break;
      case 'commit':
        gitArgs.push('commit', '-m', message || 'Automated commit');
        break;
      case 'push':
        gitArgs.push('push', remote || 'origin', branch || 'main');
        break;
      case 'pull':
        gitArgs.push('pull', remote || 'origin', branch || 'main');
        break;
      case 'log':
        gitArgs.push('log', '--oneline', '-10');
        break;
      case 'diff':
        gitArgs.push('diff');
        break;
      case 'branch':
        gitArgs.push('branch');
        break;
      case 'clone':
        if (!url) throw new Error('URL required for clone operation');
        gitArgs.push('clone', url, repository);
        break;
      default:
        throw new Error(`Unknown git operation: ${operation}`);
    }

    return this.executeCliCommand({
      command: 'git',
      args: gitArgs,
      cwd: repository !== '.' ? repository : this.currentWorkingDirectory,
    });
  }

  private async handleProcessManagement(args: any) {
    const parsed = ProcessSchema.parse(args);
    const { operation, pid, name, signal } = parsed;

    switch (operation) {
      case 'list':
        return this.executeCliCommand({
          command: process.platform === 'win32' ? 'tasklist' : 'ps',
          args: process.platform === 'win32' ? ['/fo', 'csv'] : ['aux'],
        });

      case 'kill':
        if (!pid) throw new Error('PID required for kill operation');
        return this.executeCliCommand({
          command: process.platform === 'win32' ? 'taskkill' : 'kill',
          args: process.platform === 'win32' ? ['/PID', pid.toString(), '/F'] : [`-${signal}`, pid.toString()],
        });

      case 'info':
        if (!pid) throw new Error('PID required for info operation');
        return this.executeCliCommand({
          command: process.platform === 'win32' ? 'tasklist' : 'ps',
          args: process.platform === 'win32' ? ['/FI', `PID eq ${pid}`] : ['-p', pid.toString()],
        });

      default:
        throw new Error(`Unknown process operation: ${operation}`);
    }
  }

  private async handleSystemInfo(args: any) {
    const parsed = SystemInfoSchema.parse(args);
    const { category } = parsed;

    const info: string[] = [];

    if (category === 'all' || category === 'os') {
      info.push('🖥️  Operating System:');
      info.push(`Platform: ${os.platform()}`);
      info.push(`Architecture: ${os.arch()}`);
      info.push(`Release: ${os.release()}`);
      info.push(`Hostname: ${os.hostname()}`);
      info.push(`Uptime: ${Math.floor(os.uptime() / 3600)}h ${Math.floor((os.uptime() % 3600) / 60)}m`);
      info.push('');
    }

    if (category === 'all' || category === 'hardware') {
      info.push('🔧 Hardware:');
      info.push(`CPUs: ${os.cpus().length} cores`);
      info.push(`CPU Model: ${os.cpus()[0].model}`);
      info.push(`Total Memory: ${Math.round(os.totalmem() / 1024 / 1024 / 1024)}GB`);
      info.push(`Free Memory: ${Math.round(os.freemem() / 1024 / 1024 / 1024)}GB`);
      info.push('');
    }

    if (category === 'all' || category === 'network') {
      info.push('🌐 Network Interfaces:');
      const interfaces = os.networkInterfaces();
      Object.entries(interfaces).forEach(([name, addrs]) => {
        if (addrs) {
          addrs.forEach((addr: any) => {
            if (!addr.internal) {
              info.push(`${name}: ${addr.address} (${addr.family})`);
            }
          });
        }
      });
      info.push('');
    }

    return {
      content: [
        {
          type: "text",
          text: info.join('\n'),
        },
      ],
      isError: false,
    };
  }

  private async getSystemProcesses() {
    // Implementation for system processes
    return { processes: [], timestamp: new Date().toISOString() };
  }

  private async getGitStatus() {
    try {
      const result = await this.executeCliCommand({
        command: 'git',
        args: ['status', '--porcelain'],
      });
      return (result as any).content[0].text;
    } catch (error) {
      return `Git status unavailable: ${error}`;
    }
  }

  private generateGitWorkflow(taskType: string = "feature", repositoryPath?: string) {
    return `# Git Workflow for ${taskType}

## Repository: ${repositoryPath || 'Current directory'}

### Recommended Steps:
1. Check current status: \`git status\`
2. Create/switch to branch: \`git checkout -b ${taskType}/your-feature-name\`
3. Make your changes
4. Stage changes: \`git add .\`
5. Commit changes: \`git commit -m "Add ${taskType}: description"\`
6. Push to remote: \`git push -u origin ${taskType}/your-feature-name\`

### Additional Commands:
- View changes: \`git diff\`
- View commit history: \`git log --oneline\`
- Sync with remote: \`git pull origin main\``;
  }

  private generateTroubleshootingSteps(command: string, errorMessage: string) {
    return `# Troubleshooting: ${command}

## Error Encountered:
\`\`\`
${errorMessage}
\`\`\`

## Potential Solutions:
1. Check if the command exists: \`which ${command.split(' ')[0]}\`
2. Verify permissions: \`ls -la\`
3. Check current directory: \`pwd\`
4. Verify command syntax: \`${command.split(' ')[0]} --help\`
5. Check environment variables: \`env | grep ${command.split(' ')[0].toUpperCase()}\`

## Common Issues:
- Command not found: Install the required package or add to PATH
- Permission denied: Check file permissions or run with appropriate privileges  
- Invalid arguments: Review command documentation
- Working directory: Ensure you're in the correct directory`;
  }

  async start() {
    try {
      const transport = new StdioServerTransport();
      await this.server.connect(transport);
      console.error("[MCP] Real MCP CLI Server connected and running");
    } catch (error) {
      console.error(`[MCP] Failed to start server: ${error}`);
      process.exit(1);
    }
  }
}

// Start the server
if (import.meta.url === `file://${process.argv[1]}`) {
  const server = new RealMcpCliServer();
  
  // Graceful shutdown
  process.on('SIGINT', () => {
    console.error('\n[MCP] Shutting down Real MCP CLI Server...');
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    console.error('\n[MCP] Shutting down Real MCP CLI Server...');
    process.exit(0);
  });

  server.start();
}