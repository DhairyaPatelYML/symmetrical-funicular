#!/usr/bin/env node

/**
 * Test the exact MCP call that was failing in your logs
 * This sends the actual JSON-RPC calls to test git_operations
 */

import { spawn } from 'child_process';

console.log('🧪 Testing Real MCP Git Operations Call...\n');

async function testMcpCall() {
  return new Promise((resolve, reject) => {
    // Start the MCP server
    console.log('1. Starting MCP server...');
    const server = spawn('node', ['start-windows-simple.js'], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let responseData = '';
    
    server.stdout.on('data', (data) => {
      const output = data.toString();
      responseData += output;
      console.log('Server output:', output.trim());
      
      // Wait for server to be ready
      if (output.includes('MCP CLI Server connected and running')) {
        console.log('\n2. Server ready, sending initialization...');
        
        // Send initialize request
        const initRequest = {
          jsonrpc: "2.0",
          id: "init_1",
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: {
              sampling: {},
              logging: {},
              experimental: {},
              roots: { listChanged: true }
            },
            clientInfo: {
              name: "test-mcp-client",
              version: "1.0.0"
            }
          }
        };
        
        server.stdin.write(JSON.stringify(initRequest) + '\n');
        
        setTimeout(() => {
          console.log('\n3. Sending initialized notification...');
          const initNotification = {
            jsonrpc: "2.0",
            method: "notifications/initialized"
          };
          server.stdin.write(JSON.stringify(initNotification) + '\n');
          
          setTimeout(() => {
            console.log('\n4. Testing git_operations tool call (the failing scenario)...');
            
            // This is the exact call that was failing in your logs
            const gitCallRequest = {
              jsonrpc: "2.0",
              id: "git_test_1",
              method: "tools/call",
              params: {
                name: "git_operations",
                arguments: {
                  operation: "branch",
                  branch: "MCP-B",
                  options: { create: true }
                }
              }
            };
            
            server.stdin.write(JSON.stringify(gitCallRequest) + '\n');
            
            // Wait for response
            setTimeout(() => {
              console.log('\n5. Sending shutdown...');
              server.kill('SIGTERM');
              resolve(responseData);
            }, 3000);
            
          }, 1000);
        }, 1000);
      }
    });

    server.stderr.on('data', (data) => {
      console.log('Server error:', data.toString());
    });

    server.on('close', (code) => {
      console.log(`\n🏁 Server closed with code: ${code}`);
      resolve(responseData);
    });

    server.on('error', (error) => {
      console.error('Server spawn error:', error);
      reject(error);
    });
  });
}

async function runTest() {
  try {
    console.log('Starting real MCP protocol test...\n');
    const result = await testMcpCall();
    
    console.log('\n📊 Analysis of MCP responses:');
    
    // Look for specific patterns in the response
    if (result.includes('"error"')) {
      console.log('❌ Found error responses');
    }
    
    if (result.includes('Exit Code 128') || result.includes('"exitCode":128')) {
      console.log('❌ Found Exit Code 128 - the exact issue from your logs!');
    } else {
      console.log('✅ No Exit Code 128 found');
    }
    
    if (result.includes('MCP-B') && result.includes('already exists')) {
      console.log('✅ Branch already exists was detected');
    }
    
    if (result.includes('"resolved":true')) {
      console.log('✅ Found resolved response - validation worked');
    }
    
    console.log('\n📝 Raw server output saved to test-mcp-output.log');
    
    // Save full output for analysis
    const fs = await import('fs');
    fs.writeFileSync('test-mcp-output.log', result);
    
  } catch (error) {
    console.error('❌ Test failed:', error);
  }
}

runTest();