#!/usr/bin/env node

// Working MCP server starter using the original tsx approach
// Uses the isolated server that has proper JSON-RPC protocol

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.error('🖥️  Starting MCP CLI Server - Working TSX Version');

// Direct paths to avoid batch file wrapper
const tsxPath = join(__dirname, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const serverPath = join(__dirname, 'src', 'isolated-mcp-server.ts');  // Use the clean isolated server

// Verify files exist
if (!fs.existsSync(tsxPath)) {
  console.error(`❌ tsx not found at: ${tsxPath}`);
  console.error('Run: npm install');
  process.exit(1);
}

if (!fs.existsSync(serverPath)) {
  console.error(`❌ Isolated server not found at: ${serverPath}`);
  process.exit(1);
}

// Windows-optimized environment
const env = {
  ...process.env,
  FORCE_COLOR: '0',
  NO_UPDATE_NOTIFIER: '1',
  NODE_OPTIONS: '--max-old-space-size=2048'
};

// Start server using direct Node.js execution with tsx
console.error('🚀 Launching isolated server with tsx...');

// Direct execution: node tsx.mjs isolated-mcp-server.ts
const server = spawn(process.execPath, [tsxPath, serverPath], {
  stdio: ['inherit', 'inherit', 'inherit'],  // Direct STDIO inheritance
  env: env,
  windowsHide: false  // Keep visible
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

console.error('✅ Working MCP server launcher ready with git workflow tool');