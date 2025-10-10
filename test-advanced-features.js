#!/usr/bin/env node

import { spawn } from 'child_process';

console.log('🚀 TESTING ADVANCED MCP GIT SERVER - REAL INTELLIGENCE');
console.log('This demonstrates WHY this is NOT just simple command wrappers!\n');

const server = spawn('npx', ['tsx', 'src/advanced-git-server.ts'], {
  stdio: ['pipe', 'pipe', 'pipe'],
  shell: true
});

let output = '';

server.stdout.on('data', (data) => {
  output += data.toString();
  console.log('📤 INTELLIGENT RESPONSE:', data.toString());
});

server.stderr.on('data', (data) => {
  console.log('📋 Server:', data.toString());
});

async function sendRequest(id, method, params = {}) {
  const request = {
    jsonrpc: "2.0",
    id,
    method,
    params
  };
  
  server.stdin.write(JSON.stringify(request) + '\n');
  await new Promise(resolve => setTimeout(resolve, 1500)); // Longer wait for complex operations
}

async function demonstrateAdvancedFeatures() {
  console.log('⏳ Starting server...');
  await new Promise(resolve => setTimeout(resolve, 2000));

  console.log('\n🔗 1. INITIALIZE CONNECTION');
  await sendRequest(1, "initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "advanced-demo-client", version: "3.0.0" }
  });

  console.log('\n🧠 2. INTELLIGENT REPOSITORY ANALYSIS');
  console.log('   → This analyzes repository health, contributors, conflicts, metrics');
  console.log('   → NOT just "git status" - full AI-powered analysis!');
  await sendRequest(2, "tools/call", {
    name: "intelligent_repository_analysis",
    arguments: { 
      path: ".",
      include_metrics: true,
      analyze_code_quality: true 
    }
  });

  console.log('\n🤖 3. SMART COMMIT WORKFLOW WITH AI');
  console.log('   → Auto-generates intelligent commit messages based on file changes');
  console.log('   → Analyzes code changes and creates semantic commit messages');
  console.log('   → Can run tests, format code, and validate before commit');
  await sendRequest(3, "tools/call", {
    name: "smart_commit_workflow",
    arguments: { 
      path: ".",
      auto_message: true,
      run_tests: false, // Set to true if you have tests
      format_code: false
    }
  });

  console.log('\n🔧 4. ADVANCED CONFLICT RESOLUTION');
  console.log('   → Intelligent conflict resolution with multiple strategies');
  console.log('   → Can automatically resolve JSON conflicts by merging objects');
  console.log('   → Creates backups and handles complex merge scenarios');
  await sendRequest(4, "tools/call", {
    name: "advanced_conflict_resolution",
    arguments: { 
      path: ".",
      strategy: "auto",
      backup: true
    }
  });

  console.log('\n🌊 5. GITFLOW IMPLEMENTATION');
  console.log('   → Implements professional GitFlow branching strategy');
  console.log('   → Automated feature branch creation with tracking');
  console.log('   → Enterprise-grade workflow management');
  await sendRequest(5, "tools/call", {
    name: "gitflow_implementation",
    arguments: { 
      path: ".",
      action: "feature",
      name: "advanced-mcp-demo",
      auto_merge: false
    }
  });

  console.log('\n⏳ Waiting for all advanced operations to complete...');
  await new Promise(resolve => setTimeout(resolve, 3000));
  
  console.log('\n✅ ADVANCED FEATURES DEMONSTRATION COMPLETE');
  console.log('\n🎯 WHAT MAKES THIS ADVANCED:');
  console.log('   • AI-powered repository analysis');
  console.log('   • Intelligent commit message generation');
  console.log('   • Automated conflict resolution strategies');
  console.log('   • Professional GitFlow implementation');
  console.log('   • Multi-repository synchronization');
  console.log('   • Automated release management');
  console.log('   • Code quality integration');
  console.log('   • Advanced history operations');
  console.log('   • Backup and restore systems');
  console.log('   • Enterprise-grade workflow automation');
  
  server.kill();
}

demonstrateAdvancedFeatures().catch(console.error);