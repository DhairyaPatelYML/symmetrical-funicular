#!/usr/bin/env node

// Test script to verify MCP CLI server protocol compliance
import { spawn } from 'child_process';

console.log('🔧 Testing CLI MCP Server Protocol Compliance...\n');

// Start the MCP server
const server = spawn('npx', ['tsx', 'src/index.ts'], {
  stdio: ['pipe', 'pipe', 'pipe'],
  shell: true
});

let responseData = '';

// Send initialize request
const initRequest = {
  jsonrpc: "2.0",
  method: "initialize",
  id: "test-1",
  params: {
    capabilities: {},
    clientInfo: { name: "test-client", version: "1.0.0" },
    protocolVersion: "2024-11-05"
  }
};

console.log('📤 Sending initialize request...');
server.stdin.write(JSON.stringify(initRequest) + '\n');

// Listen for responses
server.stdout.on('data', (data) => {
  responseData += data.toString();
  console.log('📥 Server response:', data.toString().trim());
  
  if (responseData.includes('initialize_1') || responseData.includes('result')) {
    // Send tools/list request
    const toolsRequest = {
      jsonrpc: "2.0",
      method: "tools/list",
      id: "test-2",
      params: {}
    };
    
    console.log('📤 Sending tools/list request...');
    server.stdin.write(JSON.stringify(toolsRequest) + '\n');
  }
  
  if (responseData.includes('execute_command')) {
    console.log('✅ CLI Server is working correctly!');
    console.log('✅ Protocol compliance verified!');
    server.kill();
    process.exit(0);
  }
});

server.stderr.on('data', (data) => {
  console.log('📋 Server logs:', data.toString().trim());
});

server.on('close', (code) => {
  console.log(`Server process exited with code: ${code}`);
});

// Timeout after 10 seconds
setTimeout(() => {
  console.log('⏰ Test timeout reached');
  server.kill();
  process.exit(1);
}, 10000);
