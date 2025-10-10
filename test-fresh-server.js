#!/usr/bin/env node

import { spawn } from 'child_process';

console.log('🧪 Testing fresh MCP server');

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

// Send initialize request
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
  
  console.log('📨 Sending initialize...');
  server.stdin.write(JSON.stringify(initRequest) + '\n');
}, 500);

// Send list tools request
setTimeout(() => {
  const toolsRequest = {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
    params: {}
  };
  
  console.log('📨 Sending list tools...');
  server.stdin.write(JSON.stringify(toolsRequest) + '\n');
}, 1000);

// Send tool call
setTimeout(() => {
  const callRequest = {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "hello",
      arguments: { name: "Fresh Server Test" }
    }
  };
  
  console.log('📨 Calling hello tool...');
  server.stdin.write(JSON.stringify(callRequest) + '\n');
}, 1500);

// Close after 3 seconds
setTimeout(() => {
  console.log('🔚 Test complete');
  server.kill();
}, 3000);