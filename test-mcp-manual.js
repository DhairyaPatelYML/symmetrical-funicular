#!/usr/bin/env node

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🧪 Testing MCP Server with manual JSON-RPC');

const tsxPath = join(__dirname, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const serverPath = join(__dirname, 'src', 'simple-working-server.ts');

const server = spawn(process.execPath, [tsxPath, serverPath], {
  stdio: ['pipe', 'pipe', 'pipe']
});

let output = '';

server.stdout.on('data', (data) => {
  output += data.toString();
  console.log('📤 Server output:', data.toString());
});

server.stderr.on('data', (data) => {
  console.log('📋 Server stderr:', data.toString());
});

server.on('exit', (code, signal) => {
  console.log(`📊 Server exited with code: ${code}, signal: ${signal}`);
  console.log('📝 Complete output:', output);
});

// Send initialize request
const initRequest = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: {
      name: "test-client",
      version: "1.0.0"
    }
  }
};

console.log('📨 Sending initialize request...');
server.stdin.write(JSON.stringify(initRequest) + '\n');

// Wait a bit then send list_tools
setTimeout(() => {
  const toolsRequest = {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
    params: {}
  };
  
  console.log('📨 Sending list_tools request...');
  server.stdin.write(JSON.stringify(toolsRequest) + '\n');
}, 1000);

// Close after 3 seconds
setTimeout(() => {
  console.log('🔚 Closing server...');
  server.kill();
}, 3000);