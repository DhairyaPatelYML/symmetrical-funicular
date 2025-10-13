/**
 * CLI Command Execution Tool
 *
 * Provides secure command-line execution with proper validation,
 * timeout handling, and comprehensive result reporting.
 */
import { CliExecuteArgs, McpToolResult } from '../types/index.js';
export declare class CliTool {
    readonly name = "cli_execute";
    readonly description = "Execute command-line tools and programs safely";
    readonly inputSchema: {
        type: "object";
        properties: {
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
            cwd: {
                type: string;
                description: string;
            };
            timeout: {
                type: string;
                description: string;
                default: number;
            };
            env: {
                type: string;
                description: string;
                additionalProperties: {
                    type: string;
                };
            };
        };
        required: string[];
    };
    execute(args: CliExecuteArgs): Promise<McpToolResult>;
    private formatCommandResult;
}
export declare const cliTool: CliTool;
