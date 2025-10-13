/**
 * Enhanced Git Operations Tool with Intelligent Error Handling
 *
 * This tool provides intelligent Git operations that can:
 * - Auto-detect and resolve missing remote configurations
 * - Handle common Git errors gracefully
 * - Provide interactive setup for Git repositories
 * - Suggest fixes for authentication and access issues
 */
import { McpToolResult } from '../types/index.js';
export declare class EnhancedGitTool {
    readonly name = "enhanced_git_operations";
    readonly description = "Intelligent Git operations with auto-recovery and smart configuration";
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
            autoFix: {
                type: string;
                description: string;
            };
            interactive: {
                type: string;
                description: string;
            };
            options: {
                type: string;
                description: string;
            };
        };
        required: string[];
    };
    execute(args: any): Promise<McpToolResult>;
    /**
     * Smart Push - Handles missing remotes and common push issues
     */
    private smartPush;
    /**
     * Setup Remote - Interactive remote configuration
     */
    private setupRemote;
    /**
     * Analyze Repository - Comprehensive repository analysis
     */
    private analyzeRepository;
    /**
     * Auto-fix Repository - Automatically resolve common Git issues
     */
    private autoFixRepository;
    private executeWithRecovery;
    private checkRepositoryStatus;
    private checkRemoteInfo;
    private promptForRemoteSetup;
    private analyzeGitError;
    private attemptErrorRecovery;
    private identifyRepositoryIssues;
    private createResult;
}
export declare const enhancedGitTool: EnhancedGitTool;
