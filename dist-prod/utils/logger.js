/**
 * Logging Utility for MCP CLI Server
 *
 * Provides structured logging with different levels, file logging support,
 * and integration with the server configuration.
 */
import { promises as fs } from 'fs';
import path from 'path';
import { configLoader } from '../config/server-config.js';
export class Logger {
    static instance;
    logQueue = [];
    isWriting = false;
    constructor() {
        // Ensure log directory exists
        this.ensureLogDirectory();
    }
    static getInstance() {
        if (!Logger.instance) {
            Logger.instance = new Logger();
        }
        return Logger.instance;
    }
    async ensureLogDirectory() {
        const config = configLoader.getLoggingConfig();
        if (config.enableFileLogging) {
            try {
                await fs.mkdir(config.logDirectory, { recursive: true });
            }
            catch (error) {
                console.error(`[Logger] Failed to create log directory: ${error}`);
            }
        }
    }
    formatMessage(entry) {
        const timestamp = new Date(entry.timestamp).toISOString();
        const level = entry.level.toUpperCase().padEnd(5);
        const component = entry.component.padEnd(12);
        let message = `${timestamp} [${level}] ${component} ${entry.message}`;
        if (entry.data) {
            message += `\nData: ${JSON.stringify(entry.data, null, 2)}`;
        }
        if (entry.error) {
            message += `\nError: ${entry.error.name}: ${entry.error.message}`;
            if (entry.error.stack) {
                message += `\nStack: ${entry.error.stack}`;
            }
        }
        return message;
    }
    shouldLog(level) {
        const config = configLoader.getLoggingConfig();
        const levels = ['debug', 'info', 'warn', 'error'];
        const configLevelIndex = levels.indexOf(config.level);
        const currentLevelIndex = levels.indexOf(level);
        return currentLevelIndex >= configLevelIndex;
    }
    async writeToFile(entry) {
        const config = configLoader.getLoggingConfig();
        if (!config.enableFileLogging)
            return;
        const logFileName = `mcp-server-${new Date().toISOString().split('T')[0]}.log`;
        const logFilePath = path.join(config.logDirectory, logFileName);
        const logMessage = this.formatMessage(entry) + '\n';
        try {
            await fs.appendFile(logFilePath, logMessage, 'utf8');
        }
        catch (error) {
            console.error(`[Logger] Failed to write to log file: ${error}`);
        }
    }
    log(level, component, message, data, error) {
        if (!this.shouldLog(level))
            return;
        const entry = {
            timestamp: new Date().toISOString(),
            level,
            component,
            message,
            data,
            error
        };
        // Console output
        const formattedMessage = this.formatMessage(entry);
        switch (level) {
            case 'debug':
                console.debug(formattedMessage);
                break;
            case 'info':
                console.info(formattedMessage);
                break;
            case 'warn':
                console.warn(formattedMessage);
                break;
            case 'error':
                console.error(formattedMessage);
                break;
        }
        // File logging (async)
        this.logQueue.push(entry);
        this.processLogQueue();
    }
    async processLogQueue() {
        if (this.isWriting || this.logQueue.length === 0)
            return;
        this.isWriting = true;
        while (this.logQueue.length > 0) {
            const entry = this.logQueue.shift();
            if (entry) {
                await this.writeToFile(entry);
            }
        }
        this.isWriting = false;
    }
    debug(component, message, data) {
        this.log('debug', component, message, data);
    }
    info(component, message, data) {
        this.log('info', component, message, data);
    }
    warn(component, message, data) {
        this.log('warn', component, message, data);
    }
    error(component, message, error, data) {
        this.log('error', component, message, data, error);
    }
    async flush() {
        await this.processLogQueue();
    }
}
// Singleton logger instance
export const logger = Logger.getInstance();
// Convenience functions for common components
export const logServer = (level, message, data, error) => logger[level]('SERVER', message, data || error);
export const logTool = (level, toolName, message, data, error) => logger[level](`TOOL:${toolName.toUpperCase()}`, message, data || error);
export const logHandler = (level, handlerName, message, data, error) => logger[level](`HANDLER:${handlerName.toUpperCase()}`, message, data || error);
//# sourceMappingURL=logger.js.map