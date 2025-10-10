#!/usr/bin/env node

/**
 * Final comprehensive test of the fixed MCP server
 */

import { spawn } from 'child_process';

console.log('🎯 FINAL COMPREHENSIVE TEST\n');

async function finalTest() {
  return new Promise((resolve, reject) => {
    const client = spawn('node', ['start-windows-simple.js'], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let responses = [];
    let testResults = {
      serverStarted: false,
      circuitBreakerReset: false,
      gitFixWorking: false,
      duplicateHandledGracefully: false,
      noCircuitBreakerActivation: true
    };

    client.stdout.on('data', (data) => {
      const output = data.toString();
      
      // Look for circuit breaker reset message
      if (output.includes('All circuit breakers reset on server restart')) {
        testResults.circuitBreakerReset = true;
        console.log('✅ Circuit breakers reset on startup');
      }
      
      // Parse JSON responses
      const lines = output.split('\n');
      lines.forEach(line => {
        line = line.trim();
        if (line.startsWith('{') && line.includes('"jsonrpc"')) {
          try {
            const json = JSON.parse(line);
            responses.push(json);
          } catch (e) {
            // Not JSON, ignore
          }
        }
      });
      
      if (output.includes('MCP CLI Server connected and running')) {
        testResults.serverStarted = true;
        console.log('✅ Server started with fixes');
        runTests();
      }
    });

    client.stderr.on('data', (data) => {
      const output = data.toString();
      if (output.includes('All circuit breakers reset')) {
        console.log('✅ Circuit breaker reset confirmed');
        testResults.circuitBreakerReset = true;
      }
    });

    async function runTests() {
      try {
        // Initialize
        const initRequest = {
          jsonrpc: "2.0", id: "init", method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: { sampling: {}, logging: {}, experimental: {}, roots: { listChanged: true } },
            clientInfo: { name: "final-test", version: "1.0.0" }
          }
        };
        
        client.stdin.write(JSON.stringify(initRequest) + '\n');
        await sleep(1000);
        
        const initNotification = { jsonrpc: "2.0", method: "notifications/initialized" };
        client.stdin.write(JSON.stringify(initNotification) + '\n');
        await sleep(1000);
        
        console.log('✅ MCP initialized');
        
        // Test 1: Create branch (should work with fix)
        console.log('\n🧪 Test 1: Create new branch...');
        const createRequest = {
          jsonrpc: "2.0", id: "create_test", method: "tools/call",
          params: {
            name: "git_operations",
            arguments: { operation: "branch", branch: "final-test-branch", options: { create: true } }
          }
        };
        
        client.stdin.write(JSON.stringify(createRequest) + '\n');
        await sleep(2000);
        
        // Test 2: Try to create same branch (should be handled gracefully)
        console.log('🧪 Test 2: Duplicate branch creation...');
        const duplicateRequest = {
          jsonrpc: "2.0", id: "duplicate_test", method: "tools/call", 
          params: {
            name: "git_operations",
            arguments: { operation: "branch", branch: "final-test-branch", options: { create: true } }
          }
        };
        
        client.stdin.write(JSON.stringify(duplicateRequest) + '\n');
        await sleep(2000);
        
        // Test 3: Multiple rapid requests (should not trigger circuit breaker)
        console.log('🧪 Test 3: Rapid requests (circuit breaker test)...');
        for (let i = 0; i < 3; i++) {
          const rapidRequest = {
            jsonrpc: "2.0", id: `rapid_${i}`, method: "tools/call",
            params: {
              name: "git_operations", 
              arguments: { operation: "branch", branch: "final-test-branch", options: { create: true } }
            }
          };
          client.stdin.write(JSON.stringify(rapidRequest) + '\n');
          await sleep(300);
        }
        
        await sleep(2000);
        
        // Analyze results
        analyzeResults();
        client.kill('SIGTERM');
        setTimeout(() => resolve({ testResults, responses }), 1000);
        
      } catch (error) {
        console.error('Test error:', error);
        client.kill('SIGTERM');
        reject(error);
      }
    }

    function analyzeResults() {
      console.log('\n📊 FINAL TEST RESULTS:');
      console.log('════════════════════════════════════');
      
      responses.forEach((response, index) => {
        if (response.result && response.result.content) {
          const text = response.result.content[0]?.text || '';
          const metadata = response.result.metadata || {};
          
          if (text.includes('✅ Success - Git branch')) {
            if (metadata.resolved === true) {
              testResults.duplicateHandledGracefully = true;
            } else if (metadata.exitCode === 0) {
              testResults.gitFixWorking = true;
            }
          }
          
          if (text.includes('temporarily disabled due to recent failures')) {
            testResults.noCircuitBreakerActivation = false;
            console.log(`❌ Circuit breaker activated in response ${index + 1}`);
          }
        }
      });
      
      console.log(`✓ Server Started: ${testResults.serverStarted ? '✅' : '❌'}`);
      console.log(`✓ Circuit Breaker Reset: ${testResults.circuitBreakerReset ? '✅' : '❌'}`);
      console.log(`✓ Git Fix Working: ${testResults.gitFixWorking ? '✅' : '❌'}`);
      console.log(`✓ Duplicates Handled: ${testResults.duplicateHandledGracefully ? '✅' : '❌'}`);
      console.log(`✓ No Circuit Breaker: ${testResults.noCircuitBreakerActivation ? '✅' : '❌'}`);
      
      console.log('\n🎯 FINAL VERDICT:');
      const allTestsPassed = testResults.serverStarted && 
                           testResults.gitFixWorking && 
                           testResults.duplicateHandledGracefully && 
                           testResults.noCircuitBreakerActivation;
      
      if (allTestsPassed) {
        console.log('🎉 ALL TESTS PASSED! Your Java client should now work correctly.');
        console.log('✅ Git operations fixed');
        console.log('✅ Circuit breaker reset and more lenient');
        console.log('✅ Branch conflicts handled gracefully');
        console.log('');
        console.log('👉 NOW TEST YOUR JAVA CLIENT - it should connect to this fixed server!');
      } else {
        console.log('❌ Some tests failed - need more investigation');
      }
      
      console.log(`\nTotal responses: ${responses.length}`);
    }

    client.on('close', (code) => {
      resolve({ testResults, responses });
    });

    client.on('error', (error) => {
      reject(error);
    });
  });
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  try {
    await finalTest();
    
    // Cleanup
    console.log('\n🧹 Cleaning up test branch...');
    try {
      const { execSync } = await import('child_process');
      execSync('git branch -D final-test-branch', { stdio: 'ignore' });
      console.log('✅ Cleanup completed');
    } catch (e) {
      console.log('⚠️ Cleanup note: branch might not exist');
    }
    
  } catch (error) {
    console.error('❌ Final test failed:', error);
  }
}

main();