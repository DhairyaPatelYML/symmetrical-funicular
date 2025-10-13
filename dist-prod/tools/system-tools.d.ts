/**
 * System Tools - Process Management and System Information
 *
 * Provides process management capabilities and system information gathering
 * with cross-platform compatibility and security considerations.
 */
import { ProcessArgs, SystemInfoArgs, McpToolResult } from '../types/index.js';
export declare class ProcessTool {
    readonly name = "process_management";
    readonly description = "System process management and monitoring";
    readonly inputSchema: {
        type: "object";
        properties: {
            operation: {
                type: string;
                enum: string[];
                description: string;
            };
            pid: {
                type: string;
                description: string;
            };
            name: {
                type: string;
                description: string;
            };
            signal: {
                type: string;
                description: string;
                default: string;
            };
            command: {
                type: string;
                description: string;
            };
            args: {
                type: string;
                items: {
                    type: string;
                };
                description: string;
            };
        };
        required: string[];
    };
    execute(args: ProcessArgs): Promise<McpToolResult>;
    private listProcesses;
    private killProcess;
    private getProcessInfo;
    private startProcess;
    private stopProcess;
}
export declare class SystemInfoTool {
    readonly name = "system_info";
    readonly description = "System information and diagnostics";
    readonly inputSchema: {
        type: "object";
        properties: {
            category: {
                type: string;
                enum: string[];
                description: string;
                default: string;
            };
            detailed: {
                type: string;
                description: string;
                default: boolean;
            };
        };
    };
    execute(args: SystemInfoArgs): Promise<McpToolResult>;
    private gatherSystemInfo;
    private formatSystemInfo;
    private formatUptime;
}
export declare const processTool: ProcessTool;
export declare const systemInfoTool: SystemInfoTool;
