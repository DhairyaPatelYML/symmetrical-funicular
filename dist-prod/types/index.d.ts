/**
 * Core Type Definitions for MCP CLI Server
 *
 * This file contains all the TypeScript interfaces, types, and Zod schemas
 * used throughout the MCP CLI Server for type safety and validation.
 */
import { z } from "zod";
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
export declare const CliExecuteSchema: z.ZodObject<{
    command: z.ZodString;
    args: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    cwd: z.ZodOptional<z.ZodString>;
    timeout: z.ZodDefault<z.ZodOptional<z.ZodNumber>>;
    env: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
}, "strip", z.ZodTypeAny, {
    command: string;
    timeout: number;
    args?: string[] | undefined;
    cwd?: string | undefined;
    env?: Record<string, string> | undefined;
}, {
    command: string;
    args?: string[] | undefined;
    cwd?: string | undefined;
    timeout?: number | undefined;
    env?: Record<string, string> | undefined;
}>;
export type CliExecuteArgs = z.infer<typeof CliExecuteSchema>;
export declare const FileSystemSchema: z.ZodObject<{
    operation: z.ZodEnum<["read", "write", "list", "stat", "mkdir", "rmdir", "copy", "move", "delete"]>;
    path: z.ZodString;
    content: z.ZodOptional<z.ZodString>;
    encoding: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    recursive: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
    destination: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    path: string;
    operation: "read" | "write" | "list" | "stat" | "mkdir" | "rmdir" | "copy" | "move" | "delete";
    encoding: string;
    recursive: boolean;
    content?: string | undefined;
    destination?: string | undefined;
}, {
    path: string;
    operation: "read" | "write" | "list" | "stat" | "mkdir" | "rmdir" | "copy" | "move" | "delete";
    content?: string | undefined;
    encoding?: string | undefined;
    recursive?: boolean | undefined;
    destination?: string | undefined;
}>;
export type FileSystemArgs = z.infer<typeof FileSystemSchema>;
export declare const GitSchema: z.ZodObject<{
    operation: z.ZodEnum<["init", "status", "add", "commit", "push", "pull", "log", "diff", "branch", "clone", "checkout", "merge", "reset", "stash", "remote", "tag"]>;
    repository: z.ZodOptional<z.ZodString>;
    message: z.ZodOptional<z.ZodString>;
    branch: z.ZodOptional<z.ZodString>;
    remote: z.ZodOptional<z.ZodString>;
    url: z.ZodOptional<z.ZodString>;
    files: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    options: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodAny>>;
}, "strip", z.ZodTypeAny, {
    operation: "push" | "status" | "init" | "add" | "commit" | "pull" | "log" | "diff" | "branch" | "clone" | "checkout" | "merge" | "reset" | "stash" | "remote" | "tag";
    message?: string | undefined;
    options?: Record<string, any> | undefined;
    branch?: string | undefined;
    remote?: string | undefined;
    repository?: string | undefined;
    url?: string | undefined;
    files?: string[] | undefined;
}, {
    operation: "push" | "status" | "init" | "add" | "commit" | "pull" | "log" | "diff" | "branch" | "clone" | "checkout" | "merge" | "reset" | "stash" | "remote" | "tag";
    message?: string | undefined;
    options?: Record<string, any> | undefined;
    branch?: string | undefined;
    remote?: string | undefined;
    repository?: string | undefined;
    url?: string | undefined;
    files?: string[] | undefined;
}>;
export type GitArgs = z.infer<typeof GitSchema>;
export declare const ProcessSchema: z.ZodObject<{
    operation: z.ZodEnum<["list", "kill", "info", "start", "stop"]>;
    pid: z.ZodOptional<z.ZodNumber>;
    name: z.ZodOptional<z.ZodString>;
    signal: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    command: z.ZodOptional<z.ZodString>;
    args: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    operation: "list" | "kill" | "info" | "start" | "stop";
    signal: string;
    command?: string | undefined;
    args?: string[] | undefined;
    pid?: number | undefined;
    name?: string | undefined;
}, {
    operation: "list" | "kill" | "info" | "start" | "stop";
    command?: string | undefined;
    args?: string[] | undefined;
    pid?: number | undefined;
    name?: string | undefined;
    signal?: string | undefined;
}>;
export type ProcessArgs = z.infer<typeof ProcessSchema>;
export declare const SystemInfoSchema: z.ZodObject<{
    category: z.ZodDefault<z.ZodOptional<z.ZodEnum<["all", "os", "hardware", "network", "disk", "memory", "cpu"]>>>;
    detailed: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
}, "strip", z.ZodTypeAny, {
    category: "all" | "os" | "hardware" | "network" | "disk" | "memory" | "cpu";
    detailed: boolean;
}, {
    category?: "all" | "os" | "hardware" | "network" | "disk" | "memory" | "cpu" | undefined;
    detailed?: boolean | undefined;
}>;
export type SystemInfoArgs = z.infer<typeof SystemInfoSchema>;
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
export declare class McpError extends Error {
    code: string;
    details?: any | undefined;
    constructor(message: string, code: string, details?: any | undefined);
}
export declare class ValidationError extends McpError {
    constructor(message: string, details?: any);
}
export declare class ExecutionError extends McpError {
    constructor(message: string, details?: any);
}
export declare class SecurityError extends McpError {
    constructor(message: string, details?: any);
}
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
