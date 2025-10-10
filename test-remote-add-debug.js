#!/usr/bin/env node

import { execSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

/**
 * Test the ACTUAL remote add operation to find why it's not working
 */
console.log('🔍 DEBUG: Testing Remote Add Operations...\n');

const tempDir = mkdtempSync(join(tmpdir(), 'mcp-remote-debug-'));
const originalCwd = process.cwd();

try {
  console.log(`📁 Test directory: ${tempDir}`);
  process.chdir(tempDir);
  
  // Setup repository
  console.log('📋 Setting up repository...');
  execSync('git init', { stdio: 'ignore' });
  execSync('git config user.name "Test User"', { stdio: 'ignore' });
  execSync('git config user.email "test@example.com"', { stdio: 'ignore' });
  execSync('echo "test" > test.txt && git add test.txt && git commit -m "test"', { stdio: 'ignore', shell: true });
  console.log('✅ Repository ready');

  // Import git tool
  const { gitTool } = await import('./dist/tools/git-tool.js');
  
  console.log('\n🧪 TEST 1: Correct remote add parameters');
  const test1 = await gitTool.execute({
    operation: 'remote',
    repository: '.',
    remote: 'origin',
    url: 'https://github.com/test/repo.git',
    options: { add: true }
  });
  
  console.log('Result 1:', {
    isError: test1.isError,
    message: test1.content[0].text.split('\n')[0]
  });
  
  // Check if remote was actually added
  const check1 = execSync('git remote -v', { encoding: 'utf8' });
  console.log('Remote check 1:', check1.trim() || '(no remotes)');
  
  console.log('\n🧪 TEST 2: Missing URL parameter (likely Java client issue)');
  const test2 = await gitTool.execute({
    operation: 'remote',
    repository: '.',
    remote: 'upstream',
    options: { add: true }
    // Missing url parameter - this might be what Java client is doing
  });
  
  console.log('Result 2:', {
    isError: test2.isError,
    message: test2.content[0].text.split('\n')[0]
  });
  
  const check2 = execSync('git remote -v', { encoding: 'utf8' });
  console.log('Remote check 2:', check2.trim() || '(no remotes)');
  
  console.log('\n🧪 TEST 3: Wrong options structure (another possibility)');
  const test3 = await gitTool.execute({
    operation: 'remote',
    repository: '.',
    options: { 
      add: true,
      remote: 'test',
      url: 'https://github.com/test/test.git'
    }
  });
  
  console.log('Result 3:', {
    isError: test3.isError,  
    message: test3.content[0].text.split('\n')[0]
  });
  
  const check3 = execSync('git remote -v', { encoding: 'utf8' });
  console.log('Remote check 3:', check3.trim() || '(no remotes)');
  
  console.log('\n📊 ANALYSIS:');
  if (check1.includes('origin')) {
    console.log('✅ TEST 1 WORKED: Correct parameter structure works');
  } else {
    console.log('❌ TEST 1 FAILED: Even correct parameters don\'t work');
  }
  
  if (!check2.includes('upstream')) {
    console.log('✅ Missing URL correctly rejected (expected behavior)');
  } else {
    console.log('❌ Missing URL somehow worked (unexpected)');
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

console.log('\n💡 LIKELY ISSUES:');
console.log('1. Java client not sending URL parameter');
console.log('2. Java client sending parameters in wrong structure');
console.log('3. Repository path mismatch between operations');
console.log('4. MCP server parameter parsing issue');