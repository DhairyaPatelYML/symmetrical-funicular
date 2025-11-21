#!/usr/bin/env -S npx tsx

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  InitializedNotificationSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { spawn } from "child_process";
import { z } from "zod";
import os from "os";
import { promises as fs } from "fs";

// Input validation schemas
const ExecuteCommandSchema = z.object({
  command: z.string().min(1, "Command cannot be empty"),
  args: z.array(z.string()).optional().default([]),
  timeout: z.number().min(1000).max(300000).optional().default(30000),
  workingDirectory: z.string().optional(),
});

const SystemInfoSchema = z.object({
  detailed: z.boolean().optional().default(false),
});

const GitOperationsSchema = z.object({
  operation: z.enum(['status', 'log', 'diff', 'branch', 'checkout', 'add', 'commit', 'push', 'pull', 'fetch', 'clone', 'remote', 'init', 'init_and_push', 'pull_and_push', 'setup_remote_and_pull']),
  repo_path: z.string().default('.'),
  options: z.record(z.any()).optional().default({}),
});

const PackageManagerSchema = z.object({
  manager: z.enum(['npm', 'yarn', 'pip', 'composer', 'dotnet']),
  operation: z.enum(['install', 'run', 'list', 'update', 'remove']),
  working_dir: z.string().default('.'),
  options: z.record(z.any()).optional().default({}),
});

const RunOperationsSchema = z.object({
  operation: z.enum(['command', 'build', 'test', 'dev_server', 'process_list', 'process_kill']),
  working_dir: z.string().optional(),
  options: z.record(z.any()).optional().default({}),
});

const DockerOperationsSchema = z.object({
  operation: z.enum(['ps', 'images', 'logs', 'exec', 'build', 'run', 'stop', 'compose']),
  options: z.record(z.any()).optional().default({}),
});

const NetworkOperationsSchema = z.object({
  operation: z.enum(['ping', 'curl', 'wget', 'port_scan', 'dns_lookup', 'network_info']),
  target: z.string().optional(),
  options: z.record(z.any()).optional().default({}),
});

// Security: Blocked dangerous commands
const BLOCKED_COMMANDS = new Set([
  'rm', 'del', 'rmdir', 'format', 'fdisk', 'mkfs',
  'dd', 'shutdown', 'reboot', 'halt', 'poweroff',
  'passwd', 'sudo', 'su', 'chmod', 'chown',
]);

// Security check
function isCommandSafe(command: string): { safe: boolean; reason?: string } {
  const baseCommand = command.toLowerCase().split(' ')[0].split(/[/\\]/).pop() || '';
  
  if (BLOCKED_COMMANDS.has(baseCommand)) {
    return { safe: false, reason: `Command '${baseCommand}' is blocked for security reasons` };
  }
  
  const dangerousPatterns = [/rm\s+.*-rf/i, /del\s+.*\/[sq]/i, /format\s+[a-z]:/i];
  if (dangerousPatterns.some(pattern => pattern.test(command))) {
    return { safe: false, reason: "Command contains dangerous patterns" };
  }
  
  return { safe: true };
}

// Operation-specific timeout configurations - Windows-optimized
const OPERATION_TIMEOUTS: Record<string, number> = {
  // Quick operations - responsive timeouts
  'process_list': 8000,     // 8 seconds (increased for Windows)
  'git_status': 12000,      // 12 seconds
  'git_log': 15000,         // 15 seconds
  'git_add': 20000,         // 20 seconds for git add (Windows file system slower)
  'git_commit': 25000,      // 25 seconds for git commit
  'git_init': 15000,        // 15 seconds for git init
  'git_remote': 20000,      // 20 seconds for git remote operations - FIXED: was too aggressive at 5s
  
  // Network operations - Windows-friendly timeouts
  'git_push': 60000,        // 60 seconds for git push
  'git_pull': 60000,        // 60 seconds for git pull
  'git_fetch': 45000,       // 45 seconds for git fetch
  'git_pull_and_push': 120000, // 120 seconds for combined operations
  
  // Medium operations - Windows consideration
  'npm_list': 20000,        // 20 seconds (Windows npm slower)
  'command': 35000,         // 35 seconds for generic commands
  
  // Long operations - Windows file system consideration
  'build': 180000,          // 3 minutes (Windows builds slower)
  'test': 180000,           // 3 minutes
  'npm_install': 420000,    // 7 minutes (Windows npm install slower)
  'npm_run': 150000,        // 2.5 minutes
  
  // Default - Windows-friendly
  'default': 25000          // 25 seconds
};

// Request queuing for preventing server lock-up - NON-BLOCKING IMPLEMENTATION
interface QueuedOperation {
  id: string;
  command: string;
  args: string[];
  workingDir: string;
  timeout?: number;
  operationType?: string;
  resolve: (result: any) => void;
  reject: (error: any) => void;
  startTime: number;
  cancelled?: boolean;
  abortController?: AbortController;
  isProtocolRequest?: boolean; // NEW: Mark protocol requests for priority handling
}

class NonBlockingRequestQueue {
  private toolQueue: QueuedOperation[] = [];
  private protocolRequests: Map<string, QueuedOperation> = new Map(); // NEW: Protocol requests handled separately
  private running = false;
  private currentOperation: QueuedOperation | null = null;
  private concurrentLimit = 3; // NEW: Allow multiple concurrent operations
  
  // NEW: Enhanced enqueue with protocol request fast-path
  async enqueue(operation: Omit<QueuedOperation, 'resolve' | 'reject' | 'startTime' | 'id'>): Promise<any> {
    return new Promise((resolve, reject) => {
      const queuedOp: QueuedOperation = {
        ...operation,
        id: `${Date.now()}-${Math.random()}`,
        resolve,
        reject,
        startTime: Date.now()
      };
      
      // CRITICAL FIX: Handle protocol requests immediately without queuing
      if (operation.isProtocolRequest) {
        console.error(`[PROTOCOL-FAST] Handling protocol request immediately: ${queuedOp.command}`);
        this.protocolRequests.set(queuedOp.id, queuedOp);
        this.executeProtocolRequest(queuedOp);
        return;
      }
      
      // Tool execution requests go to queue
      this.toolQueue.push(queuedOp);
      console.error(`[QUEUE] Added tool operation ${queuedOp.command} to queue (size: ${this.toolQueue.length})`);
      
      this.processQueue();
    });
  }
  
  // NEW: Fast-path execution for protocol requests
  private async executeProtocolRequest(operation: QueuedOperation): Promise<void> {
    try {
      console.error(`[PROTOCOL-EXEC] Executing protocol request: ${operation.command}`);
      const result = await this.executeDirectly(operation);
      operation.resolve(result);
      this.protocolRequests.delete(operation.id);
    } catch (error) {
      console.error(`[PROTOCOL-ERROR] Protocol request failed:`, error);
      operation.reject(error);
      this.protocolRequests.delete(operation.id);
    }
  }
  
  // NEW: Non-blocking queue processing with concurrent execution
  private async processQueue(): Promise<void> {
    if (this.running || this.toolQueue.length === 0) {
      return;
    }
    
    this.running = true;
    
    // Process multiple operations concurrently (up to limit)
    const promises: Promise<void>[] = [];
    
    while (this.toolQueue.length > 0 && promises.length < this.concurrentLimit) {
      const operation = this.toolQueue.shift()!;
      
      // Check if operation was cancelled before execution
      if (operation.cancelled) {
        console.error(`[QUEUE] Skipping cancelled operation: ${operation.command}`);
        continue;
      }
      
      // Create abort controller for this operation
      operation.abortController = new AbortController();
      
      // Execute operation concurrently
      const executionPromise = this.executeOperationAsync(operation);
      promises.push(executionPromise);
    }
    
    // Wait for at least one operation to complete, then continue processing
    if (promises.length > 0) {
      try {
        await Promise.race(promises); // Wait for first completion
      } catch (error) {
        console.error(`[QUEUE] Error in concurrent execution:`, error);
      }
      
      // Continue processing if there are more items
      if (this.toolQueue.length > 0) {
        setImmediate(() => this.processQueue());
      }
    }
    
    this.running = false;
  }
  
  // NEW: Async operation execution wrapper
  private async executeOperationAsync(operation: QueuedOperation): Promise<void> {
    try {
      console.error(`[QUEUE] Processing ${operation.command} concurrently (queue remaining: ${this.toolQueue.length})`);
      const result = await this.executeDirectly(operation);
      
      // Check if cancelled during execution
      if (operation.cancelled) {
        console.error(`[QUEUE] Operation was cancelled during execution: ${operation.command}`);
        operation.reject(new Error(`Operation cancelled: ${operation.command}`));
      } else {
        operation.resolve(result);
      }
    } catch (error) {
      if (operation.cancelled) {
        console.error(`[QUEUE] Cancelled operation ${operation.command} threw error:`, error);
        operation.reject(new Error(`Operation cancelled: ${operation.command}`));
      } else {
        console.error(`[QUEUE] Operation ${operation.command} failed:`, error);
        operation.reject(error);
      }
    }
  }
  
  private async executeDirectly(operation: QueuedOperation): Promise<any> {
    // Direct execution with enhanced isolation
    return executeCommandDirect(
      operation.command,
      operation.args,
      operation.workingDir,
      operation.timeout,
      operation.operationType,
      operation.abortController
    );
  }
  
  // NEW: Enhanced queue status including protocol requests
  getQueueStatus(): { toolQueueSize: number; protocolRequestsCount: number; currentOperation: string | null; running: boolean } {
    return {
      toolQueueSize: this.toolQueue.length,
      protocolRequestsCount: this.protocolRequests.size,
      currentOperation: this.currentOperation?.command || null,
      running: this.running
    };
  }
  
  // NEW: Enhanced cancellation for both tool and protocol requests
  cancelOperation(operationId: string): boolean {
    // Check protocol requests first
    const protocolRequest = this.protocolRequests.get(operationId);
    if (protocolRequest) {
      protocolRequest.cancelled = true;
      protocolRequest.abortController?.abort();
      protocolRequest.reject(new Error(`Protocol request cancelled: ${protocolRequest.command}`));
      this.protocolRequests.delete(operationId);
      console.error(`[PROTOCOL-CANCEL] Cancelled protocol request: ${protocolRequest.command}`);
      return true;
    }
    
    // Check if it's the currently running operation
    if (this.currentOperation?.id === operationId) {
      this.currentOperation.cancelled = true;
      this.currentOperation.abortController?.abort();
      console.error(`[QUEUE] Cancelled running operation: ${this.currentOperation.command}`);
      return true;
    }
    
    // Check if it's in the tool queue
    const operationIndex = this.toolQueue.findIndex(op => op.id === operationId);
    if (operationIndex !== -1) {
      const operation = this.toolQueue[operationIndex];
      operation.cancelled = true;
      operation.reject(new Error(`Operation cancelled: ${operation.command}`));
      this.toolQueue.splice(operationIndex, 1);
      console.error(`[QUEUE] Cancelled queued operation: ${operation.command}`);
      return true;
    }
    
    return false;
  }
  
  // NEW: Enhanced cancelAll for both tool and protocol requests
  cancelAll(): number {
    let cancelled = 0;
    
    // Cancel all protocol requests
    for (const [id, request] of this.protocolRequests.entries()) {
      request.cancelled = true;
      request.abortController?.abort();
      request.reject(new Error(`Protocol request cancelled: ${request.command}`));
      cancelled++;
    }
    this.protocolRequests.clear();
    
    // Cancel current tool operation
    if (this.currentOperation) {
      this.currentOperation.cancelled = true;
      this.currentOperation.abortController?.abort();
      cancelled++;
    }
    
    // Cancel all queued tool operations
    const queuedCount = this.toolQueue.length;
    this.toolQueue.forEach(operation => {
      operation.cancelled = true;
      operation.reject(new Error(`Operation cancelled: ${operation.command}`));
    });
    
    cancelled += queuedCount;
    this.toolQueue = [];
    console.error(`[QUEUE] Cancelled ${cancelled} operations (${this.protocolRequests.size} protocol, ${queuedCount} tools)`);
    return cancelled;
  }
}

// Global request queue instance - NEW: Non-blocking implementation
const requestQueue = new NonBlockingRequestQueue();

// Git operations mutex to prevent concurrent operations
class GitOperationsMutex {
  private locked = false;
  private queue: Array<{ resolve: () => void; reject: (error: Error) => void }> = [];
  
  async acquire(): Promise<void> {
    if (!this.locked) {
      this.locked = true;
      return;
    }
    
    return new Promise((resolve, reject) => {
      this.queue.push({ resolve, reject });
    });
  }
  
  release(): void {
    this.locked = false;
    const next = this.queue.shift();
    if (next) {
      this.locked = true;
      next.resolve();
    }
  }
  
  forceRelease(): void {
    this.locked = false;
    this.queue.forEach(item => item.reject(new Error('Git operation mutex force released')));
    this.queue = [];
  }
}

const gitMutex = new GitOperationsMutex();

// Watchdog system to monitor server health
class ServerWatchdog {
  private lastHealthCheck = Date.now();
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private isHealthy = true;
  private healthCheckFrequency = 30000; // 30 seconds
  
  start() {
    console.error('[WATCHDOG] Starting health monitoring');
    this.healthCheckInterval = setInterval(() => {
      this.performHealthCheck();
    }, this.healthCheckFrequency);
  }
  
  stop() {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
      console.error('[WATCHDOG] Stopped health monitoring');
    }
  }
  
  updateLastActivity() {
    this.lastHealthCheck = Date.now();
    this.isHealthy = true;
  }
  
  private performHealthCheck() {
    const now = Date.now();
    const timeSinceLastActivity = now - this.lastHealthCheck;
    
    // If no activity for more than 2 minutes, consider potentially unhealthy
    if (timeSinceLastActivity > 120000) {
      console.error(`[WATCHDOG-WARNING] No activity for ${Math.floor(timeSinceLastActivity/1000)}s`);
      
      // If no activity for more than 5 minutes, force release git mutex
      if (timeSinceLastActivity > 300000) {
        console.error('[WATCHDOG-RECOVERY] Forcing git mutex release due to inactivity');
        gitMutex.forceRelease();
        this.isHealthy = false;
      }
    }
    
    // Log queue status - NEW: Enhanced for non-blocking queue
    const queueStatus = requestQueue.getQueueStatus();
    if (queueStatus.toolQueueSize > 0 || queueStatus.protocolRequestsCount > 0 || queueStatus.currentOperation) {
      console.error(`[WATCHDOG-STATUS] Tool Queue: ${queueStatus.toolQueueSize}, Protocol Requests: ${queueStatus.protocolRequestsCount}, Current: ${queueStatus.currentOperation}, Running: ${queueStatus.running}`);
    }
  }
  
  getStatus() {
    return {
      healthy: this.isHealthy,
      lastActivity: this.lastHealthCheck,
      timeSinceLastActivity: Date.now() - this.lastHealthCheck
    };
  }
}

const serverWatchdog = new ServerWatchdog();

// Start watchdog when server starts
serverWatchdog.start();

