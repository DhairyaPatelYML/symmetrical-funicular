#!/usr/bin/env node

import { spawn } from 'child_process';
import { resolve } from 'path';

/**
 * Test the enhanced git remote handling in MCP CLI server
 */
async function testRemoteHandling() {
  console.log('🧪 Testing Enhanced Git Remote Handling...\n');

  // Start the MCP server process
  const serverPath = resolve('./dist/index.js');
  const serverProcess = spawn('node', [serverPath], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  // Test data - git remote operations
  const testRequests = [
    {
      name: 'List Remotes',
      request: {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'git_operations',
          arguments: {
            operation: 'remote',
            repo_path: '.',
            options: {}
          }
        }
      }
    },
    {
      name: 'Push (should fail with helpful message)',
      request: {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'git_operations',
          arguments: {
            operation: 'push',
            repo_path: '.',
            options: {}
          }
        }
      }
    }
  ];

  let allResponses = '';
  let allErrors = '';

  serverProcess.stdout.on('data', (data) => {
    allResponses += data.toString();
  });

  serverProcess.stderr.on('data', (data) => {
    allErrors += data.toString();
  });

  return new Promise((resolve, reject) => {
    serverProcess.on('close', (code) => {
      console.log(`📊 Server process exited with code ${code}\n`);
      
      console.log('📥 All Server Responses:');
      console.log(allResponses);
      console.log('\n🚨 Server Error Log:');
      console.log(allErrors);
      
      // Check for improved error messaging
      if (allErrors.includes('No remotes configured') || 
          allErrors.includes('Setup remote repository') ||
          allErrors.includes('Add GitHub: git remote add')) {
        console.log('\n✅ SUCCESS: Enhanced remote error messaging detected!');
      } else if (allErrors.includes('Remote \'origin\' not found')) {
        console.log('\n⚠️  OLD BEHAVIOR: Basic remote error (needs update)');
      } else {
        console.log('\n❓ UNCLEAR: Check output above for remote handling');
      }
      
      resolve(code);
    });

    serverProcess.on('error', (error) => {
      console.error('❌ Failed to start server:', error);
      reject(error);
    });

    // Initialize the server first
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

    setTimeout(() => {
      console.log('📤 Initializing server...');
      serverProcess.stdin.write(JSON.stringify(initRequest) + '\n');
      
      setTimeout(() => {
        const initializedNotification = {
          jsonrpc: '2.0',
          method: 'notifications/initialized'
        };
        console.log('📤 Sending initialized notification...');
        serverProcess.stdin.write(JSON.stringify(initializedNotification) + '\n');
        
        // Send test requests with delay
        setTimeout(() => {
          testRequests.forEach((test, index) => {
            setTimeout(() => {
              console.log(`📤 Testing: ${test.name}`);
              serverProcess.stdin.write(JSON.stringify(test.request) + '\n');
            }, index * 1000);
          });
          
          // Close stdin after all requests
          setTimeout(() => {
            serverProcess.stdin.end();
          }, testRequests.length * 1000 + 2000);
        }, 500);
      }, 500);
    }, 1000);
  });
}

// Run the test
testRemoteHandling()
  .then((exitCode) => {
    console.log(`\n✅ Remote handling test completed with exit code: ${exitCode}`);
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Remote handling test failed:', error);
    process.exit(1);
  });