/**
 * Enhanced Git Operations Tool - FIXED VERSION
 *
 * This tool provides intelligent Git operations with PROPER operation sequencing:
 * 1. Always ensures we're in the correct directory
 * 2. Initializes Git repository FIRST if needed
 * 3. Then handles file operations, commits, remotes, etc.
 * 4. Provides comprehensive error handling and auto-recovery
 */
import { McpToolResult } from '../types/index.js';
export declare class EnhancedGitToolFixed {
    readonly name = "enhanced_git_operations";
    readonly description = "Intelligent Git operations with auto-recovery, smart configuration, and proper operation sequencing";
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
        };
        required: string[];
    };
    execute(args: any): Promise<McpToolResult>;
    /**
     * Complete Workflow - Handles the EXACT sequence your prompt requires
     */
    private completeWorkflow;
    /**
     * Smart Push - Fixed version with proper sequencing
     */
    private smartPushFixed;
    /**
     * Setup Remote - Fixed version that ensures Git repo exists first
     */
    private setupRemoteFixed;
    private ensureDirectoryExists;
    private ensureGitRepository;
    private setupRemoteProper;
    private checkRemoteInfo;
    private isAbsolutePath;
    private analyzeRepository;
    private autoFixRepository;
    private executeWithRecoveryFixed;
    private createSuccessResult;
    private createErrorResult;
    private initAndSetup;
    private prepareForPush;
}