// Hardened git execution with guaranteed cleanup and AbortController
async function executeGitCommandHardened(
  args: string[],
  workingDir: string,
  timeout: number = 10000,
  operationType: string = 'git_default'
): Promise<any> {
  const abortController = new AbortController();
  let cleanupDone = false;
  
  const cleanup = () => {
    if (!cleanupDone) {
      cleanupDone = true;
      abortController.abort();
      gitMutex.release();
    }
  };
  
  try {
    // Acquire mutex to prevent concurrent git operations
    await gitMutex.acquire();
    
    console.error(`[GIT-HARDENED] Executing: git ${args.join(' ')}`);
    
    return await new Promise((resolve, reject) => {
      let resolved = false;
      let timedOut = false;
      
      const safeResolve = (result: any) => {
        if (!resolved) {
          resolved = true;
          cleanup();
          resolve(result);
        }
      };
      
      const safeReject = (error: any) => {
        if (!resolved) {
          resolved = true;
          cleanup();
          reject(error);
        }
      };
      
      // Prepare spawn options with minimal environment
      const spawnOptions: any = {
        stdio: ['ignore', 'pipe', 'pipe'],
        cwd: workingDir,
        windowsHide: true,
        detached: false,
        env: {
          // Minimal environment - only what's absolutely necessary
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          USERPROFILE: process.env.USERPROFILE,
          // Git-specific environment for non-interactive operation
          GIT_TERMINAL_PROMPT: '0',
          GIT_ASKPASS: 'true',
          GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o ConnectTimeout=10',
          FORCE_COLOR: '0'
        }
      };
      
      let child;
      try {
        child = spawn('git', args, spawnOptions);
      } catch (spawnError) {
        return safeReject(new Error(`Failed to spawn git: ${spawnError instanceof Error ? spawnError.message : String(spawnError)}`));
      }
      
      let stdout = '';
      let stderr = '';
      
      // Set up timeout with aggressive cleanup
      const timeoutHandle = setTimeout(() => {
        if (!resolved) {
          timedOut = true;
          console.error(`[GIT-HARDENED-TIMEOUT] Killing git after ${timeout}ms: ${args.join(' ')}`);
          
          try {
            child.kill('SIGTERM');
            // Force kill after 1 second
            setTimeout(() => {
              if (!resolved) {
                try {
                  child.kill('SIGKILL');
                } catch (e) {
                  console.error(`[GIT-HARDENED-KILL] Failed to SIGKILL: ${e instanceof Error ? e.message : String(e)}`);
                }
              }
            }, 1000);
          } catch (e) {
            console.error(`[GIT-HARDENED-KILL] Failed to SIGTERM: ${e instanceof Error ? e.message : String(e)}`);
          }
        }
      }, timeout);
      
      // Handle abort signal
      const onAbort = () => {
        if (!resolved) {
          console.error(`[GIT-HARDENED-ABORT] Aborting git: ${args.join(' ')}`);
          try {
            child.kill('SIGKILL');
          } catch (e) {
            console.error(`[GIT-HARDENED-ABORT] Kill failed: ${e instanceof Error ? e.message : String(e)}`);
          }
        }
      };
      
      abortController.signal.addEventListener('abort', onAbort);
      
      // Drain stdout
      child.stdout?.on('data', (data) => {
        stdout += data.toString();
      });
      
      // Drain stderr
      child.stderr?.on('data', (data) => {
        stderr += data.toString();
      });
      
      child.on('close', (code, signal) => {
        clearTimeout(timeoutHandle);
        abortController.signal.removeEventListener('abort', onAbort);
        
        if (timedOut) {
          safeReject(new Error(`Git command timed out after ${timeout}ms: git ${args.join(' ')}\nPartial output: ${stdout}\nPartial stderr: ${stderr}`));
        } else {
          const success = code === 0;
          const result = {
            content: [{
              type: "text",
              text: `${success ? '✅' : '❌'} Git: ${args.join(' ')}\nWorking Directory: ${workingDir}\nExit code: ${code}${signal ? ` (signal: ${signal})` : ''}\n\n${success ? 'Output:' : 'Failed with output:'}\n${stdout}${stderr ? `\n\nError output:\n${stderr}` : ''}`
            }],
            isError: !success
          };
          safeResolve(result);
        }
      });
      
      child.on('error', (error) => {
        clearTimeout(timeoutHandle);
        abortController.signal.removeEventListener('abort', onAbort);
        safeReject(new Error(`Git process error: ${error.message}`));
      });
    });
    
  } catch (error) {
    cleanup();
    throw error;
  }
}

// Cached Git executable path for Windows
let cachedGitPath: string | null = null;
let gitPathResolutionPromise: Promise<string> | null = null;

// Async Git path resolution for Windows
async function resolveGitPath(): Promise<string> {
  // Return cached result if available
  if (cachedGitPath) {
    return cachedGitPath;
  }
  
  // Return ongoing resolution if already in progress
  if (gitPathResolutionPromise) {
    return gitPathResolutionPromise;
  }
  
  // Start new resolution
  gitPathResolutionPromise = (async () => {
    const possiblePaths = [
      'C:\\Program Files\\Git\\cmd\\git.exe',
      'C:\\Program Files (x86)\\Git\\cmd\\git.exe',
      'C:\\Git\\cmd\\git.exe',
      'git.exe', // Fallback to PATH resolution
      'git'      // Final fallback
    ];
    
    for (const gitPath of possiblePaths) {
      try {
        if (gitPath.includes(':')) {
          // Check if full path exists
          await fs.access(gitPath);
          cachedGitPath = gitPath;
          console.error(`[WIN-GIT-RESOLVED] Using Git at: ${gitPath}`);
          return gitPath;
        } else {
          // Use PATH resolution for git.exe and git
          cachedGitPath = gitPath;
          console.error(`[WIN-GIT-PATH] Using Git via PATH: ${gitPath}`);
          return gitPath;
        }
      } catch (e) {
        // Continue trying other paths
        continue;
      }
    }
    
    // Fallback to original command
    cachedGitPath = 'git';
    console.error(`[WIN-GIT-FALLBACK] Using fallback: git`);
    return 'git';
  })();
  
  return gitPathResolutionPromise;
}

// Enhanced Windows-specific process termination with better error handling
async function forceKillProcess(pid: number): Promise<boolean> {
  const isWindows = process.platform === "win32";
  
  if (isWindows) {
    try {
      console.error(`[WIN-KILL] Attempting to kill PID ${pid} on Windows`);
      
      // Use taskkill for aggressive termination on Windows with tree kill
      const { spawn } = await import('child_process');
      
      // First attempt: Graceful termination
      const gracefulKiller = spawn('taskkill', ['/PID', pid.toString(), '/T'], { 
        stdio: 'ignore',
        windowsHide: true 
      });
      
      const gracefulResult = await new Promise<boolean>((resolve) => {
        gracefulKiller.on('close', (code) => {
          console.error(`[WIN-KILL-GRACEFUL] PID ${pid} graceful kill result: ${code}`);
          resolve(code === 0);
        });
        gracefulKiller.on('error', (err) => {
          console.error(`[WIN-KILL-GRACEFUL] Error: ${err.message}`);
          resolve(false);
        });
        
        // Timeout graceful kill after 1 second
        setTimeout(() => resolve(false), 1000);
      });
      
      if (gracefulResult) {
        console.error(`[WIN-KILL] PID ${pid} killed gracefully`);
        return true;
      }
      
      // Second attempt: Force kill with /F flag
      console.error(`[WIN-KILL] Graceful kill failed, attempting force kill for PID ${pid}`);
      const forceKiller = spawn('taskkill', ['/PID', pid.toString(), '/F', '/T'], { 
        stdio: 'ignore',
        windowsHide: true 
      });
      
      return new Promise((resolve) => {
        forceKiller.on('close', (code) => {
          console.error(`[WIN-KILL-FORCE] PID ${pid} force kill result: ${code}`);
          resolve(code === 0);
        });
        forceKiller.on('error', (err) => {
          console.error(`[WIN-KILL-FORCE] Error: ${err.message}`);
          resolve(false);
        });
        
        // Force resolve after 3 seconds
        setTimeout(() => {
          console.error(`[WIN-KILL-TIMEOUT] Kill attempt for PID ${pid} timed out`);
          resolve(false);
        }, 3000);
      });
      
    } catch (error) {
      console.error(`[WIN-KILL-ERROR] Failed to kill PID ${pid}:`, error);
      return false;
    }
  } else {
    // Unix-style kill with better logging
    try {
      console.error(`[UNIX-KILL] Killing PID ${pid}`);
      process.kill(pid, 'SIGKILL');
      console.error(`[UNIX-KILL] Successfully killed PID ${pid}`);
      return true;
    } catch (error) {
      console.error(`[UNIX-KILL-ERROR] Failed to kill PID ${pid}:`, error);
      return false;
    }
  }
}

// Circuit breaker for operations that frequently hang - less aggressive on Windows
const operationFailures = new Map<string, number>();
const CIRCUIT_BREAKER_THRESHOLD = 5; // Fail after 5 consecutive timeouts (was 3)
const CIRCUIT_BREAKER_RESET_TIME = 120000; // Reset after 2 minutes (was 1)

// Smart error caching to prevent repeated identical requests
interface CachedError {
  error: any;
  timestamp: number;
  count: number;
}
const errorCache = new Map<string, CachedError>();
const ERROR_CACHE_TTL = 30000; // Cache errors for 30 seconds
const MAX_IDENTICAL_ERRORS = 3; // Block after 3 identical errors

function shouldCircuitBreak(operation: string): boolean {
  const failures = operationFailures.get(operation) || 0;
  return failures >= CIRCUIT_BREAKER_THRESHOLD;
}

function recordFailure(operation: string): void {
  const current = operationFailures.get(operation) || 0;
  operationFailures.set(operation, current + 1);
  
  // Reset counter after some time
  setTimeout(() => {
    operationFailures.set(operation, 0);
  }, CIRCUIT_BREAKER_RESET_TIME);
}

// Generate cache key for error caching
function generateErrorCacheKey(command: string, args: string[], workingDir: string): string {
  return `${command}:${args.join(':')}:${workingDir}`;
}

// Check if error should be cached/blocked
function shouldBlockIdenticalError(cacheKey: string): { blocked: boolean; cachedError?: any; suggestion?: string } {
  const cached = errorCache.get(cacheKey);
  
  if (!cached) {
    return { blocked: false };
  }
  
  const now = Date.now();
  
  // Clear expired cache entries
  if (now - cached.timestamp > ERROR_CACHE_TTL) {
    errorCache.delete(cacheKey);
    return { blocked: false };
  }
  
  // Block if too many identical errors
  if (cached.count >= MAX_IDENTICAL_ERRORS) {
    const timeLeft = Math.ceil((ERROR_CACHE_TTL - (now - cached.timestamp)) / 1000);
    return {
      blocked: true,
      cachedError: cached.error,
      suggestion: `⚠️ Identical operation failed ${cached.count} times recently. Blocked for ${timeLeft}s to prevent system overload.\n\n💡 Try:\n1. Check the error details above\n2. Fix the underlying issue\n3. Wait ${timeLeft} seconds before retrying\n4. Use different parameters if appropriate`
    };
  }
  
  return { blocked: false };
}

// Cache an error for future blocking
function cacheError(cacheKey: string, error: any): void {
  const now = Date.now();
  const existing = errorCache.get(cacheKey);
  
  if (existing && now - existing.timestamp <= ERROR_CACHE_TTL) {
    // Update existing cache entry
    existing.count += 1;
    existing.timestamp = now;
  } else {
    // Create new cache entry
    errorCache.set(cacheKey, {
      error,
      timestamp: now,
      count: 1
    });
  }
  
  // Clean up old cache entries periodically
  if (errorCache.size > 100) {
    const cutoff = now - ERROR_CACHE_TTL;
    for (const [key, cached] of errorCache.entries()) {
      if (cached.timestamp < cutoff) {
        errorCache.delete(key);
      }
    }
  }
}

// NEW: Protocol request handler - bypasses queue for immediate response
async function executeProtocolRequest(
  command: string,
  args: string[],
  workingDir: string,
  timeout?: number,
  operationType?: string
): Promise<any> {
  // CRITICAL FIX: Protocol requests bypass the queue for immediate response
  console.error(`[PROTOCOL-BYPASS] Executing protocol request directly: ${command}`);
  return requestQueue.enqueue({
    command,
    args,
    workingDir,
    timeout,
    operationType,
    isProtocolRequest: true  // This triggers immediate execution
  });
}

// Clean git command execution for internal operations (no metadata pollution)
async function executeGitCommandClean(
  args: string[],
  workingDir: string,
  timeout?: number
): Promise<{stdout: string, stderr: string, success: boolean}> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const effectiveTimeout = timeout || 10000;
    
    try {
      const child = spawn('git', args, {
        stdio: ["ignore", "pipe", "pipe"],
        cwd: workingDir,
        windowsHide: true,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          GIT_ASKPASS: 'true',
        }
      });
      
      let stdout = "";
      let stderr = "";
      let resolved = false;
      
      const timeoutHandle = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          child.kill('SIGTERM');
          resolve({ stdout: "", stderr: "timeout", success: false });
        }
      }, effectiveTimeout);
      
      child.stdout?.on("data", (data) => {
        stdout += data.toString();
      });
      
      child.stderr?.on("data", (data) => {
        stderr += data.toString();
      });
      
      child.on("close", (code) => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timeoutHandle);
          resolve({ stdout: stdout.trim(), stderr: stderr.trim(), success: code === 0 });
        }
      });
      
      child.on("error", () => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timeoutHandle);
          resolve({ stdout: "", stderr: "spawn error", success: false });
        }
      });
      
    } catch (error) {
      resolve({ stdout: "", stderr: "exception", success: false });
    }
  });
}

// Enhanced executeCommand with streaming progress and dynamic timeouts
async function executeCommand(
  command: string,
  args: string[],
  workingDir: string,
  timeout?: number,
  operationType?: string
): Promise<any> {
  // Use queued execution to prevent server lock-up
  return requestQueue.enqueue({
    command,
    args,
    workingDir,
    timeout,
    operationType,
    isProtocolRequest: false  // Tool executions go through normal queue
  });
}

