#!/usr/bin/env node

/**
 * Test Enhanced Git Tool - Verify smart Git operations work
 */

import { enhancedGitTool } from './src/tools/enhanced-git-tool.js';

console.log('🧪 Testing Enhanced Git Tool...\n');

async function testAnalyzeRepo() {
  console.log('1. Testing repository analysis...');
  
  try {
    const result = await enhancedGitTool.execute({
      operation: 'analyze_repo',
      repository: 'C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir'
    });
    
    console.log('✅ Repository analysis completed');
    console.log('📄 Analysis Report:');
    console.log(result.content[0].text);
    console.log('\n' + '='.repeat(50) + '\n');
    
  } catch (error) {
    console.log('❌ Repository analysis failed:', error.message);
  }
}

async function testSetupRemote() {
  console.log('2. Testing remote setup (interactive mode)...');
  
  try {
    const result = await enhancedGitTool.execute({
      operation: 'setup_remote',
      repository: 'C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir',
      remote: 'origin',
      interactive: true
    });
    
    console.log('✅ Remote setup completed');
    console.log('📄 Setup Report:');
    console.log(result.content[0].text);
    console.log('\n' + '='.repeat(50) + '\n');
    
  } catch (error) {
    console.log('❌ Remote setup failed:', error.message);
  }
}

async function testAutoFix() {
  console.log('3. Testing auto-fix functionality...');
  
  try {
    const result = await enhancedGitTool.execute({
      operation: 'auto_fix',
      repository: 'C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir'
    });
    
    console.log('✅ Auto-fix completed');
    console.log('📄 Auto-fix Report:');
    console.log(result.content[0].text);
    console.log('\n' + '='.repeat(50) + '\n');
    
  } catch (error) {
    console.log('❌ Auto-fix failed:', error.message);
  }
}

async function testSmartPush() {
  console.log('4. Testing smart push (will detect missing remote)...');
  
  try {
    const result = await enhancedGitTool.execute({
      operation: 'smart_push',
      repository: 'C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir',
      branch: 'MCP-A',
      remote: 'origin',
      autoFix: true,
      message: 'Test commit via enhanced Git tool'
    });
    
    console.log(result.isError ? '⚠️  Smart push completed with issues' : '✅ Smart push completed');
    console.log('📄 Smart Push Report:');
    console.log(result.content[0].text);
    console.log('\n' + '='.repeat(50) + '\n');
    
  } catch (error) {
    console.log('❌ Smart push failed:', error.message);
  }
}

// Run tests
async function runTests() {
  console.log('🚀 Enhanced Git Tool Test Suite\n');
  console.log('This tests the intelligent Git operations that can:');
  console.log('• Analyze repository status and issues');
  console.log('• Auto-detect and suggest fixes for common problems');
  console.log('• Handle missing remote configurations gracefully');
  console.log('• Provide detailed error analysis and recovery suggestions\n');
  
  await testAnalyzeRepo();
  await testSetupRemote();
  await testAutoFix();
  await testSmartPush();
  
  console.log('🎯 Test Suite Complete!');
  console.log('\n💡 The enhanced Git tool is now available in your MCP server as:');
  console.log('   Tool name: "enhanced_git_operations"');
  console.log('\n📋 Available operations:');
  console.log('   • analyze_repo - Comprehensive repository analysis');
  console.log('   • setup_remote - Interactive remote configuration');
  console.log('   • auto_fix - Automatic issue resolution');
  console.log('   • smart_push - Intelligent push with auto-recovery');
  console.log('   • Plus all standard Git operations with error handling');
}

runTests().catch(console.error);