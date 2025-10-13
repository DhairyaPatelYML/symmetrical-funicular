/**
 * FIXED Command Execution Utility
 *
 * Fixes ENOENT errors by properly parsing command strings into command + arguments
 * and handling Windows-specific execution context issues.
 */
import { spawn } from 'child_process';
import { configLoader } from '../config/server-config.js';
import { logger } from './logger.js';
import { SecurityError } from '../types/index.js';
export class FixedCommandExecutor {
    static instance;
    runningProcesses = new Map();
    constructor() { }
    static getInstance() {
        if (!FixedCommandExecutor.instance) {
            FixedCommandExecutor.instance = new FixedCommandExecutor();
        }
        return FixedCommandExecutor.instance;
    }
    /**
     * FIXED: Parse command string into proper command + arguments
     */
    parseCommand(commandString) {
        // Handle cases where entire command line is passed as one string
        if (!commandString.includes(' ')) {
            return { command: commandString, args: [] };
        }
        // Simple parsing - split on spaces but handle quoted strings
        const parts = this.parseCommandLine(commandString);
        const command = parts[0];
        const args = parts.slice(1);
        logger.debug('EXECUTOR', `Parsed command: ${command}, args: ${JSON.stringify(args)}`);
        return { command, args };
    }
    /**
     * Parse command line handling quoted arguments
     */
    parseCommandLine(commandLine) {
        const parts = [];
        let current = '';
        let inQuotes = false;
        let quoteChar = '';
        for (let i = 0; i < commandLine.length; i++) {
            const char = commandLine[i];
            if ((char === '"' || char === "'") && !inQuotes) {
                inQuotes = true;
                quoteChar = char;
            }
            else if (char === quoteChar && inQuotes) {
                inQuotes = false;
                quoteChar = '';
            }
            else if (char === ' ' && !inQuotes) {
                if (current) {
                    parts.push(current);
                    current = '';
                }
            }
            else {
                current += char;
            }
        }
        if (current) {
            parts.push(current);
        }
        return parts;
    }
    /**
     * FIXED: Execute command with proper command/args separation
     */
    async execute(options) {
        const startTime = Date.now();
        let { command, args = [], cwd = process.cwd(), timeout, env, shell = false } = options;
        // FIXED: If args are empty but command contains spaces, parse it
        if (args.length === 0 && command.includes(' ')) {
            const parsed = this.parseCommand(command);
            command = parsed.command;
            args = parsed.args;
        }
        // Security validation
        this.validateCommand(command, cwd);
        // Enhanced timeout logic
        let actualTimeout = timeout || configLoader.getMaxExecutionTime();
        // Special handling for git operations
        if (command === 'git' && args.length > 0) {
            const gitOperation = args[0];
            const riskOperations = ['add', 'commit', 'push', 'pull', 'clone', 'fetch'];
            if (riskOperations.includes(gitOperation)) {
                actualTimeout = Math.min(actualTimeout, 20000);
                logger.info('EXECUTOR', `Using shorter timeout for risky git operation: ${gitOperation}`, { timeout: actualTimeout });
            }
        }
        logger.debug('EXECUTOR', `Executing command: ${command} ${args.join(' ')}`, {
            cwd,
            timeout: actualTimeout,
            shell,
            originalCommand: options.command,
            parsedArgs: args
        });
        return new Promise((resolve) => {
            let isResolved = false;
            // FIXED: Windows-specific spawn options
            const spawnOptions = {
                cwd,
                stdio: ['ignore', 'pipe', 'pipe'],
                env: {
                    ...process.env,
                    ...env,
                    // Ensure PATH is available
                    PATH: process.env.PATH || '',
                },
                shell: shell || (process.platform === 'win32' && this.needsShell(command)),
                windowsHide: true,
                detached: false,
            };
            logger.debug('EXECUTOR', `Spawn options:`, spawnOptions);
            const child = spawn(command, args, spawnOptions);
            let stdout = '';
            let stderr = '';
            let timeoutId = null;
            let killTimeoutId = null;
            // Track the process
            if (child.pid) {
                this.runningProcesses.set(child.pid, child);
            }
            const cleanup = () => {
                if (timeoutId)
                    clearTimeout(timeoutId);
                if (killTimeoutId)
                    clearTimeout(killTimeoutId);
                if (child.pid) {
                    this.runningProcesses.delete(child.pid);
                }
            };
            const resolveOnce = (result) => {
                if (isResolved)
                    return;
                isResolved = true;
                cleanup();
                resolve(result);
            };
            // Timeout handling
            if (actualTimeout > 0) {
                timeoutId = setTimeout(() => {
                    if (isResolved)
                        return;
                    logger.warn('EXECUTOR', `Command timeout after ${actualTimeout}ms: ${command}`);
                    try {
                        child.kill('SIGTERM');
                        killTimeoutId = setTimeout(() => {
                            if (!isResolved && !child.killed) {
                                logger.error('EXECUTOR', `Force killing command: ${command}`);
                                child.kill('SIGKILL');
                                setTimeout(() => {
                                    if (!isResolved) {
                                        resolveOnce({
                                            success: false,
                                            output: '',
                                            error: `Command timed out after ${actualTimeout}ms`,
                                            exitCode: -1,
                                            executionTime: Date.now() - startTime,
                                            pid: child.pid,
                                        });
                                    }
                                }, 1000);
                            }
                        }, 2000);
                    }
                    catch (error) {
                        logger.error('EXECUTOR', `Error killing process: ${error}`);
                    }
                }, actualTimeout);
            }
            // Collect stdout with size limits
            child.stdout?.on('data', (data) => {
                const chunk = data.toString();
                if (stdout.length + chunk.length < 1000000) {
                    stdout += chunk;
                }
                else {
                    logger.warn('EXECUTOR', `Output truncated for: ${command}`);
                }
            });
            // Collect stderr with size limits
            child.stderr?.on('data', (data) => {
                const chunk = data.toString();
                if (stderr.length + chunk.length < 1000000) {
                    stderr += chunk;
                }
                else {
                    logger.warn('EXECUTOR', `Error output truncated for: ${command}`);
                }
            });
            // Handle process completion
            child.on('close', (code, signal) => {
                if (isResolved)
                    return;
                const executionTime = Date.now() - startTime;
                const success = code === 0;
                const output = stdout || stderr;
                logger.info('EXECUTOR', `Command completed: ${command}`, {
                    success,
                    exitCode: code,
                    executionTime,
                    signal,
                    stdoutLength: stdout.length,
                    stderrLength: stderr.length
                });
                resolveOnce({
                    success,
                    output,
                    error: success ? undefined : stderr,
                    exitCode: code || 0,
                    executionTime,
                    pid: child.pid,
                });
            });
            // FIXED: Better error handling for ENOENT and spawn errors
            child.on('error', (error) => {
                if (isResolved)
                    return;
                const executionTime = Date.now() - startTime;
                // Provide specific guidance for ENOENT errors
                let errorMessage = error.message;
                if (error.message.includes('ENOENT')) {
                    errorMessage = `Command not found: ${command}. This may be due to:
1. Command not installed or not in PATH
2. Incorrect command name or spelling  
3. Windows execution context issues
4. Node.js spawn configuration problems

Original error: ${error.message}`;
                }
                logger.error('EXECUTOR', `Command execution failed: ${command}`, error, {
                    originalCommand: options.command,
                    args: args,
                    cwd: cwd
                });
                resolveOnce({
                    success: false,
                    output: '',
                    error: errorMessage,
                    exitCode: -1,
                    executionTime,
                    pid: child.pid,
                });
            });
        });
    }
    /**
     * Determine if command needs shell on Windows
     */
    needsShell(command) {
        const shellCommands = ['dir', 'type', 'echo', 'set', 'cd', 'md', 'rd'];
        return shellCommands.includes(command.toLowerCase());
    }
    /**
     * Validate command security
     */
    validateCommand(command, cwd) {
        if (!configLoader.isCommandAllowed(command)) {
            throw new SecurityError(`Command blocked: ${command}`);
        }
        if (!configLoader.isDirectoryAllowed(cwd)) {
            throw new SecurityError(`Directory not allowed: ${cwd}`);
        }
    }
    /**
     * Kill a running process
     */
    killProcess(pid, signal = 'SIGTERM') {
        const process = this.runningProcesses.get(pid);
        if (process && !process.killed) {
            try {
                process.kill(signal);
                this.runningProcesses.delete(pid);
                logger.info('EXECUTOR', `Process killed: ${pid}`);
                return true;
            }
            catch (error) {
                logger.error('EXECUTOR', `Failed to kill process ${pid}`, error);
                return false;
            }
        }
        return false;
    }
    getRunningProcesses() {
        return Array.from(this.runningProcesses.keys());
    }
    killAllProcesses() {
        const pids = this.getRunningProcesses();
        logger.info('EXECUTOR', `Killing ${pids.length} processes`);
        pids.forEach(pid => this.killProcess(pid, 'SIGKILL'));
    }
}
// Export fixed instance
export const fixedCommandExecutor = FixedCommandExecutor.getInstance();
export const executeCommand = async (options) => {
    return fixedCommandExecutor.execute(options);
};
//# sourceMappingURL=command-executor-fixed.js.map