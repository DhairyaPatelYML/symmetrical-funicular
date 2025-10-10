#!/usr/bin/env node

import { execSync } from 'child_process';

console.log('🧪 Direct Remote Validation Test...\n');

try {
  // Import git tool directly
  const { gitTool } = await import('./dist/tools/git-tool.js');
  
  console.log('✅ Git tool imported successfully');
  
  // Test 1: Remote add without URL (should fail with validation)
  console.log('\n🧪 TEST: Remote add without URL parameter');
  
  const result = await gitTool.execute({
    operation: 'remote',
    repository: 'C:\\Users\\dhairya.bhanderi\\Documents\\TestAutomation',
    remote: 'origin',
    options: { add: true }
    // Missing URL - should trigger validation error
  });
  
  console.log('\nResult:', {
    isError: result.isError,
    message: result.content[0].text.split('\n')[0]
  });
  
  if (result.isError && result.content[0].text.includes('requires url parameter')) {
    console.log('\n✅ VALIDATION WORKING: Remote add properly validates parameters');
    console.log('   Your Java client will get proper error messages');
  } else if (!result.isError && result.content[0].text.includes('Success - Git remote')) {
    console.log('\n❌ VALIDATION NOT WORKING: Still getting false success');
    console.log('   Java client will continue to get silent failures');
    console.log('   Full response:', result.content[0].text);
  } else {
    console.log('\n❓ UNEXPECTED RESULT:', result.content[0].text);
  }
  
} catch (error) {
  console.error('❌ Test failed:', error.message);
  console.error(error.stack);
}

console.log('\n💡 Next Steps:');
console.log('1. If validation is working: Java client needs to send URL parameter');  
console.log('2. If validation not working: MCP server needs to be restarted with latest build');