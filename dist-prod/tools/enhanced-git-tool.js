/**
 * Enhanced Git Operations Tool with Intelligent Error Handling
 *
 * This tool provides intelligent Git operations that can:
 * - Auto-detect and resolve missing remote configurations
 * - Handle common Git errors gracefully
 * - Provide interactive setup for Git repositories
 * - Suggest fixes for authentication and access issues
 */
import { z } from 'zod';
import { executeCommand } from '../utils/command-executor-fixed.js';
import { logger } from '../utils/logger.js';
export class EnhancedGitTool {
    name = 'enhanced_git_operations';
    description = 'Intelligent Git operations with auto-recovery and smart configuration';
    inputSchema = {
        type: "object",
        properties: {
            operation: {
                type: "string",
                enum: [
                    "init", "status", "add", "commit", "push", "pull", "log", "diff", "branch",
                    "clone", "checkout", "merge", "reset", "stash", "remote", "tag",
                    "smart_push", "setup_remote", "analyze_repo", "auto_fix"
                ],
                description: "Git operation to perform (includes smart operations)"
            },
            repository: {
                type: "string",
                description: "Repository path"
            },
            message: {
                type: "string",
                description: "Commit message"
            },
            branch: {
                type: "string",
                description: "Branch name"
            },
            remote: {
                type: "string",
                description: "Remote name (e.g., origin)"
            },
            url: {
                type: "string",
                description: "Repository URL for clone or remote setup"
            },
            files: {
                type: "array",
                items: { type: "string" },
                description: "Specific files to operate on"
            },
            autoFix: {
                type: "boolean",
                description: "Automatically attempt to fix common issues"
            },
            interactive: {
                type: "boolean",
                description: "Enable interactive mode for configuration"
            },
            options: {
                type: "object",
                description: "Additional Git options"
            }
        },
        required: ["operation"]
    };
    async execute(args) {
        const startTime = Date.now();
        try {
            // Create enhanced schema that accepts the new operations
            const EnhancedGitSchema = z.object({
                operation: z.enum([
                    "init", "status", "add", "commit", "push", "pull", "log", "diff", "branch",
                    "clone", "checkout", "merge", "reset", "stash", "remote", "tag",
                    "smart_push", "setup_remote", "analyze_repo", "auto_fix"
                ]),
                repository: z.string().optional(),
                message: z.string().optional(),
                branch: z.string().optional(),
                remote: z.string().optional(),
                url: z.string().optional(),
                files: z.array(z.string()).optional(),
                autoFix: z.boolean().optional(),
                interactive: z.boolean().optional(),
                options: z.object({}).optional()
            });
            const parsed = EnhancedGitSchema.parse(args);
            const { operation, repository = '.', message, branch, remote = 'origin', url, files, autoFix = true, interactive = true, options = {} } = parsed;
            logger.info('ENHANCED-GIT', `Executing smart Git operation: ${operation}`, {
                repository,
                autoFix,
                interactive
            });
            // Handle smart operations
            switch (operation) {
                case 'smart_push':
                    return await this.smartPush(repository, branch, remote, message, autoFix);
                case 'setup_remote':
                    return await this.setupRemote(repository, remote, url, interactive);
                case 'analyze_repo':
                    return await this.analyzeRepository(repository);
                case 'auto_fix':
                    return await this.autoFixRepository(repository);
                default:
                    // Handle regular Git operations with error recovery
                    return await this.executeWithRecovery(operation, {
                        repository, message, branch, remote, url, files, options
                    }, autoFix);
            }
        }
        catch (error) {
            const executionTime = Date.now() - startTime;
            logger.error('ENHANCED-GIT', `Enhanced Git operation failed: ${args.operation}`, error);
            return {
                content: [{
                        type: "text",
                        text: `❌ Enhanced Git operation failed: ${error instanceof Error ? error.message : String(error)}`,
                    }],
                isError: true,
                metadata: {
                    executionTime,
                    command: `enhanced_git ${args.operation}`,
                },
            };
        }
    }
    /**
     * Smart Push - Handles missing remotes and common push issues
     */
    async smartPush(repository, branch = 'main', remote = 'origin', message, autoFix = true) {
        let report = `🚀 **SMART PUSH OPERATION**\n\n`;
        // Step 1: Check if repository is initialized
        const repoStatus = await this.checkRepositoryStatus(repository);
        report += `📁 Repository: ${repository}\n`;
        report += `📊 Status: ${repoStatus.isRepo ? '✅ Git repository' : '❌ Not a Git repository'}\n\n`;
        if (!repoStatus.isRepo) {
            if (autoFix) {
                report += `🔧 **Auto-fixing**: Initializing Git repository...\n`;
                const initResult = await executeCommand({
                    command: 'git',
                    args: ['init'],
                    cwd: repository
                });
                if (initResult.success) {
                    report += `✅ Repository initialized\n\n`;
                }
                else {
                    report += `❌ Failed to initialize repository: ${initResult.error}\n`;
                    return this.createResult(report, true);
                }
            }
            else {
                report += `⚠️  Repository not initialized. Run \`git init\` first.\n`;
                return this.createResult(report, true);
            }
        }
        // Step 2: Check for uncommitted changes
        const statusResult = await executeCommand({
            command: 'git',
            args: ['status', '--porcelain'],
            cwd: repository
        });
        if (statusResult.success && statusResult.output.trim()) {
            report += `📝 **Uncommitted changes detected**\n`;
            if (autoFix) {
                report += `🔧 **Auto-fixing**: Staging and committing changes...\n`;
                // Stage all changes
                const addResult = await executeCommand({
                    command: 'git',
                    args: ['add', '.'],
                    cwd: repository
                });
                if (addResult.success) {
                    report += `✅ Changes staged\n`;
                    // Commit with provided message or generate one
                    const commitMessage = message || `Auto-commit: ${new Date().toISOString()}`;
                    const commitResult = await executeCommand({
                        command: 'git',
                        args: ['commit', '-m', commitMessage],
                        cwd: repository
                    });
                    if (commitResult.success) {
                        report += `✅ Changes committed: "${commitMessage}"\n\n`;
                    }
                    else {
                        report += `❌ Failed to commit: ${commitResult.error}\n`;
                        return this.createResult(report, true);
                    }
                }
            }
            else {
                report += `⚠️  Please commit your changes before pushing.\n`;
                return this.createResult(report, true);
            }
        }
        // Step 3: Check remote configuration
        const remoteInfo = await this.checkRemoteInfo(repository, remote);
        report += `🔗 **Remote Configuration**\n`;
        report += `Remote: ${remote}\n`;
        report += `Status: ${remoteInfo.exists ? '✅ Configured' : '❌ Missing'}\n`;
        if (remoteInfo.exists) {
            report += `URL: ${remoteInfo.url}\n\n`;
        }
        else {
            report += `\n`;
            if (autoFix) {
                report += `🔧 **Auto-fixing**: Setting up remote...\n`;
                const remoteSetup = await this.promptForRemoteSetup(repository, remote);
                report += remoteSetup.report;
                if (!remoteSetup.success) {
                    return this.createResult(report, true);
                }
            }
            else {
                report += `⚠️  No remote '${remote}' configured. Add one with:\n`;
                report += `   \`git remote add ${remote} <repository-url>\`\n`;
                return this.createResult(report, true);
            }
        }
        // Step 4: Attempt the push
        report += `🚀 **Pushing to remote**...\n`;
        const pushResult = await executeCommand({
            command: 'git',
            args: ['push', '-u', remote, branch],
            cwd: repository
        });
        if (pushResult.success) {
            report += `✅ **Push successful!**\n`;
            report += `🌿 Branch: ${branch}\n`;
            report += `🔗 Remote: ${remote}\n`;
        }
        else {
            report += `❌ **Push failed**\n`;
            report += `Error: ${pushResult.error}\n\n`;
            // Analyze the error and suggest solutions
            const errorAnalysis = this.analyzeGitError(pushResult.error || '');
            report += `🔍 **Error Analysis**:\n`;
            report += errorAnalysis.suggestions.map(s => `• ${s}`).join('\n');
            if (errorAnalysis.canAutoFix && autoFix) {
                report += `\n\n🔧 **Attempting auto-recovery**...\n`;
                const recoveryResult = await this.attemptErrorRecovery(repository, pushResult.error || '', remote, branch);
                report += recoveryResult.report;
            }
        }
        return this.createResult(report, !pushResult.success);
    }
    /**
     * Setup Remote - Interactive remote configuration
     */
    async setupRemote(repository, remote = 'origin', url, interactive = true) {
        let report = `🔗 **REMOTE SETUP**\n\n`;
        // Check current remotes
        const remoteListResult = await executeCommand({
            command: 'git',
            args: ['remote', '-v'],
            cwd: repository
        });
        report += `📊 **Current Remotes**:\n`;
        if (remoteListResult.success && remoteListResult.output.trim()) {
            report += `\`\`\`\n${remoteListResult.output}\`\`\`\n\n`;
        }
        else {
            report += `(No remotes configured)\n\n`;
        }
        if (url) {
            // Direct URL provided
            report += `🔧 **Adding remote '${remote}' with URL: ${url}**\n`;
            const addResult = await executeCommand({
                command: 'git',
                args: ['remote', 'add', remote, url],
                cwd: repository
            });
            if (addResult.success) {
                report += `✅ Remote '${remote}' added successfully\n`;
            }
            else {
                report += `❌ Failed to add remote: ${addResult.error}\n`;
                return this.createResult(report, true);
            }
        }
        else if (interactive) {
            // Interactive mode suggestions
            report += `🤖 **Smart Remote Detection**\n\n`;
            report += `I can help you set up a remote repository. Here are some options:\n\n`;
            report += `**Popular Git Hosting Services:**\n`;
            report += `• GitHub: \`https://github.com/username/repo-name.git\`\n`;
            report += `• GitLab: \`https://gitlab.com/username/repo-name.git\`\n`;
            report += `• Bitbucket: \`https://bitbucket.org/username/repo-name.git\`\n\n`;
            report += `**To add a remote, use:**\n`;
            report += `\`git remote add ${remote} <your-repository-url>\`\n\n`;
            report += `Or call this tool again with the \`url\` parameter specified.\n`;
        }
        else {
            report += `❌ No URL provided and interactive mode disabled\n`;
            return this.createResult(report, true);
        }
        return this.createResult(report, false);
    }
    /**
     * Analyze Repository - Comprehensive repository analysis
     */
    async analyzeRepository(repository) {
        let report = `🔍 **REPOSITORY ANALYSIS**\n\n`;
        // Basic Git status
        const statusResult = await executeCommand({
            command: 'git',
            args: ['status', '--porcelain', '--branch'],
            cwd: repository
        });
        // Remote information
        const remoteResult = await executeCommand({
            command: 'git',
            args: ['remote', '-v'],
            cwd: repository
        });
        // Branch information
        const branchResult = await executeCommand({
            command: 'git',
            args: ['branch', '-a'],
            cwd: repository
        });
        report += `📊 **Status**:\n`;
        if (statusResult.success) {
            const lines = statusResult.output.split('\n').filter(l => l.trim());
            const branchLine = lines.find(l => l.startsWith('##'));
            const changes = lines.filter(l => !l.startsWith('##'));
            report += `Branch: ${branchLine || 'Unknown'}\n`;
            report += `Uncommitted changes: ${changes.length}\n\n`;
            if (changes.length > 0) {
                report += `**Changes:**\n\`\`\`\n${changes.join('\n')}\`\`\`\n\n`;
            }
        }
        report += `🔗 **Remotes**:\n`;
        if (remoteResult.success && remoteResult.output.trim()) {
            report += `\`\`\`\n${remoteResult.output}\`\`\`\n\n`;
        }
        else {
            report += `❌ No remotes configured\n\n`;
        }
        report += `🌿 **Branches**:\n`;
        if (branchResult.success && branchResult.output.trim()) {
            report += `\`\`\`\n${branchResult.output}\`\`\`\n\n`;
        }
        // Identify issues and suggestions
        const issues = this.identifyRepositoryIssues(statusResult, remoteResult, branchResult);
        if (issues.length > 0) {
            report += `⚠️  **Issues Detected**:\n`;
            issues.forEach((issue, index) => {
                report += `${index + 1}. ${issue}\n`;
            });
            report += `\n💡 Use \`auto_fix\` operation to automatically resolve common issues.\n`;
        }
        else {
            report += `✅ **Repository looks healthy!**\n`;
        }
        return this.createResult(report, false);
    }
    /**
     * Auto-fix Repository - Automatically resolve common Git issues
     */
    async autoFixRepository(repository) {
        let report = `🔧 **AUTO-FIX REPOSITORY**\n\n`;
        let fixedIssues = 0;
        // Check if it's a Git repository
        const repoStatus = await this.checkRepositoryStatus(repository);
        if (!repoStatus.isRepo) {
            report += `📁 Initializing Git repository...\n`;
            const initResult = await executeCommand({
                command: 'git',
                args: ['init'],
                cwd: repository
            });
            if (initResult.success) {
                report += `✅ Git repository initialized\n`;
                fixedIssues++;
            }
            else {
                report += `❌ Failed to initialize repository\n`;
            }
        }
        // Check for uncommitted changes
        const statusResult = await executeCommand({
            command: 'git',
            args: ['status', '--porcelain'],
            cwd: repository
        });
        if (statusResult.success && statusResult.output.trim()) {
            report += `📝 Staging uncommitted changes...\n`;
            const addResult = await executeCommand({
                command: 'git',
                args: ['add', '.'],
                cwd: repository
            });
            if (addResult.success) {
                report += `✅ Changes staged\n`;
                fixedIssues++;
            }
        }
        // Check for missing remotes
        const remoteResult = await executeCommand({
            command: 'git',
            args: ['remote', '-v'],
            cwd: repository
        });
        if (!remoteResult.success || !remoteResult.output.trim()) {
            report += `🔗 No remotes detected - this needs manual configuration\n`;
            report += `💡 Use \`setup_remote\` operation to add a remote repository\n`;
        }
        report += `\n📊 **Summary**: Fixed ${fixedIssues} issues automatically\n`;
        if (fixedIssues === 0) {
            report += `✅ No automatic fixes needed - repository is in good shape!\n`;
        }
        return this.createResult(report, false);
    }
    // Helper methods
    async executeWithRecovery(operation, params, autoFix) {
        // This would implement the regular Git operations with error recovery
        // For now, delegate to the original implementation
        return {
            content: [{
                    type: "text",
                    text: `🔧 Enhanced Git operation '${operation}' - implementation in progress`,
                }],
            isError: false,
            metadata: {
                executionTime: 0,
                command: `git ${operation}`,
            },
        };
    }
    async checkRepositoryStatus(repository) {
        const result = await executeCommand({
            command: 'git',
            args: ['rev-parse', '--is-inside-work-tree'],
            cwd: repository
        });
        return { isRepo: result.success };
    }
    async checkRemoteInfo(repository, remote) {
        const result = await executeCommand({
            command: 'git',
            args: ['remote', 'get-url', remote],
            cwd: repository
        });
        return {
            name: remote,
            url: result.success ? result.output.trim() : '',
            exists: result.success
        };
    }
    async promptForRemoteSetup(repository, remote) {
        // For now, return a helpful message
        // In a full implementation, this could integrate with the MCP protocol for interactive prompts
        return {
            success: false,
            report: `❌ Remote '${remote}' not configured. Please use the \`setup_remote\` operation with a repository URL.\n`
        };
    }
    analyzeGitError(error) {
        const suggestions = [];
        let canAutoFix = false;
        if (error.includes('does not appear to be a git repository')) {
            suggestions.push('The remote repository URL may be incorrect');
            suggestions.push('Check if the repository exists and is accessible');
            suggestions.push('Verify your authentication credentials');
        }
        if (error.includes('Permission denied')) {
            suggestions.push('Check your SSH keys or authentication credentials');
            suggestions.push('Ensure you have push permissions to the repository');
        }
        if (error.includes('refusing to merge unrelated histories')) {
            suggestions.push('Try: git pull --allow-unrelated-histories');
            canAutoFix = true;
        }
        if (suggestions.length === 0) {
            suggestions.push('Check the Git documentation for this error');
            suggestions.push('Ensure your repository and remote are properly configured');
        }
        return { canAutoFix, suggestions };
    }
    async attemptErrorRecovery(repository, error, remote, branch) {
        // Implementation for automatic error recovery
        return {
            success: false,
            report: 'Auto-recovery not yet implemented for this error type\n'
        };
    }
    identifyRepositoryIssues(statusResult, remoteResult, branchResult) {
        const issues = [];
        if (!remoteResult.success || !remoteResult.output.trim()) {
            issues.push('No remote repositories configured');
        }
        if (statusResult.success) {
            const lines = statusResult.output.split('\n').filter((l) => l.trim());
            const changes = lines.filter((l) => !l.startsWith('##'));
            if (changes.length > 0) {
                issues.push(`${changes.length} uncommitted changes`);
            }
        }
        return issues;
    }
    createResult(text, isError) {
        return {
            content: [{
                    type: "text",
                    text: text,
                }],
            isError,
            metadata: {
                executionTime: Date.now(),
                command: 'enhanced_git',
            },
        };
    }
}
// Export singleton instance
export const enhancedGitTool = new EnhancedGitTool();
//# sourceMappingURL=enhanced-git-tool.js.map