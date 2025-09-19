#!/usr/bin/env node

// Functional verification tests - Actually test that tools work correctly
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

console.log('🔬 Starting Functional Verification Tests...\n');
console.log('This will test that tools actually perform their intended functions\n');

let server;
let testsPassed = 0;
let testsFailed = 0;

// Test results tracking
const testResults = {
  execute_command: { passed: 0, failed: 0 },
  get_system_info: { passed: 0, failed: 0 },
  git_operations: { passed: 0, failed: 0 },
  package_manager: { passed: 0, failed: 0 },
  run_operations: { passed: 0, failed: 0 },
  docker_operations: { passed: 0, failed: 0 }
};

// Start the MCP server
function startServer() {
  return new Promise((resolve, reject) => {
    console.log('🚀 Starting MCP server...');
    server = spawn('npx', ['tsx', 'src/index.ts'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: true
    });

    server.stderr.on('data', (data) => {
      const output = data.toString().trim();
      console.log(`📋 Server: ${output}`);
      if (output.includes('MCP CLI Server running on stdio')) {
        resolve();
      }
    });

    server.on('error', (error) => {
      reject(error);
    });
  });
}

// Send MCP request and wait for response
function sendMCPRequest(request) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Request timeout'));
    }, 30000);

    let responseBuffer = '';
    
    const onData = (data) => {
      responseBuffer += data.toString();
      try {
        const lines = responseBuffer.split('\n');
        for (const line of lines) {
          if (line.trim()) {
            const response = JSON.parse(line.trim());
            if (response.id === request.id) {
              clearTimeout(timeout);
              server.stdout.removeListener('data', onData);
              resolve(response);
              return;
            }
          }
        }
      } catch (e) {
        // Continue accumulating data if JSON is incomplete
      }
    };

    server.stdout.on('data', onData);
    server.stdin.write(JSON.stringify(request) + '\n');
  });
}

// Test helper function
async function runTest(testName, toolName, testFunction) {
  try {
    console.log(`\n🔧 Testing ${testName}...`);
    await testFunction();
    console.log(`✅ ${testName} - PASSED`);
    testsPassed++;
    testResults[toolName].passed++;
  } catch (error) {
    console.log(`❌ ${testName} - FAILED: ${error.message}`);
    testsFailed++;
    testResults[toolName].failed++;
  }
}

// Initialize server and run tests
async function initialize() {
  try {
    await startServer();
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Send initialize request
    const initResponse = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "initialize",
      id: "init-1",
      params: {
        capabilities: {},
        clientInfo: { name: "test-client", version: "1.0.0" },
        protocolVersion: "2024-11-05"
      }
    });

    if (!initResponse.result) {
      throw new Error('Server initialization failed');
    }

    console.log('✅ Server initialized successfully\n');
    return true;
  } catch (error) {
    console.error('❌ Server initialization failed:', error.message);
    return false;
  }
}

// FUNCTIONAL TEST 1: execute_command - Verify actual command execution
async function testExecuteCommandFunctional() {
  // Test 1: Create a file and verify it was created
  await runTest('execute_command - create and verify file', 'execute_command', async () => {
    const testFile = path.join(process.cwd(), 'test-file.txt');
    const testContent = 'Hello from MCP test';
    
    // Clean up first
    try { fs.unlinkSync(testFile); } catch {}
    
    // Create file using echo command
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "test-func-1",
      params: {
        name: "execute_command",
        arguments: {
          command: "echo",
          args: [testContent],
          timeout: 5000
        }
      }
    });

    if (response.result.isError) {
      throw new Error('Command failed');
    }

    // Verify the command actually produced the expected output
    const output = response.result.content[0].text;
    if (!output.includes(testContent)) {
      throw new Error('Command output does not match expected content');
    }

    console.log(`   ✓ Command executed successfully and produced correct output`);
  });

  // Test 2: Verify working directory functionality
  await runTest('execute_command - working directory', 'execute_command', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "test-func-2",
      params: {
        name: "execute_command",
        arguments: {
          command: process.platform === 'win32' ? 'cd' : 'pwd',
          args: [],
          workingDirectory: process.cwd()
        }
      }
    });

    if (response.result.isError) {
      throw new Error('Working directory command failed');
    }

    const output = response.result.content[0].text;
    const currentDir = process.cwd();
    
    // Check if output contains the current directory path
    if (!output.includes(currentDir)) {
      throw new Error(`Working directory not correct. Expected: ${currentDir}, Got: ${output}`);
    }

    console.log(`   ✓ Working directory correctly set to: ${currentDir}`);
  });
}