// Direct command execution (used by queue)
async function executeCommandDirect(
  command: string,
  args: string[],
  workingDir: string,
  timeout?: number,
  operationType?: string,
  abortController?: AbortController
): Promise<any> {
  const operationKey = `${command}_${operationType || 'default'}`;
  const cacheKey = generateErrorCacheKey(command, args, workingDir);
  
  // Check for identical error blocking
  const errorCheck = shouldBlockIdenticalError(cacheKey);
  if (errorCheck.blocked) {
    console.error(`[ERROR-CACHE] Blocking identical failing operation: ${cacheKey}`);
    return {
      content: [{
        type: "text",
        text: `🚫 Repeated Identical Operation Blocked\n\nCommand: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}\n\n${errorCheck.suggestion}\n\n📄 Previous Error Details:\n${errorCheck.cachedError?.content?.[0]?.text || 'Error details not available'}`
      }],
      isError: true,
    };
  }
  
  // Circuit breaker check
  if (shouldCircuitBreak(operationKey)) {
    console.error(`[CIRCUIT-BREAKER] Operation ${operationKey} is circuit-broken due to repeated failures`);
    const circuitError = {
      content: [{
        type: "text",
        text: `⚡ Operation temporarily unavailable due to repeated failures.\n\nCommand: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}\n\nThe system will retry automatically in a few minutes. This is a protective measure to prevent system instability.`
      }],
      isError: true,
    };
    
    // Cache circuit breaker errors too
    cacheError(cacheKey, circuitError);
    return circuitError;
  }
  
  // Determine appropriate timeout
  const effectiveTimeout = timeout || OPERATION_TIMEOUTS[operationType || 'default'] || OPERATION_TIMEOUTS.default;
  
  // Special logging for git remote operations
  if (command === 'git' && args.includes('remote')) {
    console.error(`[GIT-REMOTE-DEBUG] Executing git remote with aggressive ${effectiveTimeout}ms timeout`);
  }
  
  console.error(`[PERF] executeCommand: ${command} ${args.join(' ')} (timeout: ${effectiveTimeout}ms, type: ${operationType || 'default'}, failures: ${operationFailures.get(operationKey) || 0})`);
  
  // Check for immediate cancellation
  if (abortController?.signal.aborted) {
    throw new Error(`Operation cancelled before execution: ${command}`);
  }
  
  // Resolve Git path if needed (Windows)
  let finalCommand = command;
  const isWindows = process.platform === "win32";
  
  if (command === 'git' && isWindows) {
    try {
      finalCommand = await resolveGitPath();
    } catch (e) {
      console.error(`[WIN-GIT-FALLBACK] Using original command: ${command}`);
      finalCommand = command;
    }
  }
  
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    
    try {
      // Windows-specific handling for better compatibility
      let spawnOptions: any = {
        stdio: ["ignore", "pipe", "pipe"], // CRITICAL: ignore stdin to prevent hanging
        cwd: workingDir,
        timeout: effectiveTimeout,
        windowsHide: true, // Hide command windows on Windows
        detached: false,   // Keep process attached for proper cleanup
        env: { ...process.env }, // Inherit environment variables
      };
      
        // Enhanced Windows shell handling - more reliable execution
        if (isWindows) {
          // Set Windows-specific environment for better compatibility
          spawnOptions.env.FORCE_COLOR = '0';  // Disable colors that can interfere
          spawnOptions.env.NO_UPDATE_NOTIFIER = '1';  // Disable update notifications
          
          // CRITICAL: Add git-specific environment variables to prevent hanging
          if (command === 'git') {
            spawnOptions.env.GIT_TERMINAL_PROMPT = '0';  // Disable terminal prompts
            spawnOptions.env.GIT_ASKPASS = 'true';       // Use 'true' command for passwords
            spawnOptions.env.GIT_SSH_COMMAND = 'ssh -o BatchMode=yes -o StrictHostKeyChecking=no'; // Non-interactive SSH
            
            // CRITICAL: Remove spawn timeout since shell=false makes it ineffective
            // We rely on manual timeout handling instead
            delete spawnOptions.timeout;
            
            spawnOptions.shell = false;
            console.error(`[WIN-GIT-DIRECT] Using direct Git execution without shell (manual timeout: ${effectiveTimeout}ms)`);
          } else if (command.includes('.cmd') || command.includes('.bat')) {
            // Batch files require shell on Windows - keep spawn timeout for shell commands
            spawnOptions.shell = true;
            console.error(`[WIN-DEBUG] Using shell for batch file: ${command}`);
          } else {
            // For other commands, use direct execution where possible
            delete spawnOptions.timeout; // Manual timeout for consistency
            spawnOptions.shell = false;
            console.error(`[WIN-DEBUG] Using direct execution for: ${command}`);
          }
        } else {
          // Unix-specific git environment
          if (command === 'git') {
            spawnOptions.env.GIT_TERMINAL_PROMPT = '0';
            spawnOptions.env.GIT_ASKPASS = 'true';
          }
          delete spawnOptions.timeout; // Manual timeout for Unix consistency
          spawnOptions.shell = '/bin/sh'; // Explicit shell on Unix
        }
      
      console.error(`[WIN-DEBUG] Spawning ${command} with shell=${spawnOptions.shell}, args=[${args.join(', ')}]`);
      
      let child;
      
      console.error(`[WIN-DEBUG] Spawning ${finalCommand} with shell=${spawnOptions.shell}, args=[${args.join(', ')}]`);
      console.error(`[WIN-ARG-DEBUG] Full spawn call: spawn("${finalCommand}", [${args.map(a => `"${a}"`).join(', ')}], {shell: ${spawnOptions.shell}})`);
      
      child = spawn(finalCommand, args, spawnOptions);

      let stdout = "";
      let stderr = "";
      let timedOut = false;
      let resolved = false;
      let cancelled = false;
      let lastProgressTime = startTime;
      
      // Handle cancellation
      const onCancel = () => {
        if (!resolved) {
          cancelled = true;
          console.error(`[CANCEL] Terminating ${command} due to cancellation`);
          
          // Kill the process
          try {
            child.kill('SIGTERM');
          } catch (e) {
            console.error(`[CANCEL-ERROR] Failed to kill process:`, e);
          }
          
          // Force kill after 1 second
          setTimeout(() => {
            if (!resolved) {
              try {
                child.kill('SIGKILL');
              } catch (e) {
                console.error(`[CANCEL-ERROR] Failed to force kill:`, e);
              }
            }
          }, 1000);
        }
      };
      
      // Listen for cancellation
      abortController?.signal.addEventListener('abort', onCancel);

      // Smart progress reporting - reduced frequency for better performance
      const progressInterval = setInterval(() => {
        if (!resolved) {
          const elapsed = Date.now() - startTime;
          
          // Only log progress for operations taking longer than 15 seconds
          if (elapsed > 15000) {
            console.error(`[PROGRESS] ${command} running... ${Math.floor(elapsed/1000)}s/${Math.floor(effectiveTimeout/1000)}s`);
            
            // Early warning for operations approaching timeout
            const remainingTime = effectiveTimeout - elapsed;
            if (remainingTime < 10000 && remainingTime > 5000) {
              console.error(`[TIMEOUT-WARNING] ${command} will timeout in ${Math.floor(remainingTime/1000)}s`);
            }
          }
        }
      }, 15000); // Check every 15 seconds (reduced frequency)

      const timeoutHandle = setTimeout(async () => {
        if (!resolved) {
          timedOut = true;
          clearInterval(progressInterval);
          console.error(`[TIMEOUT] Aggressively killing ${command} after ${effectiveTimeout}ms`);
          
          // Immediate aggressive termination for Windows
          const pid = child.pid;
          if (pid) {
            console.error(`[KILL-PROCESS] Attempting to kill PID ${pid}`);
            
            // For git commands, especially remote operations, be extra aggressive
            const isGitRemote = command === 'git' && args.includes('remote');
            
            if (isGitRemote || process.platform === 'win32') {
              // Skip graceful kill for git remote operations - go straight to force kill
              console.error(`[FORCE-KILL-IMMEDIATE] Immediately force killing ${command} (git remote hang prevention)`);
              
              if (process.platform === 'win32') {
                try {
                  // Direct taskkill with immediate force
                  const killer = spawn('taskkill', ['/PID', pid.toString(), '/F', '/T'], {
                    stdio: 'ignore',
                    windowsHide: true
                  });
                  
                  killer.on('close', () => {
                    console.error(`[FORCE-KILL] Taskkill completed for PID ${pid}`);
                  });
                  
                  // Also try SIGKILL as backup
                  setTimeout(() => {
                    if (!resolved) {
                      try {
                        child.kill('SIGKILL');
                        console.error(`[BACKUP-KILL] SIGKILL sent to ${pid}`);
                      } catch (e) {
                        console.error(`[KILL-ERROR] SIGKILL backup failed:`, e);
                      }
                    }
                  }, 100);
                } catch (e) {
                  console.error(`[KILL-ERROR] Taskkill failed:`, e);
                  try {
                    child.kill('SIGKILL');
                  } catch (e2) {
                    console.error(`[KILL-ERROR] SIGKILL failed:`, e2);
                  }
                }
              } else {
                // Unix - immediate SIGKILL
                try {
                  child.kill('SIGKILL');
                } catch (e) {
                  console.error(`[KILL-ERROR] SIGKILL failed:`, e);
                }
              }
            } else {
              // Try graceful kill first for non-git-remote commands
              try {
                child.kill('SIGTERM');
              } catch (e) {
                console.error(`[KILL-ERROR] SIGTERM failed:`, e);
              }
              
              // Force kill after short grace period
              setTimeout(async () => {
                if (!resolved) {
                  console.error(`[FORCE-KILL] Force killing PID ${pid}`);
                  try {
                    child.kill('SIGKILL');
                  } catch (e) {
                    console.error(`[KILL-ERROR] SIGKILL failed:`, e);
                  }
                }
              }, 500);
            }
          }
          
          // Force resolution after very short time to prevent indefinite hanging
          setTimeout(() => {
            if (!resolved) {
              resolved = true;
              clearTimeout(timeoutHandle);
              clearInterval(progressInterval);
              console.error(`[FORCED-TIMEOUT] Force resolving after timeout kill attempts`);
              
              const forceTimeoutError = {
                content: [{
                  type: "text",
                  text: `⏰ Command forcibly timed out after ${Math.floor(effectiveTimeout/1000)} seconds\n\nCommand: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}\nTimeout: ${effectiveTimeout}ms\n\nProcess was forcibly terminated to prevent system hanging.\n\nPartial output (${stdout.length} bytes):\n${stdout.slice(-2000)}${stderr ? `\n\nPartial errors (${stderr.length} bytes):\n${stderr.slice(-1000)}` : ""}`
                }],
                isError: true,
              };
              
              resolve(forceTimeoutError);
            }
          }, 1000); // Force resolution after 1 second
        }
      }, effectiveTimeout);

      // Stream stdout with progress indication
      child.stdout?.on("data", (data) => {
        const chunk = data.toString();
        stdout += chunk;
        
        // Show progress for streaming output
        const now = Date.now();
        if (now - lastProgressTime > 5000) { // Every 5 seconds
          const lines = stdout.split('\n').length;
          console.error(`[STREAM] ${command} output: ${lines} lines, ${stdout.length} bytes`);
          lastProgressTime = now;
        }
      });

      child.stderr?.on("data", (data) => {
        const chunk = data.toString();
        stderr += chunk;
        
        // Log important stderr messages immediately
        if (chunk.includes('error') || chunk.includes('Error') || chunk.includes('failed')) {
          console.error(`[STDERR] ${command}: ${chunk.trim()}`);
        }
      });

      child.on("close", (code, signal) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timeoutHandle);
        clearInterval(progressInterval);
        const duration = Date.now() - startTime;

        // Remove cancellation listener
        abortController?.signal.removeEventListener('abort', onCancel);
        
        if (cancelled) {
          console.error(`[CANCEL] ${command} was cancelled`);
          const cancelError = {
            content: [{
              type: "text",
              text: `🚫 Command cancelled\n\nCommand: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}\nDuration: ${Math.floor(duration/1000)}s\n\nPartial output (${stdout.length} bytes):\n${stdout.slice(-2000)}${stderr ? `\n\nPartial errors (${stderr.length} bytes):\n${stderr.slice(-1000)}` : ""}`
            }],
            isError: true,
          };
          resolve(cancelError);
        } else if (timedOut) {
          console.error(`[TIMEOUT] ${command} timed out after ${effectiveTimeout}ms`);
          // Record failure for circuit breaker
          recordFailure(operationKey);
          
          const timeoutError = {
            content: [{
              type: "text",
              text: `⏰ Command timed out after ${Math.floor(effectiveTimeout/1000)} seconds\n\nCommand: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}\nTimeout: ${effectiveTimeout}ms\n\nThis timeout helps prevent system instability. If this happens repeatedly, the operation will be temporarily disabled.\n\nPartial output (${stdout.length} bytes):\n${stdout.slice(-2000)}${stderr ? `\n\nPartial errors (${stderr.length} bytes):\n${stderr.slice(-1000)}` : ""}`
            }],
            isError: true,
          };
          
          // Cache timeout errors
          cacheError(cacheKey, timeoutError);
          resolve(timeoutError);
        } else {
          const success = code === 0;
          const durationSec = Math.floor(duration / 1000);
          console.error(`[COMPLETE] ${command} finished: code=${code}, duration=${durationSec}s, success=${success}`);
          
          // Truncate very large outputs to prevent client issues
          const maxOutputLength = 50000; // 50KB limit
          let truncatedStdout = stdout;
          let truncatedStderr = stderr;
          let truncationNote = "";
          
          if (stdout.length > maxOutputLength) {
            truncatedStdout = stdout.slice(0, maxOutputLength);
            truncationNote += `\n[Output truncated: showing first ${maxOutputLength} of ${stdout.length} characters]`;
          }
          
          if (stderr.length > maxOutputLength/2) {
            truncatedStderr = stderr.slice(0, maxOutputLength/2);
            truncationNote += `\n[Error output truncated: showing first ${maxOutputLength/2} of ${stderr.length} characters]`;
          }
          
          const result = {
            content: [{
              type: "text",
              text: `${success ? '✅' : '❌'} Command: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}\nExit code: ${code}${signal ? ` (signal: ${signal})` : ""}\nDuration: ${durationSec}s\n${truncationNote}\n\n${success ? "Output:" : "Failed with output:"}\n${truncatedStdout}${truncatedStderr ? `\n\nError output:\n${truncatedStderr}` : ""}`
            }],
            isError: !success,
          };
          
          // Cache failed commands for error prevention
          if (!success) {
            cacheError(cacheKey, result);
          }
          
          resolve(result);
        }
      });

      child.on("error", (error) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timeoutHandle);
        clearInterval(progressInterval);
        
        // Remove cancellation listener
        abortController?.signal.removeEventListener('abort', onCancel);
        
        console.error(`[ERROR] ${command} process error:`, error.message);
        
        // Enhanced Windows-specific error handling
        if (isWindows && error.message.includes('ENOENT')) {
          console.error(`[WIN-ERROR] Command not found: ${command}, attempting fallback approaches`);
          
          if (command === 'git') {
            // Try common Git installation paths for Windows
            const gitPaths = [
              'C:\\Program Files\\Git\\bin\\git.exe',
              'C:\\Program Files (x86)\\Git\\bin\\git.exe',
              'C:\\Git\\bin\\git.exe',
              'git.exe'  // Try with .exe extension
            ];
            
            const gitError = {
              content: [{
                type: "text",
                text: `❌ Git command failed - Git not found in system PATH\n\nCommand: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}\n\n🔧 Windows Git Installation Help:\n1. Install Git from https://git-scm.com/download/win\n2. During installation, select "Add Git to PATH"\n3. Restart your terminal/IDE after installation\n4. Verify with: git --version\n\nCommon Git installation paths:\n${gitPaths.map(path => `   - ${path}`).join('\n')}\n\nOriginal Error: ${error.message}`
              }],
              isError: true,
            };
            
            cacheError(cacheKey, gitError);
            resolve(gitError);
          } else {
            // Generic command not found on Windows
            const commandError = {
              content: [{
                type: "text",
                text: `❌ Command not found: ${command}\n\nWorking Directory: ${workingDir}\nArguments: ${args.join(' ')}\n\n💡 Windows Troubleshooting:\n1. Check if '${command}' is installed\n2. Verify it's in your system PATH\n3. Try the full path to the executable\n4. For Node.js commands, ensure Node.js is installed\n5. For PowerShell commands, try running in PowerShell\n\nOriginal Error: ${error.message}`
              }],
              isError: true,
            };
            
            cacheError(cacheKey, commandError);
            resolve(commandError);
          }
        } else {
          const execError = {
            content: [{
              type: "text",
              text: `❌ Failed to execute command: ${error.message}\nCommand: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}\n\nTroubleshooting tips:\n- Ensure the command is installed and in your PATH\n- Check that the working directory exists\n- Verify you have permissions to execute the command`
            }],
            isError: true,
          };
          
          cacheError(cacheKey, execError);
          resolve(execError);
        }
      });
    } catch (error) {
      console.error(`[SPAWN-ERROR] Failed to spawn ${command}:`, error);
      const spawnError = {
        content: [{
          type: "text",
          text: `❌ Failed to spawn command: ${error instanceof Error ? error.message : String(error)}\nCommand: ${command} ${args.join(" ")}\nWorking Directory: ${workingDir}`
        }],
        isError: true,
      };
      
      cacheError(cacheKey, spawnError);
      resolve(spawnError);
    }
  });
}

