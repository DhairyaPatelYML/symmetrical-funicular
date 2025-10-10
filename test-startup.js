#!/usr/bin/env node

import { spawn } from 'child_process';
import { resolve } from 'path';

console.log('🧪 Testing MCP CLI Server Startup...\n');

const serverPath = resolve('./dist/index.js');
console.log(`Starting server: ${serverPath}`);

const serverProcess = spawn('node', [serverPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
});

let outputReceived = false;

serverProcess.stdout.on('data', (data) => {
  console.log('📥 STDOUT:', data.toString().trim());
  outputReceived = true;
});

serverProcess.stderr.on('data', (data) => {
  console.log('🚨 STDERR:', data.toString().trim());
  outputReceived = true;
});

serverProcess.on('close', (code) => {
  console.log(`\n📊 Server process exited with code ${code}`);
});

serverProcess.on('error', (error) => {
  console.error('❌ Failed to start server:', error);
});

// Kill the server after 3 seconds
setTimeout(() => {
  console.log('\n⏰ Stopping server after 3 seconds...');
  serverProcess.kill('SIGINT');
  
  setTimeout(() => {
    if (outputReceived) {
      console.log('✅ Server started successfully and produced output');
    } else {
      console.log('❌ Server did not produce any output');
    }
    process.exit(0);
  }, 1000);
}, 3000);