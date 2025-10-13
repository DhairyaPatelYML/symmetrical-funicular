/**
 * Server Configuration Management
 *
 * Centralized configuration for the MCP CLI Server with environment variable support,
 * security settings, and runtime configuration management.
 */
import { ServerConfig } from '../types/index.js';
/**
 * Default server configuration
 */
export declare const DEFAULT_CONFIG: ServerConfig;
/**
 * Environment-based configuration loader
 */
export declare class ConfigLoader {
    private config;
    constructor();
    /**
     * Load configuration from environment variables and defaults
     */
    private loadConfig;
    /**
     * Get the current configuration
     */
    getConfig(): ServerConfig;
    /**
     * Update configuration at runtime
     */
    updateConfig(updates: Partial<ServerConfig>): void;
    /**
     * Validate if a command is allowed based on security settings
     */
    isCommandAllowed(command: string): boolean;
    /**
     * Validate if a directory path is allowed
     */
    isDirectoryAllowed(dirPath: string): boolean;
    /**
     * Get the maximum execution time for commands
     */
    getMaxExecutionTime(): number;
    /**
     * Get logging configuration
     */
    getLoggingConfig(): {
        level: "debug" | "info" | "warn" | "error";
        enableFileLogging: boolean;
        logDirectory: string;
    };
    /**
     * Get server capabilities
     */
    getCapabilities(): {
        tools: {
            listChanged: boolean;
        };
        resources: {
            subscribe: boolean;
            listChanged: boolean;
        };
        prompts: {
            listChanged: boolean;
        };
    };
}
/**
 * Singleton configuration instance
 */
export declare const configLoader: ConfigLoader;
/**
 * Convenience function to get the current configuration
 */
export declare const getConfig: () => ServerConfig;
/**
 * Environment variable validation and setup
 */
export declare const validateEnvironment: () => void;
//# sourceMappingURL=server-config.d.ts.map