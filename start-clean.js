#!/usr/bin/env node

/**
 * FINAL STARTUP SCRIPT - Clean MCP CLI Server
 * 
 * This script launches the clean MCP server that properly implements
 * the MCP JSON-RPC protocol without STDIO interference.
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.error('🖥️  Starting CLEAN MCP CLI Server - Final Version');

// Path to the clean compiled server
const serverPath = join(__dirname, 'dist', 'clean-mcp-server.js');

// Verify server exists
if (!fs.existsSync(serverPath)) {
  console.error(`❌ Clean server not found at: ${serverPath}`);
  console.error('Run: npm run build');
  process.exit(1);
}

// Clean environment for MCP JSON-RPC protocol
const env = {
  ...process.env,
  FORCE_COLOR: '0',
  NO_UPDATE_NOTIFIER: '1',
  NODE_OPTIONS: '--max-old-space-size=2048'
};

console.error('🚀 Launching clean MCP server with proper JSON-RPC protocol...');

const server = spawn(process.execPath, [serverPath], {
  stdio: ['inherit', 'inherit', 'inherit'],
  env: env,
  windowsHide: false
});

server.on('exit', (code, signal) => {
  const timestamp = new Date().toISOString();
  if (code === 0) {
    console.error(`[${timestamp}] ✅ Clean server exited normally`);
  } else {
    console.error(`[${timestamp}] ❌ Clean server exited with code: ${code}, signal: ${signal}`);
  }
  process.exit(code || 0);
});

server.on('error', (error) => {
  console.error('💥 Clean server process error:', error);
  process.exit(1);
});

// Graceful shutdown handlers
process.on('SIGTERM', () => {
  console.error('Received SIGTERM, shutting down clean server...');
  if (server && !server.killed) {
    server.kill('SIGTERM');
  }
});

process.on('SIGINT', () => {
  console.error('Received SIGINT, shutting down clean server...');
  if (server && !server.killed) {
    server.kill('SIGTERM');
  }
});

console.error('✅ Clean MCP server ready - Fixed JSON-RPC protocol implementation');
console.error('📋 Features: Git workflow tool, proper STDIO handling, no logging interference');