// Composite workflow: Initialize repository and push to remote
async function handleInitAndPushWorkflow(repoPath: string, options: any): Promise<any> {
  try {
    const results: string[] = [];
    
    // Step 1: Check if repository exists, initialize if needed
    const validation = await validateGitRepository(repoPath);
    if (!validation.valid) {
      results.push('🔧 Initializing Git repository...');
      const initResult = await executeCommand('git', ['init'], repoPath);
      if (initResult.isError) {
        return {
          content: [{ type: "text", text: `Failed to initialize repository: ${initResult.content[0].text}` }],
          isError: true,
        };
      }
      results.push('✅ Repository initialized');
    } else {
      results.push('📋 Repository already exists, checking status...');
    }
    
    // Step 2: Check status and add files if needed
    const statusResult = await executeCommand('git', ['status', '--porcelain'], repoPath);
    if (statusResult.isError) {
      return {
        content: [{ type: "text", text: `Failed to check repository status: ${statusResult.content[0].text}` }],
        isError: true,
      };
    }
    
    const hasUncommittedChanges = statusResult.content[0].text.trim().length > 0;
    
    if (hasUncommittedChanges) {
      results.push('📁 Adding all files to staging area...');
      const addResult = await executeCommand('git', ['add', '.'], repoPath);
      if (addResult.isError) {
        return {
          content: [{ type: "text", text: `Failed to add files: ${addResult.content[0].text}` }],
          isError: true,
        };
      }
      results.push('✅ Files staged for commit');
      
      // Step 3: Commit changes
      const commitMessage = options.commit_message || 'Initial commit';
      results.push(`📝 Creating commit: "${commitMessage}"...`);
      
      // Prepare commit arguments for direct execution (no shell)
      const commitArgs = ['commit', '-m', commitMessage];
      
      console.error(`[INIT-WORKFLOW] Commit args: [${commitArgs.join(', ')}]`);
      const commitResult = await executeCommand('git', commitArgs, repoPath);
      if (commitResult.isError) {
        // Special handling for 'nothing to commit' scenario in init_and_push workflow
        const outputText = commitResult.content[0]?.text || '';
        if (outputText.includes('nothing to commit') || outputText.includes('working tree clean')) {
          console.error(`[INIT-WORKFLOW-CLEAN] Converting 'nothing to commit' from error to success in init_and_push`);
          results.push('✅ Working tree is clean, nothing to commit');
        } else {
          return {
            content: [{ type: "text", text: `Failed to commit: ${commitResult.content[0].text}` }],
            isError: true,
          };
        }
      } else {
        results.push('✅ Commit created');
      }
    } else {
      results.push('✅ Working tree is clean, no changes to commit');
    }
    
    // Step 4: Add remote origin (if provided)
    if (options.remote_url) {
      // Check if remote already exists
      const remoteCheckResult = await executeCommand('git', ['remote', 'get-url', 'origin'], repoPath);
      
      if (remoteCheckResult.isError) {
        // Remote doesn't exist, add it
        results.push(`🔗 Adding remote origin: ${options.remote_url}...`);
        const remoteResult = await executeCommand('git', ['remote', 'add', 'origin', options.remote_url], repoPath);
        if (remoteResult.isError) {
          // Don't fail completely, just report the issue
          results.push(`⚠️ Failed to add remote (continuing anyway): ${remoteResult.content[0].text}`);
        } else {
          results.push('✅ Remote origin added');
        }
      } else {
        // Remote exists, check if it's the same URL
        const existingUrl = remoteCheckResult.content[0].text.trim();
        if (existingUrl === options.remote_url) {
          results.push('✅ Remote origin already configured correctly');
        } else {
          results.push(`🔄 Updating remote origin from ${existingUrl} to ${options.remote_url}...`);
          const updateResult = await executeCommand('git', ['remote', 'set-url', 'origin', options.remote_url], repoPath);
          if (updateResult.isError) {
            results.push(`⚠️ Failed to update remote URL: ${updateResult.content[0].text}`);
          } else {
            results.push('✅ Remote origin updated');
          }
        }
      }
      
      // Step 5: Push to remote (only if remote was successfully configured)
      const branch = options.branch || 'main';
      results.push(`🚀 Pushing to remote ${branch} branch...`);
      const pushResult = await executeCommand('git', ['push', '-u', 'origin', branch], repoPath, undefined, 'git_push');
      if (pushResult.isError) {
        // Push might fail due to authentication, but still report the attempt
        results.push(`⚠️ Push failed (likely needs authentication): ${pushResult.content[0].text}`);
      } else {
        results.push('✅ Successfully pushed to remote repository');
      }
    } else {
      // No remote URL provided - skip push step
      results.push('ℹ️ No remote URL provided, skipping push step');
      results.push('💡 To push later, add a remote: git remote add origin <repository-url>');
    }
    
    return {
      content: [{ type: "text", text: results.join('\n') }],
      isError: false,
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Workflow failed: ${error instanceof Error ? error.message : String(error)}` }],
      isError: true,
    };
  }
}

// Composite workflow: Pull latest changes, then push local commits
async function handlePullAndPushWorkflow(repoPath: string, options: any): Promise<any> {
  try {
    const results: string[] = [];
    
    // Step 1: Validate that we're in a Git repository
    const validation = await validateGitRepository(repoPath);
    if (!validation.valid) {
      return {
        content: [{ type: "text", text: `❌ ${validation.error}` }],
        isError: true,
      };
    }
    
    // Step 2: Check if we have a remote configured
    const remoteCheckResult = await executeCommand('git', ['remote', 'get-url', 'origin'], repoPath);
    if (remoteCheckResult.isError) {
      return {
        content: [{ type: "text", text: "❌ No remote 'origin' configured. Please add a remote first with 'git remote add origin <url>'" }],
        isError: true,
      };
    }
    
    results.push('📋 Starting pull-and-push workflow...');
    const remoteUrl = remoteCheckResult.content[0].text.trim();
    results.push(`🔗 Remote: ${remoteUrl}`);
    
    // Step 3: Check current branch
    const branchResult = await executeCommand('git', ['branch', '--show-current'], repoPath);
    const currentBranch = branchResult.isError ? 'main' : branchResult.content[0].text.trim();
    results.push(`🌿 Current branch: ${currentBranch}`);
    
    // Step 4: Stash any uncommitted changes
    const statusResult = await executeCommand('git', ['status', '--porcelain'], repoPath);
    const hasUncommittedChanges = !statusResult.isError && statusResult.content[0].text.trim().length > 0;
    
    let stashCreated = false;
    if (hasUncommittedChanges) {
      results.push('💾 Stashing uncommitted changes...');
      const stashResult = await executeCommand('git', ['stash', 'push', '-m', 'Auto-stash for pull-and-push workflow'], repoPath);
      if (stashResult.isError) {
        return {
          content: [{ type: "text", text: `Failed to stash changes: ${stashResult.content[0].text}` }],
          isError: true,
        };
      }
      stashCreated = true;
      results.push('✅ Changes stashed successfully');
    }
    
    try {
      // Step 5: Pull latest changes
      results.push(`⬇️ Pulling latest changes from remote...`);
      const pullArgs = ['pull'];
      
      // Add pull options
      const remote = options.remote || 'origin';
      const branch = options.branch || currentBranch;
      
      if (options.rebase) {
        pullArgs.push('--rebase');
        results.push('🔄 Using rebase mode for pull');
      }
      
      if (options.ff_only) {
        pullArgs.push('--ff-only');
        results.push('⏩ Using fast-forward only mode');
      }
      
      pullArgs.push(remote, branch);
      
      const pullResult = await executeCommand('git', pullArgs, repoPath, undefined, 'git_pull');
      if (pullResult.isError) {
        // Check if it's a merge conflict or other specific error
        const errorText = pullResult.content[0].text;
        if (errorText.includes('conflict') || errorText.includes('CONFLICT')) {
          results.push('❌ Pull failed due to merge conflicts.');
          results.push('🛠️ Resolution steps:');
          results.push('   1. Resolve conflicts manually');
          results.push('   2. Stage resolved files with \'git add\'');
          results.push('   3. Complete merge with \'git commit\'');
          results.push('   4. Then run the push operation');
          if (stashCreated) {
            results.push('   5. Apply stashed changes with \'git stash pop\'');
          }
        } else if (errorText.includes('diverged') || errorText.includes('non-fast-forward')) {
          results.push('❌ Pull failed - branches have diverged.');
          results.push('💡 Consider using rebase mode: set options.rebase = true');
        } else {
          results.push(`❌ Pull failed: ${errorText}`);
        }
        
        // Restore stash if created
        if (stashCreated) {
          results.push('🔄 Restoring stashed changes...');
          await executeCommand('git', ['stash', 'pop'], repoPath);
        }
        
        return {
          content: [{ type: "text", text: results.join('\n') }],
          isError: true,
        };
      }
      
      results.push('✅ Pull completed successfully');
      
      // Step 6: Restore stashed changes if any
      if (stashCreated) {
        results.push('🔄 Restoring stashed changes...');
        const unstashResult = await executeCommand('git', ['stash', 'pop'], repoPath);
        if (unstashResult.isError) {
          results.push(`⚠️ Failed to restore stashed changes: ${unstashResult.content[0].text}`);
          results.push('💡 You can manually apply with: git stash pop');
        } else {
          results.push('✅ Stashed changes restored');
        }
      }
      
      // Step 7: Check if there are new commits to push
      const unpushedResult = await executeCommand('git', ['log', '--oneline', `${remote}/${branch}..HEAD`], repoPath);
      const hasUnpushedCommits = !unpushedResult.isError && unpushedResult.content[0].text.trim().length > 0;
      
      if (!hasUnpushedCommits) {
        results.push('📋 No new commits to push - repository is up to date');
        return {
          content: [{ type: "text", text: results.join('\n') }],
          isError: false,
        };
      }
      
      // Step 8: Push changes
      results.push(`⬆️ Pushing local commits to remote...`);
      const pushArgs = ['push'];
      
      // Add push options
      if (options.force_with_lease) {
        pushArgs.push('--force-with-lease');
        results.push('🛡️ Using force-with-lease for safety');
      }
      
      if (options.set_upstream) {
        pushArgs.push('--set-upstream');
      }
      
      pushArgs.push(remote, branch);
      
      const pushResult = await executeCommand('git', pushArgs, repoPath, undefined, 'git_push');
      if (pushResult.isError) {
        const errorText = pushResult.content[0].text;
        if (errorText.includes('non-fast-forward') || errorText.includes('rejected')) {
          results.push('❌ Push failed - remote has newer commits.');
          results.push('💡 Try running the workflow again to pull the latest changes.');
        } else if (errorText.includes('authentication') || errorText.includes('permission')) {
          results.push('❌ Push failed due to authentication issues.');
          results.push('🔑 Please check your Git credentials and repository permissions.');
        } else {
          results.push(`❌ Push failed: ${errorText}`);
        }
        
        return {
          content: [{ type: "text", text: results.join('\n') }],
          isError: true,
        };
      }
      
      results.push('✅ Push completed successfully');
      results.push('🎉 Pull-and-push workflow completed successfully!');
      
    } catch (workflowError) {
      // Restore stash if something goes wrong
      if (stashCreated) {
        results.push('🔄 Attempting to restore stashed changes...');
        await executeCommand('git', ['stash', 'pop'], repoPath);
      }
      throw workflowError;
    }
    
    return {
      content: [{ type: "text", text: results.join('\n') }],
      isError: false,
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Pull-and-push workflow failed: ${error instanceof Error ? error.message : String(error)}` }],
      isError: true,
    };
  }
}

// Helper function to validate Git repository
async function validateGitRepository(repoPath: string): Promise<{ valid: boolean; error?: string }> {
  try {
    const fs = await import('fs');
    const path = await import('path');
    
    // Check if .git directory exists
    const gitDir = path.join(repoPath, '.git');
    if (!fs.existsSync(gitDir)) {
      return { valid: false, error: `No Git repository found at ${repoPath}. Run 'git init' first.` };
    }
    
    return { valid: true };
  } catch (error) {
    return { valid: false, error: `Failed to validate Git repository: ${error instanceof Error ? error.message : String(error)}` };
  }
}

// Validate Git executable availability
async function validateGitExecutable(): Promise<{ available: boolean; path?: string; error?: string }> {
  try {
    // Import dependencies at function level
    const { spawn } = await import('child_process');
    const fs = await import('fs');
    const isWindows = process.platform === 'win32';
    
    return new Promise((resolve) => {
      // Add overall timeout for Git validation to prevent hanging
      const validationTimeout = setTimeout(() => {
        resolve({
          available: false,
          error: 'Git validation timed out - Git may not be properly installed or PATH is misconfigured'
        });
      }, 8000); // 8 second timeout for entire validation process
      
      // Test basic git command first
      const testGit = spawn('git', ['--version'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: isWindows, // Use shell on Windows for better PATH resolution
        windowsHide: true,
        timeout: 5000
      });
      
      let stdout = '';
      let stderr = '';
      
      testGit.stdout?.on('data', (data) => {
        stdout += data.toString();
      });
      
      testGit.stderr?.on('data', (data) => {
        stderr += data.toString();
      });
      
      testGit.on('close', (code) => {
        clearTimeout(validationTimeout);
        if (code === 0 && stdout.includes('git version')) {
          resolve({ available: true, path: 'git' });
        } else {
          // Try Windows-specific paths if basic command failed
          if (isWindows) {
            const commonPaths = [
              'C:\\Program Files\\Git\\cmd\\git.exe',
              'C:\\Program Files (x86)\\Git\\cmd\\git.exe', 
              'C:\\Users\\' + (process.env.USERNAME || 'user') + '\\AppData\\Local\\Programs\\Git\\cmd\\git.exe'
            ];
            
            // Try each path
            let pathFound = false;
            for (const gitPath of commonPaths) {
              try {
                if (fs.existsSync(gitPath)) {
                  resolve({ available: true, path: gitPath });
                  pathFound = true;
                  break;
                }
              } catch (e) {
                continue;
              }
            }
            
            if (!pathFound) {
              resolve({ 
                available: false, 
                error: `Git not found in PATH or common installation locations:\n${commonPaths.join('\n')}\n\nPlease install Git from https://git-scm.com/download/win and ensure it's added to PATH.` 
              });
            }
          } else {
            resolve({ 
              available: false, 
              error: `Git command not found. Please install Git and ensure it's in your PATH.\nTested command: git --version\nStdout: ${stdout}\nStderr: ${stderr}` 
            });
          }
        }
      });
      
      testGit.on('error', (error) => {
        clearTimeout(validationTimeout);
        if (isWindows && error.message.includes('ENOENT')) {
          resolve({ 
            available: false, 
            error: `Git executable not found. Please install Git from https://git-scm.com/download/win\nError: ${error.message}` 
          });
        } else {
          resolve({ 
            available: false, 
            error: `Failed to execute git command: ${error.message}` 
          });
        }
      });
    });
  } catch (importError) {
    return {
      available: false,
      error: `Failed to import required modules: ${importError instanceof Error ? importError.message : String(importError)}`
    };
  }
}

// Pre-validate git operations to prevent problematic scenarios
async function preValidateGitOperation(operation: string, repoPath: string, options: any): Promise<{ valid: boolean; error?: string }> {
  try {
    const fs = await import('fs');
    const path = await import('path');
    
    // First check if Git is available
    const gitValidation = await validateGitExecutable();
    if (!gitValidation.available) {
      return { 
        valid: false, 
        error: `❌ Git is not available on this system\n\n${gitValidation.error}\n\n🔧 To fix this issue:\n1. Install Git from https://git-scm.com/download/win\n2. During installation, select "Add Git to PATH"\n3. Restart this application\n4. Verify with: git --version` 
      };
    }
    
    // Check if directory exists
    if (!fs.existsSync(repoPath)) {
      return { valid: false, error: `❌ Directory does not exist: ${repoPath}` };
    }
    
    // Check for write permissions
    try {
      fs.accessSync(repoPath, fs.constants.W_OK);
    } catch (error) {
      return { valid: false, error: `❌ No write permissions for directory: ${repoPath}` };
    }
    
    return { valid: true };
  } catch (error) {
    return { valid: false, error: `❌ Pre-validation failed: ${error instanceof Error ? error.message : String(error)}` };
  }
}

// Check if there are files to add to prevent git add from hanging
async function hasFilesToAdd(repoPath: string): Promise<{ hasFiles: boolean; reason: string }> {
  try {
    const fs = await import('fs');
    const path = await import('path');
    
    // First check if directory has any files at all
    let hasAnyFiles = false;
    try {
      const items = fs.readdirSync(repoPath);
      const files = items.filter(item => {
        const itemPath = path.join(repoPath, item);
        const stat = fs.statSync(itemPath);
        return stat.isFile() && item !== '.git'; // Exclude .git directory
      });
      hasAnyFiles = files.length > 0;
    } catch (error) {
      return { hasFiles: false, reason: `Cannot read directory: ${error instanceof Error ? error.message : String(error)}` };
    }
    
    if (!hasAnyFiles) {
      return { hasFiles: false, reason: 'Directory is empty (no files to add)' };
    }
    
    // Check git status to see if there are untracked or modified files
    const statusResult = await executeCommand('git', ['status', '--porcelain'], repoPath, 10000, 'git_status');
    
    if (statusResult.isError) {
      return { hasFiles: false, reason: 'Cannot determine git status' };
    }
    
    const statusOutput = statusResult.content[0].text;
    const hasUnstagedChanges = statusOutput.includes('??') || statusOutput.includes(' M') || statusOutput.includes(' D');
    
    if (!hasUnstagedChanges) {
      return { hasFiles: false, reason: 'All files are already staged or committed' };
    }
    
    return { hasFiles: true, reason: 'Files available to add' };
  } catch (error) {
    return { hasFiles: false, reason: `Error checking files: ${error instanceof Error ? error.message : String(error)}` };
  }
}

