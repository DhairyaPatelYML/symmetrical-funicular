#!/usr/bin/env node

import { spawn } from 'child_process';

console.log('🧪 Testing Git Workflow Tool');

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

// List tools to see git_workflow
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

// Test git workflow (with fake URL for testing)
setTimeout(() => {
  const workflowRequest = {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "git_workflow",
      arguments: {
        path: ".",
        message: "Fresh MCP Git Server Implementation",
        branch: "feature/fresh-implementation",
        remote: "origin",
        url: "https://github.com/test/test-repo.git"  // Fake URL for testing
      }
    }
  };
  
  console.log('📨 Test git_workflow...');
  server.stdin.write(JSON.stringify(workflowRequest) + '\n');
}, 1500);

// Close after 6 seconds (workflow takes longer)
setTimeout(() => {
  console.log('🔚 Test complete');
  server.kill();
}, 6000);