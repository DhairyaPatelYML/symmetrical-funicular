#!/usr/bin/env -S npx tsx

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  InitializedNotificationSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { spawn } from "child_process";
import { z } from "zod";
import os from "os";

// Input validation schemas
const ExecuteCommandSchema = z.object({
  command: z.string().min(1, "Command cannot be empty"),
  args: z.array(z.string()).optional().default([]),
  timeout: z.number().min(1000).max(300000).optional().default(30000),
  workingDirectory: z.string().optional(),
});

const SystemInfoSchema = z.object({
  detailed: z.boolean().optional().default(false),
});

const GitOperationsSchema = z.object({
  operation: z.enum(['status', 'log', 'diff', 'branch', 'add', 'commit', 'push', 'pull', 'clone', 'remote']),
  repo_path: z.string().default('.'),
  options: z.record(z.any()).optional().default({}),
});

const PackageManagerSchema = z.object({
  manager: z.enum(['npm', 'yarn', 'pip', 'composer', 'dotnet']),
  operation: z.enum(['install', 'run', 'list', 'update', 'remove']),
  working_dir: z.string().default('.'),
  options: z.record(z.any()).optional().default({}),
});

const RunOperationsSchema = z.object({
  operation: z.enum(['command', 'build', 'test', 'dev_server', 'process_list', 'process_kill']),
  working_dir: z.string().optional(),
  options: z.record(z.any()).optional().default({}),
});

const DockerOperationsSchema = z.object({
  operation: z.enum(['ps', 'images', 'logs', 'exec', 'build', 'run', 'stop', 'compose']),
  options: z.record(z.any()).optional().default({}),
});

const GitLabOperationsSchema = z.object({
  operation: z.enum(['projects', 'issues', 'merge_requests', 'pipelines', 'branches']),
  project_id: z.string().optional(),
  options: z.record(z.any()).optional().default({}),
});

// Security: Blocked dangerous commands
const BLOCKED_COMMANDS = new Set([
  'rm', 'del', 'rmdir', 'format', 'fdisk', 'mkfs',
  'dd', 'shutdown', 'reboot', 'halt', 'poweroff',
  'passwd', 'sudo', 'su', 'chmod', 'chown',
]);

// Security check
function isCommandSafe(command: string): { safe: boolean; reason?: string } {
  const baseCommand = command.toLowerCase().split(' ')[0].split(/[/\\]/).pop() || '';
  
  if (BLOCKED_COMMANDS.has(baseCommand)) {
    return { safe: false, reason: `Command '${baseCommand}' is blocked for security reasons` };
  }
  
  const dangerousPatterns = [/rm\s+.*-rf/i, /del\s+.*\/[sq]/i, /format\s+[a-z]:/i];
  if (dangerousPatterns.some(pattern => pattern.test(command))) {
    return { safe: false, reason: "Command contains dangerous patterns" };
  }
  
  return { safe: true };
}

// Helper function to execute commands
async function executeCommand(
  command: string,
  args: string[],
  workingDir: string,
  timeout: number = 30000
): Promise<any> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const isWindows = process.platform === "win32";
    
    const child = spawn(command, args, {
      stdio: ["pipe", "pipe", "pipe"],
      shell: isWindows,
      cwd: workingDir,
      timeout: timeout,
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timeoutHandle = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeout);

    child.stdout?.on("data", (data) => {
      stdout += data.toString();
    });

    child.stderr?.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("close", (code, signal) => {
      clearTimeout(timeoutHandle);
      const duration = Date.now() - startTime;

      if (timedOut) {
        resolve({
          content: [{
            type: "text",
            text: `Command timed out after ${timeout}ms\nCommand: ${command} ${args.join(" ")}\nPartial output:\n${stdout}${stderr ? `\nPartial errors:\n${stderr}` : ""}`
          }],
          isError: true,
        });
      } else {
        const success = code === 0;
        resolve({
          content: [{
            type: "text",
            text: `Command: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}\nExit code: ${code}${signal ? ` (signal: ${signal})` : ""}\nDuration: ${duration}ms\n\n${success ? "Output:" : "Failed with output:"}\n${stdout}${stderr ? `\nError output:\n${stderr}` : ""}`
          }],
          isError: !success,
        });
      }
    });

    child.on("error", (error) => {
      clearTimeout(timeoutHandle);
      resolve({
        content: [{
          type: "text",
          text: `Failed to execute command: ${error.message}\nCommand: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}`
        }],
        isError: true,
      });
    });
  });
}

