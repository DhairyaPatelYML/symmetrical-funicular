#!/usr/bin/env node

/**
 * Test the exact MCP-B branch scenario that was failing
 * This simulates the exact conditions from your logs
 */

import { GitTool } from './src/tools/git-tool.js';

console.log('🧪 Testing MCP-B Branch Scenario...\n');

const gitTool = new GitTool();

async function testScenario() {
  try {
    // First, create the MCP-B branch to simulate it already existing
    console.log('1. Setting up test scenario - creating MCP-B branch first...');
    try {
      const setupResult = await gitTool.execute({
        operation: 'branch',
        branch: 'MCP-B',
        options: { create: true }
      });
      
      if (!setupResult.isError) {
        console.log('   ✅ MCP-B branch created successfully for test setup');
      } else {
        console.log('   ⚠️ MCP-B branch might already exist:', setupResult.content[0].text.substring(0, 100));
      }
    } catch (e) {
      console.log('   ⚠️ Setup failed (branch might already exist):', e.message);
    }

    // Now test the scenario that was failing in your logs
    console.log('\n2. Testing the exact failing scenario...');
    const result = await gitTool.execute({
      operation: 'branch',
      branch: 'MCP-B',
      options: { create: true }
    });

    console.log('   📊 Result:');
    console.log(`   - Success: ${!result.isError}`);
    console.log(`   - Is Error: ${result.isError}`);
    console.log(`   - Exit Code: ${result.metadata?.exitCode || 'N/A'}`);
    console.log(`   - Resolved: ${result.metadata?.resolved || false}`);
    
    console.log('\n   📝 Full Response:');
    console.log('  ', result.content[0].text.split('\\n')[0]);
    
    if (!result.isError) {
      console.log('   ✅ SUCCESS: Branch operation handled gracefully!');
      console.log('   🎉 This should prevent the circuit breaker from activating!');
    } else {
      console.log('   ❌ FAILED: This would trigger the circuit breaker');
      console.log('   🔍 Need to investigate why validation didn\'t catch this');
    }

    // Test without explicit create option
    console.log('\n3. Testing branch operation without explicit create option...');
    const result2 = await gitTool.execute({
      operation: 'branch',
      branch: 'MCP-B-Test2'
    });

    console.log(`   - Success: ${!result2.isError}`);
    console.log(`   - Is Error: ${result2.isError}`);
    console.log('  ', result2.content[0].text.split('\\n')[0]);

    // Cleanup
    console.log('\n4. Cleaning up test branches...');
    try {
      await gitTool.execute({
        operation: 'branch',
        branch: 'MCP-B',
        options: { delete: true }
      });
      console.log('   ✅ MCP-B cleaned up');
    } catch (e) {
      console.log('   ⚠️ MCP-B cleanup failed:', e.message);
    }

    try {
      await gitTool.execute({
        operation: 'branch',
        branch: 'MCP-B-Test2',
        options: { delete: true }
      });
      console.log('   ✅ MCP-B-Test2 cleaned up');
    } catch (e) {
      console.log('   ⚠️ MCP-B-Test2 cleanup failed:', e.message);
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

testScenario().then(() => {
  console.log('\n🎯 Test completed!');
}).catch(error => {
  console.error('❌ Test error:', error);
});