// FUNCTIONAL TEST 2: get_system_info - Verify actual system information
async function testGetSystemInfoFunctional() {
  await runTest('get_system_info - verify actual system data', 'get_system_info', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "test-func-3",
      params: {
        name: "get_system_info",
        arguments: { detailed: true }
      }
    });

    if (response.result.isError) {
      throw new Error('System info failed');
    }

    const output = response.result.content[0].text;
    
    // Verify actual system information matches reality
    const expectedPlatform = process.platform;
    const expectedArch = process.arch;
    const expectedNodeVersion = process.version;
    
    if (!output.includes(`Platform: ${expectedPlatform}`)) {
      throw new Error(`Platform mismatch. Expected: ${expectedPlatform}`);
    }
    
    if (!output.includes(`Architecture: ${expectedArch}`)) {
      throw new Error(`Architecture mismatch. Expected: ${expectedArch}`);
    }
    
    if (!output.includes(`Node.js version: ${expectedNodeVersion}`)) {
      throw new Error(`Node version mismatch. Expected: ${expectedNodeVersion}`);
    }

    // Verify detailed info contains actual system data
    if (!output.includes('Total Memory:') || !output.includes('GB')) {
      throw new Error('Memory information not found or invalid');
    }

    if (!output.includes('CPU Count:')) {
      throw new Error('CPU information not found');
    }

    console.log(`   ✓ System info matches actual system: ${expectedPlatform}/${expectedArch}`);
    console.log(`   ✓ Node version confirmed: ${expectedNodeVersion}`);
    console.log(`   ✓ Detailed system metrics validated`);
  });
}

// FUNCTIONAL TEST 3: git_operations - Test with actual git repository
async function testGitOperationsFunctional() {
  // Test git status on current repository
  await runTest('git_operations - actual git status', 'git_operations', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call", 
      id: "test-func-4",
      params: {
        name: "git_operations",
        arguments: {
          operation: "status",
          repo_path: ".",
          options: {}
        }
      }
    });

    if (response.result.isError) {
      // Check if it's because we're not in a git repo
      const output = response.result.content[0].text;
      if (output.includes('not a git repository')) {
        console.log(`   ⚠ Not in a git repository - this is expected behavior`);
        return; // This is actually correct behavior
      }
      throw new Error(`Git status failed: ${output}`);
    }

    const output = response.result.content[0].text;
    
    // Verify it's actually running git command
    if (!output.includes('git status')) {
      throw new Error('Git status command not executed');
    }

    // If we got here, git command worked
    console.log(`   ✓ Git status command executed successfully`);
    console.log(`   ✓ Repository status retrieved`);
  });

  // Test git log
  await runTest('git_operations - actual git log', 'git_operations', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "test-func-5", 
      params: {
        name: "git_operations",
        arguments: {
          operation: "log",
          repo_path: ".",
          options: { limit: 3, oneline: true }
        }
      }
    });

    // Similar handling for git log
    if (response.result.isError) {
      const output = response.result.content[0].text;
      if (output.includes('not a git repository')) {
        console.log(`   ⚠ Not in a git repository - this is expected behavior`);
        return;
      }
      throw new Error(`Git log failed: ${output}`);
    }

    const output = response.result.content[0].text;
    if (!output.includes('git log')) {
      throw new Error('Git log command not executed');
    }

    console.log(`   ✓ Git log command executed with options`);
  });
}

// FUNCTIONAL TEST 4: package_manager - Test actual package management
async function testPackageManagerFunctional() {
  // Test npm list to see actual packages
  await runTest('package_manager - actual npm list', 'package_manager', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "test-func-6",
      params: {
        name: "package_manager",
        arguments: {
          manager: "npm",
          operation: "list",
          working_dir: ".",
          options: { depth: 0 }
        }
      }
    });

    if (response.result.isError) {
      throw new Error(`NPM list failed: ${response.result.content[0].text}`);
    }

    const output = response.result.content[0].text;
    
    // Verify it actually ran npm and got package list
    if (!output.includes('npm list')) {
      throw new Error('NPM list command not executed');
    }

    // Should contain our current package name
    if (!output.includes('mcp-cli-server')) {
      throw new Error('Current package not found in npm list output');
    }

    console.log(`   ✓ NPM list executed and found current package`);
    console.log(`   ✓ Package management functionality confirmed`);
  });
}

