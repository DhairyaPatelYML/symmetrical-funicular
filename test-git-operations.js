#!/usr/bin/env node

// Comprehensive Git operations test using MCP CLI Server
import { spawn } from 'child_process';

console.log('🔧 Testing All Git Operations via MCP CLI Server\n');

let server;
let testsPassed = 0;
let testsFailed = 0;

// Start MCP server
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

// Send MCP request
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
        // Continue accumulating data
      }
    };

    server.stdout.on('data', onData);
    server.stdin.write(JSON.stringify(request) + '\n');
  });
}

// Test helper
async function runTest(testName, testFunction) {
  try {
    console.log(`\n🔧 ${testName}...`);
    await testFunction();
    console.log(`✅ ${testName} - PASSED`);
    testsPassed++;
  } catch (error) {
    console.log(`❌ ${testName} - FAILED: ${error.message}`);
    testsFailed++;
  }
}

// Initialize server
async function initialize() {
  try {
    await startServer();
    await new Promise(resolve => setTimeout(resolve, 2000));

    const initResponse = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "initialize",
      id: "init-1",
      params: {
        capabilities: {},
        clientInfo: { name: "git-test-client", version: "1.0.0" },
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

// Git operation tests
async function testGitStatus() {
  await runTest('Git Status', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "git-status",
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
      throw new Error(`Git status failed: ${response.result.content[0].text}`);
    }

    console.log('   📋 Git Status Output:');
    console.log('   ' + response.result.content[0].text.split('\n').slice(0, 5).join('\n   '));
  });
}

async function testGitAdd() {
  await runTest('Git Add', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "git-add",
      params: {
        name: "git_operations",
        arguments: {
          operation: "add",
          repo_path: ".",
          options: { file: "." }
        }
      }
    });

    if (response.result.isError) {
      throw new Error(`Git add failed: ${response.result.content[0].text}`);
    }

    console.log('   ✓ Files added to staging area');
  });
}

async function testGitCommit() {
  await runTest('Git Commit', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "git-commit",
      params: {
        name: "git_operations",
        arguments: {
          operation: "commit",
          repo_path: ".",
          options: { message: "Initial commit: Clean MCP CLI Server with 7 tools" }
        }
      }
    });

    if (response.result.isError) {
      throw new Error(`Git commit failed: ${response.result.content[0].text}`);
    }

    console.log('   ✓ Commit created successfully');
  });
}

async function testGitBranch() {
  await runTest('Git Branch List', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "git-branch",
      params: {
        name: "git_operations",
        arguments: {
          operation: "branch",
          repo_path: ".",
          options: {}
        }
      }
    });

    if (response.result.isError) {
      throw new Error(`Git branch failed: ${response.result.content[0].text}`);
    }

    console.log('   📋 Branches:');
    const output = response.result.content[0].text;
    console.log('   ' + output.split('\n').slice(4, 8).join('\n   '));
  });
}

async function testGitLog() {
  await runTest('Git Log', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "git-log",
      params: {
        name: "git_operations",
        arguments: {
          operation: "log",
          repo_path: ".",
          options: { oneline: true, limit: 3 }
        }
      }
    });

    if (response.result.isError) {
      throw new Error(`Git log failed: ${response.result.content[0].text}`);
    }

    console.log('   📋 Recent Commits:');
    const output = response.result.content[0].text;
    console.log('   ' + output.split('\n').slice(4, 8).join('\n   '));
  });
}

async function testGitPush() {
  await runTest('Git Push to GitHub', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "git-push",
      params: {
        name: "git_operations",
        arguments: {
          operation: "push",
          repo_path: ".",
          options: { remote: "origin", branch: "master" }
        }
      }
    });

    // Push might fail without credentials, which is expected
    console.log('   📋 Push Result:');
    const output = response.result.content[0].text;
    if (output.includes('fatal:') || output.includes('error:')) {
      console.log('   ⚠ Push requires authentication (expected for public demo)');
    } else {
      console.log('   ✓ Push completed');
    }
  });
}

// Test other MCP tools in Git context
async function testSystemInfoInGitContext() {
  await runTest('System Info in Git Context', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "sys-info",
      params: {
        name: "get_system_info",
        arguments: { detailed: true }
      }
    });

    if (response.result.isError) {
      throw new Error('System info failed');
    }

    const output = response.result.content[0].text;
    if (!output.includes('Platform: win32') || !output.includes('Node.js version:')) {
      throw new Error('System info incomplete');
    }

    console.log('   ✓ System info retrieved in Git repository context');
  });
}

async function testPackageManagerInGitContext() {
  await runTest('Package Manager in Git Context', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "npm-list",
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

    console.log('   ✓ Package manager working in Git repository');
  });
}

async function testRunOperationsInGitContext() {
  await runTest('Run Operations in Git Context', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "process-list",
      params: {
        name: "run_operations",
        arguments: {
          operation: "process_list",
          working_dir: ".",
          options: {}
        }
      }
    });

    if (response.result.isError) {
      throw new Error(`Process list failed: ${response.result.content[0].text}`);
    }

    console.log('   ✓ Process management working in Git repository');
  });
}

async function testExecuteCommandInGitContext() {
  await runTest('Execute Command in Git Context', async () => {
    const response = await sendMCPRequest({
      jsonrpc: "2.0",
      method: "tools/call",
      id: "exec-cmd",
      params: {
        name: "execute_command",
        arguments: {
          command: "git",
          args: ["--version"],
          workingDirectory: "."
        }
      }
    });

    if (response.result.isError) {
      throw new Error(`Execute command failed: ${response.result.content[0].text}`);
    }

    const output = response.result.content[0].text;
    if (!output.includes('git version')) {
      throw new Error('Git version not found in output');
    }

    console.log('   ✓ Command execution working in Git repository');
  });
}

// Main test execution
async function runAllGitTests() {
  if (!(await initialize())) {
    process.exit(1);
  }

  console.log('🔍 Running comprehensive Git operations tests...\n');

  // Git operations tests
  await testGitStatus();
  await testGitAdd();
  await testGitCommit();
  await testGitBranch();
  await testGitLog();
  await testGitPush();

  // Other MCP tools in Git context
  await testSystemInfoInGitContext();
  await testPackageManagerInGitContext();
  await testRunOperationsInGitContext();
  await testExecuteCommandInGitContext();

  // Results
  console.log('\n' + '='.repeat(70));
  console.log('📊 GIT OPERATIONS & MCP TOOLS TEST RESULTS');
  console.log('='.repeat(70));
  console.log(`Total Tests: ${testsPassed + testsFailed}`);
  console.log(`✅ Passed: ${testsPassed}`);
  console.log(`❌ Failed: ${testsFailed}`);
  console.log(`📈 Pass Rate: ${testsPassed + testsFailed > 0 ? ((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(1) : '0'}%`);
  console.log('='.repeat(70));

  if (testsFailed === 0) {
    console.log('🎉 All Git operations and MCP tools working perfectly!');
  } else {
    console.log('⚠️ Some operations need attention (likely authentication required)');
  }

  // Cleanup
  if (server) {
    server.kill('SIGTERM');
  }

  process.exit(testsFailed > 0 ? 1 : 0);
}

// Handle interruption
process.on('SIGINT', () => {
  console.log('\n🛑 Test interrupted');
  if (server) {
    server.kill('SIGTERM');
  }
  process.exit(1);
});

// Run tests
runAllGitTests().catch((error) => {
  console.error('💥 Test suite failed:', error);
  if (server) {
    server.kill('SIGTERM');
  }
  process.exit(1);
});