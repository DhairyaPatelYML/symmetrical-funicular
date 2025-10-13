/**
 * Tool Registry - Central Management of MCP Tools
 * 
 * This module provides a centralized registry for all MCP tools,
 * enabling dynamic tool discovery, registration, and execution.
 */

import { McpTool, ToolRegistry, McpToolResult } from '../types/index.js';
import { logger } from '../utils/logger.js';

// Import all tool implementations
import { cliTool } from './cli-tool.js';
import { gitTool } from './git-tool.js';
import { EnhancedGitToolFixed } from './enhanced-git-tool-fixed.js';
import { intelligentGitTool } from './intelligent-git-tool.js';
import { fileSystemTool } from './filesystem-tool.js';
import { processTool, systemInfoTool } from './system-tools.js';

// Circuit breaker state tracking
interface CircuitBreakerState {
  failures: number;
  lastFailureTime: number;
  state: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
}

export class ToolRegistryManager {
  private static instance: ToolRegistryManager;
  private tools: ToolRegistry = {};
  private circuitBreakers = new Map<string, CircuitBreakerState>();
  
  // Circuit breaker configuration
  private readonly FAILURE_THRESHOLD = 3;
  private readonly RECOVERY_TIME = 60000; // 1 minute
  private readonly HALF_OPEN_MAX_CALLS = 1;

  private constructor() {
    this.registerDefaultTools();
  }

  public static getInstance(): ToolRegistryManager {
    if (!ToolRegistryManager.instance) {
      ToolRegistryManager.instance = new ToolRegistryManager();
    }
    return ToolRegistryManager.instance;
  }

  /**
   * Register default tools
   */
  private registerDefaultTools(): void {
    logger.info('TOOL-REGISTRY', 'Registering default tools');

    // Register all tools
    this.registerTool(cliTool);
    this.registerTool(gitTool);
    const enhancedGitTool = new EnhancedGitToolFixed();
    this.registerTool(enhancedGitTool); // Smart Git operations with auto-recovery - FIXED VERSION
    this.registerTool(intelligentGitTool); // REAL intelligent Git with GitHub API integration
    this.registerTool(fileSystemTool);
    this.registerTool(processTool);
    this.registerTool(systemInfoTool);

    logger.info('TOOL-REGISTRY', `Registered ${Object.keys(this.tools).length} tools`, {
      tools: Object.keys(this.tools)
    });
  }

  /**
   * Register a single tool
   */
  public registerTool(tool: any): void {
    const mcpTool: McpTool = {
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      handler: tool.execute.bind(tool),
    };

    this.tools[tool.name] = mcpTool;
    logger.debug('TOOL-REGISTRY', `Registered tool: ${tool.name}`);
  }

  /**
   * Unregister a tool
   */
  public unregisterTool(toolName: string): boolean {
    if (this.tools[toolName]) {
      delete this.tools[toolName];
      logger.info('TOOL-REGISTRY', `Unregistered tool: ${toolName}`);
      return true;
    }
    return false;
  }

  /**
   * Get all registered tools
   */
  public getAllTools(): ToolRegistry {
    return { ...this.tools };
  }

  /**
   * Get a specific tool
   */
  public getTool(toolName: string): McpTool | undefined {
    return this.tools[toolName];
  }

  /**
   * Check if a tool exists
   */
  public hasTool(toolName: string): boolean {
    return toolName in this.tools;
  }

  /**
   * Get list of tool names
   */
  public getToolNames(): string[] {
    return Object.keys(this.tools);
  }

