#!/usr/bin/env node

/**
 * Startup script for FIXED MCP CLI Server
 * Uses the properly implemented MCP JSON-RPC protocol server
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.error('🖥️  Starting FIXED MCP CLI Server');

// Path to the fixed compiled server
const serverPath = join(__dirname, 'dist', 'fixed-mcp-server.js');

// Verify compiled server exists
if (!fs.existsSync(serverPath)) {
  console.error(`❌ Fixed server not found at: ${serverPath}`);
  console.error('Run: npm run build');
  process.exit(1);
}

// Clean environment for MCP protocol
const env = {
  ...process.env,
  FORCE_COLOR: '0',              // Disable colors that could interfere with JSON
  NO_UPDATE_NOTIFIER: '1',       // Disable npm update notifications
  NODE_OPTIONS: '--max-old-space-size=2048'
};

// Start fixed server - CRITICAL: stdio must be configured properly for MCP
console.error('🚀 Launching fixed MCP server with proper JSON-RPC handling...');

const server = spawn(process.execPath, [serverPath], {
  stdio: ['inherit', 'inherit', 'inherit'],  // MCP uses stdin/stdout for JSON-RPC
  env: env,
  windowsHide: false
});

server.on('exit', (code, signal) => {
  const timestamp = new Date().toISOString();
  if (code === 0) {
    console.error(`[${timestamp}] ✅ Server exited normally`);
  } else {
    console.error(`[${timestamp}] ❌ Server exited with code: ${code}, signal: ${signal}`);
  }
  process.exit(code || 0);
});

server.on('error', (error) => {
  console.error('💥 Server process error:', error);
  process.exit(1);
});

// Handle parent process termination
process.on('SIGTERM', () => {
  console.error('Received SIGTERM, shutting down...');
  if (server && !server.killed) {
    server.kill('SIGTERM');
  }
});

process.on('SIGINT', () => {
  console.error('Received SIGINT, shutting down...');
  if (server && !server.killed) {
    server.kill('SIGTERM');
  }
});

console.error('✅ Fixed MCP server launcher ready - proper JSON-RPC protocol implemented');