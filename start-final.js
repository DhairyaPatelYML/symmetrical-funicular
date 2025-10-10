#!/usr/bin/env node

/**
 * FINAL WORKING MCP CLI SERVER
 * 
 * Uses the proven tsx approach with isolated clean server.
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.error('🖥️  Starting MCP CLI Server - Working TSX Version');

// Use tsx approach that was proven to work
const tsxPath = join(__dirname, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const serverPath = join(__dirname, 'src', 'isolated-mcp-server.ts');

if (!fs.existsSync(tsxPath)) {
  console.error(`❌ tsx not found at: ${tsxPath}`);
  console.error('Run: npm install');
  process.exit(1);
}

if (!fs.existsSync(serverPath)) {
  console.error(`❌ Isolated server not found at: ${serverPath}`);
  process.exit(1);
}

const env = {
  ...process.env,
  FORCE_COLOR: '0',
  NO_UPDATE_NOTIFIER: '1',
  NODE_OPTIONS: '--max-old-space-size=2048'
};

console.error('🚀 Launching isolated server with tsx...');

const server = spawn(process.execPath, [tsxPath, serverPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
  env: env,
  windowsHide: false
});

// Properly pipe stdio without interfering with MCP protocol
process.stdin.pipe(server.stdin);
server.stdout.pipe(process.stdout);
server.stderr.pipe(process.stderr);

server.on('exit', (code, signal) => {
  const timestamp = new Date().toISOString();
  if (code === 0) {
    console.error(`[${timestamp}] ✅ Server exited normally`);
  } else {
    console.error(`[${timestamp}] ❌ Server exited with code: ${code}, signal: ${signal}`);
  }
  // For MCP servers, exit with same code as server
  process.exit(code || 0);
});

server.on('error', (error) => {
  console.error('💥 Server error:', error);
  process.exit(1);
});

// Only handle explicit termination signals, not stdin close
process.on('SIGTERM', () => {
  console.error('Shutting down isolated server...');
  if (server && !server.killed) {
    server.kill('SIGTERM');
  }
  process.exit(0);
});

// Don't handle SIGINT as it interferes with piped input
// Let the server handle its own lifecycle

console.error('✅ Working MCP server launcher ready with git workflow tool');