  /**
   * Execute a tool with circuit breaker protection
   */
  public async executeTool(toolName: string, args: any): Promise<McpToolResult> {
    const tool = this.tools[toolName];
    
    if (!tool) {
      logger.error('TOOL-REGISTRY', `Tool not found: ${toolName}`);
      return {
        content: [
          {
            type: "text",
            text: `❌ Tool not found: ${toolName}. Available tools: ${this.getToolNames().join(', ')}`,
          },
        ],
        isError: true,
      };
    }

    // Check circuit breaker
    const circuitState = this.getCircuitBreakerState(toolName);
    if (circuitState === 'OPEN') {
      logger.warn('TOOL-REGISTRY', `Tool ${toolName} circuit breaker is OPEN - execution blocked`);
      return {
        content: [
          {
            type: "text",
            text: `🚫 Tool ${toolName} is temporarily disabled due to recent failures. Please try again later.`,
          },
        ],
        isError: true,
        metadata: {
          command: toolName,
          circuitBreakerState: 'OPEN'
        },
      };
    }

    const startTime = Date.now();
    try {
      logger.debug('TOOL-REGISTRY', `Executing tool: ${toolName}`, { args, circuitState });
      
      const result = await tool.handler(args);
      
      const executionTime = Date.now() - startTime;
      
      // Record success
      if (!result.isError) {
        this.recordSuccess(toolName);
      } else {
        this.recordFailure(toolName);
      }
      
      logger.debug('TOOL-REGISTRY', `Tool execution completed: ${toolName}`, {
        success: !result.isError,
        executionTime,
        circuitState: this.getCircuitBreakerState(toolName)
      });
      
      return result;
      
    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Record failure for circuit breaker
      this.recordFailure(toolName);
      
      logger.error('TOOL-REGISTRY', `Tool execution failed: ${toolName}`, error as Error, { 
        args, 
        executionTime,
        circuitState: this.getCircuitBreakerState(toolName)
      });
      
      return {
        content: [
          {
            type: "text",
            text: `❌ Tool execution failed: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
        metadata: {
          command: toolName,
          executionTime,
          circuitBreakerState: this.getCircuitBreakerState(toolName)
        },
      };
    }
  }

  /**
   * Get tools formatted for MCP list_tools response
   */
  public getToolsForMcp() {
    return Object.values(this.tools).map(tool => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }));
  }

  /**
   * Get tool statistics
   */
  public getStats() {
    const tools = Object.values(this.tools);
    
    return {
      totalTools: tools.length,
      toolsByCategory: this.groupToolsByCategory(),
      toolNames: this.getToolNames(),
    };
  }

  /**
   * Group tools by category for better organization
   */
  private groupToolsByCategory(): Record<string, string[]> {
    const categories: Record<string, string[]> = {
      'System': [],
      'Development': [],
      'File Management': [],
      'Process Management': [],
      'Other': [],
    };

    Object.values(this.tools).forEach(tool => {
      if (tool.name.includes('git')) {
        categories['Development'].push(tool.name);
      } else if (tool.name.includes('filesystem') || tool.name.includes('file')) {
        categories['File Management'].push(tool.name);
      } else if (tool.name.includes('process') || tool.name.includes('system')) {
        categories['Process Management'].push(tool.name);
      } else if (tool.name.includes('cli') || tool.name.includes('command')) {
        categories['System'].push(tool.name);
      } else {
        categories['Other'].push(tool.name);
      }
    });

    // Remove empty categories
    Object.keys(categories).forEach(key => {
      if (categories[key].length === 0) {
        delete categories[key];
      }
    });

    return categories;
  }

  /**
   * Circuit breaker methods
   */
  private getCircuitBreakerState(toolName: string): 'CLOSED' | 'OPEN' | 'HALF_OPEN' {
    const breaker = this.circuitBreakers.get(toolName);
    if (!breaker) {
      // Initialize circuit breaker for new tool
      this.circuitBreakers.set(toolName, {
        failures: 0,
        lastFailureTime: 0,
        state: 'CLOSED'
      });
      return 'CLOSED';
    }

    const now = Date.now();
    
    // Check if we should transition from OPEN to HALF_OPEN
    if (breaker.state === 'OPEN' && now - breaker.lastFailureTime > this.RECOVERY_TIME) {
      breaker.state = 'HALF_OPEN';
      logger.info('TOOL-REGISTRY', `Circuit breaker for ${toolName} transitioning to HALF_OPEN`);
    }
    
    return breaker.state;
  }

  private recordSuccess(toolName: string): void {
    const breaker = this.circuitBreakers.get(toolName);
    if (breaker) {
      // Reset failure count on success
      breaker.failures = 0;
      if (breaker.state === 'HALF_OPEN') {
        breaker.state = 'CLOSED';
        logger.info('TOOL-REGISTRY', `Circuit breaker for ${toolName} reset to CLOSED after successful execution`);
      }
    }
  }

  private recordFailure(toolName: string): void {
    let breaker = this.circuitBreakers.get(toolName);
    if (!breaker) {
      breaker = { failures: 0, lastFailureTime: 0, state: 'CLOSED' };
      this.circuitBreakers.set(toolName, breaker);
    }

    breaker.failures++;
    breaker.lastFailureTime = Date.now();

    // Transition to OPEN if threshold exceeded
    if (breaker.failures >= this.FAILURE_THRESHOLD && breaker.state !== 'OPEN') {
      breaker.state = 'OPEN';
      logger.warn('TOOL-REGISTRY', `Circuit breaker for ${toolName} OPENED after ${breaker.failures} failures`);
    }
  }

  /**
   * Get circuit breaker status for monitoring
   */
  public getCircuitBreakerStatus(): Record<string, CircuitBreakerState> {
    const status: Record<string, CircuitBreakerState> = {};
    this.circuitBreakers.forEach((state, toolName) => {
      status[toolName] = { ...state };
    });
    return status;
  }

  /**
   * Manually reset a circuit breaker (for admin operations)
   */
  public resetCircuitBreaker(toolName: string): boolean {
    const breaker = this.circuitBreakers.get(toolName);
    if (breaker) {
      breaker.failures = 0;
      breaker.state = 'CLOSED';
      logger.info('TOOL-REGISTRY', `Circuit breaker for ${toolName} manually reset`);
      return true;
    }
    return false;
  }

  /**
   * Validate tool definition
   */
  public validateTool(tool: any): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!tool.name || typeof tool.name !== 'string') {
      errors.push('Tool must have a valid name');
    }

    if (!tool.description || typeof tool.description !== 'string') {
      errors.push('Tool must have a valid description');
    }

    if (!tool.inputSchema || typeof tool.inputSchema !== 'object') {
      errors.push('Tool must have a valid inputSchema');
    }

    if (!tool.execute || typeof tool.execute !== 'function') {
      errors.push('Tool must have a valid execute function');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

// Export singleton instance
export const toolRegistry = ToolRegistryManager.getInstance();

// Export all tools for direct access
export {
  cliTool,
  gitTool,
  fileSystemTool,
  processTool,
  systemInfoTool,
};

// Convenience functions
export const getAllTools = () => toolRegistry.getAllTools();
export const getTool = (name: string) => toolRegistry.getTool(name);
export const executeTool = (name: string, args: any) => toolRegistry.executeTool(name, args);
export const getToolStats = () => toolRegistry.getStats();