// Git operations handler
async function handleGitOperations(operation: string, repoPath: string, options: any) {
  const args: string[] = [];
  
  switch (operation) {
    case 'status':
      args.push('status');
      if (options.short) args.push('--short');
      break;
    case 'log':
      args.push('log');
      if (options.oneline) args.push('--oneline');
      if (options.limit) args.push(`-${options.limit}`);
      break;
    case 'diff':
      args.push('diff');
      if (options.cached) args.push('--cached');
      break;
    case 'branch':
      args.push('branch');
      if (options.all) args.push('--all');
      break;
    case 'add':
      args.push('add');
      if (options.file) args.push(options.file);
      else args.push('.');
      break;
    case 'commit':
      args.push('commit');
      if (options.message) args.push('-m', options.message);
      break;
    case 'push':
      args.push('push');
      if (options.remote) args.push(options.remote);
      if (options.branch) args.push(options.branch);
      break;
    case 'pull':
      args.push('pull');
      if (options.remote) args.push(options.remote);
      if (options.branch) args.push(options.branch);
      break;
    default:
      return {
        content: [{ type: "text", text: `Unsupported git operation: ${operation}` }],
        isError: true,
      };
  }

  return executeCommand('git', args, repoPath);
}

// Package manager operations handler
async function handlePackageManager(manager: string, operation: string, workingDir: string, options: any) {
  let command = manager;
  let args: string[] = [];

  switch (manager) {
    case 'npm':
      switch (operation) {
        case 'install':
          args = ['install'];
          if (options.package) args.push(options.package);
          if (options.dev) args.push('--save-dev');
          break;
        case 'list':
          args = ['list'];
          if (options.depth !== undefined) args.push(`--depth=${options.depth}`);
          break;
        case 'run':
          if (!options.script) {
            return { content: [{ type: "text", text: "Error: script name required" }], isError: true };
          }
          args = ['run', options.script];
          break;
        case 'update':
          args = ['update'];
          if (options.package) args.push(options.package);
          break;
        case 'remove':
          if (!options.package) {
            return { content: [{ type: "text", text: "Error: package name required" }], isError: true };
          }
          args = ['uninstall', options.package];
          break;
      }
      break;
    default:
      return {
        content: [{ type: "text", text: `Unsupported package manager: ${manager}` }],
        isError: true,
      };
  }

  return executeCommand(command, args, workingDir);
}

// Run operations handler
async function handleRunOperations(operation: string, workingDir: string, options: any) {
  switch (operation) {
    case 'build':
      const buildCmd = options.command || 'npm run build';
      const buildArgs = buildCmd.split(' ').slice(1);
      return executeCommand(buildCmd.split(' ')[0], buildArgs, workingDir);
    
    case 'test':
      const testCmd = options.command || 'npm test';
      const testArgs = testCmd.split(' ').slice(1);
      return executeCommand(testCmd.split(' ')[0], testArgs, workingDir);
    
    case 'process_list':
      const isWindows = process.platform === "win32";
      const psCmd = isWindows ? "tasklist" : "ps";
      const psArgs = isWindows ? ["/fo", "csv"] : ["aux"];
      return executeCommand(psCmd, psArgs, workingDir);
    
    default:
      return {
        content: [{ type: "text", text: `Unsupported run operation: ${operation}` }],
        isError: true,
      };
  }
}

