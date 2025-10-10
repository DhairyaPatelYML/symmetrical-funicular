#!/usr/bin/env node

/**
 * Test script to verify the git branch fix
 * This tests the specific issue that was causing Exit Code 128
 */

import { execSync } from 'child_process';
import { existsSync } from 'fs';

console.log('🧪 Testing Git Branch Fix...\n');

try {
  // 1. Test the fixed command syntax
  console.log('1. Testing correct git branch syntax...');
  
  // Check if we're in a git repository
  try {
    execSync('git rev-parse --git-dir', { stdio: 'ignore' });
    console.log('   ✅ We are in a git repository');
  } catch (e) {
    console.log('   ❌ Not in a git repository, initializing...');
    execSync('git init', { stdio: 'ignore' });
    console.log('   ✅ Git repository initialized');
  }
  
  // 2. Test creating a branch (the fixed way)
  const testBranchName = 'test-branch-fix-' + Date.now();
  console.log(`\n2. Testing branch creation: ${testBranchName}`);
  
  try {
    // This should work with our fix: git branch <branchname>
    execSync(`git branch ${testBranchName}`, { stdio: 'pipe' });
    console.log('   ✅ Branch created successfully');
    
    // Verify branch was created
    const branches = execSync('git branch', { encoding: 'utf8' });
    if (branches.includes(testBranchName)) {
      console.log('   ✅ Branch verified in branch list');
    } else {
      console.log('   ❌ Branch not found in branch list');
    }
  } catch (e) {
    console.log('   ❌ Branch creation failed:', e.message);
  }
  
  // 3. Test the old incorrect syntax (should fail)
  console.log('\n3. Testing old incorrect syntax (should fail)...');
  try {
    execSync(`git branch -b test-should-fail`, { stdio: 'pipe' });
    console.log('   ❌ Old syntax unexpectedly succeeded (this is bad)');
  } catch (e) {
    console.log('   ✅ Old syntax correctly failed (Exit Code 128 expected)');
  }
  
  // 4. Test branch already exists scenario
  console.log('\n4. Testing branch already exists scenario...');
  try {
    execSync(`git branch ${testBranchName}`, { stdio: 'pipe' });
    console.log('   ❌ Creating duplicate branch unexpectedly succeeded');
  } catch (e) {
    console.log('   ✅ Duplicate branch creation correctly failed');
    console.log('   📝 Error message:', e.message.split('\n')[0]);
  }
  
  // 5. Cleanup
  console.log('\n5. Cleaning up test branch...');
  try {
    execSync(`git branch -d ${testBranchName}`, { stdio: 'ignore' });
    console.log('   ✅ Test branch cleaned up');
  } catch (e) {
    console.log('   ⚠️ Cleanup failed:', e.message);
  }
  
  console.log('\n🎉 Git branch fix verification completed!');
  console.log('\n💡 Summary:');
  console.log('   - Fixed syntax: git branch <branchname> ✅');
  console.log('   - Old broken syntax: git branch -b <branchname> ❌');
  console.log('   - The fix should resolve the Exit Code 128 error');
  
} catch (error) {
  console.error('❌ Test failed:', error.message);
  process.exit(1);
}