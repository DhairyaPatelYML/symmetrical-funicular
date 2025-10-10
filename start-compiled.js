#!/usr/bin/env node

/**
 * Startup script for compiled MCP CLI Server
 * Uses the correct modular-mcp-server.js with git workflow tool
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.error('🖥️  Starting MCP CLI Server - Compiled Version');

// Path to the compiled modular server (with our git workflow tool)
const serverPath = join(__dirname, 'dist', 'modular-mcp-server.js');

// Verify compiled server exists
if (!fs.existsSync(serverPath)) {
  console.error(`❌ Compiled server not found at: ${serverPath}`);
  console.error('Run: npm run build');
  process.exit(1);
}

// Windows-optimized environment
const env = {
  ...process.env,
  FORCE_COLOR: '0',
  NO_UPDATE_NOTIFIER: '1',
  NODE_OPTIONS: '--max-old-space-size=2048'
};

// Start compiled server directly
console.error('🚀 Launching compiled modular MCP server...');

const server = spawn(process.execPath, [serverPath], {
  stdio: ['inherit', 'inherit', 'inherit'],
  env: env,
  windowsHide: false
});

server.on('exit', (code, signal) => {
  const timestamp = new Date().toISOString();
  if (code === 0) {
    console.error(`[${timestamp}] Server exited normally`);
  } else {
    console.error(`[${timestamp}] Server exited with code: ${code}, signal: ${signal}`);
  }
  process.exit(code || 0);
});

server.on('error', (error) => {
  console.error('Server process error:', error);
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

console.error('✅ Compiled MCP server launcher ready');