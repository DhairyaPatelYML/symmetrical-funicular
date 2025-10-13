/**
 * Enhanced Health Check System
 * 
 * Provides comprehensive health monitoring that goes beyond process existence
 * to test actual tool functionality and server responsiveness.
 */

import { logger } from './logger.js';
import { toolRegistry } from '../tools/index.js';
import { executeSimple } from './command-executor.js';

export interface HealthCheckResult {
  healthy: boolean;
  timestamp: string;
  checks: {
    processAlive: boolean;
    toolRegistry: boolean;
    basicTools: HealthCheckDetail[];
    circuitBreakers: Record<string, any>;
  };
  summary: {
    totalChecks: number;
    passedChecks: number;
    failedChecks: number;
    healthScore: number; // 0-100
  };
}

export interface HealthCheckDetail {
  name: string;
  status: 'PASS' | 'FAIL' | 'TIMEOUT';
  duration: number;
  error?: string;
}

export class HealthChecker {
  private static instance: HealthChecker;

  private constructor() {}

  public static getInstance(): HealthChecker {
    if (!HealthChecker.instance) {
      HealthChecker.instance = new HealthChecker();
    }
    return HealthChecker.instance;
  }

  /**
   * Perform comprehensive health check
   */
  public async performHealthCheck(): Promise<HealthCheckResult> {
    const startTime = Date.now();
    logger.debug('HEALTH-CHECKER', 'Starting comprehensive health check');

    const checks = {
      processAlive: this.checkProcessAlive(),
      toolRegistry: this.checkToolRegistry(),
      basicTools: await this.checkBasicToolFunctionality(),
      circuitBreakers: toolRegistry.getCircuitBreakerStatus(),
    };

    // Calculate health score
    const totalChecks = 2 + checks.basicTools.length; // processAlive + toolRegistry + basicTools
    let passedChecks = (checks.processAlive ? 1 : 0) + (checks.toolRegistry ? 1 : 0);
    passedChecks += checks.basicTools.filter(check => check.status === 'PASS').length;

    const healthScore = Math.round((passedChecks / totalChecks) * 100);
    const healthy = healthScore >= 80; // 80% threshold

    const result: HealthCheckResult = {
      healthy,
      timestamp: new Date().toISOString(),
      checks,
      summary: {
        totalChecks,
        passedChecks,
        failedChecks: totalChecks - passedChecks,
        healthScore,
      },
    };

    const duration = Date.now() - startTime;
    logger.info('HEALTH-CHECKER', `Health check completed in ${duration}ms`, {
      healthy,
      healthScore,
      duration
    });

    return result;
  }

  /**
   * Quick health check for monitoring endpoints
   */
  public async quickHealthCheck(): Promise<{ healthy: boolean; score: number }> {
    try {
      // Quick checks that should complete in under 1 second
      const processAlive = this.checkProcessAlive();
      const toolRegistryHealthy = this.checkToolRegistry();
      
      // Check if any circuit breakers are open
      const breakerStatus = toolRegistry.getCircuitBreakerStatus();
      const openBreakers = Object.values(breakerStatus).filter(state => state.state === 'OPEN').length;
      
      const score = processAlive && toolRegistryHealthy ? (openBreakers > 0 ? 70 : 100) : 0;
      
      return {
        healthy: score >= 80,
        score
      };
    } catch (error) {
      logger.error('HEALTH-CHECKER', 'Quick health check failed', error as Error);
      return { healthy: false, score: 0 };
    }
  }

  /**
   * Check if the main process is alive and responsive
   */
  private checkProcessAlive(): boolean {
    try {
      // Check memory usage as a proxy for process health
      const memUsage = process.memoryUsage();
      const heapUsedMB = Math.round(memUsage.heapUsed / 1024 / 1024);
      
      // Consider unhealthy if using more than 500MB heap
      const healthy = heapUsedMB < 500;
      
      logger.debug('HEALTH-CHECKER', 'Process alive check', { 
        heapUsedMB, 
        healthy,
        pid: process.pid,
        uptime: process.uptime()
      });
      
      return healthy;
    } catch (error) {
      logger.error('HEALTH-CHECKER', 'Process alive check failed', error as Error);
      return false;
    }
  }

  /**
   * Check tool registry health
   */
  private checkToolRegistry(): boolean {
    try {
      const tools = toolRegistry.getToolNames();
      const stats = toolRegistry.getStats();
      
      const healthy = tools.length >= 5; // Should have at least 5 tools
      
      logger.debug('HEALTH-CHECKER', 'Tool registry check', {
        toolCount: tools.length,
        healthy,
        stats
      });
      
      return healthy;
    } catch (error) {
      logger.error('HEALTH-CHECKER', 'Tool registry check failed', error as Error);
      return false;
    }
  }

  /**
   * Test basic functionality of critical tools
   */
  private async checkBasicToolFunctionality(): Promise<HealthCheckDetail[]> {
    const checks: HealthCheckDetail[] = [];

    // Test system_info tool (should be fast and safe)
    checks.push(await this.testTool('system_info', { category: 'os' }));

    // Test filesystem tool (safe read operation)
    checks.push(await this.testTool('filesystem', { operation: 'stat', path: '.' }));

    // Test CLI tool with safe command
    checks.push(await this.testTool('cli_execute', { command: 'echo', args: ['health-check'] }));

    return checks;
  }

  /**
   * Test individual tool with timeout
   */
  private async testTool(toolName: string, args: any): Promise<HealthCheckDetail> {
    const startTime = Date.now();
    const timeout = 5000; // 5 second timeout for health checks

    try {
      // Create a timeout promise
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Health check timeout')), timeout);
      });

      // Race between tool execution and timeout
      const result = await Promise.race([
        toolRegistry.executeTool(toolName, args),
        timeoutPromise
      ]);

      const duration = Date.now() - startTime;

      if (result.isError) {
        return {
          name: toolName,
          status: 'FAIL',
          duration,
          error: result.content[0]?.text || 'Unknown error'
        };
      }

      return {
        name: toolName,
        status: 'PASS',
        duration
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      const isTimeout = duration >= timeout - 100; // Account for timing variance

      return {
        name: toolName,
        status: isTimeout ? 'TIMEOUT' : 'FAIL',
        duration,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Monitor health over time (for alerting)
   */
  public async monitorHealth(): Promise<void> {
    try {
      const health = await this.quickHealthCheck();
      
      if (!health.healthy) {
        logger.warn('HEALTH-CHECKER', 'Health monitor detected unhealthy state', {
          score: health.score,
          timestamp: new Date().toISOString()
        });
        
        // Could trigger alerts here
        this.triggerHealthAlert(health);
      }
    } catch (error) {
      logger.error('HEALTH-CHECKER', 'Health monitoring failed', error as Error);
    }
  }

  /**
   * Trigger health alerts (placeholder for future integration)
   */
  private triggerHealthAlert(health: { healthy: boolean; score: number }): void {
    logger.error('HEALTH-CHECKER', `HEALTH ALERT: Server unhealthy (score: ${health.score})`, {
      timestamp: new Date().toISOString(),
      health
    });
    
    // Future: Send alerts to monitoring systems
    // - Email notifications
    // - Slack/Teams webhooks  
    // - Metrics systems (Prometheus, etc.)
  }
}

// Export singleton instance
export const healthChecker = HealthChecker.getInstance();

// Auto-monitor health every 60 seconds
setInterval(() => {
  healthChecker.monitorHealth().catch(error => {
    logger.error('HEALTH-CHECKER', 'Background health monitoring failed', error as Error);
  });
}, 60000);