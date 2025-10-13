#!/usr/bin/env node

/**
 * Test Script for Ultimate Enhanced Git Tool
 * 
 * This script tests all three missing components that were identified:
 * 1. ✅ Proper branch management (create and switch to MCP-A branch)
 * 2. ✅ External environment file processing (.env file support)
 * 3. ✅ GitHub authentication setup using Personal Access Tokens
 */

import { UltimateEnhancedGitTool } from './dist-ultimate/tools/enhanced-git-tool-ultimate.js';
import * as fs from 'fs/promises';
import * as path from 'path';

const ultimateGitTool = new UltimateEnhancedGitTool();

console.log('🧪 Testing Ultimate Enhanced Git Tool\n');

// Test repository path - using current project directory
const testRepoPath = 'C:\\QT Work\\CLI server\\MCP CLI server';

async function createTestDirectory() {
  try {
    // Using existing project directory, just verify it exists
    const stats = await fs.stat(testRepoPath);
    if (stats.isDirectory()) {
      console.log(`✅ Using test directory: ${testRepoPath}\n`);
      return true;
    }
    return false;
  } catch (error) {
    console.log(`❌ Test directory not accessible: ${error.message}\n`);
    return false;
  }
}

async function testBranchManagement() {
  console.log('🌿 **TEST 1: Branch Management**\n');
  
  try {
    const result = await ultimateGitTool.execute({
      operation: 'create_branch',
      repository: testRepoPath,
      branch: 'MCP-A',
      autoFix: true
    });
    
    console.log('📊 Branch Management Result:');
    console.log(result.content[0].text);
    console.log(`Status: ${result.isError ? '❌ Failed' : '✅ Success'}\n`);
    
    return !result.isError;
  } catch (error) {
    console.log(`❌ Branch management test failed: ${error.message}\n`);
    return false;
  }
}

async function testExternalEnvProcessing() {
  console.log('🔐 **TEST 2: External .env File Processing**\n');
  
  try {
    const result = await ultimateGitTool.execute({
      operation: 'setup_github_auth',
      repository: testRepoPath,
      envFilePath: 'C:\\Users\\dhairya.bhanderi\\Documents\\.env',
      useExternalAuth: true
    });
    
    console.log('📊 GitHub Auth Setup Result:');
    console.log(result.content[0].text);
    console.log(`Status: ${result.isError ? '❌ Failed' : '✅ Success'}\n`);
    
    return !result.isError;
  } catch (error) {
    console.log(`❌ External .env processing test failed: ${error.message}\n`);
    return false;
  }
}

async function testCompleteWorkflowWithBranch() {
  console.log('🎯 **TEST 3: Complete Workflow with Branch Management**\n');
  
  try {
    const result = await ultimateGitTool.execute({
      operation: 'complete_workflow_with_branch',
      repository: testRepoPath,
      branch: 'MCP-A',
      remote: 'origin',
      url: 'https://github.com/test/ultimate-git-test.git',
      message: 'Initial commit via Ultimate MCP-A workflow',
      envFilePath: 'C:\\Users\\dhairya.bhanderi\\Documents\\.env',
      useExternalAuth: true,
      autoFix: true
    });
    
    console.log('📊 Complete Workflow Result:');
    console.log(result.content[0].text);
    console.log(`Status: ${result.isError ? '❌ Failed' : '✅ Success'}\n`);
    
    return !result.isError;
  } catch (error) {
    console.log(`❌ Complete workflow test failed: ${error.message}\n`);
    return false;
  }
}

async function testRepositoryAnalysis() {
  console.log('🔍 **TEST 4: Repository Analysis**\n');
  
  try {
    const result = await ultimateGitTool.execute({
      operation: 'analyze_repo',
      repository: testRepoPath
    });
    
    console.log('📊 Repository Analysis Result:');
    console.log(result.content[0].text);
    console.log(`Status: ${result.isError ? '❌ Failed' : '✅ Success'}\n`);
    
    return !result.isError;
  } catch (error) {
    console.log(`❌ Repository analysis test failed: ${error.message}\n`);
    return false;
  }
}

async function cleanupTestDirectory() {
  // No cleanup needed since we're using the existing project directory
  console.log(`🧹 Test completed (no cleanup needed)\n`);
}

async function runAllTests() {
  console.log('🚀 **ULTIMATE ENHANCED GIT TOOL TEST SUITE**\n');
  console.log('Testing the three missing components:\n');
  console.log('❌ 1. Proper Branch Management');
  console.log('❌ 2. External Environment File Processing'); 
  console.log('❌ 3. GitHub Authentication Setup');
  console.log('\n' + '='.repeat(50) + '\n');
  
  let passedTests = 0;
  const totalTests = 4;
  
  // Setup
  const setupSuccess = await createTestDirectory();
  if (!setupSuccess) {
    console.log('❌ Setup failed. Aborting tests.');
    return;
  }
  
  // Test 1: Branch Management
  if (await testBranchManagement()) passedTests++;
  
  // Test 2: External .env Processing
  if (await testExternalEnvProcessing()) passedTests++;
  
  // Test 3: Complete Workflow
  if (await testCompleteWorkflowWithBranch()) passedTests++;
  
  // Test 4: Repository Analysis
  if (await testRepositoryAnalysis()) passedTests++;
  
  // Results
  console.log('='.repeat(50));
  console.log('📊 **TEST RESULTS SUMMARY**\n');
  console.log(`✅ Passed: ${passedTests}/${totalTests} tests`);
  console.log(`❌ Failed: ${totalTests - passedTests}/${totalTests} tests\n`);
  
  if (passedTests === totalTests) {
    console.log('🎉 **ALL TESTS PASSED!**');
    console.log('The Ultimate Enhanced Git Tool successfully addresses all three missing components:\n');
    console.log('✅ 1. Proper Branch Management (create and switch to MCP-A branch)');
    console.log('✅ 2. External Environment File Processing (.env file support)');  
    console.log('✅ 3. GitHub Authentication Setup (using PAT from .env file)');
  } else {
    console.log('⚠️ **SOME TESTS FAILED**');
    console.log('Please review the test output above for details.');
  }
  
  // Cleanup
  await cleanupTestDirectory();
}

// Run tests
runAllTests().catch(error => {
  console.error('💥 Test suite failed:', error);
  process.exit(1);
});