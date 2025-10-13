/**
 * Logging Utility for MCP CLI Server
 * 
 * Provides structured logging with different levels, file logging support,
 * and integration with the server configuration.
 */

import { promises as fs } from 'fs';
import path from 'path';
import { configLoader } from '../config/server-config.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  component: string;
  message: string;
  data?: any;
  error?: Error;
}

export class Logger {
  private static instance: Logger;
  private logQueue: LogEntry[] = [];
  private isWriting = false;

  private constructor() {
    // Ensure log directory exists
    this.ensureLogDirectory();
  }

  public static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  private async ensureLogDirectory(): Promise<void> {
    const config = configLoader.getLoggingConfig();
    if (config.enableFileLogging) {
      try {
        await fs.mkdir(config.logDirectory, { recursive: true });
      } catch (error) {
        console.error(`[Logger] Failed to create log directory: ${error}`);
      }
    }
  }

  private formatMessage(entry: LogEntry): string {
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

  private shouldLog(level: LogLevel): boolean {
    const config = configLoader.getLoggingConfig();
    const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
    const configLevelIndex = levels.indexOf(config.level);
    const currentLevelIndex = levels.indexOf(level);
    
    return currentLevelIndex >= configLevelIndex;
  }

  private async writeToFile(entry: LogEntry): Promise<void> {
    const config = configLoader.getLoggingConfig();
    if (!config.enableFileLogging) return;

    const logFileName = `mcp-server-${new Date().toISOString().split('T')[0]}.log`;
    const logFilePath = path.join(config.logDirectory, logFileName);
    const logMessage = this.formatMessage(entry) + '\n';

    try {
      await fs.appendFile(logFilePath, logMessage, 'utf8');
    } catch (error) {
      console.error(`[Logger] Failed to write to log file: ${error}`);
    }
  }

  private log(level: LogLevel, component: string, message: string, data?: any, error?: Error): void {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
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

  private async processLogQueue(): Promise<void> {
    if (this.isWriting || this.logQueue.length === 0) return;

    this.isWriting = true;
    
    while (this.logQueue.length > 0) {
      const entry = this.logQueue.shift();
      if (entry) {
        await this.writeToFile(entry);
      }
    }
    
    this.isWriting = false;
  }

  public debug(component: string, message: string, data?: any): void {
    this.log('debug', component, message, data);
  }

  public info(component: string, message: string, data?: any): void {
    this.log('info', component, message, data);
  }

  public warn(component: string, message: string, data?: any): void {
    this.log('warn', component, message, data);
  }

  public error(component: string, message: string, error?: Error, data?: any): void {
    this.log('error', component, message, data, error);
  }

  public async flush(): Promise<void> {
    await this.processLogQueue();
  }
}

// Singleton logger instance
export const logger = Logger.getInstance();

// Convenience functions for common components
export const logServer = (level: LogLevel, message: string, data?: any, error?: Error) => 
  logger[level]('SERVER', message, data || error);

export const logTool = (level: LogLevel, toolName: string, message: string, data?: any, error?: Error) => 
  logger[level](`TOOL:${toolName.toUpperCase()}`, message, data || error);

export const logHandler = (level: LogLevel, handlerName: string, message: string, data?: any, error?: Error) => 
  logger[level](`HANDLER:${handlerName.toUpperCase()}`, message, data || error);