// Composite workflow: Setup remote and pull (for repos initialized locally)
async function handleSetupRemoteAndPullWorkflow(repoPath: string, options: any): Promise<any> {
  try {
    const results: string[] = [];
    
    // Step 1: Validate required parameters
    if (!options.remote_url) {
      return {
        content: [{
          type: "text",
          text: `❌ Missing required parameter: remote_url\n\nWorking Directory: ${repoPath}\n\n🔧 Required parameter:\n• options.remote_url: Repository URL to connect to\n\n📝 Example:\n{
  "operation": "setup_remote_and_pull",
  "options": {
    "remote_url": "https://github.com/user/repo.git",
    "remote_name": "origin"
  }
}\n\nℹ️ This operation:\n1. Adds the specified remote to your local repository\n2. Pulls the latest changes from that remote\n3. Handles merge conflicts and provides guidance`
        }],
        isError: true,
      };
    }
    
    const remoteName = options.remote_name || 'origin';
    const remoteUrl = options.remote_url;
    
    results.push('🚀 Starting setup-remote-and-pull workflow...');
    results.push(`📁 Working Directory: ${repoPath}`);
    results.push(`🔗 Remote Name: ${remoteName}`);
    results.push(`🌐 Remote URL: ${remoteUrl}`);
    
    // Step 2: Check if repository exists
    const validation = await validateGitRepository(repoPath);
    if (!validation.valid) {
      return {
        content: [{ type: "text", text: `❌ ${validation.error}` }],
        isError: true,
      };
    }
    results.push('✅ Git repository validated');
    
    // Step 3: Check if remote already exists
    const existingRemoteCheck = await executeGitCommandClean(['remote', 'get-url', remoteName], repoPath, 5000);
    
    if (existingRemoteCheck.success) {
      const existingUrl = existingRemoteCheck.stdout.trim();
      if (existingUrl === remoteUrl) {
        results.push(`✅ Remote '${remoteName}' already configured correctly`);
      } else {
        results.push(`🔄 Remote '${remoteName}' exists with different URL: ${existingUrl}`);
        results.push(`🔄 Updating to: ${remoteUrl}`);
        
        const updateResult = await executeGitCommandClean(['remote', 'set-url', remoteName, remoteUrl], repoPath, 10000);
        if (updateResult.success) {
          results.push('✅ Remote URL updated successfully');
        } else {
          return {
            content: [{ type: "text", text: `❌ Failed to update remote URL: ${updateResult.stderr}` }],
            isError: true,
          };
        }
      }
    } else {
      // Remote doesn't exist, add it
      results.push(`🔗 Adding remote '${remoteName}'...`);
      const addRemoteResult = await executeGitCommandClean(['remote', 'add', remoteName, remoteUrl], repoPath, 10000);
      
      if (addRemoteResult.success) {
        results.push('✅ Remote added successfully');
      } else {
        return {
          content: [{ type: "text", text: `❌ Failed to add remote: ${addRemoteResult.stderr}\n\n🔧 Common issues:\n• Invalid repository URL\n• Network connectivity problems\n• Remote name already exists` }],
          isError: true,
        };
      }
    }
    
    // Step 4: Get current branch
    const branchResult = await executeGitCommandClean(['branch', '--show-current'], repoPath, 5000);
    const currentBranch = branchResult.success ? branchResult.stdout.trim() : 'main';
    results.push(`🌿 Current branch: ${currentBranch}`);
    
    // Step 5: Check for uncommitted changes
    const statusResult = await executeGitCommandClean(['status', '--porcelain'], repoPath, 5000);
    const hasUncommittedChanges = statusResult.success && statusResult.stdout.trim().length > 0;
    
    if (hasUncommittedChanges) {
      results.push('⚠️ Uncommitted changes detected');
      results.push('💾 Stashing changes before pull...');
      
      const stashResult = await executeGitCommandClean(['stash', 'push', '-m', 'Auto-stash for setup-remote-and-pull'], repoPath, 10000);
      if (!stashResult.success) {
        return {
          content: [{ type: "text", text: `❌ Failed to stash changes: ${stashResult.stderr}\n\n🔧 Please commit or stash your changes manually before pulling` }],
          isError: true,
        };
      }
      results.push('✅ Changes stashed successfully');
    }
    
    try {
      // Step 6: Pull from remote
      const targetBranch = options.branch || currentBranch;
      results.push(`⬇️ Pulling from ${remoteName}/${targetBranch}...`);
      
      const pullArgs = ['pull', remoteName, targetBranch];
      if (options.rebase) {
        pullArgs.splice(1, 0, '--rebase');
        results.push('🔄 Using rebase mode');
      }
      
      const pullResult = await executeGitCommandClean(pullArgs, repoPath, 30000);
      
      if (pullResult.success) {
        results.push('✅ Successfully pulled changes from remote');
        
        // Restore stash if we created one
        if (hasUncommittedChanges) {
          results.push('🔙 Restoring stashed changes...');
          const popResult = await executeGitCommandClean(['stash', 'pop'], repoPath, 10000);
          if (popResult.success) {
            results.push('✅ Stashed changes restored');
          } else {
            results.push(`⚠️ Could not automatically restore stash: ${popResult.stderr}`);
            results.push('📝 Manual action needed: git stash pop');
          }
        }
        
        results.push('\n✨ Setup complete! Your repository is now connected to the remote.');
        results.push('📝 Next steps:');
        results.push(`• Push changes: git push ${remoteName} ${currentBranch}`);
        results.push(`• Set upstream: git push --set-upstream ${remoteName} ${currentBranch}`);
        results.push(`• Check status: git status`);
        
      } else {
        const errorText = pullResult.stderr || pullResult.stdout;
        
        if (errorText.includes('conflict') || errorText.includes('CONFLICT')) {
          results.push('❌ Pull completed but has merge conflicts');
          results.push('🛠️ Resolution steps:');
          results.push('  1. Resolve conflicts in affected files');
          results.push('  2. Stage resolved files: git add <file>');
          results.push('  3. Complete merge: git commit');
          if (hasUncommittedChanges) {
            results.push('  4. Restore stash: git stash pop');
          }
        } else if (errorText.includes('diverged') || errorText.includes('non-fast-forward')) {
          results.push('❌ Branches have diverged - cannot fast-forward');
          results.push('💡 Suggestions:');
          results.push('  • Use rebase: {"rebase": true}');
          results.push('  • Or merge manually: git pull --no-rebase');
        } else {
          results.push(`❌ Pull failed: ${errorText}`);
        }
        
        return {
          content: [{ type: "text", text: results.join('\n') }],
          isError: true,
        };
      }
      
    } catch (pullError) {
      results.push(`❌ Pull operation failed: ${pullError instanceof Error ? pullError.message : String(pullError)}`);
      return {
        content: [{ type: "text", text: results.join('\n') }],
        isError: true,
      };
    }
    
    return {
      content: [{ type: "text", text: results.join('\n') }],
      isError: false,
    };
    
  } catch (error) {
    return {
      content: [{ type: "text", text: `Setup-remote-and-pull workflow failed: ${error instanceof Error ? error.message : String(error)}` }],
      isError: true,
    };
  }
}

