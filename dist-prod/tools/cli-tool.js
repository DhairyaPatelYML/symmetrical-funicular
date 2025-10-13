/**
 * CLI Command Execution Tool
 *
 * Provides secure command-line execution with proper validation,
 * timeout handling, and comprehensive result reporting.
 */
import { CliExecuteSchema } from '../types/index.js';
import { executeCommand } from '../utils/command-executor-fixed.js';
import { logger } from '../utils/logger.js';
export class CliTool {
    constructor() {
        this.name = 'cli_execute';
        this.description = 'Execute command-line tools and programs safely';
        this.inputSchema = {
            type: "object",
            properties: {
                command: {
                    type: "string",
                    description: "The command to execute"
                },
                args: {
                    type: "array",
                    items: { type: "string" },
                    description: "Command arguments"
                },
                cwd: {
                    type: "string",
                    description: "Working directory"
                },
                timeout: {
                    type: "number",
                    description: "Timeout in milliseconds",
                    default: 30000
                },
                env: {
                    type: "object",
                    description: "Environment variables",
                    additionalProperties: { type: "string" }
                }
            },
            required: ["command"]
        };
    }
    async execute(args) {
        const startTime = Date.now();
        try {
            // Validate input
            const parsed = CliExecuteSchema.parse(args);
            const { command, args: cmdArgs = [], cwd = process.cwd(), timeout, env } = parsed;
            logger.info('CLI-TOOL', `Executing: ${command} ${cmdArgs.join(' ')}`, {
                cwd,
                timeout,
                argsCount: cmdArgs.length
            });
            // Execute the command
            const result = await executeCommand({
                command,
                args: cmdArgs,
                cwd,
                timeout,
                env,
            });
            const executionTime = Date.now() - startTime;
            const success = result.success;
            // Format the response
            const response = {
                content: [
                    {
                        type: "text",
                        text: this.formatCommandResult(command, cmdArgs, result, executionTime),
                    },
                ],
                isError: !success,
                metadata: {
                    executionTime,
                    command: `${command} ${cmdArgs.join(' ')}`,
                    exitCode: result.exitCode,
                },
            };
            logger.info('CLI-TOOL', `Command completed: ${command}`, {
                success,
                executionTime,
                exitCode: result.exitCode
            });
            return response;
        }
        catch (error) {
            const executionTime = Date.now() - startTime;
            logger.error('CLI-TOOL', `Command execution failed`, error, { args });
            return {
                content: [
                    {
                        type: "text",
                        text: `❌ Command execution failed: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
                isError: true,
                metadata: {
                    executionTime,
                    command: args.command,
                },
            };
        }
    }
    formatCommandResult(command, args, result, executionTime) {
        const { success, output, error, exitCode, pid } = result;
        const status = success ? '✅ Success' : '❌ Failed';
        const commandLine = `${command} ${args.join(' ')}`;
        let formatted = `${status} - Command: ${commandLine}\n`;
        formatted += `📁 Working Directory: ${result.cwd || process.cwd()}\n`;
        formatted += `⏱️  Execution Time: ${executionTime}ms\n`;
        formatted += `🔢 Exit Code: ${exitCode}\n`;
        if (pid) {
            formatted += `🆔 Process ID: ${pid}\n`;
        }
        formatted += '\n' + (success ? '📤 Output:' : '🚨 Error:') + '\n';
        formatted += '```\n';
        formatted += (output || error || 'No output').trim();
        formatted += '\n```';
        return formatted;
    }
}
// Export singleton instance
export const cliTool = new CliTool();
