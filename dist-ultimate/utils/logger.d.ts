/**
 * Logging Utility for MCP CLI Server
 *
 * Provides structured logging with different levels, file logging support,
 * and integration with the server configuration.
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export declare class Logger {
    private static instance;
    private logQueue;
    private isWriting;
    private constructor();
    static getInstance(): Logger;
    private ensureLogDirectory;
    private formatMessage;
    private shouldLog;
    private writeToFile;
    private log;
    private processLogQueue;
    debug(component: string, message: string, data?: any): void;
    info(component: string, message: string, data?: any): void;
    warn(component: string, message: string, data?: any): void;
    error(component: string, message: string, error?: Error, data?: any): void;
    flush(): Promise<void>;
}
export declare const logger: Logger;
export declare const logServer: (level: LogLevel, message: string, data?: any, error?: Error) => void;
export declare const logTool: (level: LogLevel, toolName: string, message: string, data?: any, error?: Error) => void;
export declare const logHandler: (level: LogLevel, handlerName: string, message: string, data?: any, error?: Error) => void;
//# sourceMappingURL=logger.d.ts.map