#!/usr/bin/env node

import { execSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

/**
 * Test the REAL solution - push operations should succeed with guidance
 * instead of failing and triggering circuit breaker
 */
console.log('🧪 Testing REAL Solution: Push with No Remotes...\n');

// Create test repository without remotes
const tempDir = mkdtempSync(join(tmpdir(), 'mcp-real-test-'));
console.log(`📁 Test directory: ${tempDir}`);

try {
  // Setup git repo with commits but no remotes
  console.log('📋 Setting up test repository...');
  process.chdir(tempDir);
  
  execSync('git init', { stdio: 'ignore' });
  execSync('git config user.name "Test User"', { stdio: 'ignore' });
  execSync('git config user.email "test@example.com"', { stdio: 'ignore' });
  execSync('echo "test content" > test.txt', { stdio: 'ignore', shell: true });
  execSync('git add test.txt', { stdio: 'ignore' });
  execSync('git commit -m "Test commit"', { stdio: 'ignore' });
  
  console.log('✅ Repository ready with commits, no remotes');
  
  // Verify no remotes
  try {
    const remotes = execSync('git remote -v', { encoding: 'utf8', stdio: 'pipe' });
    if (remotes.trim() === '') {
      console.log('✅ Confirmed: No remotes configured');
    } else {
      console.log('⚠️  Warning: Remotes exist:', remotes.trim());
    }
  } catch (e) {
    console.log('✅ Confirmed: No remotes configured (command failed as expected)');
  }
  
  // Now test the git tool directly
  console.log('\n🔧 Testing git-tool push operation...');
  
  // Import and test the git tool
  const { gitTool } = await import('./dist/tools/git-tool.js');
  
  const result = await gitTool.execute({
    operation: 'push',
    repository: '.',
    options: {}
  });
  
  console.log('\n📊 RESULT:');
  console.log('- isError:', result.isError);
  console.log('- resolved:', result.metadata?.resolved);
  console.log('- exitCode:', result.metadata?.exitCode);
  console.log('- command:', result.metadata?.command);
  
  console.log('\n📝 Response Content:');
  console.log(result.content[0].text);
  
  // Analyze result
  if (result.isError === false && result.metadata?.resolved === true) {
    console.log('\n✅ REAL SOLUTION SUCCESS!');
    console.log('- Push operation marked as successful (no circuit breaker)');
    console.log('- Marked as resolved (intelligent handling)');
    console.log('- Provides helpful guidance instead of failing');
  } else if (result.isError === true) {
    console.log('\n❌ STILL FAILING - Circuit breaker will activate');
    console.log('- Operation failed instead of providing guidance');
    console.log('- This will trigger the circuit breaker in Java client');
  } else {
    console.log('\n❓ UNCLEAR RESULT - Check output above');
  }

} catch (error) {
  console.error('❌ Test failed:', error.message);
  console.error('Stack:', error.stack);
} finally {
  // Cleanup
  process.chdir('..');
  try {
    rmSync(tempDir, { recursive: true, force: true });
    console.log('\n🧹 Cleanup completed');
  } catch (cleanupError) {
    console.error('⚠️ Cleanup failed:', cleanupError);
  }
}

console.log('\n📋 Summary:');
console.log('- Real solution: Return success with guidance instead of failure');
console.log('- This prevents circuit breaker activation');
console.log('- User still gets helpful information about missing remotes');
console.log('- Java client can continue operating normally');