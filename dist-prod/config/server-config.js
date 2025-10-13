/**
 * Server Configuration Management
 *
 * Centralized configuration for the MCP CLI Server with environment variable support,
 * security settings, and runtime configuration management.
 */
import path from 'path';
import os from 'os';
/**
 * Default server configuration
 */
export const DEFAULT_CONFIG = {
    name: "mcp-cli-server",
    version: "1.0.0",
    capabilities: {
        tools: {
            listChanged: true,
        },
        resources: {
            subscribe: true,
            listChanged: true,
        },
        prompts: {
            listChanged: true,
        },
    },
    security: {
        blockedCommands: [
            'rm -rf', 'del /f', 'format', 'shutdown', 'reboot',
            'mkfs', 'dd if=', 'chmod 777', 'chown root',
            'sudo rm', 'sudo del', 'powershell -Command "Remove-Item"'
        ],
        allowedDirectories: [
            process.cwd(),
            os.homedir(),
            os.tmpdir(),
            'C:\\Temp',
            '/tmp',
            '/var/tmp'
        ],
        maxExecutionTime: 30000, // 30 seconds default (was 5 minutes - too long based on analysis)
    },
    logging: {
        level: 'info',
        enableFileLogging: false,
        logDirectory: path.join(process.cwd(), 'logs'),
    },
};
/**
 * Environment-based configuration loader
 */
export class ConfigLoader {
    config;
    constructor() {
        this.config = this.loadConfig();
    }
    /**
     * Load configuration from environment variables and defaults
     */
    loadConfig() {
        const config = { ...DEFAULT_CONFIG };
        // Server identification
        config.name = process.env.MCP_SERVER_NAME || config.name;
        config.version = process.env.MCP_SERVER_VERSION || config.version;
        // Security settings
        if (process.env.MCP_BLOCKED_COMMANDS) {
            config.security.blockedCommands = process.env.MCP_BLOCKED_COMMANDS.split(',');
        }
        if (process.env.MCP_ALLOWED_DIRECTORIES) {
            config.security.allowedDirectories = process.env.MCP_ALLOWED_DIRECTORIES.split(',');
        }
        if (process.env.MCP_MAX_EXECUTION_TIME) {
            config.security.maxExecutionTime = parseInt(process.env.MCP_MAX_EXECUTION_TIME, 10);
        }
        // Logging settings
        if (process.env.MCP_LOG_LEVEL) {
            config.logging.level = process.env.MCP_LOG_LEVEL;
        }
        if (process.env.MCP_ENABLE_FILE_LOGGING) {
            config.logging.enableFileLogging = process.env.MCP_ENABLE_FILE_LOGGING === 'true';
        }
        if (process.env.MCP_LOG_DIRECTORY) {
            config.logging.logDirectory = process.env.MCP_LOG_DIRECTORY;
        }
        return config;
    }
    /**
     * Get the current configuration
     */
    getConfig() {
        return this.config;
    }
    /**
     * Update configuration at runtime
     */
    updateConfig(updates) {
        this.config = { ...this.config, ...updates };
    }
    /**
     * Validate if a command is allowed based on security settings
     */
    isCommandAllowed(command) {
        return !this.config.security.blockedCommands.some(blocked => command.toLowerCase().includes(blocked.toLowerCase()));
    }
    /**
     * Validate if a directory path is allowed
     */
    isDirectoryAllowed(dirPath) {
        const normalizedPath = path.resolve(dirPath);
        return this.config.security.allowedDirectories.some(allowed => normalizedPath.startsWith(path.resolve(allowed)));
    }
    /**
     * Get the maximum execution time for commands
     */
    getMaxExecutionTime() {
        return this.config.security.maxExecutionTime;
    }
    /**
     * Get logging configuration
     */
    getLoggingConfig() {
        return this.config.logging;
    }
    /**
     * Get server capabilities
     */
    getCapabilities() {
        return this.config.capabilities;
    }
}
/**
 * Singleton configuration instance
 */
export const configLoader = new ConfigLoader();
/**
 * Convenience function to get the current configuration
 */
export const getConfig = () => configLoader.getConfig();
/**
 * Environment variable validation and setup
 */
export const validateEnvironment = () => {
    const required = ['NODE_ENV'];
    const missing = required.filter(key => !process.env[key]);
    if (missing.length > 0) {
        console.warn(`[Config] Missing optional environment variables: ${missing.join(', ')}`);
    }
    // Set defaults for missing environment variables
    if (!process.env.NODE_ENV) {
        process.env.NODE_ENV = 'development';
    }
    console.log(`[Config] Running in ${process.env.NODE_ENV} mode`);
};
//# sourceMappingURL=server-config.js.map