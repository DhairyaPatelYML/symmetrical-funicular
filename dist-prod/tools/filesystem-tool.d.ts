/**
 * File System Operations Tool
 *
 * Provides comprehensive file system operations including reading, writing,
 * listing, copying, moving files and directories with proper error handling.
 */
import { FileSystemArgs, McpToolResult } from '../types/index.js';
export declare class FileSystemTool {
    readonly name = "filesystem";
    readonly description = "File system operations for reading, writing, and managing files";
    readonly inputSchema: {
        type: "object";
        properties: {
            operation: {
                type: string;
                enum: string[];
                description: string;
            };
            path: {
                type: string;
                description: string;
            };
            content: {
                type: string;
                description: string;
            };
            encoding: {
                type: string;
                description: string;
                default: string;
            };
            recursive: {
                type: string;
                description: string;
                default: boolean;
            };
            destination: {
                type: string;
                description: string;
            };
        };
        required: string[];
    };
    execute(args: FileSystemArgs): Promise<McpToolResult>;
    private validatePath;
    private readFile;
    private writeFile;
    private listDirectory;
    private getDirectoryEntries;
    private formatDirectoryListing;
    private getFileStats;
    private formatFileStats;
    private createDirectory;
    private removeDirectory;
    private copyPath;
    private copyFile;
    private copyDirectory;
    private movePath;
    private deletePath;
    private formatFileSize;
}
export declare const fileSystemTool: FileSystemTool;