// Git operations handler with improved safety and validation
async function handleGitOperations(operation: string, repoPath: string, options: any): Promise<any> {
  try {
    // Pre-validate problematic scenarios
    const preValidation = await preValidateGitOperation(operation, repoPath, options);
    if (!preValidation.valid) {
      return {
        content: [{ type: "text", text: preValidation.error }],
        isError: true,
      };
    }
    
    // Validate repository for operations that require it (except init and clone)
    if (operation !== 'init' && operation !== 'clone' && operation !== 'init_and_push') {
      const validation = await validateGitRepository(repoPath);
      if (!validation.valid) {
        return {
          content: [{ type: "text", text: `❌ ${validation.error}` }],
          isError: true,
        };
      }
    }
    
    const args: string[] = [];
    
    // Add global non-interactive flags to prevent hanging
    const globalFlags = ['-c', 'core.editor=true', '-c', 'advice.detachedHead=false'];
    
    switch (operation) {
      case 'status':
        args.push('status', '--porcelain'); // Use porcelain output to avoid paging
        if (options.short) args.push('--short');
        break;
      case 'log':
        args.push('log', '--no-pager'); // Prevent pager from hanging
        if (options.oneline) args.push('--oneline');
        if (options.limit) args.push(`-${options.limit}`);
        else args.push('-10'); // Default limit to prevent huge output
        break;
      case 'diff':
        args.push('diff', '--no-pager');
        if (options.cached) args.push('--cached');
        break;
      case 'branch':
        // Enhanced branch operations: list, create, checkout, create-and-checkout
        if (options.checkout) {
          // Checkout existing branch: git checkout <branch-name>
          if (!options.name && !options.branch) {
            return {
              content: [{ type: "text", text: "❌ Branch checkout requires 'name' or 'branch' option" }],
              isError: true,
            };
          }
          args.push('checkout');
          args.push(options.name || options.branch);
          
          // Support checkout with branch creation
          if (options.create || options.b) {
            args.splice(1, 0, '-b'); // Insert -b after 'checkout'
          }
          
        } else if (options.create || options.name) {
          // Create new branch: git branch <branch-name> [start-point]
          if (!options.name && !options.branch) {
            return {
              content: [{ type: "text", text: "❌ Branch creation requires 'name' or 'branch' option" }],
              isError: true,
            };
          }
          args.push('branch');
          args.push(options.name || options.branch);
          
          // Optional start point (commit, branch, or tag to branch from)
          if (options.start_point || options.from) {
            args.push(options.start_point || options.from);
          }
          
        } else {
          // Default: list branches
          args.push('branch');
          if (options.all || options.a) args.push('--all');
          if (options.remote || options.r) args.push('--remote');
          if (options.verbose || options.v) args.push('--verbose');
        }
        break;
      case 'checkout':
        // Dedicated checkout operation: git checkout <branch-name> [-b for new branch]
        if (!options.branch && !options.name) {
          return {
            content: [{ type: "text", text: "❌ Checkout requires 'branch' or 'name' option" }],
            isError: true,
          };
        }
        
        args.push('checkout');
        
        // Create new branch during checkout
        if (options.create || options.b) {
          args.push('-b');
        }
        
        // Add the branch name
        args.push(options.branch || options.name);
        
        // Optional start point for new branch
        if ((options.create || options.b) && (options.start_point || options.from)) {
          args.push(options.start_point || options.from);
        }
        
        // Additional checkout options
        if (options.force || options.f) {
          args.splice(-1, 0, '--force'); // Insert before branch name
        }
        
        if (options.track) {
          args.splice(-1, 0, '--track');
        }
        
        if (options.no_track) {
          args.splice(-1, 0, '--no-track');
        }
        
        console.error(`[GIT-CHECKOUT] Prepared checkout args: [${args.join(', ')}]`);
        break;
      case 'add':
        // CRITICAL FIX: Validate before adding to prevent hanging
        args.push('add', '--verbose'); // Verbose output for debugging
        
        if (options.file) {
          args.push(options.file);
        } else {
          // Check if there are files to add before running git add .
          const hasFiles = await hasFilesToAdd(repoPath);
          if (!hasFiles.hasFiles) {
            return {
              content: [{ 
                type: "text", 
                text: `ℹ️ No files to add in repository\n\nWorking Directory: ${repoPath}\nStatus: ${hasFiles.reason}\n\nTo add files:\n1. Create or modify files in the repository\n2. Use 'git status' to see available files\n3. Then run 'git add' again` 
              }],
              isError: false,
            };
          }
          args.push('.'); // Safe to add . now that we know there are files
        }
        break;
      case 'commit':
        // Smart commit - check if there's anything to commit first
        const statusCheck = await executeCommand('git', ['status', '--porcelain'], repoPath);
        if (!statusCheck.isError) {
          const hasChanges = statusCheck.content[0].text.trim().length > 0;
          if (!hasChanges) {
            return {
              content: [{ type: "text", text: "✅ Working tree is clean, nothing to commit. Repository is up to date." }],
              isError: false,
            };
          }
        }
        
        args.push('commit');
        const commitMessage = options.message || 'Automated commit';
        
        // Pass arguments separately - escaping will be handled in executeCommand
        args.push('-m');
        args.push(commitMessage);
        
        console.error(`[GIT-COMMIT] Prepared commit args: [${args.join(', ')}]`);
        break;
      case 'push':
        // CRITICAL FIX: Validate remote is configured before attempting push using clean execution
        const remoteName = options.remote || 'origin';
        const remoteValidation = await executeGitCommandClean(['remote', 'get-url', remoteName], repoPath, 5000);
        if (!remoteValidation.success) {
          return {
            content: [{
              type: "text",
              text: `❌ No remote '${remoteName}' configured for push operation\n\nWorking Directory: ${repoPath}\n\n🔧 To fix this:\n1. Add a remote: git remote add ${remoteName} <repository-url>\n2. Or specify a different remote with options.remote\n\nThis validation prevents git push from hanging indefinitely.`
            }],
            isError: true,
          };
        }
        
        // Auto-detect if we need to set upstream tracking
        let needsUpstream = options.set_upstream || options.u || false;
        let currentBranch = options.branch;
        
        // Get current branch if not specified using clean execution
        if (!currentBranch) {
          const branchResult = await executeGitCommandClean(['branch', '--show-current'], repoPath, 5000);
          if (branchResult.success && branchResult.stdout) {
            // Clean output - no metadata pollution
            currentBranch = branchResult.stdout.trim();
            
            // Validate branch name
            if (/^[a-zA-Z0-9_\-\/\.]+$/.test(currentBranch) && currentBranch.length > 0 && currentBranch.length < 100) {
              console.error(`[GIT-PUSH-CLEAN] Extracted clean branch name: '${currentBranch}'`);
            } else {
              console.error(`[GIT-PUSH-ERROR] Invalid branch name format: '${currentBranch}'`);
              currentBranch = undefined;
            }
          } else {
            console.error(`[GIT-PUSH-ERROR] Failed to get current branch: ${branchResult.stderr}`);
          }
        }
        
        // Check if current branch has upstream tracking using clean execution
        if (currentBranch && !needsUpstream) {
          const upstreamCheck = await executeGitCommandClean(['rev-parse', '--abbrev-ref', `${currentBranch}@{upstream}`], repoPath, 5000);
          if (!upstreamCheck.success) {
            // No upstream branch configured, we need to set it
            needsUpstream = true;
            console.error(`[GIT-PUSH] Branch '${currentBranch}' has no upstream, auto-enabling --set-upstream`);
          }
        }
        
        args.push('push');
        
        // Enhanced push options
        if (options.force) {
          if (options.force === 'with-lease') {
            args.push('--force-with-lease');
          } else if (options.force === true) {
            args.push('--force');
          }
        }
        
        // Auto-set upstream for new branches
        if (needsUpstream) {
          args.push('--set-upstream');
        }
        
        if (options.tags) {
          args.push('--tags');
        }
        
        if (options.all_branches) {
          args.push('--all');
        }
        
        if (options.dry_run) {
          args.push('--dry-run');
        }
        
        if (options.verbose) {
          args.push('--verbose');
        }
        
        // Add remote and branch
        args.push(remoteName);
        if (currentBranch) {
          args.push(currentBranch);
        } else if (options.branch) {
          args.push(options.branch);
        }
        
        // Support for specific refspec (overrides remote/branch)
        if (options.refspec) {
          // Remove remote and branch if refspec is specified
          args.splice(-2); // Remove last 2 elements (remote and branch)
          args.push(options.refspec);
        }
        
        // CRITICAL: Validate all arguments are clean (no command metadata)
        const cleanArgs = [];
        for (const arg of args) {
          if (typeof arg === 'string') {
            // Skip arguments that contain command metadata
            if (arg.includes('✅') || arg.includes('❌') || arg.includes('Command:') ||
                arg.includes('Output:') || arg.includes('Duration:') || arg.includes('Exit code:') ||
                arg.includes('Working Directory:') || arg.includes('Error:')) {
              console.error(`[GIT-PUSH-SKIP] Skipping polluted argument: '${arg}'`);
              continue;
            }
            cleanArgs.push(arg);
          }
        }
        
        // Replace args with clean args
        args.length = 0;
        args.push(...cleanArgs);
        
        console.error(`[GIT-PUSH] Prepared clean push args: [${args.join(', ')}]`);
        break;
      case 'pull':
        // CRITICAL FIX: Validate remote is configured before attempting pull using clean execution
        const pullRemoteName = options.remote || 'origin';
        const pullRemoteValidation = await executeGitCommandClean(['remote', 'get-url', pullRemoteName], repoPath, 5000);
        if (!pullRemoteValidation.success) {
          // Check if ANY remotes exist to provide better guidance
          const allRemotesCheck = await executeGitCommandClean(['remote', '-v'], repoPath, 5000);
          const hasAnyRemotes = allRemotesCheck.success && allRemotesCheck.stdout.trim().length > 0;
          
          if (!hasAnyRemotes) {
            return {
              content: [{
                type: "text",
                text: `❌ No remotes configured in repository - cannot pull\n\nWorking Directory: ${repoPath}\n\n🔧 SOLUTION: Add a remote first\n\n📝 Step-by-step fix:\n\n1. 🔗 Add your GitHub/GitLab remote:\n{
  "operation": "remote",
  "options": {
    "subcommand": "add",
    "name": "origin",
    "url": "https://github.com/your-username/your-repo.git"
  }
}\n\n2. ⬇️ Then pull from the remote:\n{
  "operation": "pull"
}\n\nℹ️ Why this happens:\n• Repository was initialized locally (git init)\n• No connection to remote repository established\n• Pull requires knowing which remote to fetch from\n\n📋 Alternative: Clone the repository instead of init\n{
  "operation": "clone",
  "options": {
    "url": "https://github.com/your-username/your-repo.git",
    "directory": "your-repo-name"
  }
}`
              }],
              isError: true,
            };
          } else {
            return {
              content: [{
                type: "text",
                text: `❌ Remote '${pullRemoteName}' not found\n\nWorking Directory: ${repoPath}\n\n📋 Available remotes:\n${allRemotesCheck.stdout}\n\n🔧 Solutions:\n• Use existing remote: {"operation": "pull", "options": {"remote": "existing-name"}}\n• Add '${pullRemoteName}' remote: {"operation": "remote", "options": {"subcommand": "add", "name": "${pullRemoteName}", "url": "your-repo-url"}}\n\nℹ️ This prevents git pull from hanging indefinitely.`
              }],
              isError: true,
            };
          }
        }
        
        args.push('pull');
        
        // Enhanced pull options
        if (options.rebase) {
          if (options.rebase === 'interactive') {
            args.push('--rebase=interactive');
          } else {
            args.push('--rebase');
          }
        }
        
        if (options.no_rebase) {
          args.push('--no-rebase');
        }
        
        if (options.ff_only) {
          args.push('--ff-only');
        }
        
        if (options.no_ff) {
          args.push('--no-ff');
        }
        
        if (options.strategy) {
          args.push('--strategy', options.strategy);
        }
        
        if (options.squash) {
          args.push('--squash');
        }
        
        if (options.verbose) {
          args.push('--verbose');
        }
        
        if (options.dry_run) {
          args.push('--dry-run');
        }
        
        if (options.prune) {
          args.push('--prune');
        }
        
        // Add remote and branch
        if (options.remote) args.push(options.remote);
        if (options.branch) args.push(options.branch);
        break;
      case 'clone':
        // CRITICAL: Validate repository URL is provided
        if (!options.url && !options.repository) {
          return {
            content: [{
              type: "text",
              text: `❌ Missing repository URL for git clone operation\n\nWorking Directory: ${repoPath}\n\n🔧 Required parameter missing:\n• options.url or options.repository must contain the Git repository URL\n\n📝 Example usage:\n{
  "operation": "clone",
  "options": {
    "url": "https://github.com/user/repo.git",
    "directory": "my-repo"
  }
}\n\nℹ️ For GitHub repositories:\n• HTTPS: https://github.com/user/repo.git\n• SSH: git@github.com:user/repo.git"`
            }],
            isError: true,
          };
        }
        
        args.push('clone');
        
        // Clone options
        if (options.depth) {
          args.push('--depth', options.depth.toString());
        }
        
        if (options.branch) {
          args.push('--branch', options.branch);
        }
        
        if (options.single_branch) {
          args.push('--single-branch');
        }
        
        if (options.shallow) {
          args.push('--shallow-submodules');
        }
        
        if (options.recursive || options.recurse_submodules) {
          args.push('--recursive');
        }
        
        if (options.bare) {
          args.push('--bare');
        }
        
        if (options.mirror) {
          args.push('--mirror');
        }
        
        if (options.quiet) {
          args.push('--quiet');
        }
        
        if (options.verbose) {
          args.push('--verbose');
        }
        
        // Add the repository URL
        const repoUrl = options.url || options.repository;
        args.push(repoUrl);
        
        // Add target directory if specified
        if (options.directory || options.target) {
          const targetDir = options.directory || options.target;
          args.push(targetDir);
        }
        
        console.error(`[GIT-CLONE] Prepared clone args: [${args.join(', ')}]`);
        break;
      case 'remote':
        // Enhanced remote operations with comprehensive subcommand handling
        if (options.subcommand === 'add') {
          // Validate required parameters for adding remote
          if (!options.name || !options.url) {
            return {
              content: [{
                type: "text",
                text: `❌ Missing required parameters for git remote add\n\nWorking Directory: ${repoPath}\n\n🔧 Required parameters:\n• options.name: Remote name (e.g., 'origin')\n• options.url: Repository URL\n\n📝 Example:\n{
  "operation": "remote",
  "options": {
    "subcommand": "add",
    "name": "origin",
    "url": "https://github.com/user/repo.git"
  }
}\n\nℹ️ Common remote names:\n• origin (primary repository)\n• upstream (original repository for forks)"`
              }],
              isError: true,
            };
          }
          
          // Add the remote using clean execution
          const addResult = await executeGitCommandClean(['remote', 'add', options.name, options.url], repoPath, 10000);
          if (addResult.success) {
            return {
              content: [{
                type: "text",
                text: `✅ Successfully added remote '${options.name}'\n\nRemote Name: ${options.name}\nURL: ${options.url}\nWorking Directory: ${repoPath}\n\n📝 Next steps:\n• Push to remote: git push ${options.name} <branch-name>\n• Set upstream: git push --set-upstream ${options.name} <branch-name>\n• View all remotes: git remote -v`
              }],
              isError: false,
            };
          } else {
            return {
              content: [{
                type: "text",
                text: `❌ Failed to add remote '${options.name}'\n\nWorking Directory: ${repoPath}\nError: ${addResult.stderr}\n\n🔧 Common issues:\n• Remote name already exists\n• Invalid repository URL\n• Network connectivity problems\n• Permission denied to repository`
              }],
              isError: true,
            };
          }
        } else if (options.subcommand === 'remove' || options.subcommand === 'rm') {
          if (!options.name) {
            return {
              content: [{
                type: "text",
                text: `❌ Missing remote name for git remote remove\n\nWorking Directory: ${repoPath}\n\n🔧 Required: options.name (remote name to remove)\n\n📝 Example:\n{
  "operation": "remote",
  "options": {
    "subcommand": "remove",
    "name": "origin"
  }
}`
              }],
              isError: true,
            };
          }
          
          const removeResult = await executeGitCommandClean(['remote', 'remove', options.name], repoPath, 10000);
          if (removeResult.success) {
            return {
              content: [{
                type: "text",
                text: `✅ Successfully removed remote '${options.name}'\n\nWorking Directory: ${repoPath}`
              }],
              isError: false,
            };
          } else {
            return {
              content: [{
                type: "text",
                text: `❌ Failed to remove remote '${options.name}'\n\nWorking Directory: ${repoPath}\nError: ${removeResult.stderr}\n\n🔧 Possible issue: Remote '${options.name}' does not exist`
              }],
              isError: true,
            };
          }
        } else {
          // Default: list remotes or other subcommands
          const remoteResult = await executeGitCommandClean(['remote', '-v'], repoPath, 10000);
          if (remoteResult.success) {
            const remoteOutput = remoteResult.stdout.trim();
            if (remoteOutput.length === 0) {
              return {
                content: [{
                  type: "text",
                  text: `ℹ️ No remotes configured in repository\n\nWorking Directory: ${repoPath}\n\n🔧 To add a remote:\n{
  "operation": "remote",
  "options": {
    "subcommand": "add",
    "name": "origin",
    "url": "https://github.com/user/repo.git"
  }
}\n\n📋 Common workflow:\n1. Add remote: git remote add origin <url>\n2. Push with upstream: git push --set-upstream origin <branch>\n3. Future pushes: git push`
                }],
                isError: false,
              };
            } else {
              return {
                content: [{
                  type: "text",
                  text: `✅ Configured remotes\n\nWorking Directory: ${repoPath}\n\n${remoteOutput}\n\n📝 Remote format: <name> <url> (fetch/push)`
                }],
                isError: false,
              };
            }
          } else {
            return {
              content: [{
                type: "text",
                text: `❌ Failed to list remotes\n\nWorking Directory: ${repoPath}\nError: ${remoteResult.stderr}`
              }],
              isError: true,
            };
          }
        }
        break;
      case 'init':
        args.push('init');
        if (options.bare) args.push('--bare');
        break;
      case 'fetch':
        // CRITICAL FIX: Validate remote is configured before attempting fetch
        // This prevents git fetch from hanging when no remote is configured
        const fetchRemoteName = options.remote || 'origin';
        const fetchRemoteValidation = await executeCommand('git', ['remote', 'get-url', fetchRemoteName], repoPath, 10000, 'git_remote');
        if (fetchRemoteValidation.isError) {
          return {
            content: [{
              type: "text",
              text: `❌ No remote '${fetchRemoteName}' configured for fetch operation\n\nWorking Directory: ${repoPath}\n\n🔧 To fix this:\n1. Add a remote: git remote add ${fetchRemoteName} <repository-url>\n2. Or specify a different remote with options.remote\n\nThis validation prevents git fetch from hanging indefinitely.`
            }],
            isError: true,
          };
        }
        
        args.push('fetch');
        
        // Fetch options
        if (options.all) {
          args.push('--all');
        }
        
        if (options.prune) {
          args.push('--prune');
        }
        
        if (options.tags) {
          args.push('--tags');
        }
        
        if (options.verbose) {
          args.push('--verbose');
        }
        
        if (options.dry_run) {
          args.push('--dry-run');
        }
        
        // Add remote and refspec
        if (options.remote) args.push(options.remote);
        if (options.refspec) args.push(options.refspec);
        break;
      case 'init_and_push':
        // This is a composite operation that will be handled specially
        return await handleInitAndPushWorkflow(repoPath, options);
      case 'pull_and_push':
        // This is a composite operation for pull-then-push workflow
        return await handlePullAndPushWorkflow(repoPath, options);
      case 'setup_remote_and_pull':
        // Composite operation: setup remote and pull
        return await handleSetupRemoteAndPullWorkflow(repoPath, options);
      default:
        return {
          content: [{ type: "text", text: `Unsupported git operation: ${operation}` }],
          isError: true,
        };
    }

    // Determine operation type for appropriate timeout
    let operationType: string;
    switch (operation) {
      case 'status':
      case 'log':
      case 'diff':
        operationType = 'git_status'; // Quick operations
        break;
      case 'add':
        operationType = 'git_add'; // Medium operation
        break;
      case 'commit':
        operationType = 'git_commit'; // Medium operation
        break;
      case 'push':
        operationType = 'git_push'; // Push operations
        break;
      case 'pull':
        operationType = 'git_pull'; // Pull operations
        break;
      case 'fetch':
        operationType = 'git_fetch'; // Fetch operations
        break;
      case 'clone':
        operationType = 'npm_run'; // Clone can be slow due to network
        break;
      case 'init':
      case 'branch':
      case 'checkout':
        operationType = `git_${operation}`; // Other git operations
        break;
      default:
        operationType = `git_${operation}`; // Fallback
        break;
    }
    
    // CRITICAL FIX: Add non-interactive global flags to prevent hanging
    // BUT allow credential helpers for authentication
    const finalArgs = [
      '-c', 'core.editor=true',           // Use 'true' as editor to avoid hanging on editor prompts
      '-c', 'advice.detachedHead=false',  // Disable advice messages
      '-c', 'core.askpass=true',          // Prevent password prompts
      // REMOVED: credential.helper= to allow GitHub authentication
      ...args
    ];
    
    console.error(`[GIT-SAFE] Executing git with safe flags: git ${finalArgs.join(' ')}`);
    
    const result = await executeCommand('git', finalArgs, repoPath, undefined, operationType);
    
    // Ensure we never return null
    if (!result) {
      return {
        content: [{ type: "text", text: `Git operation '${operation}' completed but returned no result` }],
        isError: true,
      };
    }
    
    // Special handling for Git commit 'nothing to commit' scenario
    if (operation === 'commit' && result.isError) {
      const outputText = result.content[0]?.text || '';
      if (outputText.includes('nothing to commit') || outputText.includes('working tree clean')) {
        console.error(`[GIT-COMMIT-CLEAN] Converting 'nothing to commit' from error to success`);
        return {
          content: [{ 
            type: "text", 
            text: `✅ Working tree is clean, nothing to commit. Repository is up to date.\n\nWorking Directory: ${repoPath}\nBranch: ${outputText.includes('On branch') ? outputText.split('\n')[0] : 'Current branch'}\n\n💡 This means all your changes are already committed. No action needed.` 
          }],
          isError: false, // Convert error to success
        };
      }
    }
    
    return result;
  } catch (error) {
    return {
      content: [{ type: "text", text: `Git operation '${operation}' failed: ${error instanceof Error ? error.message : String(error)}` }],
      isError: true,
    };
  }
}

