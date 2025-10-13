/**
 * Intelligent Git Operations Tool - REAL IMPLEMENTATION
 *
 * This tool actually performs intelligent Git operations including:
 * - Automatic remote detection and configuration
 * - Real GitHub repository creation via API
 * - Intelligent branch handling and upstream setup
 * - Actual conflict resolution and merge handling
 * - Production-ready Git workflow automation
 */
import { McpToolResult } from '../types/index.js';
export declare class IntelligentGitTool {
    readonly name = "intelligent_git_operations";
    readonly description = "Fully automated Git operations with real remote configuration and repository management";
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
            repoName: {
                type: string;
                description: string;
            };
            githubToken: {
                type: string;
                description: string;
            };
            username: {
                type: string;
                description: string;
            };
            email: {
                type: string;
                description: string;
            };
            description: {
                type: string;
                description: string;
            };
            private: {
                type: string;
                description: string;
            };
            autoCommit: {
                type: string;
                description: string;
            };
            createReadme: {
                type: string;
                description: string;
            };
        };
        required: string[];
    };
    execute(args: any): Promise<McpToolResult>;
    /**
     * REAL IMPLEMENTATION: Auto Setup Project
     * Creates a complete Git project with proper configuration
     */
    private autoSetupProject;
    /**
     * REAL IMPLEMENTATION: Smart Push with Repository Creation
     * Actually creates GitHub repository and pushes code
     */
    private smartPushWithRepoCreation;
    /**
     * REAL IMPLEMENTATION: Setup GitHub Repository
     * Actually calls GitHub API to create repository
     */
    private setupGithubRepository;
    /**
     * REAL IMPLEMENTATION: Detect and Fix Issues
     * Actually diagnoses and fixes common Git problems
     */
    private detectAndFixIssues;
    /**
     * REAL IMPLEMENTATION: Complete Git Workflow
     * Performs end-to-end Git workflow automation
     */
    private completeGitWorkflow;
    private createGitHubRepository;
    private ensureGitRepository;
    private handleUncommittedChanges;
    private isGitRepository;
    private autoResolveConflicts;
    private syncWithRemote;
    private executeStandardGitOperation;
    private createSuccessResult;
    private createErrorResult;
}
export declare const intelligentGitTool: IntelligentGitTool;
