#!/usr/bin/env node

/**
 * Test the specific failing scenario: create branch that already exists
 */

import { spawn } from 'child_process';

console.log('🧪 Testing MCP Git Operations - Branch Already Exists...\n');

function waitForResponse(server, pattern, timeout = 5000) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => {
      reject(new Error(`Timeout waiting for pattern: ${pattern}`));
    }, timeout);

    const dataHandler = (data) => {
      buffer += data.toString();
      if (buffer.includes(pattern)) {
        clearTimeout(timer);
        server.stdout.off('data', dataHandler);
        resolve(buffer);
      }
    };

    server.stdout.on('data', dataHandler);
  });
}

async function testMcpBranchExists() {
  return new Promise((resolve, reject) => {
    console.log('1. Starting MCP server...');
    const server = spawn('node', ['start-windows-simple.js'], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let allOutput = '';
    let jsonResponses = [];

    server.stdout.on('data', (data) => {
      const output = data.toString();
      allOutput += output;
      
      // Capture JSON responses
      const lines = output.split('\n');
      lines.forEach(line => {
        line = line.trim();
        if (line.startsWith('{') && line.includes('"jsonrpc"')) {
          try {
            const json = JSON.parse(line);
            jsonResponses.push(json);
            console.log('📤 JSON Response:', JSON.stringify(json, null, 2));
          } catch (e) {
            // Not valid JSON, ignore
          }
        }
      });
    });

    server.stderr.on('data', (data) => {
      console.log('Server stderr:', data.toString().trim());
    });

    // Set up the test sequence
    setTimeout(async () => {
      try {
        console.log('\n2. Server should be ready, initializing...');
        
        // Initialize
        const initRequest = {
          jsonrpc: "2.0",
          id: "init_1",
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: { sampling: {}, logging: {}, experimental: {}, roots: { listChanged: true } },
            clientInfo: { name: "test-client", version: "1.0.0" }
          }
        };
        server.stdin.write(JSON.stringify(initRequest) + '\n');

        await new Promise(resolve => setTimeout(resolve, 500));

        // Send initialized notification
        const initNotification = { jsonrpc: "2.0", method: "notifications/initialized" };
        server.stdin.write(JSON.stringify(initNotification) + '\n');

        await new Promise(resolve => setTimeout(resolve, 500));

        console.log('\n3. Creating MCP-B branch first...');
        // First create the branch
        const createBranchRequest = {
          jsonrpc: "2.0",
          id: "create_branch",
          method: "tools/call",
          params: {
            name: "git_operations",
            arguments: { operation: "branch", branch: "MCP-B-test", options: { create: true } }
          }
        };
        server.stdin.write(JSON.stringify(createBranchRequest) + '\n');

        await new Promise(resolve => setTimeout(resolve, 2000));

        console.log('\n4. Now trying to create the SAME branch again (should fail)...');
        // Now try to create the same branch again - this should trigger the error
        const duplicateBranchRequest = {
          jsonrpc: "2.0",
          id: "duplicate_branch",
          method: "tools/call",
          params: {
            name: "git_operations",
            arguments: { operation: "branch", branch: "MCP-B-test", options: { create: true } }
          }
        };
        server.stdin.write(JSON.stringify(duplicateBranchRequest) + '\n');

        await new Promise(resolve => setTimeout(resolve, 3000));

        console.log('\n5. Shutting down server...');
        server.kill('SIGTERM');

        setTimeout(() => {
          resolve({ allOutput, jsonResponses });
        }, 1000);

      } catch (error) {
        console.error('Test sequence error:', error);
        server.kill('SIGTERM');
        reject(error);
      }
    }, 2000);

    server.on('close', (code) => {
      console.log(`\n🏁 Server closed with code: ${code}`);
      resolve({ allOutput, jsonResponses });
    });

    server.on('error', (error) => {
      reject(error);
    });
  });
}

async function runTest() {
  try {
    console.log('Starting branch already exists test...\n');
    const { allOutput, jsonResponses } = await testMcpBranchExists();
    
    console.log('\n📊 Analysis of Test Results:');
    console.log(`Total JSON responses: ${jsonResponses.length}`);
    
    let foundExitCode128 = false;
    let foundResolved = false;
    let foundError = false;
    
    jsonResponses.forEach((response, index) => {
      console.log(`\n--- Response ${index + 1} ---`);
      
      if (response.result && response.result.content) {
        const text = response.result.content[0]?.text || '';
        console.log('Response text preview:', text.substring(0, 200));
        
        if (text.includes('Exit Code 128') || (response.result.metadata && response.result.metadata.exitCode === 128)) {
          console.log('❌ FOUND EXIT CODE 128 - This is the bug!');
          foundExitCode128 = true;
        }
        
        if (response.result.metadata && response.result.metadata.resolved) {
          console.log('✅ Found resolved response - validation worked');
          foundResolved = true;
        }
        
        if (text.includes('already exists')) {
          console.log('✅ Branch already exists detected');
        }
      }
      
      if (response.error) {
        console.log('❌ Found error response:', response.error);
        foundError = true;
      }
    });
    
    console.log('\n🎯 Final Analysis:');
    if (foundExitCode128) {
      console.log('❌ EXIT CODE 128 FOUND - The original bug is still present');
      console.log('🔧 The fix was not effective or not applied');
    } else {
      console.log('✅ No Exit Code 128 found - Fix might be working');
    }
    
    if (foundResolved) {
      console.log('✅ Validation logic is working correctly');
    }
    
    if (foundError) {
      console.log('❌ Found error responses that need investigation');
    }

    // Clean up test branch
    console.log('\n🧹 Cleaning up test branch...');
    try {
      const { execSync } = await import('child_process');
      execSync('git branch -D MCP-B-test', { stdio: 'ignore' });
      console.log('✅ Test branch cleaned up');
    } catch (e) {
      console.log('⚠️ Test branch cleanup failed (might not exist)');
    }
    
    // Save full output
    const fs = await import('fs');
    fs.writeFileSync('test-branch-exists-output.log', allOutput);
    console.log('\n📝 Full output saved to test-branch-exists-output.log');
    
  } catch (error) {
    console.error('❌ Test failed:', error);
  }
}

runTest();