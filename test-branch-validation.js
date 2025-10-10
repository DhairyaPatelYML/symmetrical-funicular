#!/usr/bin/env node

import { execSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

/**
 * Test branch operations to see why validation isn't working
 */
console.log('🔍 DEBUG: Branch Validation Testing...\n');

const tempDir = mkdtempSync(join(tmpdir(), 'mcp-branch-test-'));
const originalCwd = process.cwd();

try {
  console.log(`📁 Test directory: ${tempDir}`);
  process.chdir(tempDir);
  
  // Setup repository with existing branch
  console.log('📋 Setting up repository...');
  execSync('git init', { stdio: 'ignore' });
  execSync('git config user.name "Test User"', { stdio: 'ignore' });
  execSync('git config user.email "test@example.com"', { stdio: 'ignore' });
  execSync('echo "test" > test.txt && git add test.txt && git commit -m "test"', { stdio: 'ignore', shell: true });
  
  // Create the branch that will "already exist"
  execSync('git branch MCP-A', { stdio: 'ignore' });
  console.log('✅ Repository ready with existing branch MCP-A');

  // Import git tool
  const { gitTool } = await import('./dist/tools/git-tool.js');
  
  console.log('\n🧪 TEST 1: Branch operation WITH create option (should be handled by validation)');
  const test1 = await gitTool.execute({
    operation: 'branch',
    repository: '.',
    branch: 'MCP-A',
    options: { create: true }
  });
  
  console.log('Result 1:', {
    isError: test1.isError,
    resolved: test1.metadata?.resolved,
    exitCode: test1.metadata?.exitCode,
    message: test1.content[0].text.split('\n')[0]
  });
  
  console.log('\n🧪 TEST 2: Branch operation WITHOUT create option (likely what Java client sends)');
  const test2 = await gitTool.execute({
    operation: 'branch',
    repository: '.',
    branch: 'MCP-A',
    options: {} // No create: true
  });
  
  console.log('Result 2:', {
    isError: test2.isError,
    resolved: test2.metadata?.resolved,
    exitCode: test2.metadata?.exitCode,
    message: test2.content[0].text.split('\n')[0]
  });
  
  console.log('\n🧪 TEST 3: Branch operation with just branch name (another possibility)');
  const test3 = await gitTool.execute({
    operation: 'branch',
    repository: '.',
    branch: 'MCP-A'
    // No options at all
  });
  
  console.log('Result 3:', {
    isError: test3.isError,
    resolved: test3.metadata?.resolved,
    exitCode: test3.metadata?.exitCode,
    message: test3.content[0].text.split('\n')[0]
  });
  
  console.log('\n📊 ANALYSIS:');
  if (test1.isError === false && test1.metadata?.resolved === true) {
    console.log('✅ TEST 1: Validation worked - branch exists handled gracefully');
  } else {
    console.log('❌ TEST 1: Validation failed - should have been resolved');
  }
  
  if (test2.isError === true && test2.metadata?.exitCode === 128) {
    console.log('❌ TEST 2: Exit Code 128 - This is what Java client experiences!');
    console.log('   Java client likely not sending create: true option');
  } else if (test2.isError === false) {
    console.log('✅ TEST 2: Handled gracefully even without create option');  
  }

} catch (error) {
  console.error('❌ Test failed:', error.message);
} finally {
  process.chdir(originalCwd);
  try {
    rmSync(tempDir, { recursive: true, force: true });
    console.log('\n🧹 Cleanup completed');
  } catch (cleanupError) {
    console.error('⚠️ Cleanup failed:', cleanupError);
  }
}

console.log('\n💡 LIKELY ISSUE:');
console.log('Java client sends branch operations without create: true option');
console.log('This bypasses validation and goes straight to git branch command');
console.log('Which fails with Exit Code 128 when branch already exists');