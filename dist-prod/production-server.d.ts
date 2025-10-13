#!/usr/bin/env node
/**
 * Production MCP CLI Server - Clean Entry Point
 *
 * This is the production-ready entry point that only imports working components
 * and provides a stable, compiled MCP server with intelligent Git operations.
 */
/**
 * Production MCP Server Class
 */
export declare class ProductionMcpServer {
    private server;
    private tools;
    constructor();
    private registerTools;
    private setupHandlers;
    start(): Promise<void>;
}
export default ProductionMcpServer;