// Docker operations handler  
async function handleDockerOperations(operation: string, options: any) {
  let args: string[] = [operation];
  
  switch (operation) {
    case 'ps':
      if (options.all) args.push('-a');
      break;
    case 'images':
      break;
    case 'logs':
      if (!options.container_id) {
        return { content: [{ type: "text", text: "Error: container_id required for logs" }], isError: true };
      }
      args.push(options.container_id);
      break;
    default:
      return {
        content: [{ type: "text", text: `Unsupported docker operation: ${operation}` }],
        isError: true,
      };
  }

  return executeCommand('docker', args, process.cwd());
}

// GitLab operations handler (placeholder)
async function handleGitLabOperations(operation: string, projectId?: string, options?: any) {
  return {
    content: [{
      type: "text", 
      text: `GitLab operation '${operation}' is not implemented yet. Requires GitLab token configuration.`
    }],
    isError: true,
  };
}

// Create and configure the server
const server = new Server(
  {
    name: "mcp-cli-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "execute_command",
        description: "Execute a shell command with security controls and timeout protection",
        inputSchema: {
          type: "object",
          properties: {
            command: {
              type: "string",
              description: "The command to execute",
              minLength: 1
            },
            args: {
              type: "array",
              items: { type: "string" },
              description: "Command arguments",
              default: []
            },
            timeout: {
              type: "number",
              description: "Timeout in milliseconds",
              minimum: 1000,
              maximum: 300000,
              default: 30000
            },
            workingDirectory: {
              type: "string",
              description: "Working directory for execution"
            }
          },
          required: ["command"]
        }
      },
      {
        name: "get_system_info",
        description: "Get system information including platform, architecture, and Node.js version",
        inputSchema: {
          type: "object",
          properties: {
            detailed: {
              type: "boolean",
              description: "Include detailed system information",
              default: false
            }
          }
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
              enum: ['status', 'log', 'diff', 'branch', 'add', 'commit', 'push', 'pull', 'clone', 'remote'],
              description: "Git operation to perform"
            },
            repo_path: {
              type: "string",
              description: "Repository path",
              default: "."
            },
            options: {
              type: "object",
              description: "Operation options",
              default: {}
            }
          },
          required: ["operation"]
        }
      },
      {
        name: "package_manager",
        description: "Package manager operations for npm, yarn, pip, composer, dotnet",
        inputSchema: {
          type: "object",
          properties: {
            manager: {
              type: "string",
              enum: ['npm', 'yarn', 'pip', 'composer', 'dotnet'],
              description: "Package manager to use"
            },
            operation: {
              type: "string",
              enum: ['install', 'run', 'list', 'update', 'remove'],
              description: "Operation to perform"
            },
            working_dir: {
              type: "string",
              description: "Working directory",
              default: "."
            },
            options: {
              type: "object",
              description: "Operation options",
              default: {}
            }
          },
          required: ["manager", "operation"]
        }
      },
      {
        name: "run_operations", 
        description: "Build, test, and process management operations",
        inputSchema: {
          type: "object",
          properties: {
            operation: {
              type: "string",
              enum: ['command', 'build', 'test', 'dev_server', 'process_list', 'process_kill'],
              description: "Run operation to perform"
            },
            working_dir: {
              type: "string",
              description: "Working directory"
            },
            options: {
              type: "object",
              description: "Operation options",
              default: {}
            }
          },
          required: ["operation"]
        }
      },
      {
        name: "docker_operations",
        description: "Docker container and image management",
        inputSchema: {
          type: "object",
          properties: {
            operation: {
              type: "string",
              enum: ['ps', 'images', 'logs', 'exec', 'build', 'run', 'stop', 'compose'],
              description: "Docker operation to perform"
            },
            options: {
              type: "object",
              description: "Operation options",
              default: {}
            }
          },
          required: ["operation"]
        }
      },
      {
        name: "gitlab_operations",
        description: "GitLab API operations",
        inputSchema: {
          type: "object",
          properties: {
            operation: {
              type: "string",
              enum: ['projects', 'issues', 'merge_requests', 'pipelines', 'branches'],
              description: "GitLab operation to perform"
            },
            project_id: {
              type: "string",
              description: "Project ID"
            },
            options: {
              type: "object",
              description: "Operation options",
              default: {}
            }
          },
          required: ["operation"]
        }
      }
    ]
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    switch (request.params.name) {
      case "execute_command": {
        const args = ExecuteCommandSchema.parse(request.params.arguments);
        
        // Security check
        const safety = isCommandSafe(args.command);
        if (!safety.safe) {
          return {
            content: [{ 
              type: "text", 
              text: `Security Error: ${safety.reason}` 
            }],
            isError: true,
          };
        }

        const workingDir = args.workingDirectory || process.cwd();
        return executeCommand(args.command, args.args, workingDir, args.timeout);
      }

      case "get_system_info": {
        const args = SystemInfoSchema.parse(request.params.arguments);
        
        const basicInfo = {
          platform: process.platform,
          arch: process.arch,
          nodeVersion: process.version,
          uptime: process.uptime(),
          cwd: process.cwd()
        };

        let infoText = `Platform: ${basicInfo.platform}\nArchitecture: ${basicInfo.arch}\nNode.js version: ${basicInfo.nodeVersion}\nUptime: ${Math.floor(basicInfo.uptime)}s\nWorking Directory: ${basicInfo.cwd}`;

        if (args.detailed) {
          const detailedInfo = {
            totalMemory: Math.round(os.totalmem() / 1024 / 1024 / 1024 * 100) / 100,
            freeMemory: Math.round(os.freemem() / 1024 / 1024 / 1024 * 100) / 100,
            cpuCount: os.cpus().length,
            hostname: os.hostname(),
            homeDir: os.homedir()
          };
          
          infoText += `\n\nDetailed Information:\nTotal Memory: ${detailedInfo.totalMemory} GB\nFree Memory: ${detailedInfo.freeMemory} GB\nCPU Count: ${detailedInfo.cpuCount}\nHostname: ${detailedInfo.hostname}\nHome Directory: ${detailedInfo.homeDir}`;
        }

        return {
          content: [{ type: "text", text: infoText }],
          isError: false,
        };
      }

      case "git_operations": {
        const args = GitOperationsSchema.parse(request.params.arguments);
        return handleGitOperations(args.operation, args.repo_path, args.options);
      }

      case "package_manager": {
        const args = PackageManagerSchema.parse(request.params.arguments);
        return handlePackageManager(args.manager, args.operation, args.working_dir, args.options);
      }

      case "run_operations": {
        const args = RunOperationsSchema.parse(request.params.arguments);
        const workingDir = args.working_dir || process.cwd();
        return handleRunOperations(args.operation, workingDir, args.options);
      }

      case "docker_operations": {
        const args = DockerOperationsSchema.parse(request.params.arguments);
        return handleDockerOperations(args.operation, args.options);
      }

      case "gitlab_operations": {
        const args = GitLabOperationsSchema.parse(request.params.arguments);
        return handleGitLabOperations(args.operation, args.project_id, args.options);
      }

      default:
        return {
          content: [{ type: "text", text: `Unknown tool: ${request.params.name}` }],
          isError: true,
        };
    }
  } catch (error) {
    return {
      content: [{
        type: "text",
        text: `Error: ${error instanceof Error ? error.message : String(error)}`
      }],
      isError: true,
    };
  }
});

// Handle initialization
server.setNotificationHandler(InitializedNotificationSchema, async () => {
  console.error("MCP CLI Server running on stdio");
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Server error:", error);
  process.exit(1);
});