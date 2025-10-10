#!/usr/bin/env node

import { spawn } from 'child_process';

console.log('🚀 Testing Complete MCP Git Server - All Commands');

const server = spawn('npx', ['tsx', 'src/complete-git-server.ts'], {
  stdio: ['pipe', 'pipe', 'pipe'],
  shell: true
});

let output = '';

server.stdout.on('data', (data) => {
  output += data.toString();
  console.log('📤 Server output:', data.toString());
});

server.stderr.on('data', (data) => {
  console.log('📋 Server debug:', data.toString());
});

async function sendRequest(id, method, params = {}) {
  const request = {
    jsonrpc: "2.0",
    id,
    method,
    params
  };
  
  server.stdin.write(JSON.stringify(request) + '\n');
  await new Promise(resolve => setTimeout(resolve, 500));
}

async function testAllCommands() {
  // Wait for server to start
  await new Promise(resolve => setTimeout(resolve, 1000));

  console.log('\n🔗 1. Initialize MCP Connection');
  await sendRequest(1, "initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "complete-test-client", version: "2.0.0" }
  });

  console.log('\n📋 2. List All Available Tools');
  await sendRequest(2, "tools/list");

  console.log('\n📊 3. Test Git Status');
  await sendRequest(3, "tools/call", {
    name: "git_status",
    arguments: { short: true }
  });

  console.log('\n🌿 4. Test Git Branch List');
  await sendRequest(4, "tools/call", {
    name: "git_branch",
    arguments: { action: "list", remote: true }
  });

  console.log('\n📜 5. Test Git Log');
  await sendRequest(5, "tools/call", {
    name: "git_log",
    arguments: { max_count: 5, oneline: true }
  });

  console.log('\n🔗 6. Test Git Remote List');
  await sendRequest(6, "tools/call", {
    name: "git_remote",
    arguments: { action: "list" }
  });

  console.log('\n📦 7. Test Git Stash List');
  await sendRequest(7, "tools/call", {
    name: "git_stash",
    arguments: { action: "list" }
  });

  console.log('\n🏷️  8. Test Git Tag List');
  await sendRequest(8, "tools/call", {
    name: "git_tag",
    arguments: { action: "list" }
  });

  console.log('\n🔍 9. Test Git Diff');
  await sendRequest(9, "tools/call", {
    name: "git_diff",
    arguments: { staged: false }
  });

  console.log('\n📄 10. Test Git Show');
  await sendRequest(10, "tools/call", {
    name: "git_show",
    arguments: { commit: "HEAD", name_only: true }
  });
  
  // Wait for all responses
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  console.log('\n✅ Test Complete - Shutting down server');
  server.kill();
}

testAllCommands();