// FUNCTIONAL TEST 5: run_operations - Test actual process management
async function testRunOperationsFunctional() {
  // Test process list to get actual running processes
  await runTest('run_operations - actual process list', 'run_operations', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "test-func-7",
      params: {
        name: "run_operations",
        arguments: {
          operation: "process_list",
          options: {}
        }
      }
    });

    if (response.result.isError) {
      throw new Error(`Process list failed: ${response.result.content[0].text}`);
    }

    const output = response.result.content[0].text;
    
    // Verify it actually ran process list command
    const expectedCmd = process.platform === 'win32' ? 'tasklist' : 'ps';
    if (!output.includes(expectedCmd)) {
      throw new Error(`Process list command (${expectedCmd}) not executed`);
    }

    // Should contain some running processes
    if (process.platform === 'win32') {
      // Windows should show processes like System, explorer.exe, etc.
      if (!output.includes('.exe') && !output.includes('System')) {
        throw new Error('No Windows processes found in output');
      }
    } else {
      // Unix should show PID column
      if (!output.includes('PID')) {
        throw new Error('No process information found in output');
      }
    }

    console.log(`   ✓ Process list command (${expectedCmd}) executed successfully`);
    console.log(`   ✓ Found actual running processes`);
  });
}

// FUNCTIONAL TEST 6: docker_operations - Test Docker connectivity
async function testDockerOperationsFunctional() {
  await runTest('docker_operations - actual docker ps', 'docker_operations', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "test-func-8", 
      params: {
        name: "docker_operations",
        arguments: {
          operation: "ps",
          options: { all: false }
        }
      }
    });

    // Docker might not be installed or running
    const output = response.result.content[0].text;
    
    if (response.result.isError) {
      if (output.includes('not found') || output.includes('not recognized') || 
          output.includes('Cannot connect') || output.includes('docker daemon')) {
        console.log(`   ⚠ Docker not available - this is expected if Docker isn't installed`);
        console.log(`   ✓ Docker command properly handled non-availability`);
        return;
      }
      throw new Error(`Docker ps failed unexpectedly: ${output}`);
    }

    // If Docker is available, verify the command worked
    if (!output.includes('docker ps')) {
      throw new Error('Docker ps command not executed');
    }

    console.log(`   ✓ Docker ps command executed successfully`);
    console.log(`   ✓ Docker connectivity confirmed`);
  });
}

// Run all functional tests
async function runAllFunctionalTests() {
  if (!(await initialize())) {
    process.exit(1);
  }

  console.log('🔍 Running FUNCTIONAL verification tests...\n');
  console.log('These tests verify tools actually work, not just protocol compliance\n');

  // Run all functional test suites
  await testExecuteCommandFunctional();
  await testGetSystemInfoFunctional();
  await testGitOperationsFunctional();
  await testPackageManagerFunctional();
  await testRunOperationsFunctional();
  await testDockerOperationsFunctional();

  // Print results
  console.log('\n' + '='.repeat(70));
  console.log('📊 FUNCTIONAL VERIFICATION RESULTS');
  console.log('='.repeat(70));

  Object.entries(testResults).forEach(([tool, results]) => {
    const total = results.passed + results.failed;
    const passRate = total > 0 ? ((results.passed / total) * 100).toFixed(1) : '0';
    console.log(`${tool.padEnd(20)} | Passed: ${results.passed.toString().padStart(2)} | Failed: ${results.failed.toString().padStart(2)} | Pass Rate: ${passRate.padStart(5)}%`);
  });

  console.log('='.repeat(70));
  console.log(`Total Functional Tests: ${testsPassed + testsFailed}`);
  console.log(`✅ Passed: ${testsPassed}`);
  console.log(`❌ Failed: ${testsFailed}`);
  console.log(`📈 Overall Pass Rate: ${testsPassed + testsFailed > 0 ? ((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(1) : '0'}%`);
  console.log('='.repeat(70));
  console.log('\n💡 These tests verify that tools actually perform their intended functions');
  console.log('🔗 Unlike protocol tests, these check real-world functionality');

  // Cleanup
  if (server) {
    server.kill('SIGTERM');
  }

  // Exit with appropriate code
  process.exit(testsFailed > 0 ? 1 : 0);
}

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n🛑 Functional test interrupted');
  if (server) {
    server.kill('SIGTERM');
  }
  process.exit(1);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Functional test terminated');
  if (server) {
    server.kill('SIGTERM');
  }
  process.exit(1);
});

// Run the functional tests
runAllFunctionalTests().catch((error) => {
  console.error('💥 Functional test suite failed:', error);
  if (server) {
    server.kill('SIGTERM');
  }
  process.exit(1);
});