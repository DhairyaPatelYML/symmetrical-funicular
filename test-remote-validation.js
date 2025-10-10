#!/usr/bin/env node

import { spawn } from 'child_process';
import { resolve } from 'path';

/**
 * Test if the remote validation fix is active in the running MCP server
 */
console.log('🧪 Testing Remote Validation Fix...\n');

const serverPath = resolve('./dist/index.js');
const serverProcess = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
});

// Test data - remote add without URL (should fail with validation)
const testRequest = {
  jsonrpc: '2.0',
  id: 1,
  method: 'tools/call',
  params: {
    name: 'git_operations',
    arguments: {
      operation: 'remote',
      repo_path: 'C:\\Users\\dhairya.bhanderi\\Documents\\TestAutomation',
      remote: 'origin',
      options: { add: true }
      // Missing URL parameter - should trigger validation error
    }
  }
};

let responseData = '';
let errorOutput = '';

serverProcess.stdout.on('data', (data) => {
  responseData += data.toString();
});

serverProcess.stderr.on('data', (data) => {
  errorOutput += data.toString();
});

serverProcess.on('close', (code) => {
  console.log(`📊 Server process exited with code ${code}\n`);
  
  console.log('📥 Server response:');
  console.log(responseData);
  
  console.log('\n🚨 Error output (last 500 chars):');
  console.log(errorOutput.slice(-500));
  
  // Check for validation
  if (responseData.includes('Remote add operation requires url parameter') || 
      errorOutput.includes('Remote add operation requires url parameter')) {
    console.log('\n✅ VALIDATION ACTIVE: Remote parameter validation is working!');
    console.log('   Java client will now get proper error messages');
  } else if (responseData.includes('Success - Git remote')) {
    console.log('\n❌ VALIDATION NOT ACTIVE: Still getting false success responses');
    console.log('   The parameter validation fix is not deployed');
  } else {
    console.log('\n❓ UNCLEAR: Check output above');
  }
});

serverProcess.on('error', (error) => {
  console.error('❌ Failed to start server:', error);
});

// Initialize and send test request
setTimeout(() => {
  const initRequest = {
    jsonrpc: '2.0',
    id: 0,
    method: 'initialize',
    params: {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'test-client', version: '1.0.0' }
    }
  };
  
  serverProcess.stdin.write(JSON.stringify(initRequest) + '\n');
  
  setTimeout(() => {
    const initializedNotification = {
      jsonrpc: '2.0',
      method: 'notifications/initialized'
    };
    serverProcess.stdin.write(JSON.stringify(initializedNotification) + '\n');
    
    setTimeout(() => {
      console.log('📤 Testing remote add without URL parameter...');
      serverProcess.stdin.write(JSON.stringify(testRequest) + '\n');
      
      setTimeout(() => {
        serverProcess.stdin.end();
      }, 2000);
    }, 500);
  }, 500);
}, 1000);