/**
 * Command Execution Utility
 *
 * Provides secure, monitored command execution with timeout handling,
 * security checks, and comprehensive result reporting.
 */
import { ExecutionResult } from '../types/index.js';
export interface CommandOptions {
    command: string;
    args?: string[];
    cwd?: string;
    timeout?: number;
    env?: Record<string, string>;
    shell?: boolean;
}
export declare class CommandExecutor {
    private static instance;
    private runningProcesses;
    private constructor();
    static getInstance(): CommandExecutor;
    /**
     * Execute a command with comprehensive monitoring and security checks
     * Enhanced with robust timeout handling and process cancellation
     */
    execute(options: CommandOptions): Promise<ExecutionResult>;
    /**
     * Validate command security
     */
    private validateCommand;
    /**
     * Kill a running process by PID
     */
    killProcess(pid: number, signal?: string): boolean;
    /**
     * Get list of running processes managed by this executor
     */
    getRunningProcesses(): number[];
    /**
     * Kill all running processes
     */
    killAllProcesses(): void;
    /**
     * Get platform-specific command variations
     */
    getPlatformCommand(command: string): {
        command: string;
        args: string[];
    };
    /**
     * Get Windows-specific command format
     */
    private getWindowsCommand;
    /**
     * Get Unix-specific command format
     */
    private getUnixCommand;
    /**
     * Create a safe command execution context
     */
    createSafeContext(baseDirectory: string): CommandOptions;
}
export declare const commandExecutor: CommandExecutor;
/**
 * Convenience function to execute a command
 */
export declare const executeCommand: (options: CommandOptions) => Promise<ExecutionResult>;
/**
 * Execute a simple command with just command string and args
 */
export declare const executeSimple: (command: string, args?: string[], cwd?: string) => Promise<ExecutionResult>;
