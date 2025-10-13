/**
 * Core Type Definitions for MCP CLI Server
 * 
 * This file contains all the TypeScript interfaces, types, and Zod schemas
 * used throughout the MCP CLI Server for type safety and validation.
 */

import { z } from "zod";

// =============================================================================
// MCP TOOL RESULT TYPES
// =============================================================================

export interface McpToolResult {
  content: Array<{
    type: "text" | "image" | "resource";
    text?: string;
    data?: string;
    mimeType?: string;
  }>;
  isError: boolean;
  metadata?: {
    executionTime?: number;
    command?: string;
    exitCode?: number;
    circuitBreakerState?: string;
    [key: string]: any;
  };
}

export interface McpResource {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface McpPrompt {
  name: string;
  description: string;
  arguments: Array<{
    name: string;
    description: string;
    required: boolean;
  }>;
}

// =============================================================================
// CLI COMMAND EXECUTION SCHEMAS
// =============================================================================

export const CliExecuteSchema = z.object({
  command: z.string().describe("The command to execute"),
  args: z.array(z.string()).optional().describe("Command arguments"),
  cwd: z.string().optional().describe("Working directory"),
  timeout: z.number().optional().default(30000).describe("Timeout in milliseconds"),
  env: z.record(z.string()).optional().describe("Environment variables"),
});

export type CliExecuteArgs = z.infer<typeof CliExecuteSchema>;

// =============================================================================
// FILE SYSTEM OPERATION SCHEMAS
// =============================================================================

export const FileSystemSchema = z.object({
  operation: z.enum(['read', 'write', 'list', 'stat', 'mkdir', 'rmdir', 'copy', 'move', 'delete']).describe("File system operation"),
  path: z.string().describe("File or directory path"),
  content: z.string().optional().describe("Content for write operations"),
  encoding: z.string().optional().default('utf8').describe("File encoding"),
  recursive: z.boolean().optional().default(false).describe("Recursive operation for directories"),
  destination: z.string().optional().describe("Destination path for copy/move operations"),
});

export type FileSystemArgs = z.infer<typeof FileSystemSchema>;

// =============================================================================
// GIT OPERATIONS SCHEMAS
// =============================================================================

export const GitSchema = z.object({
  operation: z.enum([
    'init', 'status', 'add', 'commit', 'push', 'pull', 'log', 'diff', 'branch', 
    'clone', 'checkout', 'merge', 'reset', 'stash', 'remote', 'tag'
  ]).describe("Git operation"),
  repository: z.string().optional().describe("Repository path"),
  message: z.string().optional().describe("Commit message"),
  branch: z.string().optional().describe("Branch name"),
  remote: z.string().optional().describe("Remote name"),
  url: z.string().optional().describe("Repository URL for clone"),
  files: z.array(z.string()).optional().describe("Specific files to operate on"),
  options: z.record(z.any()).optional().describe("Additional Git options"),
});

export type GitArgs = z.infer<typeof GitSchema>;

// =============================================================================
// PROCESS MANAGEMENT SCHEMAS
// =============================================================================

export const ProcessSchema = z.object({
  operation: z.enum(['list', 'kill', 'info', 'start', 'stop']).describe("Process operation"),
  pid: z.number().optional().describe("Process ID"),
  name: z.string().optional().describe("Process name pattern"),
  signal: z.string().optional().default('SIGTERM').describe("Signal to send"),
  command: z.string().optional().describe("Command to start new process"),
  args: z.array(z.string()).optional().describe("Arguments for new process"),
});

export type ProcessArgs = z.infer<typeof ProcessSchema>;

// =============================================================================
// SYSTEM INFORMATION SCHEMAS
// =============================================================================

export const SystemInfoSchema = z.object({
  category: z.enum(['all', 'os', 'hardware', 'network', 'disk', 'memory', 'cpu']).optional().default('all').describe("Information category"),
  detailed: z.boolean().optional().default(false).describe("Include detailed information"),
});

export type SystemInfoArgs = z.infer<typeof SystemInfoSchema>;

// =============================================================================
// TOOL REGISTRY TYPES
// =============================================================================

export interface McpTool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, any>;
    required: string[];
  };
  handler: (args: any) => Promise<McpToolResult>;
}

export interface ToolRegistry {
  [toolName: string]: McpTool;
}

// =============================================================================
// SERVER CONFIGURATION TYPES
// =============================================================================

export interface ServerConfig {
  name: string;
  version: string;
  capabilities: {
    tools: {
      listChanged: boolean;
    };
    resources: {
      subscribe: boolean;
      listChanged: boolean;
    };
    prompts: {
      listChanged: boolean;
    };
  };
  security: {
    blockedCommands: string[];
    allowedDirectories: string[];
    maxExecutionTime: number;
  };
  logging: {
    level: 'debug' | 'info' | 'warn' | 'error';
    enableFileLogging: boolean;
    logDirectory: string;
  };
}

// =============================================================================
// ERROR TYPES
// =============================================================================

export class McpError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: any
  ) {
    super(message);
    this.name = 'McpError';
  }
}

export class ValidationError extends McpError {
  constructor(message: string, details?: any) {
    super(message, 'VALIDATION_ERROR', details);
    this.name = 'ValidationError';
  }
}

export class ExecutionError extends McpError {
  constructor(message: string, details?: any) {
    super(message, 'EXECUTION_ERROR', details);
    this.name = 'ExecutionError';
  }
}

export class SecurityError extends McpError {
  constructor(message: string, details?: any) {
    super(message, 'SECURITY_ERROR', details);
    this.name = 'SecurityError';
  }
}

// =============================================================================
// UTILITY TYPES
// =============================================================================

export type Platform = 'win32' | 'darwin' | 'linux';

export interface ExecutionResult {
  success: boolean;
  output: string;
  error?: string;
  exitCode: number;
  executionTime: number;
  pid?: number;
}

export interface FileStats {
  path: string;
  size: number;
  isDirectory: boolean;
  isFile: boolean;
  created: string;
  modified: string;
  accessed: string;
  permissions: string;
}

export interface SystemInfo {
  os: {
    platform: string;
    architecture: string;
    release: string;
    hostname: string;
    uptime: number;
  };
  hardware: {
    cpus: number;
    cpuModel: string;
    totalMemory: number;
    freeMemory: number;
  };
  network: Array<{
    interface: string;
    address: string;
    family: string;
    internal: boolean;
  }>;
}

// =============================================================================
// RESOURCE TYPES
// =============================================================================

export interface ResourceContent {
  uri: string;
  mimeType: string;
  text?: string;
  blob?: Uint8Array;
}

export interface ResourceProvider {
  listResources(): Promise<McpResource[]>;
  readResource(uri: string): Promise<ResourceContent>;
  subscribeToChanges?: (callback: (uri: string) => void) => void;
}

// =============================================================================
// PROMPT TYPES
// =============================================================================

export interface PromptMessage {
  role: 'user' | 'assistant' | 'system';
  content: {
    type: 'text';
    text: string;
  };
}

export interface PromptResponse {
  description: string;
  messages: PromptMessage[];
}

export interface PromptProvider {
  listPrompts(): Promise<McpPrompt[]>;
  getPrompt(name: string, args?: Record<string, any>): Promise<PromptResponse>;
}