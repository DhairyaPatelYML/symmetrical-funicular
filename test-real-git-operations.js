#!/usr/bin/env node

import { spawn } from 'child_process';
import { mkdir, rmdir } from 'fs/promises';
import { existsSync } from 'fs';

console.log('🔍 Testing REAL Git Operations - Not Just Wrappers');

// Create a test directory for real git operations
const testDir = 'test-real-repo';

async function setupTestEnvironment() {
  // Clean up if exists
  if (existsSync(testDir)) {
    await rmdir(testDir, { recursive: true });
  }
  
  // Create fresh test directory
  await mkdir(testDir);
  console.log(`📁 Created test directory: ${testDir}`);
  
  // Create a test file
  const fs = await import('fs/promises');
  await fs.writeFile(`${testDir}/README.md`, `# Test Repository
This is a real git repository created by MCP Git Server

Timestamp: ${new Date().toISOString()}
`);
  console.log(`📝 Created test file: ${testDir}/README.md`);
}

async function testRealGitOperations() {
  console.log('🧪 Starting MCP server for REAL git operations test...');
  
  const server = spawn('npx', ['tsx', 'src/server.ts'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: true
  });

  let output = '';
  
  server.stdout.on('data', (data) => {
    output += data.toString();
    console.log('📤 Server response:', data.toString());
  });

  server.stderr.on('data', (data) => {
    console.log('📋 Server debug:', data.toString());
  });

  // Wait for server to start
  await new Promise(resolve => setTimeout(resolve, 1000));

  // Initialize MCP
  const initRequest = {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "real-test-client", version: "1.0.0" }
    }
  };
  
  console.log('📨 Initializing MCP connection...');
  server.stdin.write(JSON.stringify(initRequest) + '\n');
  
  await new Promise(resolve => setTimeout(resolve, 500));

  // Test real git workflow with actual repository
  const workflowRequest = {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: {
      name: "git_workflow",
      arguments: {
        path: testDir,
        message: "Real commit created by MCP Git Server",
        branch: "main",
        remote: "origin",
        url: "https://github.com/dhairya-bhanderi/test-mcp-repo.git" // Use real URL if you have one
      }
    }
  };
  
  console.log(`📨 Executing REAL git workflow in ${testDir}...`);
  server.stdin.write(JSON.stringify(workflowRequest) + '\n');
  
  // Wait for workflow to complete
  await new Promise(resolve => setTimeout(resolve, 3000));
  
  server.kill();
  
  return new Promise(resolve => {
    server.on('exit', () => {
      resolve();
    });
  });
}

async function verifyRealGitRepo() {
  console.log('🔍 Verifying that REAL git operations were performed...');
  
  // Check if .git directory was created
  if (existsSync(`${testDir}/.git`)) {
    console.log('✅ Real .git directory exists');
  } else {
    console.log('❌ No .git directory found');
  }
  
  // Run actual git commands to verify
  const { exec } = await import('child_process');
  const { promisify } = await import('util');
  const execAsync = promisify(exec);
  
  try {
    // Check git status
    const statusResult = await execAsync('git status', { cwd: testDir });
    console.log('✅ Git status output:');
    console.log(statusResult.stdout);
    
    // Check git log
    const logResult = await execAsync('git log --oneline -n 5', { cwd: testDir });
    console.log('✅ Git log output:');
    console.log(logResult.stdout);
    
    // Check git remote
    const remoteResult = await execAsync('git remote -v', { cwd: testDir });
    console.log('✅ Git remote output:');
    console.log(remoteResult.stdout);
    
  } catch (error) {
    console.log('📋 Git verification result:', error.message);
  }
}

async function cleanup() {
  if (existsSync(testDir)) {
    await rmdir(testDir, { recursive: true });
    console.log(`🧹 Cleaned up test directory: ${testDir}`);
  }
}

// Run the complete test
async function main() {
  try {
    await setupTestEnvironment();
    await testRealGitOperations();
    await verifyRealGitRepo();
  } catch (error) {
    console.error('❌ Test failed:', error);
  } finally {
    await cleanup();
  }
}

main();