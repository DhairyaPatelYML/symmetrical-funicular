#!/usr/bin/env node

import { spawn } from 'child_process';

console.log('🧪 Testing MCP server with Git tools');

const server = spawn('npx', ['tsx', 'src/server.ts'], {
  stdio: ['pipe', 'pipe', 'pipe'],
  shell: true
});

let output = '';

server.stdout.on('data', (data) => {
  output += data.toString();
  console.log('📤 Server output:', data.toString());
});

server.stderr.on('data', (data) => {
  console.log('📋 Server stderr:', data.toString());
});

// Initialize
setTimeout(() => {
  const initRequest = {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "test-client", version: "1.0.0" }
    }
  };
  
  console.log('📨 Initialize...');
  server.stdin.write(JSON.stringify(initRequest) + '\n');
}, 500);

// List tools
setTimeout(() => {
  const toolsRequest = {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
    params: {}
  };
  
  console.log('📨 List tools...');
  server.stdin.write(JSON.stringify(toolsRequest) + '\n');
}, 1000);

// Test git status
setTimeout(() => {
  const statusRequest = {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "git_status",
      arguments: {}
    }
  };
  
  console.log('📨 Test git_status...');
  server.stdin.write(JSON.stringify(statusRequest) + '\n');
}, 1500);

// Close after 4 seconds
setTimeout(() => {
  console.log('🔚 Test complete');
  server.kill();
}, 4000);