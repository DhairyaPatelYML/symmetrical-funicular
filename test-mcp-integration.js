#!/usr/bin/env node

import { spawn } from 'child_process';
import { resolve } from 'path';

/**
 * Test the MCP CLI server git operations tool with branch creation
 */
async function testMcpServer() {
  console.log('🧪 Testing MCP CLI Server Git Operations...\n');

  // Start the MCP server process
  const serverPath = resolve('./dist/index.js');
  const serverProcess = spawn('node', [serverPath], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  // Test data - git branch creation request
  const testBranch = 'mcp-test-branch-' + Date.now();
  const testRequest = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: {
      name: 'git_operations',
      arguments: {
        operation: 'branch',
        repo_path: '.',
        options: {
          branch: testBranch,
          create: true
        }
      }
    }
  };

  let responseData = '';
  let errorOutput = '';

  // Capture server output
  serverProcess.stdout.on('data', (data) => {
    responseData += data.toString();
  });

  serverProcess.stderr.on('data', (data) => {
    errorOutput += data.toString();
  });

  return new Promise((resolve, reject) => {
    // Handle server exit
    serverProcess.on('close', (code) => {
      console.log(`📊 Server process exited with code ${code}\n`);
      console.log('📤 Request sent:');
      console.log(JSON.stringify(testRequest, null, 2));
      console.log('\n📥 Server response:');
      console.log(responseData);
      console.log('\n🚨 Server error output (last 1000 chars):');
      console.log(errorOutput.slice(-1000));
      
      // Check if response indicates success
      if (responseData.includes(testBranch) && responseData.includes('✅')) {
        console.log('\n✅ MCP Server Test: SUCCESS - Branch creation appears successful');
      } else if (errorOutput.includes('Exit Code 128')) {
        console.log('\n❌ MCP Server Test: FAILED - Still getting Exit Code 128');
      } else {
        console.log('\n⚠️  MCP Server Test: UNCLEAR - Check output above');
      }
      
      resolve(code);
    });

    serverProcess.on('error', (error) => {
      console.error('❌ Failed to start server:', error);
      reject(error);
    });

    // Send the initialize request first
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

    // Wait a moment for server to start, then send requests
    setTimeout(() => {
      console.log('📤 Sending initialize request...');
      serverProcess.stdin.write(JSON.stringify(initRequest) + '\n');
      
      // Wait for initialization, then send initialized notification
      setTimeout(() => {
        const initializedNotification = {
          jsonrpc: '2.0',
          method: 'notifications/initialized'
        };
        console.log('📤 Sending initialized notification...');
        serverProcess.stdin.write(JSON.stringify(initializedNotification) + '\n');
        
        // Finally send the test request
        setTimeout(() => {
          console.log(`📤 Sending git branch creation request for: ${testBranch}`);
          serverProcess.stdin.write(JSON.stringify(testRequest) + '\n');
          
          // Close stdin and wait for response
          setTimeout(() => {
            serverProcess.stdin.end();
          }, 3000);
        }, 500);
      }, 500);
    }, 1000);
  });
}

// Run the test
testMcpServer()
  .then((exitCode) => {
    console.log(`\n✅ MCP Integration test completed with exit code: ${exitCode}`);
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ MCP Integration test failed:', error);
    process.exit(1);
  });