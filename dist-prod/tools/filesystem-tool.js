/**
 * File System Operations Tool
 *
 * Provides comprehensive file system operations including reading, writing,
 * listing, copying, moving files and directories with proper error handling.
 */
import { FileSystemSchema } from '../types/index.js';
import { promises as fs } from 'fs';
import { logger } from '../utils/logger.js';
import path from 'path';
import { configLoader } from '../config/server-config.js';
import { SecurityError, ExecutionError } from '../types/index.js';
export class FileSystemTool {
    constructor() {
        this.name = 'filesystem';
        this.description = 'File system operations for reading, writing, and managing files';
        this.inputSchema = {
            type: "object",
            properties: {
                operation: {
                    type: "string",
                    enum: ["read", "write", "list", "stat", "mkdir", "rmdir", "copy", "move", "delete"],
                    description: "File system operation"
                },
                path: {
                    type: "string",
                    description: "File or directory path"
                },
                content: {
                    type: "string",
                    description: "Content for write operations"
                },
                encoding: {
                    type: "string",
                    description: "File encoding",
                    default: "utf8"
                },
                recursive: {
                    type: "boolean",
                    description: "Recursive operation for directories",
                    default: false
                },
                destination: {
                    type: "string",
                    description: "Destination path for copy/move operations"
                }
            },
            required: ["operation", "path"]
        };
    }
    async execute(args) {
        const startTime = Date.now();
        try {
            // Validate input
            const parsed = FileSystemSchema.parse(args);
            const { operation, path: filePath, content, encoding = 'utf8', recursive = false, destination } = parsed;
            // Security validation
            this.validatePath(filePath);
            if (destination) {
                this.validatePath(destination);
            }
            logger.info('FS-TOOL', `Executing file system operation: ${operation}`, {
                path: filePath,
                destination,
                recursive,
                encoding
            });
            let result;
            switch (operation) {
                case 'read':
                    result = await this.readFile(filePath, encoding);
                    break;
                case 'write':
                    if (!content)
                        throw new Error('Content required for write operation');
                    result = await this.writeFile(filePath, content, encoding);
                    break;
                case 'list':
                    result = await this.listDirectory(filePath, recursive);
                    break;
                case 'stat':
                    result = await this.getFileStats(filePath);
                    break;
                case 'mkdir':
                    result = await this.createDirectory(filePath, recursive);
                    break;
                case 'rmdir':
                    result = await this.removeDirectory(filePath, recursive);
                    break;
                case 'copy':
                    if (!destination)
                        throw new Error('Destination required for copy operation');
                    result = await this.copyPath(filePath, destination, recursive);
                    break;
                case 'move':
                    if (!destination)
                        throw new Error('Destination required for move operation');
                    result = await this.movePath(filePath, destination);
                    break;
                case 'delete':
                    result = await this.deletePath(filePath, recursive);
                    break;
                default:
                    throw new Error(`Unknown file system operation: ${operation}`);
            }
            const executionTime = Date.now() - startTime;
            result.metadata = {
                ...result.metadata,
                executionTime,
                command: `fs:${operation}`,
            };
            logger.info('FS-TOOL', `File system operation completed: ${operation}`, {
                success: !result.isError,
                executionTime,
                path: filePath
            });
            return result;
        }
        catch (error) {
            const executionTime = Date.now() - startTime;
            logger.error('FS-TOOL', `File system operation failed: ${args.operation}`, error, { args });
            return {
                content: [
                    {
                        type: "text",
                        text: `❌ File system operation failed: ${error instanceof Error ? error.message : String(error)}`,
                    },
                ],
                isError: true,
                metadata: {
                    executionTime,
                    command: `fs:${args.operation}`,
                },
            };
        }
    }
    validatePath(filePath) {
        const normalizedPath = path.resolve(filePath);
        // Check if path is in allowed directories
        if (!configLoader.isDirectoryAllowed(normalizedPath)) {
            throw new SecurityError(`Access denied to path: ${filePath}`);
        }
        // Prevent path traversal attacks
        if (filePath.includes('..') || filePath.includes('~')) {
            throw new SecurityError(`Path traversal detected: ${filePath}`);
        }
    }
    async readFile(filePath, encoding) {
        try {
            const data = await fs.readFile(filePath, encoding);
            const stats = await fs.stat(filePath);
            return {
                content: [
                    {
                        type: "text",
                        text: `📄 File: ${filePath}\n` +
                            `📏 Size: ${stats.size} bytes\n` +
                            `📅 Modified: ${stats.mtime.toISOString()}\n` +
                            `🔤 Encoding: ${encoding}\n\n` +
                            `📖 Content:\n\`\`\`\n${data}\n\`\`\``,
                    },
                ],
                isError: false,
            };
        }
        catch (error) {
            throw new ExecutionError(`Failed to read file: ${error.message}`);
        }
    }
    async writeFile(filePath, content, encoding) {
        try {
            // Ensure directory exists
            const dir = path.dirname(filePath);
            await fs.mkdir(dir, { recursive: true });
            await fs.writeFile(filePath, content, encoding);
            const stats = await fs.stat(filePath);
            return {
                content: [
                    {
                        type: "text",
                        text: `✅ Successfully wrote to file: ${filePath}\n` +
                            `📏 Size: ${stats.size} bytes (${content.length} characters)\n` +
                            `🔤 Encoding: ${encoding}\n` +
                            `📅 Modified: ${stats.mtime.toISOString()}`,
                    },
                ],
                isError: false,
            };
        }
        catch (error) {
            throw new ExecutionError(`Failed to write file: ${error.message}`);
        }
    }
    async listDirectory(dirPath, recursive) {
        try {
            const entries = await this.getDirectoryEntries(dirPath, recursive);
            return {
                content: [
                    {
                        type: "text",
                        text: this.formatDirectoryListing(dirPath, entries, recursive),
                    },
                ],
                isError: false,
            };
        }
        catch (error) {
            throw new ExecutionError(`Failed to list directory: ${error.message}`);
        }
    }
    async getDirectoryEntries(dirPath, recursive, currentDepth = 0) {
        const entries = await fs.readdir(dirPath, { withFileTypes: true });
        const result = [];
        for (const entry of entries) {
            const fullPath = path.join(dirPath, entry.name);
            const relativePath = path.relative(dirPath, fullPath);
            try {
                const stats = await fs.stat(fullPath);
                const fileInfo = {
                    name: entry.name,
                    relativePath: currentDepth === 0 ? entry.name : relativePath,
                    fullPath,
                    isDirectory: entry.isDirectory(),
                    isFile: entry.isFile(),
                    size: stats.size,
                    modified: stats.mtime.toISOString(),
                    permissions: (stats.mode & parseInt('777', 8)).toString(8),
                    depth: currentDepth,
                };
                result.push(fileInfo);
                // Recursive listing
                if (recursive && entry.isDirectory() && currentDepth < 3) { // Limit recursion depth
                    const subEntries = await this.getDirectoryEntries(fullPath, true, currentDepth + 1);
                    result.push(...subEntries);
                }
            }
            catch (error) {
                // Skip entries we can't access
                logger.warn('FS-TOOL', `Skipping inaccessible entry: ${fullPath}`, { error: error.message });
            }
        }
        return result.sort((a, b) => {
            // Sort directories first, then by name
            if (a.isDirectory && !b.isDirectory)
                return -1;
            if (!a.isDirectory && b.isDirectory)
                return 1;
            return a.name.localeCompare(b.name);
        });
    }
    formatDirectoryListing(dirPath, entries, recursive) {
        let formatted = `📁 Directory: ${dirPath}\n`;
        formatted += `🔢 Total items: ${entries.length}\n`;
        formatted += `🔄 Recursive: ${recursive ? 'Yes' : 'No'}\n\n`;
        if (entries.length === 0) {
            formatted += '📭 Directory is empty\n';
            return formatted;
        }
        // Group by type and depth
        const directories = entries.filter(e => e.isDirectory);
        const files = entries.filter(e => e.isFile);
        if (directories.length > 0) {
            formatted += `📁 Directories (${directories.length}):\n`;
            directories.forEach(dir => {
                const indent = '  '.repeat(dir.depth);
                formatted += `${indent}📁 ${dir.relativePath}/\n`;
            });
            formatted += '\n';
        }
        if (files.length > 0) {
            formatted += `📄 Files (${files.length}):\n`;
            files.forEach(file => {
                const indent = '  '.repeat(file.depth);
                const sizeStr = this.formatFileSize(file.size);
                formatted += `${indent}📄 ${file.relativePath} (${sizeStr})\n`;
            });
        }
        return formatted;
    }
    async getFileStats(filePath) {
        try {
            const stats = await fs.stat(filePath);
            const fileStats = {
                path: filePath,
                size: stats.size,
                isDirectory: stats.isDirectory(),
                isFile: stats.isFile(),
                created: stats.birthtime.toISOString(),
                modified: stats.mtime.toISOString(),
                accessed: stats.atime.toISOString(),
                permissions: (stats.mode & parseInt('777', 8)).toString(8),
            };
            return {
                content: [
                    {
                        type: "text",
                        text: this.formatFileStats(fileStats),
                    },
                ],
                isError: false,
            };
        }
        catch (error) {
            throw new ExecutionError(`Failed to get file stats: ${error.message}`);
        }
    }
    formatFileStats(stats) {
        const type = stats.isDirectory ? 'Directory' : 'File';
        const size = this.formatFileSize(stats.size);
        return `📊 ${type} Information: ${stats.path}\n\n` +
            `📏 Size: ${size}\n` +
            `🔒 Permissions: ${stats.permissions}\n` +
            `📅 Created: ${stats.created}\n` +
            `📝 Modified: ${stats.modified}\n` +
            `👁️  Accessed: ${stats.accessed}\n` +
            `📂 Type: ${type}`;
    }
    async createDirectory(dirPath, recursive) {
        try {
            await fs.mkdir(dirPath, { recursive });
            return {
                content: [
                    {
                        type: "text",
                        text: `✅ Successfully created directory: ${dirPath}\n` +
                            `🔄 Recursive: ${recursive ? 'Yes' : 'No'}`,
                    },
                ],
                isError: false,
            };
        }
        catch (error) {
            throw new ExecutionError(`Failed to create directory: ${error.message}`);
        }
    }
    async removeDirectory(dirPath, recursive) {
        try {
            if (recursive) {
                await fs.rm(dirPath, { recursive: true, force: true });
            }
            else {
                await fs.rmdir(dirPath);
            }
            return {
                content: [
                    {
                        type: "text",
                        text: `✅ Successfully removed directory: ${dirPath}\n` +
                            `🔄 Recursive: ${recursive ? 'Yes' : 'No'}`,
                    },
                ],
                isError: false,
            };
        }
        catch (error) {
            throw new ExecutionError(`Failed to remove directory: ${error.message}`);
        }
    }
    async copyPath(sourcePath, destPath, recursive) {
        try {
            const sourceStats = await fs.stat(sourcePath);
            if (sourceStats.isDirectory()) {
                await this.copyDirectory(sourcePath, destPath, recursive);
            }
            else {
                await this.copyFile(sourcePath, destPath);
            }
            return {
                content: [
                    {
                        type: "text",
                        text: `✅ Successfully copied: ${sourcePath} → ${destPath}\n` +
                            `📂 Type: ${sourceStats.isDirectory() ? 'Directory' : 'File'}\n` +
                            `🔄 Recursive: ${recursive ? 'Yes' : 'No'}`,
                    },
                ],
                isError: false,
            };
        }
        catch (error) {
            throw new ExecutionError(`Failed to copy: ${error.message}`);
        }
    }
    async copyFile(sourcePath, destPath) {
        // Ensure destination directory exists
        const destDir = path.dirname(destPath);
        await fs.mkdir(destDir, { recursive: true });
        await fs.copyFile(sourcePath, destPath);
    }
    async copyDirectory(sourcePath, destPath, recursive) {
        if (!recursive) {
            throw new Error('Recursive flag required for directory copy');
        }
        await fs.mkdir(destPath, { recursive: true });
        const entries = await fs.readdir(sourcePath, { withFileTypes: true });
        for (const entry of entries) {
            const srcPath = path.join(sourcePath, entry.name);
            const dstPath = path.join(destPath, entry.name);
            if (entry.isDirectory()) {
                await this.copyDirectory(srcPath, dstPath, true);
            }
            else {
                await this.copyFile(srcPath, dstPath);
            }
        }
    }
    async movePath(sourcePath, destPath) {
        try {
            const sourceStats = await fs.stat(sourcePath);
            // Ensure destination directory exists
            const destDir = path.dirname(destPath);
            await fs.mkdir(destDir, { recursive: true });
            await fs.rename(sourcePath, destPath);
            return {
                content: [
                    {
                        type: "text",
                        text: `✅ Successfully moved: ${sourcePath} → ${destPath}\n` +
                            `📂 Type: ${sourceStats.isDirectory() ? 'Directory' : 'File'}`,
                    },
                ],
                isError: false,
            };
        }
        catch (error) {
            throw new ExecutionError(`Failed to move: ${error.message}`);
        }
    }
    async deletePath(filePath, recursive) {
        try {
            const stats = await fs.stat(filePath);
            if (stats.isDirectory()) {
                if (recursive) {
                    await fs.rm(filePath, { recursive: true, force: true });
                }
                else {
                    await fs.rmdir(filePath);
                }
            }
            else {
                await fs.unlink(filePath);
            }
            return {
                content: [
                    {
                        type: "text",
                        text: `✅ Successfully deleted: ${filePath}\n` +
                            `📂 Type: ${stats.isDirectory() ? 'Directory' : 'File'}\n` +
                            `🔄 Recursive: ${recursive ? 'Yes' : 'No'}`,
                    },
                ],
                isError: false,
            };
        }
        catch (error) {
            throw new ExecutionError(`Failed to delete: ${error.message}`);
        }
    }
    formatFileSize(bytes) {
        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        let size = bytes;
        let unitIndex = 0;
        while (size >= 1024 && unitIndex < units.length - 1) {
            size /= 1024;
            unitIndex++;
        }
        return `${size.toFixed(unitIndex > 0 ? 1 : 0)} ${units[unitIndex]}`;
    }
}
// Export singleton instance
export const fileSystemTool = new FileSystemTool();
