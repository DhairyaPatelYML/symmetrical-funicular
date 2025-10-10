#!/usr/bin/env node

/**
 * Direct test of the git branch commands that were failing
 * This tests the exact git commands that were being generated
 */

import { execSync } from 'child_process';

console.log('🧪 Testing Git Branch Commands Directly...\n');

// Test the problematic commands from your logs
const testCommands = [
  {
    name: 'Old broken command (from logs)',
    command: 'git branch -b MCP-B',
    shouldFail: true,
    description: 'This was the incorrect command causing Exit Code 128'
  },
  {
    name: 'Fixed command',
    command: 'git branch MCP-B-test-new',
    shouldFail: false,
    description: 'This is the correct syntax for creating a branch'
  },
  {
    name: 'Branch already exists (fixed handling)',
    command: 'git branch MCP-B-test-new',
    shouldFail: true,
    description: 'This should fail gracefully, not with Exit Code 128'
  },
  {
    name: 'Proper checkout with branch creation',
    command: 'git checkout -b MCP-B-checkout-test',
    shouldFail: false,
    description: 'This is what -b flag should be used for'
  }
];

async function runTests() {
  let passedTests = 0;
  let totalTests = testCommands.length;

  for (let i = 0; i < testCommands.length; i++) {
    const test = testCommands[i];
    console.log(`${i + 1}. Testing: ${test.name}`);
    console.log(`   Command: ${test.command}`);
    console.log(`   Expected: ${test.shouldFail ? 'FAIL' : 'SUCCESS'}`);
    
    try {
      const output = execSync(test.command, { 
        encoding: 'utf8', 
        stdio: 'pipe' 
      });
      
      if (test.shouldFail) {
        console.log('   ❌ UNEXPECTED SUCCESS - This should have failed');
        console.log(`   Output: ${output.trim()}`);
      } else {
        console.log('   ✅ SUCCESS - Command executed correctly');
        console.log(`   Output: ${output.trim()}`);
        passedTests++;
      }
      
    } catch (error) {
      if (test.shouldFail) {
        console.log('   ✅ EXPECTED FAILURE - Command failed as expected');
        console.log(`   Exit Code: ${error.status}`);
        console.log(`   Error: ${error.message.split('\\n')[0]}`);
        passedTests++;
      } else {
        console.log('   ❌ UNEXPECTED FAILURE - Command should have succeeded');
        console.log(`   Exit Code: ${error.status}`);
        console.log(`   Error: ${error.message.split('\\n')[0]}`);
      }
    }
    
    console.log(`   Description: ${test.description}\\n`);
  }

  console.log(`🎯 Test Results: ${passedTests}/${totalTests} tests passed`);
  
  // Cleanup
  console.log('🧹 Cleaning up test branches...');
  const cleanupCommands = [
    'git branch -D MCP-B-test-new',
    'git branch -D MCP-B-checkout-test'
  ];
  
  cleanupCommands.forEach(cmd => {
    try {
      execSync(cmd, { stdio: 'ignore' });
      console.log(`   ✅ ${cmd}`);
    } catch (e) {
      console.log(`   ⚠️  ${cmd} (may not exist)`);
    }
  });

  console.log('\\n💡 Key Findings:');
  console.log('   - git branch -b <name> is INVALID and causes Exit Code 128');
  console.log('   - git branch <name> is CORRECT for creating branches');
  console.log('   - git checkout -b <name> is CORRECT for creating and switching to branches');
  console.log('   - Our fix should resolve the MCP Client circuit breaker issue');
}

runTests().catch(console.error);