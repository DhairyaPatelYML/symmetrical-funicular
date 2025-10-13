/**
 * FIXED Command Execution Utility
 *
 * Fixes ENOENT errors by properly parsing command strings into command + arguments
 * and handling Windows-specific execution context issues.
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
export declare class FixedCommandExecutor {
    private static instance;
    private runningProcesses;
    private constructor();
    static getInstance(): FixedCommandExecutor;
    /**
     * FIXED: Parse command string into proper command + arguments
     */
    private parseCommand;
    /**
     * Parse command line handling quoted arguments
     */
    private parseCommandLine;
    /**
     * FIXED: Execute command with proper command/args separation
     */
    execute(options: CommandOptions): Promise<ExecutionResult>;
    /**
     * Determine if command needs shell on Windows
     */
    private needsShell;
    /**
     * Validate command security
     */
    private validateCommand;
    /**
     * Kill a running process
     */
    killProcess(pid: number, signal?: string): boolean;
    getRunningProcesses(): number[];
    killAllProcesses(): void;
}
export declare const fixedCommandExecutor: FixedCommandExecutor;
export declare const executeCommand: (options: CommandOptions) => Promise<ExecutionResult>;
//# sourceMappingURL=command-executor-fixed.d.ts.map