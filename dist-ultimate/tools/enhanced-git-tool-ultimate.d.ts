/**
 * Ultimate Enhanced Git Operations Tool
 *
 * This tool provides intelligent Git operations with COMPLETE workflow support:
 * 1. ✅ Proper branch management (create and switch to specified branches)
 * 2. ✅ External environment file processing (.env file support)
 * 3. ✅ GitHub authentication setup using Personal Access Tokens
 * 4. ✅ Cross-platform Windows/PowerShell support
 * 5. ✅ Comprehensive error handling and auto-recovery
 */
import { McpToolResult } from '../types/index.js';
export declare class UltimateEnhancedGitTool {
    readonly name = "ultimate_enhanced_git_operations";
    readonly description = "Complete Git workflow tool with branch management, external .env processing, and GitHub authentication";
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
            envFilePath: {
                type: string;
                description: string;
            };
            useExternalAuth: {
                type: string;
                description: string;
            };
        };
        required: string[];
    };
    execute(args: any): Promise<McpToolResult>;
    /**
     * 🎯 COMPLETE WORKFLOW WITH BRANCH MANAGEMENT - The Ultimate Solution
     */
    private completeWorkflowWithBranch;
    /**
     * 🔐 Setup GitHub Authentication using external .env file
     */
    private setupGitHubAuth;
    /**
     * 🌿 Create and switch to target branch
     */
    private createAndSwitchBranch;
    /**
     * 🔄 Switch to existing branch
     */
    private switchToBranch;
    private readEnvFile;
    private getBranchInfo;
    private ensureDirectoryExists;
    private ensureGitRepository;
    private setupRemoteProper;
    private isAbsolutePath;
    private createSuccessResult;
    private createErrorResult;
    private completeWorkflow;
    private smartPushFixed;
    private setupRemoteFixed;
    private analyzeRepository;
    private autoFixRepository;
    private initAndSetup;
    private prepareForPush;
    private executeWithRecoveryFixed;
}
//# sourceMappingURL=enhanced-git-tool-ultimate.d.ts.map