// Package manager operations handler
async function handlePackageManager(manager: string, operation: string, workingDir: string, options: any): Promise<any> {
  try {
    let command = manager;
    let args: string[] = [];

    switch (manager) {
      case 'npm':
        switch (operation) {
          case 'install':
            args = ['install'];
            if (options.package) args.push(options.package);
            if (options.dev) args.push('--save-dev');
            if (options.global) args.push('--global');
            break;
          case 'list':
            args = ['list'];
            if (options.depth !== undefined) args.push(`--depth=${options.depth}`);
            if (options.global) args.push('--global');
            break;
          case 'run':
            if (!options.script) {
              return { content: [{ type: "text", text: "❌ Error: script name required for npm run" }], isError: true };
            }
            args = ['run', options.script];
            break;
          case 'update':
            args = ['update'];
            if (options.package) args.push(options.package);
            if (options.global) args.push('--global');
            break;
          case 'remove':
            if (!options.package) {
              return { content: [{ type: "text", text: "❌ Error: package name required for npm remove" }], isError: true };
            }
            args = ['uninstall', options.package];
            if (options.global) args.push('--global');
            break;
        }
        break;
        
      case 'yarn':
        switch (operation) {
          case 'install':
            args = options.package ? ['add', options.package] : ['install'];
            if (options.dev) args.push('--dev');
            if (options.global) args.push('--global');
            break;
          case 'list':
            args = ['list'];
            if (options.depth !== undefined) args.push(`--depth=${options.depth}`);
            break;
          case 'run':
            if (!options.script) {
              return { content: [{ type: "text", text: "❌ Error: script name required for yarn run" }], isError: true };
            }
            args = ['run', options.script];
            break;
          case 'update':
            args = options.package ? ['upgrade', options.package] : ['upgrade'];
            break;
          case 'remove':
            if (!options.package) {
              return { content: [{ type: "text", text: "❌ Error: package name required for yarn remove" }], isError: true };
            }
            args = ['remove', options.package];
            break;
        }
        break;
        
      case 'pip':
        switch (operation) {
          case 'install':
            if (!options.package) {
              return { content: [{ type: "text", text: "❌ Error: package name required for pip install" }], isError: true };
            }
            args = ['install', options.package];
            if (options.user) args.push('--user');
            if (options.upgrade) args.push('--upgrade');
            break;
          case 'list':
            args = ['list'];
            if (options.outdated) args.push('--outdated');
            if (options.user) args.push('--user');
            break;
          case 'run':
            return { content: [{ type: "text", text: "❌ Error: pip does not support 'run' operation. Use 'python -m module' instead." }], isError: true };
          case 'update':
            if (!options.package) {
              return { content: [{ type: "text", text: "❌ Error: package name required for pip update" }], isError: true };
            }
            args = ['install', '--upgrade', options.package];
            if (options.user) args.push('--user');
            break;
          case 'remove':
            if (!options.package) {
              return { content: [{ type: "text", text: "❌ Error: package name required for pip remove" }], isError: true };
            }
            args = ['uninstall', options.package, '-y']; // -y for non-interactive
            break;
        }
        break;
        
      case 'composer':
        switch (operation) {
          case 'install':
            args = options.package ? ['require', options.package] : ['install'];
            if (options.dev) args.push('--dev');
            if (options.global) {
              command = 'composer';
              args.unshift('global');
            }
            break;
          case 'list':
            args = ['show'];
            if (options.installed) args.push('--installed');
            break;
          case 'run':
            if (!options.script) {
              return { content: [{ type: "text", text: "❌ Error: script name required for composer run" }], isError: true };
            }
            args = ['run-script', options.script];
            break;
          case 'update':
            args = options.package ? ['update', options.package] : ['update'];
            break;
          case 'remove':
            if (!options.package) {
              return { content: [{ type: "text", text: "❌ Error: package name required for composer remove" }], isError: true };
            }
            args = ['remove', options.package];
            break;
        }
        break;
        
      case 'dotnet':
        switch (operation) {
          case 'install':
            if (!options.package) {
              return { content: [{ type: "text", text: "❌ Error: package name required for dotnet add package" }], isError: true };
            }
            args = ['add', 'package', options.package];
            if (options.version) args.push('--version', options.version);
            break;
          case 'list':
            args = ['list', 'package'];
            if (options.outdated) args.push('--outdated');
            break;
          case 'run':
            if (!options.script) {
              return { content: [{ type: "text", text: "❌ Error: project or script required for dotnet run" }], isError: true };
            }
            args = ['run'];
            if (options.project) args.push('--project', options.project);
            break;
          case 'update':
            args = options.package ? ['add', 'package', options.package] : ['restore'];
            break;
          case 'remove':
            if (!options.package) {
              return { content: [{ type: "text", text: "❌ Error: package name required for dotnet remove package" }], isError: true };
            }
            args = ['remove', 'package', options.package];
            break;
        }
        break;
        
      default:
        return {
          content: [{ type: "text", text: `❌ Unsupported package manager: ${manager}\n\n📋 Supported managers: npm, yarn, pip, composer, dotnet` }],
          isError: true,
        };
    }

    // Determine operation type for appropriate timeout
    let operationType = 'npm_list'; // Default
    if (manager === 'npm') {
      if (operation === 'install') {
        operationType = 'npm_install';
      } else if (operation === 'run') {
        operationType = 'npm_run';
      } else if (operation === 'list') {
        operationType = 'npm_list';
      }
    }
    
    const result = await executeCommand(command, args, workingDir, undefined, operationType);
    
    // Ensure we never return null
    if (!result) {
      return {
        content: [{ type: "text", text: `Package manager operation '${operation}' completed but returned no result` }],
        isError: true,
      };
    }
    
    return result;
  } catch (error) {
    return {
      content: [{ type: "text", text: `Package manager operation '${operation}' failed: ${error instanceof Error ? error.message : String(error)}` }],
      isError: true,
    };
  }
}

// Enhanced run operations handler with progress streaming and smart timeouts
async function handleRunOperations(operation: string, workingDir: string, options: any): Promise<any> {
  const startTime = Date.now();
  console.error(`[RUN-OP] Starting ${operation} in ${workingDir} with options:`, options);
  
  try {
    let result;
    let operationType = operation; // Default operation type for timeout lookup
    
    switch (operation) {
      case 'build': {
        const buildCmd = options.command || 'npm run build';
        const buildArgs = buildCmd.split(' ').slice(1);
        const cmd = buildCmd.split(' ')[0];
        
        // Determine specific operation type for timeout
        if (cmd === 'npm' && buildArgs[0] === 'run') {
          operationType = 'npm_run';
        }
        
        console.error(`[BUILD] Executing: ${cmd} ${buildArgs.join(' ')}`);
        result = await executeCommand(cmd, buildArgs, workingDir, undefined, operationType);
        break;
      }
      
      case 'test': {
        const testCmd = options.command || 'npm test';
        const testArgs = testCmd.split(' ').slice(1);
        const cmd = testCmd.split(' ')[0];
        
        // Test operations can be very long-running
        operationType = 'test';
        
        console.error(`[TEST] Executing: ${cmd} ${testArgs.join(' ')}`);
        result = await executeCommand(cmd, testArgs, workingDir, undefined, operationType);
        break;
      }
      
      case 'process_list': {
        const isWindows = process.platform === "win32";
        const psCmd = isWindows ? "tasklist" : "ps";
        const psArgs = isWindows ? ["/fo", "csv"] : ["aux"];
        
        operationType = 'process_list'; // Quick operation
        
        console.error(`[PROCESS-LIST] Executing: ${psCmd} ${psArgs.join(' ')}`);
        result = await executeCommand(psCmd, psArgs, workingDir, undefined, operationType);
        break;
      }
      
      case 'dev_server': {
        if (!options.command) {
          return {
            content: [{ type: "text", text: "Error: command is required for dev_server operation" }],
            isError: true,
          };
        }
        
        const serverCmd = options.command || 'npm run dev';
        const serverArgs = serverCmd.split(' ').slice(1);
        const cmd = serverCmd.split(' ')[0];
        
        operationType = 'npm_run'; // Dev servers can run for a long time
        
        console.error(`[DEV-SERVER] Executing: ${cmd} ${serverArgs.join(' ')}`);
        result = await executeCommand(cmd, serverArgs, workingDir, undefined, operationType);
        break;
      }
      
      case 'process_kill': {
        if (!options.pid && !options.name) {
          return {
            content: [{ type: "text", text: "Error: pid or name is required for process_kill operation" }],
            isError: true,
          };
        }
        
        const isWindows = process.platform === "win32";
        let killCmd, killArgs;
        
        if (isWindows) {
          killCmd = 'taskkill';
          killArgs = options.pid ? ['/PID', options.pid.toString(), '/F'] : ['/IM', options.name, '/F'];
        } else {
          killCmd = 'kill';
          killArgs = options.pid ? ['-9', options.pid.toString()] : ['-9', `$(pgrep ${options.name})`];
        }
        
        operationType = 'process_list'; // Quick operation
        
        console.error(`[PROCESS-KILL] Executing: ${killCmd} ${killArgs.join(' ')}`);
        result = await executeCommand(killCmd, killArgs, workingDir, undefined, operationType);
        break;
      }
      
      case 'command': {
        if (!options.command) {
          return {
            content: [{ type: "text", text: "Error: command is required" }],
            isError: true,
          };
        }
        
        const commandParts = options.command.split(' ');
        const cmd = commandParts[0];
        const cmdArgs = commandParts.slice(1);
        
        // Determine operation type based on command
        if (cmd === 'npm') {
          if (cmdArgs[0] === 'install' || cmdArgs[0] === 'i') {
            operationType = 'npm_install';
          } else if (cmdArgs[0] === 'run') {
            operationType = 'npm_run';
          } else if (cmdArgs[0] === 'list' || cmdArgs[0] === 'ls') {
            operationType = 'npm_list';
          } else {
            operationType = 'npm_run'; // Default for npm commands
          }
        } else if (cmd.includes('git')) {
          operationType = 'git_status'; // Default for git commands
        } else {
          operationType = 'command'; // Generic command timeout
        }
        
        console.error(`[COMMAND] Executing: ${cmd} ${cmdArgs.join(' ')} (type: ${operationType})`);
        result = await executeCommand(cmd, cmdArgs, workingDir, undefined, operationType);
        break;
      }
      
      default:
        return {
          content: [{ type: "text", text: `Unsupported run operation: ${operation}. Supported operations: build, test, process_list, process_kill, dev_server, command` }],
          isError: true,
        };
    }
    
    // Ensure we never return null
    if (!result) {
      return {
        content: [{ type: "text", text: `Run operation '${operation}' completed but returned no result` }],
        isError: true,
      };
    }
    
    const duration = Date.now() - startTime;
    console.error(`[RUN-OP] Completed ${operation} in ${Math.floor(duration/1000)}s`);
    
    return result;
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[RUN-OP] Failed ${operation} after ${Math.floor(duration/1000)}s:`, errorMessage);
    return {
      content: [{ type: "text", text: `❌ Run operation '${operation}' failed: ${errorMessage}` }],
      isError: true,
    };
  }
}

// Docker operations handler  
async function handleDockerOperations(operation: string, options: any): Promise<any> {
  try {
    let args: string[] = [operation];
    
    switch (operation) {
      case 'ps':
        if (options.all) args.push('-a');
        break;
      case 'images':
        break;
      case 'logs':
        if (!options.container_id) {
          return { content: [{ type: "text", text: "Error: container_id required for logs" }], isError: true };
        }
        args.push(options.container_id);
        break;
      default:
        return {
          content: [{ type: "text", text: `Unsupported docker operation: ${operation}` }],
          isError: true,
        };
    }

    const result = await executeCommand('docker', args, process.cwd());
    
    // Ensure we never return null
    if (!result) {
      return {
        content: [{ type: "text", text: `Docker operation '${operation}' completed but returned no result` }],
        isError: true,
      };
    }
    
    return result;
  } catch (error) {
    return {
      content: [{ type: "text", text: `Docker operation '${operation}' failed: ${error instanceof Error ? error.message : String(error)}` }],
      isError: true,
    };
  }
}

// Network operations handler
async function handleNetworkOperations(operation: string, target?: string, options?: any): Promise<any> {
  try {
    let command = '';
    let args: string[] = [];
    
    switch (operation) {
      case 'ping':
        if (!target) {
          return { content: [{ type: "text", text: "❌ Ping requires a target (hostname or IP address)" }], isError: true };
        }
        command = process.platform === 'win32' ? 'ping' : 'ping';
        args = process.platform === 'win32' ? ['-n', '4', target] : ['-c', '4', target];
        if (options.count) {
          args[1] = process.platform === 'win32' ? options.count.toString() : options.count.toString();
        }
        break;
        
      case 'curl':
        if (!target) {
          return { content: [{ type: "text", text: "❌ Curl requires a target URL" }], isError: true };
        }
        command = 'curl';
        args = [target];
        if (options.method) args.push('-X', options.method);
        if (options.headers) {
          Object.entries(options.headers).forEach(([key, value]) => {
            args.push('-H', `${key}: ${value}`);
          });
        }
        if (options.data) args.push('-d', options.data);
        if (options.follow) args.push('-L');
        if (options.insecure) args.push('-k');
        if (options.verbose) args.push('-v');
        if (options.silent) args.push('-s');
        break;
        
      case 'wget':
        if (!target) {
          return { content: [{ type: "text", text: "❌ Wget requires a target URL" }], isError: true };
        }
        command = 'wget';
        args = [target];
        if (options.output) args.push('-O', options.output);
        if (options.quiet) args.push('-q');
        if (options.no_check_certificate) args.push('--no-check-certificate');
        break;
        
      case 'dns_lookup':
        if (!target) {
          return { content: [{ type: "text", text: "❌ DNS lookup requires a target hostname" }], isError: true };
        }
        command = process.platform === 'win32' ? 'nslookup' : 'nslookup';
        args = [target];
        if (options.dns_server) args.push(options.dns_server);
        break;
        
      case 'port_scan':
        if (!target) {
          return { content: [{ type: "text", text: "❌ Port scan requires a target (hostname or IP address)" }], isError: true };
        }
        // Use netcat for basic port checking (Windows: Test-NetConnection via PowerShell)
        if (process.platform === 'win32') {
          command = 'powershell';
          const port = options.port || 80;
          args = ['-Command', `Test-NetConnection -ComputerName ${target} -Port ${port} | Format-Table -AutoSize`];
        } else {
          command = 'nc';
          const port = options.port || 80;
          args = ['-zv', target, port.toString()];
        }
        break;
        
      case 'network_info':
        // Get network interface information
        command = process.platform === 'win32' ? 'ipconfig' : 'ifconfig';
        args = process.platform === 'win32' ? ['/all'] : [];
        break;
        
      default:
        return {
          content: [{ type: "text", text: `❌ Unsupported network operation: ${operation}\n\n📋 Available operations: ping, curl, wget, port_scan, dns_lookup, network_info` }],
          isError: true,
        };
    }
    
    const result = await executeCommand(command, args, process.cwd(), undefined, 'command');
    
    // Ensure we never return null
    if (!result) {
      return {
        content: [{ type: "text", text: `Network operation '${operation}' completed but returned no result` }],
        isError: true,
      };
    }
    
    return result;
  } catch (error) {
    return {
      content: [{ type: "text", text: `❌ Network operation '${operation}' failed: ${error instanceof Error ? error.message : String(error)}` }],
      isError: true,
    };
  }
}

// Pre-computed static tool definitions for optimal performance
const STATIC_TOOLS_RESPONSE = {
  tools: [
    {
      name: "execute_command",
      description: "🚫 Execute NON-GIT shell commands only. ALL Git commands (git, git checkout, etc.) are BLOCKED and must use 'git_operations' tool instead.",
      inputSchema: {
        type: "object",
        properties: {
          command: { type: "string", description: "🚫 The command to execute (Git commands are BLOCKED - use git_operations tool for ALL git operations)", minLength: 1 },
          args: { type: "array", items: { type: "string" }, description: "Command arguments", default: [] },
          timeout: { type: "number", description: "Timeout in milliseconds", minimum: 1000, maximum: 300000, default: 30000 },
          workingDirectory: { type: "string", description: "Working directory for execution" }
        },
        required: ["command"]
      }
    },
    {
      name: "get_system_info",
      description: "Get system information including platform, architecture, and Node.js version",
      inputSchema: {
        type: "object",
        properties: {
          detailed: { type: "boolean", description: "Include detailed system information", default: false }
        }
      }
    },
    {
      name: "git_operations",
      description: "🔧 PREFERRED tool for ALL Git version control operations (init, clone, add, commit, push, pull, remote, etc.). Use this instead of execute_command for git commands.",
      inputSchema: {
        type: "object",
        properties: {
          operation: {
            type: "string",
            enum: ['status', 'log', 'diff', 'branch', 'checkout', 'add', 'commit', 'push', 'pull', 'fetch', 'clone', 'remote', 'init', 'init_and_push', 'pull_and_push', 'setup_remote_and_pull'],
            description: "Git operation to perform - includes remote operations for adding/managing remotes"
          },
          repo_path: { type: "string", description: "Repository path", default: "." },
          options: { type: "object", description: "Operation-specific options:\n  Clone: {url: 'https://github.com/user/repo.git', directory: 'repo-name', branch: 'main', depth: 1}\n  Remote add: {subcommand: 'add', name: 'origin', url: 'https://github.com/user/repo.git'}\n  Remote list: {} (default) or {subcommand: 'list'} - shows all configured remotes\n  Remote remove: {subcommand: 'remove', name: 'origin'}\n  Setup remote and pull: {remote_url: 'https://github.com/user/repo.git', remote_name: 'origin'} - one-step solution\n  Branch create: {create: true, name: 'feature-branch'}\n  Branch checkout: {checkout: true, name: 'main'}\n  Checkout new: {name: 'new-branch', create: true}\n  Push upstream: {set_upstream: true} or {u: true} (auto-detected for new branches)\n  Push force: {force: true} or {force: 'with-lease'}", default: {} }
        },
        required: ["operation"]
      }
    },
    {
      name: "package_manager",
      description: "Package manager operations for npm, yarn, pip, composer, dotnet",
      inputSchema: {
        type: "object",
        properties: {
          manager: { type: "string", enum: ['npm', 'yarn', 'pip', 'composer', 'dotnet'], description: "Package manager to use" },
          operation: { type: "string", enum: ['install', 'run', 'list', 'update', 'remove'], description: "Operation to perform" },
          working_dir: { type: "string", description: "Working directory", default: "." },
          options: { type: "object", description: "Operation options", default: {} }
        },
        required: ["manager", "operation"]
      }
    },
    {
      name: "run_operations",
      description: "Build, test, and process management operations",
      inputSchema: {
        type: "object",
        properties: {
          operation: { type: "string", enum: ['command', 'build', 'test', 'dev_server', 'process_list', 'process_kill'], description: "Run operation to perform" },
          working_dir: { type: "string", description: "Working directory" },
          options: { type: "object", description: "Operation options", default: {} }
        },
        required: ["operation"]
      }
    },
    {
      name: "docker_operations",
      description: "Docker container and image management",
      inputSchema: {
        type: "object",
        properties: {
          operation: { type: "string", enum: ['ps', 'images', 'logs', 'exec', 'build', 'run', 'stop', 'compose'], description: "Docker operation to perform" },
          options: { type: "object", description: "Operation options", default: {} }
        },
        required: ["operation"]
      }
    },
    {
      name: "network_operations",
      description: "Network utilities and connectivity testing (ping, curl, DNS lookup, port scanning)",
      inputSchema: {
        type: "object",
        properties: {
          operation: { type: "string", enum: ['ping', 'curl', 'wget', 'port_scan', 'dns_lookup', 'network_info'], description: "Network operation to perform" },
          target: { type: "string", description: "Target hostname, IP address, or URL" },
          options: { type: "object", description: "Operation-specific options (e.g., {port: 80, count: 5, method: 'GET'})", default: {} }
        },
        required: ["operation"]
      }
    }
  ]
};

// Create and configure the server
const server = new Server(
  {
    name: "mcp-cli-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// CRITICAL FIX: Non-blocking list tools handler with timeout protection
server.setRequestHandler(ListToolsRequestSchema, async () => {
  const startTime = Date.now();
  console.error(`[PROTOCOL-TOOLS] ListTools called at ${startTime}`);
  
  try {
    // Add timeout protection at MCP request level
    const timeoutPromise = new Promise<typeof STATIC_TOOLS_RESPONSE>((_, reject) => {
      setTimeout(() => {
        reject(new Error('ListTools request timed out after 5 seconds'));
      }, 5000); // 5 second timeout for protocol requests
    });
    
    const responsePromise = Promise.resolve(STATIC_TOOLS_RESPONSE);
    
    // Race between response and timeout
    const response = await Promise.race([responsePromise, timeoutPromise]);
    
    const duration = Date.now() - startTime;
    console.error(`[PROTOCOL-TOOLS] ListTools completed in ${duration}ms`);
    
    return response;
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[PROTOCOL-TOOLS-ERROR] ListTools failed after ${duration}ms:`, error);
    
    // Return minimal response even if there's an error
    return {
      tools: [{
        name: "error_info",
        description: `Tool listing failed: ${error instanceof Error ? error.message : String(error)}`,
        inputSchema: { type: "object", properties: {} }
      }]
    };
  }
});


