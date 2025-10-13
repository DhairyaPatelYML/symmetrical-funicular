/**
 * Core Type Definitions for MCP CLI Server
 *
 * This file contains all the TypeScript interfaces, types, and Zod schemas
 * used throughout the MCP CLI Server for type safety and validation.
 */
import { z } from "zod";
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
// =============================================================================
// SYSTEM INFORMATION SCHEMAS
// =============================================================================
export const SystemInfoSchema = z.object({
    category: z.enum(['all', 'os', 'hardware', 'network', 'disk', 'memory', 'cpu']).optional().default('all').describe("Information category"),
    detailed: z.boolean().optional().default(false).describe("Include detailed information"),
});
// =============================================================================
// ERROR TYPES
// =============================================================================
export class McpError extends Error {
    code;
    details;
    constructor(message, code, details) {
        super(message);
        this.code = code;
        this.details = details;
        this.name = 'McpError';
    }
}
export class ValidationError extends McpError {
    constructor(message, details) {
        super(message, 'VALIDATION_ERROR', details);
        this.name = 'ValidationError';
    }
}
export class ExecutionError extends McpError {
    constructor(message, details) {
        super(message, 'EXECUTION_ERROR', details);
        this.name = 'ExecutionError';
    }
}
export class SecurityError extends McpError {
    constructor(message, details) {
        super(message, 'SECURITY_ERROR', details);
        this.name = 'SecurityError';
    }
}
//# sourceMappingURL=index.js.map