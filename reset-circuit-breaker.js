#!/usr/bin/env node

/**
 * Check and reset circuit breaker state for git_operations tool
 */

import { spawn } from 'child_process';

console.log('🔧 Circuit Breaker Reset Tool\n');

async function checkAndResetCircuitBreaker() {
  return new Promise((resolve, reject) => {
    console.log('1. Connecting to MCP server to check circuit breaker status...');
    
    const client = spawn('node', ['start-windows-simple.js'], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let responses = [];
    let serverReady = false;

    client.stdout.on('data', (data) => {
      const output = data.toString();
      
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
        serverReady = true;
        console.log('✅ Server connected, testing circuit breaker state...');
        testCircuitBreaker();
      }
    });

    client.stderr.on('data', (data) => {
      const output = data.toString();
      if (output.includes('Circuit breaker')) {
        console.log('🔍 Circuit breaker info:', output.trim());
      }
    });

    async function testCircuitBreaker() {
      try {
        // Initialize MCP connection
        const initRequest = {
          jsonrpc: "2.0",
          id: "init",
          method: "initialize", 
          params: {
            protocolVersion: "2024-11-05",
            capabilities: { sampling: {}, logging: {}, experimental: {}, roots: { listChanged: true } },
            clientInfo: { name: "circuit-breaker-reset", version: "1.0.0" }
          }
        };
        
        client.stdin.write(JSON.stringify(initRequest) + '\n');
        await sleep(1000);
        
        const initNotification = { jsonrpc: "2.0", method: "notifications/initialized" };
        client.stdin.write(JSON.stringify(initNotification) + '\n');
        await sleep(1000);
        
        console.log('2. Testing git_operations tool (to check circuit breaker)...');
        
        // Try to execute git_operations - this will show us if circuit breaker is open
        const testRequest = {
          jsonrpc: "2.0",
          id: "test_cb",
          method: "tools/call",
          params: {
            name: "git_operations",
            arguments: {
              operation: "status"  // Simple safe operation
            }
          }
        };
        
        client.stdin.write(JSON.stringify(testRequest) + '\n');
        await sleep(3000);
        
        // Analyze results
        analyzeResults();
        
        client.kill('SIGTERM');
        setTimeout(() => resolve(responses), 1000);
        
      } catch (error) {
        console.error('Test error:', error);
        client.kill('SIGTERM');
        reject(error);
      }
    }

    function analyzeResults() {
      console.log('\n📊 CIRCUIT BREAKER ANALYSIS:');
      console.log('════════════════════════════════');
      
      let circuitBreakerBlocked = false;
      let toolExecuted = false;
      
      responses.forEach((response, index) => {
        if (response.result && response.result.content) {
          const text = response.result.content[0]?.text || '';
          
          if (text.includes('temporarily disabled due to recent failures')) {
            circuitBreakerBlocked = true;
            console.log(`❌ Response ${index + 1}: CIRCUIT BREAKER IS OPEN - Tool blocked`);
            console.log(`   Message: ${text.split('\n')[0]}`);
          } else if (response.id === 'test_cb') {
            toolExecuted = true;
            console.log(`✅ Response ${index + 1}: Tool executed successfully`);
            console.log(`   Result: ${text.split('\n')[0]}`);
          }
        }
      });
      
      console.log('\n🎯 DIAGNOSIS:');
      if (circuitBreakerBlocked) {
        console.log('❌ CIRCUIT BREAKER IS OPEN - This is why your Java client is failing');
        console.log('🔧 SOLUTION: Wait 60 seconds for automatic recovery OR restart the server');
        console.log('⏰ Recovery time: 60 seconds from last failure');
        
        console.log('\n💡 TO RESET IMMEDIATELY:');
        console.log('1. Stop the MCP server process');
        console.log('2. Restart the server (this will reset all circuit breakers)');
        console.log('3. Test again with your Java client');
        
      } else if (toolExecuted) {
        console.log('✅ CIRCUIT BREAKER IS WORKING - Tool executed successfully');
        console.log('🎉 Your fix is working and circuit breaker has reset');
      } else {
        console.log('⚠️ INCONCLUSIVE - Need more investigation');
      }
      
      console.log(`\nTotal responses received: ${responses.length}`);
    }

    client.on('close', (code) => {
      resolve(responses);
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
    await checkAndResetCircuitBreaker();
  } catch (error) {
    console.error('❌ Circuit breaker check failed:', error);
  }
}

main();