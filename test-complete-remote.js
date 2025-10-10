#!/usr/bin/env node

import { execSync, spawn } from 'child_process';
import { resolve } from 'path';
import { mkdtemp, rmdir } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

/**
 * Test git remote handling in different scenarios
 */
async function testCompleteRemoteHandling() {
  console.log('🧪 Testing Complete Git Remote Handling Scenarios...\n');

  // Create a temporary directory without remotes
  const tempDir = await mkdtemp(join(tmpdir(), 'mcp-git-test-'));
  console.log(`📁 Created test directory: ${tempDir}`);
  
  try {
    // Initialize a fresh git repo
    execSync('git init', { cwd: tempDir, stdio: 'ignore' });
    execSync('git config user.name "Test User"', { cwd: tempDir, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: tempDir, stdio: 'ignore' });
    
    // Create a test file and commit
    execSync('echo "test content" > test.txt', { cwd: tempDir, stdio: 'ignore', shell: true });
    execSync('git add test.txt', { cwd: tempDir, stdio: 'ignore' });
    execSync('git commit -m "Initial commit"', { cwd: tempDir, stdio: 'ignore' });
    
    console.log('✅ Created test repository with commits but no remotes');
    
    // Test push in repository without remotes
    await testPushWithoutRemotes(tempDir);
    
  } catch (error) {
    console.error('❌ Test setup failed:', error);
  } finally {
    // Cleanup
    try {
      await rmdir(tempDir, { recursive: true });
      console.log('🧹 Cleaned up test directory');
    } catch (cleanupError) {
      console.error('⚠️ Cleanup failed:', cleanupError);
    }
  }
}

async function testPushWithoutRemotes(testDir) {
  console.log('\n🔍 Testing push in repository without remotes...');
  
  const serverPath = resolve('./dist/index.js');
  const serverProcess = spawn('node', [serverPath], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const pushRequest = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: {
      name: 'git_operations',
      arguments: {
        operation: 'push',
        repo_path: testDir,
        options: {}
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

  return new Promise((resolve, reject) => {
    serverProcess.on('close', (code) => {
      console.log(`📊 Server exited with code ${code}`);
      
      console.log('📥 Response:');
      if (responseData) {
        console.log(responseData.slice(-500)); // Last 500 chars
      }
      
      console.log('\n🚨 Error Output (last 1000 chars):');
      console.log(errorOutput.slice(-1000));
      
      // Check for enhanced error messaging
      if (errorOutput.includes('No remotes configured') || 
          errorOutput.includes('Setup remote repository') ||
          errorOutput.includes('Add GitHub: git remote add origin')) {
        console.log('\n✅ SUCCESS: Enhanced "no remotes" error messaging works!');
      } else if (errorOutput.includes('Remote \'origin\' not found')) {
        console.log('\n⚠️ PARTIAL: Basic remote error detected');
      } else {
        console.log('\n❓ UNKNOWN: Check output above');
      }
      
      resolve(code);
    });

    serverProcess.on('error', (error) => {
      console.error('❌ Server start failed:', error);
      reject(error);
    });

    // Initialize and send request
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
          console.log('📤 Sending push request to repo without remotes...');
          serverProcess.stdin.write(JSON.stringify(pushRequest) + '\n');
          
          setTimeout(() => {
            serverProcess.stdin.end();
          }, 2000);
        }, 500);
      }, 500);
    }, 1000);
  });
}

// Run the test
testCompleteRemoteHandling()
  .then(() => {
    console.log('\n✅ Complete remote handling test finished');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Complete remote handling test failed:', error);
    process.exit(1);
  });