/**
 * Git Operations Tool
 *
 * Provides comprehensive Git version control operations with proper
 * validation, error handling, and helpful status reporting.
 */
import { GitArgs, McpToolResult } from '../types/index.js';
export declare class GitTool {
    readonly name = "git_operations";
    readonly description = "Git version control operations";
    readonly inputSchema: {
        type: "object";
        properties: {
            operation: {
                type: string;
                enum: string[];
                description: string;
            };
            repository: {
                type: string;
                description: string;
            };
            message: {
                type: string;
                description: string;
            };
            branch: {
                type: string;
                description: string;
            };
            remote: {
                type: string;
                description: string;
            };
            url: {
                type: string;
                description: string;
            };
            files: {
                type: string;
                items: {
                    type: string;
                };
                description: string;
            };
            options: {
                type: string;
                description: string;
            };
        };
        required: string[];
    };
    execute(args: GitArgs): Promise<McpToolResult>;
    private buildGitCommand;
    private formatGitResult;
    private formatGitOutput;
    private formatStatusOutput;
    private getGitHelp;
    /**
     * Validate Git operation to prevent hangs and failures
     */
    private validateGitOperation;
}
export declare const gitTool: GitTool;
