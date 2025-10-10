#!/usr/bin/env node

/**
 * SIMPLIFIED MCP CLI SERVER LAUNCHER
 * 
 * Fixes the stdio communication issues that were causing startup failures.
 * Uses direct Node.js execution instead of tsx to avoid process complications.
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.error('🖥️  Starting Simplified MCP CLI Server');

// Use direct Node.js execution for the server
const serverPath = join(__dirname, 'src', 'simple-mcp-server.js');

// Check if we need to create the simplified server
if (!fs.existsSync(serverPath)) {
  console.error('❌ Simple server not found, will create it...');
  // We'll create this next
}

const env = {
  ...process.env,
  NODE_ENV: 'production',
  MCP_LOG_LEVEL: 'info'
};

console.error('🚀 Launching simple MCP server...');

const server = spawn('node', [serverPath], {
  stdio: ['inherit', 'inherit', 'inherit'],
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
  console.error('💥 Server error:', error);
  process.exit(1);
});

// Only handle explicit termination, don't interfere with stdio
process.on('SIGTERM', () => {
  console.error('Received SIGTERM, shutting down...');
  if (server && !server.killed) {
    server.kill('SIGTERM');
  }
});

console.error('✅ Simple MCP server launcher ready');