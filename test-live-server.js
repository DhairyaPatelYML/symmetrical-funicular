#!/usr/bin/env node

/**
 * Test the actual running MCP server to verify our fix
 */

import { spawn } from 'child_process';
import { promises as fs } from 'fs';

console.log('🧪 Testing Live MCP Server with Circuit Breaker Fix...\n');

async function testLiveMcpServer() {
  return new Promise((resolve, reject) => {
    console.log('1. Connecting to running MCP server...');
    
    // Connect to the running server via spawn with direct stdio
    const client = spawn('node', ['start-windows-simple.js'], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let allOutput = '';
    let responses = [];
    let testResults = {
      serverStarted: false,
      initSuccessful: false,
      branchCreateSuccess: false,
      branchDuplicateHandled: false,
      circuitBreakerTriggered: false,
      exitCode128Found: false
    };

    client.stdout.on('data', (data) => {
      const output = data.toString();
      allOutput += output;
      
      // Parse JSON responses
      const lines = output.split('\n');
      lines.forEach(line => {
        line = line.trim();
        if (line.startsWith('{') && line.includes('"jsonrpc"')) {
          try {
            const json = JSON.parse(line);
            responses.push(json);
            console.log(`📥 Response: ${JSON.stringify(json, null, 2)}`);
            
            // Analyze response
            if (json.result && json.result.metadata) {
              if (json.result.metadata.exitCode === 128) {
                testResults.exitCode128Found = true;
                console.log('❌ EXIT CODE 128 DETECTED - Fix failed!');
              }
              
              if (json.result.metadata.resolved === true) {
                testResults.branchDuplicateHandled = true;
                console.log('✅ Branch duplicate handled with resolved=true');
              }
            }
            
            if (json.result && json.result.content) {
              const text = json.result.content[0]?.text || '';
              if (text.includes('temporarily disabled due to recent failures')) {
                testResults.circuitBreakerTriggered = true;
                console.log('⚠️ CIRCUIT BREAKER TRIGGERED - Need to investigate');
              }
            }
          } catch (e) {
            // Not JSON, ignore
          }
        }
      });
      
      // Check for server ready
      if (output.includes('MCP CLI Server connected and running')) {
        testResults.serverStarted = true;
        console.log('✅ Server started successfully');
        startTest();
      }
    });

    client.stderr.on('data', (data) => {
      console.log('Server stderr:', data.toString().trim());
    });

    async function startTest() {
      try {
        console.log('\n2. Initializing MCP connection...');
        
        // Initialize
        const initRequest = {
          jsonrpc: "2.0",
          id: "init",
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: { sampling: {}, logging: {}, experimental: {}, roots: { listChanged: true } },
            clientInfo: { name: "circuit-breaker-test", version: "1.0.0" }
          }
        };
        
        client.stdin.write(JSON.stringify(initRequest) + '\n');
        await sleep(1000);
        
        // Send initialized
        const initNotification = { jsonrpc: "2.0", method: "notifications/initialized" };
        client.stdin.write(JSON.stringify(initNotification) + '\n');
        await sleep(1000);
        
        testResults.initSuccessful = true;
        console.log('✅ MCP initialization completed');
        
        console.log('\n3. Testing git branch operation (create new branch)...');
        // First, create a test branch
        const createRequest = {
          jsonrpc: "2.0",
          id: "create_test",
          method: "tools/call",
          params: {
            name: "git_operations",
            arguments: {
              operation: "branch",
              branch: "circuit-breaker-test",
              options: { create: true }
            }
          }
        };
        
        client.stdin.write(JSON.stringify(createRequest) + '\n');
        await sleep(2000);
        
        console.log('\n4. Testing duplicate branch creation (should trigger validation)...');
        // Now try to create the same branch again
        const duplicateRequest = {
          jsonrpc: "2.0", 
          id: "duplicate_test",
          method: "tools/call",
          params: {
            name: "git_operations",
            arguments: {
              operation: "branch",
              branch: "circuit-breaker-test",
              options: { create: true }
            }
          }
        };
        
        client.stdin.write(JSON.stringify(duplicateRequest) + '\n');
        await sleep(3000);
        
        console.log('\n5. Testing multiple rapid calls to trigger circuit breaker...');
        // Send 3 rapid duplicate requests to test circuit breaker behavior
        for (let i = 0; i < 3; i++) {
          const rapidRequest = {
            jsonrpc: "2.0",
            id: `rapid_${i}`,
            method: "tools/call", 
            params: {
              name: "git_operations",
              arguments: {
                operation: "branch",
                branch: "circuit-breaker-test",
                options: { create: true }
              }
            }
          };
          client.stdin.write(JSON.stringify(rapidRequest) + '\n');
          await sleep(500);
        }
        
        await sleep(2000);
        
        console.log('\n6. Shutting down test...');
        client.kill('SIGTERM');
        
        setTimeout(() => {
          resolve({ testResults, responses, allOutput });
        }, 1000);
        
      } catch (error) {
        console.error('Test error:', error);
        client.kill('SIGTERM');
        reject(error);
      }
    }

    client.on('close', (code) => {
      console.log(`\n🏁 Client closed with code: ${code}`);
      resolve({ testResults, responses, allOutput });
    });

    client.on('error', (error) => {
      reject(error);
    });

    // Fallback timeout
    setTimeout(() => {
      if (!testResults.serverStarted) {
        console.log('❌ Server start timeout');
        client.kill('SIGTERM');
        resolve({ testResults, responses, allOutput });
      }
    }, 10000);
  });
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runTest() {
  try {
    const { testResults, responses, allOutput } = await testLiveMcpServer();
    
    console.log('\n📊 TEST RESULTS ANALYSIS:');
    console.log('════════════════════════════════');
    
    console.log(`✓ Server Started: ${testResults.serverStarted ? '✅' : '❌'}`);
    console.log(`✓ Init Successful: ${testResults.initSuccessful ? '✅' : '❌'}`);
    console.log(`✓ Exit Code 128 Found: ${testResults.exitCode128Found ? '❌ BAD' : '✅ GOOD'}`);
    console.log(`✓ Branch Duplicate Handled: ${testResults.branchDuplicateHandled ? '✅' : '❌'}`);
    console.log(`✓ Circuit Breaker Triggered: ${testResults.circuitBreakerTriggered ? '⚠️ YES' : '✅ NO'}`);
    
    console.log(`\nTotal Responses Received: ${responses.length}`);
    
    console.log('\n🎯 FINAL VERDICT:');
    if (testResults.exitCode128Found) {
      console.log('❌ THE FIX IS NOT WORKING - Still getting Exit Code 128');
      console.log('🔧 The git command syntax fix was not applied or is not effective');
    } else if (testResults.branchDuplicateHandled) {
      console.log('✅ THE FIX IS WORKING - Branch duplicates handled gracefully');
      console.log('🎉 Circuit breaker should not be triggered for this scenario');
    } else {
      console.log('⚠️ INCONCLUSIVE - Need more investigation');
    }
    
    if (testResults.circuitBreakerTriggered) {
      console.log('⚠️ Circuit breaker was triggered - indicates tool failures still occurring');
    }
    
    // Cleanup test branch
    console.log('\n🧹 Cleaning up...');
    try {
      const { execSync } = await import('child_process');
      execSync('git branch -D circuit-breaker-test', { stdio: 'ignore' });
      console.log('✅ Test branch cleaned up');
    } catch (e) {
      console.log('⚠️ Cleanup note: test branch might not exist');
    }
    
    // Save detailed output
    await fs.writeFile('live-server-test-output.log', allOutput);
    console.log('📝 Detailed output saved to live-server-test-output.log');
    
  } catch (error) {
    console.error('❌ Test failed:', error);
  }
}

runTest();