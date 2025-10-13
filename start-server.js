#!/usr/bin/env node

/**
 * Comprehensive MCP CLI Server - Production Starter
 * 
 * This starts your production-ready MCP server with 31 tools:
 * - 17 comprehensive Git tools
 * - 14 advanced development and system tools
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🚀 Starting Comprehensive MCP CLI Server...');
console.log('📋 Features: 31 tools (17 Git + 14 Advanced)');
console.log('🔧 Mode: Production (Compiled JavaScript)');
console.log('═══════════════════════════════════════');

const serverPath = join(__dirname, 'dist', 'real-mcp-server.js');

const server = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'inherit'],
  env: {
    ...process.env,
    MCP_SERVER_MODE: 'production',
    MCP_TOOLS_COUNT: '31'
  }
});

// Forward stdin/stdout for MCP protocol communication
process.stdin.pipe(server.stdin);
server.stdout.pipe(process.stdout);

server.on('error', (error) => {
  console.error('❌ Failed to start server:', error.message);
  process.exit(1);
});

server.on('close', (code) => {
  if (code !== 0) {
    console.error(`❌ Server exited with code ${code}`);
    process.exit(code);
  }
});

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server...');
  server.kill('SIGINT');
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Shutting down server...');
  server.kill('SIGTERM');
});