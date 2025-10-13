/**
 * System Tools - Process Management and System Information
 *
 * Provides process management capabilities and system information gathering
 * with cross-platform compatibility and security considerations.
 */
import { ProcessSchema, SystemInfoSchema } from '../types/index.js';
import { executeCommand } from '../utils/command-executor-fixed.js';
import { logger } from '../utils/logger.js';
import os from 'os';
// Process Management Tool
export class ProcessTool {
    constructor() {
        this.name = 'process_management';
        this.description = 'System process management and monitoring';
        this.inputSchema = {
            type: "object",
            properties: {
                operation: {
                    type: "string",
                    enum: ["list", "kill", "info", "start", "stop"],
                    description: "Process operation"
                },
                pid: {
                    type: "number",
                    description: "Process ID"
                },
                name: {
                    type: "string",
                    description: "Process name pattern"
                },
                signal: {
                    type: "string",
                    description: "Signal to send",
                    default: "SIGTERM"
                },
                command: {
                    type: "string",
                    description: "Command to start new process"
                },
                args: {
                    type: "array",
                    items: { type: "string" },
                    description: "Arguments for new process"
                }
            },
            required: ["operation"]
        };
    }
    async execute(args) {
        const startTime = Date.now();
        try {
            const parsed = ProcessSchema.parse(args);
            const { operation, pid, name, signal, command, args: processArgs } = parsed;
            logger.info('PROCESS-TOOL', `Executing process operation: ${operation}`, {
                pid,
                name,
                signal,
                command
            });
            let result;
            switch (operation) {
                case 'list':
                    result = await this.listProcesses();
                    break;
                case 'kill':
                    if (!pid)
                        throw new Error('PID required for kill operation');
                    result = await this.killProcess(pid, signal || 'SIGTERM');
                    break;
                case 'info':
                    if (!pid)
                        throw new Error('PID required for info operation');
                    result = await this.getProcessInfo(pid);
                    break;
                case 'start':
                    if (!command)
                        throw new Error('Command required for start operation');
                    result = await this.startProcess(command, processArgs || []);
                    break;
                case 'stop':
                    if (!name && !pid)
                        throw new Error('Process name or PID required for stop operation');
                    result = await this.stopProcess(name, pid);
                    break;
                default:
                    throw new Error(`Unknown process operation: ${operation}`);
            }
            const executionTime = Date.now() - startTime;
            result.metadata = {
                ...result.metadata,
                executionTime,
                command: `process:${operation}`,
            };
            return result;
        }
        catch (error) {
            const executionTime = Date.now() - startTime;
            logger.error('PROCESS-TOOL', `Process operation failed: ${args.operation}`, error);
            return {
                content: [
                    {
                        type: "text",
                        text: `❌ Process operation failed: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
                isError: true,
                metadata: {
                    executionTime,
                    command: `process:${args.operation}`,
                },
            };
        }
    }
    async listProcesses() {
        const isWindows = process.platform === 'win32';
        const command = isWindows ? 'tasklist' : 'ps';
        const args = isWindows ? ['/fo', 'csv'] : ['aux'];
        const result = await executeCommand({ command, args });
        return {
            content: [
                {
                    type: "text",
                    text: `🔄 Running Processes:\n\`\`\`\n${result.output}\n\`\`\``,
                },
            ],
            isError: !result.success,
        };
    }
    async killProcess(pid, signal) {
        const isWindows = process.platform === 'win32';
        const command = isWindows ? 'taskkill' : 'kill';
        const args = isWindows ? ['/PID', pid.toString(), '/F'] : [`-${signal}`, pid.toString()];
        const result = await executeCommand({ command, args });
        return {
            content: [
                {
                    type: "text",
                    text: `${result.success ? '✅' : '❌'} Kill Process (PID: ${pid})\n` +
                        `Signal: ${signal}\n` +
                        `Result: ${result.output || result.error}`,
                },
            ],
            isError: !result.success,
        };
    }
    async getProcessInfo(pid) {
        const isWindows = process.platform === 'win32';
        const command = isWindows ? 'tasklist' : 'ps';
        const args = isWindows ? ['/FI', `PID eq ${pid}`] : ['-p', pid.toString()];
        const result = await executeCommand({ command, args });
        return {
            content: [
                {
                    type: "text",
                    text: `🔍 Process Information (PID: ${pid}):\n\`\`\`\n${result.output}\n\`\`\``,
                },
            ],
            isError: !result.success,
        };
    }
    async startProcess(command, args) {
        const result = await executeCommand({ command, args });
        return {
            content: [
                {
                    type: "text",
                    text: `🚀 Started Process: ${command} ${args.join(' ')}\n` +
                        `PID: ${result.pid || 'Unknown'}\n` +
                        `Result: ${result.success ? 'Success' : 'Failed'}\n` +
                        `Output: ${result.output || result.error}`,
                },
            ],
            isError: !result.success,
        };
    }
    async stopProcess(name, pid) {
        if (pid) {
            return this.killProcess(pid, 'SIGTERM');
        }
        if (name) {
            const isWindows = process.platform === 'win32';
            const command = isWindows ? 'taskkill' : 'pkill';
            const args = isWindows ? ['/IM', name] : [name];
            const result = await executeCommand({ command, args });
            return {
                content: [
                    {
                        type: "text",
                        text: `${result.success ? '✅' : '❌'} Stop Process: ${name}\n` +
                            `Result: ${result.output || result.error}`,
                    },
                ],
                isError: !result.success,
            };
        }
        throw new Error('Process name or PID required');
    }
}
// System Information Tool
export class SystemInfoTool {
    constructor() {
        this.name = 'system_info';
        this.description = 'System information and diagnostics';
        this.inputSchema = {
            type: "object",
            properties: {
                category: {
                    type: "string",
                    enum: ["all", "os", "hardware", "network", "disk", "memory", "cpu"],
                    description: "Information category",
                    default: "all"
                },
                detailed: {
                    type: "boolean",
                    description: "Include detailed information",
                    default: false
                }
            }
        };
    }
    async execute(args) {
        const startTime = Date.now();
        try {
            const parsed = SystemInfoSchema.parse(args);
            const { category = 'all', detailed = false } = parsed;
            logger.info('SYSTEM-INFO-TOOL', `Getting system info: ${category}`, { detailed });
            const info = await this.gatherSystemInfo(category, detailed);
            const executionTime = Date.now() - startTime;
            return {
                content: [
                    {
                        type: "text",
                        text: this.formatSystemInfo(info, category),
                    },
                ],
                isError: false,
                metadata: {
                    executionTime,
                    command: `system:${category}`,
                },
            };
        }
        catch (error) {
            const executionTime = Date.now() - startTime;
            logger.error('SYSTEM-INFO-TOOL', `System info gathering failed`, error);
            return {
                content: [
                    {
                        type: "text",
                        text: `❌ System information gathering failed: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
                isError: true,
                metadata: {
                    executionTime,
                    command: `system:${args.category}`,
                },
            };
        }
    }
    async gatherSystemInfo(category, detailed) {
        const info = {};
        if (category === 'all' || category === 'os') {
            info.os = {
                platform: os.platform(),
                architecture: os.arch(),
                release: os.release(),
                version: os.version(),
                hostname: os.hostname(),
                uptime: os.uptime(),
                type: os.type(),
                endianness: os.endianness(),
            };
        }
        if (category === 'all' || category === 'hardware' || category === 'cpu') {
            const cpus = os.cpus();
            info.cpu = {
                count: cpus.length,
                model: cpus[0]?.model || 'Unknown',
                speed: cpus[0]?.speed || 0,
                cores: detailed ? cpus : undefined,
            };
        }
        if (category === 'all' || category === 'hardware' || category === 'memory') {
            info.memory = {
                total: os.totalmem(),
                free: os.freemem(),
                used: os.totalmem() - os.freemem(),
                usagePercent: ((os.totalmem() - os.freemem()) / os.totalmem()) * 100,
            };
        }
        if (category === 'all' || category === 'network') {
            const interfaces = os.networkInterfaces();
            info.network = Object.entries(interfaces).map(([name, addrs]) => ({
                name,
                addresses: addrs?.filter(addr => !addr.internal) || [],
            })).filter(iface => iface.addresses.length > 0);
        }
        if (category === 'all' || category === 'disk') {
            // Basic disk info - would need additional tools for detailed disk usage
            info.disk = {
                tempDir: os.tmpdir(),
                homeDir: os.homedir(),
            };
        }
        return info;
    }
    formatSystemInfo(info, category) {
        let formatted = `🖥️  System Information (${category})\n\n`;
        if (info.os) {
            formatted += '📋 Operating System:\n';
            formatted += `  Platform: ${info.os.platform}\n`;
            formatted += `  Architecture: ${info.os.architecture}\n`;
            formatted += `  Release: ${info.os.release}\n`;
            formatted += `  Version: ${info.os.version}\n`;
            formatted += `  Hostname: ${info.os.hostname}\n`;
            formatted += `  Type: ${info.os.type}\n`;
            formatted += `  Uptime: ${this.formatUptime(info.os.uptime)}\n`;
            formatted += `  Endianness: ${info.os.endianness}\n\n`;
        }
        if (info.cpu) {
            formatted += '🔧 CPU Information:\n';
            formatted += `  Cores: ${info.cpu.count}\n`;
            formatted += `  Model: ${info.cpu.model}\n`;
            formatted += `  Speed: ${info.cpu.speed} MHz\n\n`;
        }
        if (info.memory) {
            const totalGB = (info.memory.total / 1024 / 1024 / 1024).toFixed(2);
            const freeGB = (info.memory.free / 1024 / 1024 / 1024).toFixed(2);
            const usedGB = (info.memory.used / 1024 / 1024 / 1024).toFixed(2);
            formatted += '💾 Memory Information:\n';
            formatted += `  Total: ${totalGB} GB\n`;
            formatted += `  Free: ${freeGB} GB\n`;
            formatted += `  Used: ${usedGB} GB\n`;
            formatted += `  Usage: ${info.memory.usagePercent.toFixed(1)}%\n\n`;
        }
        if (info.network) {
            formatted += '🌐 Network Interfaces:\n';
            info.network.forEach((iface) => {
                formatted += `  ${iface.name}:\n`;
                iface.addresses.forEach((addr) => {
                    formatted += `    ${addr.address} (${addr.family})\n`;
                });
            });
            formatted += '\n';
        }
        if (info.disk) {
            formatted += '💽 Storage Information:\n';
            formatted += `  Temp Directory: ${info.disk.tempDir}\n`;
            formatted += `  Home Directory: ${info.disk.homeDir}\n\n`;
        }
        return formatted.trim();
    }
    formatUptime(uptimeSeconds) {
        const days = Math.floor(uptimeSeconds / 86400);
        const hours = Math.floor((uptimeSeconds % 86400) / 3600);
        const minutes = Math.floor((uptimeSeconds % 3600) / 60);
        if (days > 0) {
            return `${days}d ${hours}h ${minutes}m`;
        }
        else if (hours > 0) {
            return `${hours}h ${minutes}m`;
        }
        else {
            return `${minutes}m`;
        }
    }
}
// Export singleton instances
export const processTool = new ProcessTool();
export const systemInfoTool = new SystemInfoTool();