// CRITICAL FIX: Handle tool calls with proper timeout and error handling
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const requestStart = Date.now();
  const requestId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  console.error(`[TOOL-REQUEST] ${requestId} CallTool started: ${request.params?.name}`);
  
  // Update watchdog activity
  serverWatchdog.updateLastActivity();
  
  // Add MCP request-level timeout (separate from tool execution timeout)
  const MCP_REQUEST_TIMEOUT = 120000; // 2 minutes for entire MCP request
  
  try {
    const requestTimeoutPromise = new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`MCP CallTool request timed out after ${MCP_REQUEST_TIMEOUT/1000} seconds`));
      }, MCP_REQUEST_TIMEOUT);
    });
    
    // Execute the tool call inline instead of separate function
    const executionPromise = (async () => {
      let result;
      
      try {
        // Validate request parameters
        if (!request.params || !request.params.name) {
          console.error(`[DEBUG] Invalid request: missing tool name`);
          return {
            content: [{ type: "text", text: "Invalid request: missing tool name" }],
            isError: true,
          };
        }
        
        console.error(`[DEBUG] Processing tool call: ${request.params.name}`);

        switch (request.params.name) {
          case "execute_command": {
            try {
              const args = ExecuteCommandSchema.parse(request.params.arguments || {});
              
              // COMPLETE BLOCK: Check if this is ANY git-related command
              const command = args.command.toLowerCase().trim();
              const gitKeywords = [
                'git', 'checkout', 'commit', 'push', 'pull', 'fetch', 'clone', 'init',
                'add', 'rm', 'mv', 'status', 'log', 'diff', 'branch', 'merge', 
                'rebase', 'reset', 'tag', 'remote', 'stash', 'cherry-pick',
                'bisect', 'grep', 'show', 'config', 'clean', 'archive', 'blame',
                'describe', 'shortlog', 'reflog', 'rev-parse', 'fsck', 'gc',
                'prune', 'pack-refs', 'update-index', 'ls-files', 'cat-file'
              ];
              
              const isGitCommand = (
                command === 'git' || 
                command.startsWith('git ') ||
                command.startsWith('git-') ||
                command.endsWith('git') ||
                command.includes('/git') ||
                command.includes('\\git') ||
                gitKeywords.some(keyword => command.includes(keyword)) ||
                (args.args && args.args.length > 0 && args.args.some(arg => 
                  gitKeywords.some(keyword => arg.toLowerCase().includes(keyword))
                ))
              );
              
              if (isGitCommand) {
                return {
                  content: [{ 
                    type: "text", 
                    text: `🚫 BLOCKED: Git commands must use the 'git_operations' tool instead of 'execute_command'.\n\n` +
                          `❌ Attempted command: ${args.command} ${(args.args || []).join(' ')}\n\n` +
                          `✅ Use git_operations tool with operations like:\n` +
                          `• init, clone, status, add, commit\n` +
                          `• push, pull, fetch, remote\n` +
                          `• branch, checkout, log, diff\n\n` +
                          `💡 Example: Use git_operations with operation='checkout' and options={name: 'branch-name'}\n\n` +
                          `📋 This ensures proper git handling, authentication, and error management.`
                  }],
                  isError: true,
                };
              }
              
              // Security check
              const safety = isCommandSafe(args.command);
              if (!safety.safe) {
                return {
                  content: [{ 
                    type: "text", 
                    text: `Security Error: ${safety.reason}` 
                  }],
                  isError: true,
                };
              }

              const workingDir = args.workingDirectory || process.cwd();
              result = await executeCommand(args.command, args.args, workingDir, args.timeout);
            } catch (parseError) {
              return {
                content: [{ type: "text", text: `Invalid execute_command arguments: ${parseError instanceof Error ? parseError.message : String(parseError)}` }],
                isError: true,
              };
            }
            break;
          }

          case "get_system_info": {
            try {
              const args = SystemInfoSchema.parse(request.params.arguments || {});
              
              const basicInfo = {
                platform: process.platform,
                arch: process.arch,
                nodeVersion: process.version,
                uptime: process.uptime(),
                cwd: process.cwd()
              };

              let infoText = `Platform: ${basicInfo.platform}\nArchitecture: ${basicInfo.arch}\nNode.js version: ${basicInfo.nodeVersion}\nUptime: ${Math.floor(basicInfo.uptime)}s\nWorking Directory: ${basicInfo.cwd}`;

              if (args.detailed) {
                const detailedInfo = {
                  totalMemory: Math.round(os.totalmem() / 1024 / 1024 / 1024 * 100) / 100,
                  freeMemory: Math.round(os.freemem() / 1024 / 1024 / 1024 * 100) / 100,
                  cpuCount: os.cpus().length,
                  hostname: os.hostname(),
                  homeDir: os.homedir()
                };
                
                infoText += `\n\nDetailed Information:\nTotal Memory: ${detailedInfo.totalMemory} GB\nFree Memory: ${detailedInfo.freeMemory} GB\nCPU Count: ${detailedInfo.cpuCount}\nHostname: ${detailedInfo.hostname}\nHome Directory: ${detailedInfo.homeDir}`;
              }

              result = {
                content: [{ type: "text", text: infoText }],
                isError: false,
              };
            } catch (parseError) {
              return {
                content: [{ type: "text", text: `Invalid get_system_info arguments: ${parseError instanceof Error ? parseError.message : String(parseError)}` }],
                isError: true,
              };
            }
            break;
          }

          case "git_operations": {
            try {
              const args = GitOperationsSchema.parse(request.params.arguments || {});
              
              // Enhanced logging for git remote operations
              if (args.operation === 'remote') {
                const timestamp = new Date().toISOString();
                console.error(`[GIT-REMOTE-START] ${timestamp} - Operation: ${args.operation}`);
                console.error(`[GIT-REMOTE-ARGS] Repo: ${args.repo_path}, Options: ${JSON.stringify(args.options)}`);
                console.error(`[GIT-REMOTE-MUTEX] Git mutex status before operation`);
              }
              
              const startTime = Date.now();
              result = await handleGitOperations(args.operation, args.repo_path, args.options);
              const duration = Date.now() - startTime;
              
              if (args.operation === 'remote') {
                const timestamp = new Date().toISOString();
                console.error(`[GIT-REMOTE-END] ${timestamp} - Completed in ${duration}ms`);
                console.error(`[GIT-REMOTE-RESULT] Success: ${!result?.isError}, Error: ${result?.isError || false}`);
              }
              
            } catch (parseError) {
              if (request.params.arguments?.operation === 'remote') {
                console.error(`[GIT-REMOTE-ERROR] Parse error: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
              }
              return {
                content: [{ type: "text", text: `Invalid git_operations arguments: ${parseError instanceof Error ? parseError.message : String(parseError)}` }],
                isError: true,
              };
            }
            break;
          }

          case "package_manager": {
            try {
              const args = PackageManagerSchema.parse(request.params.arguments || {});
              result = await handlePackageManager(args.manager, args.operation, args.working_dir, args.options);
            } catch (parseError) {
              return {
                content: [{ type: "text", text: `Invalid package_manager arguments: ${parseError instanceof Error ? parseError.message : String(parseError)}` }],
                isError: true,
              };
            }
            break;
          }

          case "run_operations": {
            console.error(`[DEBUG] run_operations case reached`);
            try {
              const args = RunOperationsSchema.parse(request.params.arguments || {});
              console.error(`[DEBUG] run_operations args parsed:`, args);
              const workingDir = args.working_dir || process.cwd();
              console.error(`[DEBUG] run_operations calling handleRunOperations with operation=${args.operation}, workingDir=${workingDir}`);
              result = await handleRunOperations(args.operation, workingDir, args.options);
              console.error(`[DEBUG] run_operations handleRunOperations returned:`, result ? 'valid result' : 'NULL/UNDEFINED');
            } catch (parseError) {
              console.error(`[DEBUG] run_operations parse error:`, parseError);
              return {
                content: [{ type: "text", text: `Invalid run_operations arguments: ${parseError instanceof Error ? parseError.message : String(parseError)}` }],
                isError: true,
              };
            }
            break;
          }

          case "docker_operations": {
            try {
              const args = DockerOperationsSchema.parse(request.params.arguments || {});
              result = await handleDockerOperations(args.operation, args.options);
            } catch (parseError) {
              return {
                content: [{ type: "text", text: `Invalid docker_operations arguments: ${parseError instanceof Error ? parseError.message : String(parseError)}` }],
                isError: true,
              };
            }
            break;
          }

          case "network_operations": {
            try {
              const args = NetworkOperationsSchema.parse(request.params.arguments || {});
              result = await handleNetworkOperations(args.operation, args.target, args.options);
            } catch (parseError) {
              return {
                content: [{ type: "text", text: `Invalid network_operations arguments: ${parseError instanceof Error ? parseError.message : String(parseError)}` }],
                isError: true,
              };
            }
            break;
          }

          default:
            // Fast rejection for unknown tools - don't let them timeout
            console.error(`[TOOL-ERROR] Unknown tool requested: ${request.params.name}`);
            return {
              content: [{ 
                type: "text", 
                text: `❌ Unknown tool: '${request.params.name}'\n\n📋 Available tools:\n• execute_command\n• get_system_info\n• git_operations\n• package_manager\n• run_operations\n• docker_operations\n• network_operations\n\n💡 Check your tool name spelling and try again.`
              }],
              isError: true,
            };
        }

        // Ensure result is never null or undefined
        console.error(`[DEBUG] Final result check - result is:`, result ? 'defined' : 'NULL/UNDEFINED');
        if (!result) {
          console.error(`[DEBUG] Returning error: Tool returned no result`);
          return {
            content: [{ type: "text", text: `Tool '${request.params.name}' returned no result` }],
            isError: true,
          };
        }

        // Validate result structure
        if (!result.content || !Array.isArray(result.content)) {
          console.error(`[DEBUG] Returning error: Invalid result format`);
          return {
            content: [{ type: "text", text: `Tool '${request.params.name}' returned invalid result format` }],
            isError: true,
          };
        }

        console.error(`[DEBUG] Returning successful result`);
        return result;

      } catch (error) {
        return {
          content: [{
            type: "text",
            text: `Error executing tool '${request.params?.name || 'unknown'}': ${error instanceof Error ? error.message : String(error)}`
          }],
          isError: true,
        };
      }
    })();
    
    // Race between execution and timeout
    const result = await Promise.race([executionPromise, requestTimeoutPromise]);
    
    const duration = Date.now() - requestStart;
    console.error(`[TOOL-REQUEST] ${requestId} CallTool completed in ${duration}ms`);
    
    return result;
    
  } catch (error) {
    const duration = Date.now() - requestStart;
    console.error(`[TOOL-REQUEST-ERROR] ${requestId} CallTool failed after ${duration}ms:`, error);
    
    return {
      content: [{
        type: "text",
        text: `⏰ Request timeout or error: ${error instanceof Error ? error.message : String(error)}\n\nThis request was terminated to prevent server blocking. The tool may still be running in the background.`
      }],
      isError: true,
    };
  }
});

// Handle initialization
server.setNotificationHandler(InitializedNotificationSchema, async () => {
  console.error("MCP CLI Server running on stdio");
});

// Simple Windows STDIO optimization without aggressive monitoring
class WindowsStdioOptimizer {
  constructor() {
    if (process.platform === 'win32') {
      this.applyWindowsOptimizations();
    }
  }
  
  private applyWindowsOptimizations() {
    // Set larger buffer sizes for Windows STDIO to prevent blocking
    if (process.stdout.setMaxListeners) {
      process.stdout.setMaxListeners(50);
      process.stderr.setMaxListeners(50);
      process.stdin.setMaxListeners(50);
    }
    
    // Prevent Windows console quick edit mode interference
    try {
      process.stderr.write('\x1b[?25l'); // Hide cursor
    } catch (e) {
      // Ignore if not supported
    }
    
    console.error('[WIN-OPT] Applied Windows STDIO optimizations');
  }
  
  cleanup() {
    // Nothing to clean up in simplified version
  }
}

// Global Windows optimizer
const windowsOptimizer = new WindowsStdioOptimizer();

// Start the server
async function main() {
  console.error('MCP CLI Server starting on Windows...');
  
  // Enhanced error handling for Windows
  process.on('uncaughtException', (error) => {
    console.error('[FATAL] Uncaught exception:', error);
    windowsOptimizer.cleanup();
    process.exit(1);
  });
  
  process.on('unhandledRejection', (reason, promise) => {
    console.error('[FATAL] Unhandled rejection:', reason);
    windowsOptimizer.cleanup();
    process.exit(1);
  });
  
  try {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('MCP CLI Server connected and ready');
    
    // Graceful shutdown handling
    process.on('SIGTERM', () => {
      console.error('SIGTERM received, shutting down gracefully...');
      windowsOptimizer.cleanup();
      process.exit(0);
    });
    
    process.on('SIGINT', () => {
      console.error('SIGINT received, shutting down gracefully...');
      windowsOptimizer.cleanup();
      process.exit(0);
    });
    
  } catch (error) {
    console.error('Failed to start MCP server:', error);
    windowsOptimizer.cleanup();
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Server error:", error);
  process.exit(1);
});