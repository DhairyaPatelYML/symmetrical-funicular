#!/usr/bin/env node

import { execSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

/**
 * Simulate the exact workflow from your Java client logs:
 * 1. Push (should be no-op: no remotes)
 * 2. Add remote 
 * 3. Push again (should detect remote and try real push)
 */
console.log('🧪 Testing Workflow: Remote Add → Immediate Push...\n');

const tempDir = mkdtempSync(join(tmpdir(), 'mcp-workflow-test-'));
const originalCwd = process.cwd();

try {
  console.log(`📁 Test directory: ${tempDir}`);
  process.chdir(tempDir);
  
  // Setup repository
  console.log('📋 Setting up repository...');
  execSync('git init', { stdio: 'ignore' });
  execSync('git config user.name "Test User"', { stdio: 'ignore' });
  execSync('git config user.email "test@example.com"', { stdio: 'ignore' });
  execSync('echo "test content" > test.txt', { stdio: 'ignore', shell: true });
  execSync('git add test.txt', { stdio: 'ignore' });
  execSync('git commit -m "Test commit"', { stdio: 'ignore' });
  console.log('✅ Repository with commits ready');

  // Import git tool
  const { gitTool } = await import('./dist/tools/git-tool.js');
  
  // Step 1: Initial push (no remotes)
  console.log('\n🔄 Step 1: Push with no remotes...');
  const push1Result = await gitTool.execute({
    operation: 'push',
    repository: '.',
    options: {}
  });
  
  console.log('Result 1:', {
    isError: push1Result.isError,
    resolved: push1Result.metadata?.resolved,
    message: push1Result.content[0].text.split('\n')[0]
  });
  
  // Step 2: Add remote
  console.log('\n🔄 Step 2: Adding remote...');
  const remoteResult = await gitTool.execute({
    operation: 'remote',
    repository: '.',
    remote: 'origin',
    url: 'https://github.com/test/repo.git',
    options: { add: true }
  });
  
  console.log('Result 2:', {
    isError: remoteResult.isError,
    message: remoteResult.content[0].text.split('\n')[0]
  });
  
  // Step 3: Immediate push after remote add
  console.log('\n🔄 Step 3: Push immediately after remote add...');
  const push2Result = await gitTool.execute({
    operation: 'push',
    repository: '.',
    options: {}
  });
  
  console.log('Result 3:', {
    isError: push2Result.isError,
    resolved: push2Result.metadata?.resolved,
    command: push2Result.metadata?.command,
    message: push2Result.content[0].text.split('\n')[0]
  });
  
  // Manual verification
  console.log('\n🔍 Manual verification:');
  const manualRemoteCheck = execSync('git remote -v', { encoding: 'utf8' });
  console.log('Manual git remote -v:', manualRemoteCheck.trim() || '(no output)');
  
  // Analysis
  console.log('\n📊 ANALYSIS:');
  if (push2Result.content[0].text.includes('Remote: Not configured')) {
    console.log('❌ ISSUE CONFIRMED: Push still not detecting remote after add');
    console.log('- This explains why your Java client shows "Remote: Not configured"');
    console.log('- The remote validation is not picking up the newly added remote');
  } else if (push2Result.content[0].text.includes('Remote:') && !push2Result.content[0].text.includes('Not configured')) {
    console.log('✅ ISSUE FIXED: Push now detects remote after add');
    console.log('- Remote validation successfully detected the new remote');
    console.log('- Should work properly in Java client now');
  } else {
    console.log('❓ UNCLEAR: Check the detailed output above');
  }

} catch (error) {
  console.error('❌ Test failed:', error.message);
  console.error(error.stack);
} finally {
  process.chdir(originalCwd);
  try {
    rmSync(tempDir, { recursive: true, force: true });
    console.log('\n🧹 Cleanup completed');
  } catch (cleanupError) {
    console.error('⚠️ Cleanup failed:', cleanupError);
  }
}

console.log('\n📋 Expected behavior:');
console.log('- Step 1: No-op success (no remotes)');
console.log('- Step 2: Remote add success');  
console.log('- Step 3: Should detect remote and attempt actual push (may fail due to auth)');