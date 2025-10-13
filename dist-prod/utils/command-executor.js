/**
 * Command Execution Utility
 *
 * Provides secure, monitored command execution with timeout handling,
 * security checks, and comprehensive result reporting.
 */
import { spawn } from 'child_process';
import { configLoader } from '../config/server-config.js';
import { logger } from './logger.js';
import { SecurityError } from '../types/index.js';
export class CommandExecutor {
    static instance;
    runningProcesses = new Map();
    constructor() { }
    static getInstance() {
        if (!CommandExecutor.instance) {
            CommandExecutor.instance = new CommandExecutor();
        }
        return CommandExecutor.instance;
    }
    /**
     * Execute a command with comprehensive monitoring and security checks
     * Enhanced with robust timeout handling and process cancellation
     */
    async execute(options) {
        const startTime = Date.now();
        const { command, args = [], cwd = process.cwd(), timeout, env, shell = false } = options;
        // Security validation
        this.validateCommand(command, cwd);
        // Enhanced timeout logic - shorter timeouts for potentially problematic commands
        let actualTimeout = timeout || configLoader.getMaxExecutionTime();
        // Special handling for git operations that tend to hang
        if (command === 'git' && args.length > 0) {
            const gitOperation = args[0];
            const riskOperations = ['add', 'commit', 'push', 'pull', 'clone', 'fetch'];
            if (riskOperations.includes(gitOperation)) {
                actualTimeout = Math.min(actualTimeout, 20000); // Max 20 seconds for risky git ops
                logger.info('EXECUTOR', `Using shorter timeout for risky git operation: ${gitOperation}`, { timeout: actualTimeout });
            }
        }
        logger.debug('EXECUTOR', `Executing command: ${command} ${args.join(' ')}`, {
            cwd,
            timeout: actualTimeout,
            shell
        });
        return new Promise((resolve) => {
            let isResolved = false;
            const child = spawn(command, args, {
                cwd,
                stdio: ['ignore', 'pipe', 'pipe'],
                env: { ...process.env, ...env },
                shell,
                windowsHide: true, // Hide command window on Windows
                detached: false, // Ensure child dies with parent
            });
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
            // Enhanced timeout with escalating kill signals
            if (actualTimeout > 0) {
                timeoutId = setTimeout(() => {
                    if (isResolved)
                        return;
                    logger.warn('EXECUTOR', `Command timeout after ${actualTimeout}ms, sending SIGTERM: ${command}`);
                    try {
                        // First try graceful termination
                        child.kill('SIGTERM');
                        // If still alive after 2 seconds, force kill
                        killTimeoutId = setTimeout(() => {
                            if (!isResolved && !child.killed) {
                                logger.error('EXECUTOR', `Force killing unresponsive command: ${command}`);
                                child.kill('SIGKILL');
                                // Final fallback - resolve with timeout error
                                setTimeout(() => {
                                    if (!isResolved) {
                                        resolveOnce({
                                            success: false,
                                            output: '',
                                            error: `Command timed out after ${actualTimeout}ms and could not be killed`,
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
                        logger.error('EXECUTOR', `Error killing timed out process: ${error}`);
                    }
                }, actualTimeout);
            }
            // Collect stdout
            child.stdout?.on('data', (data) => {
                stdout += data.toString();
            });
            // Collect stderr
            child.stderr?.on('data', (data) => {
                stderr += data.toString();
            });
            // Handle process completion
            child.on('close', (code, signal) => {
                if (isResolved)
                    return;
                const executionTime = Date.now() - startTime;
                const success = code === 0;
                const output = stdout || stderr;
                const result = {
                    success,
                    output,
                    error: success ? undefined : stderr,
                    exitCode: code || 0,
                    executionTime,
                    pid: child.pid,
                };
                logger.info('EXECUTOR', `Command completed: ${command}`, {
                    success,
                    exitCode: code,
                    executionTime,
                    signal
                });
                resolveOnce(result);
            });
            // Handle process errors
            child.on('error', (error) => {
                if (isResolved)
                    return;
                const executionTime = Date.now() - startTime;
                logger.error('EXECUTOR', `Command execution failed: ${command}`, error);
                resolveOnce({
                    success: false,
                    output: '',
                    error: error.message,
                    exitCode: -1,
                    executionTime,
                    pid: child.pid,
                });
            });
            // Handle stdout/stderr with backpressure protection
            child.stdout?.on('data', (data) => {
                const chunk = data.toString();
                if (stdout.length + chunk.length < 1000000) { // 1MB limit
                    stdout += chunk;
                }
                else {
                    logger.warn('EXECUTOR', `Output truncated for command: ${command} (exceeded 1MB)`);
                }
            });
            child.stderr?.on('data', (data) => {
                const chunk = data.toString();
                if (stderr.length + chunk.length < 1000000) { // 1MB limit
                    stderr += chunk;
                }
                else {
                    logger.warn('EXECUTOR', `Error output truncated for command: ${command} (exceeded 1MB)`);
                }
            });
        });
    }
    /**
     * Validate command security
     */
    validateCommand(command, cwd) {
        // Check if command is blocked
        if (!configLoader.isCommandAllowed(command)) {
            throw new SecurityError(`Command blocked for security: ${command}`);
        }
        // Check if directory is allowed
        if (!configLoader.isDirectoryAllowed(cwd)) {
            throw new SecurityError(`Directory access not allowed: ${cwd}`);
        }
    }
    /**
     * Kill a running process by PID
     */
    killProcess(pid, signal = 'SIGTERM') {
        const process = this.runningProcesses.get(pid);
        if (process && !process.killed) {
            try {
                process.kill(signal);
                this.runningProcesses.delete(pid);
                logger.info('EXECUTOR', `Process killed: ${pid} with signal ${signal}`);
                return true;
            }
            catch (error) {
                logger.error('EXECUTOR', `Failed to kill process ${pid}`, error);
                return false;
            }
        }
        return false;
    }
    /**
     * Get list of running processes managed by this executor
     */
    getRunningProcesses() {
        return Array.from(this.runningProcesses.keys());
    }
    /**
     * Kill all running processes
     */
    killAllProcesses() {
        const pids = this.getRunningProcesses();
        logger.info('EXECUTOR', `Killing ${pids.length} running processes`);
        pids.forEach(pid => {
            this.killProcess(pid, 'SIGKILL');
        });
    }
    /**
     * Get platform-specific command variations
     */
    getPlatformCommand(command) {
        const platform = process.platform;
        switch (platform) {
            case 'win32':
                return this.getWindowsCommand(command);
            case 'darwin':
            case 'linux':
                return this.getUnixCommand(command);
            default:
                return { command, args: [] };
        }
    }
    /**
     * Get Windows-specific command format
     */
    getWindowsCommand(command) {
        const windowsCommands = {
            'ls': 'dir',
            'ps': 'tasklist',
            'kill': 'taskkill',
            'which': 'where',
            'cat': 'type',
            'grep': 'findstr',
        };
        const actualCommand = windowsCommands[command] || command;
        return { command: actualCommand, args: [] };
    }
    /**
     * Get Unix-specific command format
     */
    getUnixCommand(command) {
        return { command, args: [] };
    }
    /**
     * Create a safe command execution context
     */
    createSafeContext(baseDirectory) {
        return {
            command: '',
            cwd: baseDirectory,
            env: {
                PATH: process.env.PATH || '',
                HOME: process.env.HOME || process.env.USERPROFILE || '',
                // Remove potentially dangerous environment variables
                PWD: baseDirectory,
            },
            timeout: configLoader.getMaxExecutionTime(),
        };
    }
}
// Singleton instance
export const commandExecutor = CommandExecutor.getInstance();
/**
 * Convenience function to execute a command
 */
export const executeCommand = async (options) => {
    return commandExecutor.execute(options);
};
/**
 * Execute a simple command with just command string and args
 */
export const executeSimple = async (command, args = [], cwd) => {
    return commandExecutor.execute({
        command,
        args,
        cwd,
    });
};
//# sourceMappingURL=command-executor.js.map