/**
 * Git Operations Tool
 *
 * Provides comprehensive Git version control operations with proper
 * validation, error handling, and helpful status reporting.
 */
import { GitSchema } from '../types/index.js';
import { executeCommand } from '../utils/command-executor-fixed.js';
import { logger } from '../utils/logger.js';
export class GitTool {
    constructor() {
        this.name = 'git_operations';
        this.description = 'Git version control operations';
        this.inputSchema = {
            type: "object",
            properties: {
                operation: {
                    type: "string",
                    enum: [
                        "init", "status", "add", "commit", "push", "pull", "log", "diff", "branch",
                        "clone", "checkout", "merge", "reset", "stash", "remote", "tag"
                    ],
                    description: "Git operation to perform"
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
                    description: "Remote name"
                },
                url: {
                    type: "string",
                    description: "Repository URL for clone"
                },
                files: {
                    type: "array",
                    items: { type: "string" },
                    description: "Specific files to operate on"
                },
                options: {
                    type: "object",
                    description: "Additional Git options"
                }
            },
            required: ["operation"]
        };
    }
    async execute(args) {
        const startTime = Date.now();
        try {
            // Validate input
            const parsed = GitSchema.parse(args);
            const { operation, repository = '.', message, branch, remote, url, files, options = {} } = parsed;
            // Pre-validate Git operation to prevent hangs
            const validationResult = await this.validateGitOperation(operation, repository);
            if (!validationResult.valid) {
                logger.error('GIT-TOOL', `Git operation validation failed: ${operation}`, new Error(validationResult.error || 'Validation failed'));
                return {
                    content: [
                        {
                            type: "text",
                            text: `❌ Git operation failed validation: ${validationResult.error}`,
                        },
                    ],
                    isError: true,
                    metadata: {
                        executionTime: Date.now() - startTime,
                        command: `git ${operation}`,
                    },
                };
            }
            logger.info('GIT-TOOL', `Executing Git operation: ${operation}`, {
                repository,
                branch,
                remote,
                filesCount: files?.length
            });
            // Build Git command arguments
            const gitArgs = this.buildGitCommand(operation, {
                message,
                branch,
                remote,
                url,
                files,
                options
            });
            // Execute the Git command
            const result = await executeCommand({
                command: 'git',
                args: gitArgs,
                cwd: repository !== '.' ? repository : process.cwd(),
            });
            const executionTime = Date.now() - startTime;
            // Handle "nothing to commit" as success for commit operations
            const success = result.success ||
                (operation === 'commit' &&
                    result.exitCode === 1 &&
                    (result.error?.includes('nothing to commit') ||
                        result.error?.includes('working tree clean') ||
                        result.output?.includes('nothing to commit') ||
                        result.output?.includes('working tree clean')));
            // Format the response
            const response = {
                content: [
                    {
                        type: "text",
                        text: this.formatGitResult(operation, result, executionTime, {
                            repository,
                            branch,
                            remote,
                            message
                        }),
                    },
                ],
                isError: !success,
                metadata: {
                    executionTime,
                    command: `git ${gitArgs.join(' ')}`,
                    exitCode: result.exitCode,
                },
            };
            logger.info('GIT-TOOL', `Git operation completed: ${operation}`, {
                success,
                executionTime,
                exitCode: result.exitCode
            });
            return response;
        }
        catch (error) {
            const executionTime = Date.now() - startTime;
            logger.error('GIT-TOOL', `Git operation failed: ${args.operation}`, error, { args });
            return {
                content: [
                    {
                        type: "text",
                        text: `❌ Git operation failed: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
                isError: true,
                metadata: {
                    executionTime,
                    command: `git ${args.operation}`,
                },
            };
        }
    }
    buildGitCommand(operation, params) {
        const { message, branch, remote, url, files, options } = params;
        const args = [];
        switch (operation) {
            case 'init':
                args.push('init');
                if (options.bare)
                    args.push('--bare');
                if (options.quiet)
                    args.push('--quiet');
                if (options.initialBranch)
                    args.push('--initial-branch', options.initialBranch);
                break;
            case 'status':
                args.push('status', '--porcelain', '--branch');
                break;
            case 'add':
                args.push('add');
                if (files && files.length > 0) {
                    args.push(...files);
                }
                else {
                    args.push('.');
                }
                break;
            case 'commit':
                args.push('commit');
                if (message) {
                    args.push('-m', message);
                }
                else {
                    args.push('-m', 'Automated commit via MCP CLI Server');
                }
                if (options.all)
                    args.push('-a');
                if (options.amend)
                    args.push('--amend');
                break;
            case 'push':
                args.push('push');
                if (remote)
                    args.push(remote);
                if (branch)
                    args.push(branch);
                if (options.force)
                    args.push('--force');
                if (options.setUpstream)
                    args.push('-u');
                break;
            case 'pull':
                args.push('pull');
                if (remote)
                    args.push(remote);
                if (branch)
                    args.push(branch);
                if (options.rebase)
                    args.push('--rebase');
                break;
            case 'log':
                args.push('log', '--oneline');
                if (options.count) {
                    args.push(`-${options.count}`);
                }
                else {
                    args.push('-10');
                }
                if (options.graph)
                    args.push('--graph');
                if (options.all)
                    args.push('--all');
                break;
            case 'diff':
                args.push('diff');
                if (options.cached)
                    args.push('--cached');
                if (options.stat)
                    args.push('--stat');
                if (files && files.length > 0) {
                    args.push(...files);
                }
                break;
            case 'branch':
                args.push('branch');
                if (branch && options.create)
                    args.push('-b', branch);
                else if (branch && options.delete)
                    args.push('-d', branch);
                else if (branch)
                    args.push(branch);
                if (options.all)
                    args.push('-a');
                if (options.remote)
                    args.push('-r');
                break;
            case 'checkout':
                args.push('checkout');
                if (branch) {
                    args.push(branch);
                    if (options.create)
                        args.unshift('-b');
                }
                if (files && files.length > 0) {
                    args.push('--', ...files);
                }
                break;
            case 'clone':
                if (!url)
                    throw new Error('URL required for clone operation');
                args.push('clone', url);
                if (options.shallow)
                    args.push('--depth', '1');
                if (options.branch)
                    args.push('-b', options.branch);
                break;
            case 'merge':
                args.push('merge');
                if (branch)
                    args.push(branch);
                if (options.noFf)
                    args.push('--no-ff');
                break;
            case 'reset':
                args.push('reset');
                if (options.hard)
                    args.push('--hard');
                if (options.soft)
                    args.push('--soft');
                if (options.mixed)
                    args.push('--mixed');
                if (options.commit)
                    args.push(options.commit);
                break;
            case 'stash':
                args.push('stash');
                if (options.pop)
                    args.push('pop');
                else if (options.list)
                    args.push('list');
                else if (options.drop)
                    args.push('drop');
                else
                    args.push('push');
                if (message && !options.pop && !options.list && !options.drop) {
                    args.push('-m', message);
                }
                break;
            case 'remote':
                args.push('remote');
                if (options.add && remote && url) {
                    args.push('add', remote, url);
                }
                else if (options.remove && remote) {
                    args.push('remove', remote);
                }
                else {
                    args.push('-v');
                }
                break;
            case 'tag':
                args.push('tag');
                if (options.list)
                    args.push('-l');
                else if (options.delete && options.tag)
                    args.push('-d', options.tag);
                else if (options.tag) {
                    args.push(options.tag);
                    if (message)
                        args.push('-m', message);
                }
                break;
            default:
                throw new Error(`Unknown git operation: ${operation}`);
        }
        return args;
    }
    formatGitResult(operation, result, executionTime, context) {
        const { success, output, error, exitCode } = result;
        const { repository, branch, remote, message } = context;
        const status = success ? '✅ Success' : '❌ Failed';
        let formatted = `${status} - Git ${operation}\n`;
        formatted += `📁 Repository: ${repository}\n`;
        if (branch)
            formatted += `🌿 Branch: ${branch}\n`;
        if (remote)
            formatted += `🔗 Remote: ${remote}\n`;
        if (message)
            formatted += `💬 Message: ${message}\n`;
        formatted += `⏱️  Execution Time: ${executionTime}ms\n`;
        formatted += `🔢 Exit Code: ${exitCode}\n\n`;
        if (success && output) {
            formatted += this.formatGitOutput(operation, output);
        }
        else if (!success && error) {
            formatted += '🚨 Error Output:\n```\n';
            formatted += error.trim();
            formatted += '\n```\n\n';
            formatted += this.getGitHelp(operation, error);
        }
        else if (success && !output.trim()) {
            formatted += '✨ Operation completed successfully (no output)\n';
        }
        return formatted;
    }
    formatGitOutput(operation, output) {
        let formatted = '';
        switch (operation) {
            case 'status':
                formatted += this.formatStatusOutput(output);
                break;
            case 'log':
                formatted += '📜 Recent Commits:\n```\n';
                formatted += output.trim();
                formatted += '\n```\n';
                break;
            case 'diff':
                formatted += '🔄 Changes:\n```diff\n';
                formatted += output.trim();
                formatted += '\n```\n';
                break;
            case 'branch':
                formatted += '🌳 Branches:\n```\n';
                formatted += output.trim();
                formatted += '\n```\n';
                break;
            default:
                formatted += '📤 Output:\n```\n';
                formatted += output.trim();
                formatted += '\n```\n';
        }
        return formatted;
    }
    formatStatusOutput(output) {
        if (!output.trim()) {
            return '✨ Working tree clean - no changes to commit\n';
        }
        let formatted = '📊 Repository Status:\n';
        const lines = output.split('\n');
        // Parse porcelain output
        const changes = {
            staged: [],
            modified: [],
            untracked: [],
            deleted: [],
        };
        lines.forEach(line => {
            if (line.startsWith('##')) {
                const branch = line.replace('##', '').trim();
                formatted += `🌿 Current Branch: ${branch}\n`;
            }
            else if (line.trim()) {
                const status = line.substring(0, 2);
                const file = line.substring(3);
                if (status[0] === 'A' || status[0] === 'M')
                    changes.staged.push(file);
                else if (status[1] === 'M')
                    changes.modified.push(file);
                else if (status === '??')
                    changes.untracked.push(file);
                else if (status[0] === 'D' || status[1] === 'D')
                    changes.deleted.push(file);
            }
        });
        if (changes.staged.length > 0) {
            formatted += `\n✅ Staged (${changes.staged.length}):\n`;
            changes.staged.forEach(file => formatted += `   + ${file}\n`);
        }
        if (changes.modified.length > 0) {
            formatted += `\n📝 Modified (${changes.modified.length}):\n`;
            changes.modified.forEach(file => formatted += `   ~ ${file}\n`);
        }
        if (changes.untracked.length > 0) {
            formatted += `\n❓ Untracked (${changes.untracked.length}):\n`;
            changes.untracked.forEach(file => formatted += `   ? ${file}\n`);
        }
        if (changes.deleted.length > 0) {
            formatted += `\n🗑️  Deleted (${changes.deleted.length}):\n`;
            changes.deleted.forEach(file => formatted += `   - ${file}\n`);
        }
        return formatted;
    }
    getGitHelp(operation, error) {
        // Handle "nothing to commit" case specifically
        if (operation === 'commit' &&
            (error.includes('nothing to commit') || error.includes('working tree clean'))) {
            return '💡 Repository Status:\n- Working tree is clean\n- No changes to commit\n- This is normal when all changes are already committed';
        }
        const helpMessages = {
            'push': '💡 Common solutions:\n- Ensure you have push permissions\n- Try: git pull origin <branch> first\n- Check remote configuration: git remote -v',
            'pull': '💡 Common solutions:\n- Resolve any merge conflicts\n- Check network connectivity\n- Verify remote repository exists',
            'commit': '💡 Common solutions:\n- Stage files first: git add <files>\n- Configure user: git config user.name/user.email\n- Check for empty commit',
            'clone': '💡 Common solutions:\n- Check repository URL\n- Verify access permissions\n- Ensure network connectivity',
        };
        return helpMessages[operation] || '💡 Check Git documentation for troubleshooting tips';
    }
    /**
     * Validate Git operation to prevent hangs and failures
     */
    async validateGitOperation(operation, repository) {
        try {
            // Skip validation for operations that don't require existing repo
            if (operation === 'clone' || operation === 'init') {
                return { valid: true };
            }
            // Check if directory exists
            const fs = await import('fs');
            const path = await import('path');
            const repoPath = path.resolve(repository);
            if (!fs.existsSync(repoPath)) {
                return { valid: false, error: `Repository directory does not exist: ${repoPath}` };
            }
            // Check if it's a git repository
            const gitDir = path.join(repoPath, '.git');
            if (!fs.existsSync(gitDir)) {
                return { valid: false, error: `Not a git repository: ${repoPath}` };
            }
            // Check for git lock files that could cause hangs
            const lockFiles = [
                path.join(gitDir, 'index.lock'),
                path.join(gitDir, 'HEAD.lock'),
                path.join(gitDir, 'config.lock'),
                path.join(gitDir, 'refs', 'heads', 'master.lock'),
                path.join(gitDir, 'refs', 'heads', 'main.lock'),
            ];
            const existingLocks = lockFiles.filter(lockFile => fs.existsSync(lockFile));
            if (existingLocks.length > 0) {
                return {
                    valid: false,
                    error: `Git repository has active locks (another git operation in progress): ${existingLocks.join(', ')}`
                };
            }
            // For risky operations, do a quick status check to ensure repo is responsive
            const riskyOps = ['add', 'commit', 'push', 'pull', 'fetch'];
            if (riskyOps.includes(operation)) {
                const { executeCommand } = await import('../utils/command-executor.js');
                const quickCheck = await executeCommand({
                    command: 'git',
                    args: ['status', '--porcelain'],
                    cwd: repoPath,
                    timeout: 5000, // Quick 5-second check
                });
                if (!quickCheck.success) {
                    return {
                        valid: false,
                        error: `Git repository is unresponsive or corrupted: ${quickCheck.error}`
                    };
                }
            }
            return { valid: true };
        }
        catch (error) {
            logger.error('GIT-TOOL', 'Git validation error', error);
            return {
                valid: false,
                error: `Git validation failed: ${error instanceof Error ? error.message : String(error)}`
            };
        }
    }
}
// Export singleton instance
export const gitTool = new GitTool();
