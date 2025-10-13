#!/usr/bin/env node

/**
 * Quick test to run the MCP server with fixes using tsx
 */

import { spawn } from 'child_process';

console.log('🚀 Testing MCP Server with ENOENT fixes...\n');

// Test the server startup
async function testServerWithTsx() {
  console.log('Starting MCP server with tsx (no compilation needed)...');
  
  return new Promise((resolve) => {
    // Start the server using tsx 
    const serverProcess = spawn('npx', ['tsx', 'src/modular-mcp-server.ts'], {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: true
    });
    
    let output = '';
    let error = '';
    
    serverProcess.stdout?.on('data', (data) => {
      const text = data.toString();
      output += text;
      console.log('SERVER:', text.trim());
    });
    
    serverProcess.stderr?.on('data', (data) => {
      const text = data.toString();
      error += text;
      console.log('ERROR:', text.trim());
    });
    
    // Give it 5 seconds to start
    setTimeout(() => {
      console.log('\n⏰ Terminating server test after 5 seconds...');
      serverProcess.kill('SIGTERM');
      
      setTimeout(() => {
        if (serverProcess.killed === false) {
          serverProcess.kill('SIGKILL');
        }
        
        console.log('\n📊 Server Test Results:');
        
        if (error.includes('ENOENT') || error.includes('spawn')) {
          console.log('❌ Still experiencing ENOENT errors');
          console.log('   The fixes may need manual application or different approach');
        } else if (error.includes('Error') && !error.includes('normal')) {
          console.log('⚠️  Server had some errors but not ENOENT related');
          console.log('   This suggests the ENOENT fix is working');  
        } else {
          console.log('✅ Server started successfully!');
          console.log('   No ENOENT errors detected - fixes appear to be working');
        }
        
        resolve(true);
      }, 1000);
    }, 5000);
    
    serverProcess.on('error', (err) => {
      console.log('❌ Failed to start server:', err.message);
      resolve(false);
    });
  });
}

// Alternative: Check if the fixes are in place
async function checkFixesApplied() {
  console.log('\n🔍 Checking if fixes are applied...');
  
  try {
    // Check if the fixed command executor exists
    const fs = await import('fs');
    const fixedExecutorExists = fs.existsSync('src/utils/command-executor-fixed.ts');
    
    if (fixedExecutorExists) {
      console.log('✅ Fixed command executor file exists');
    } else {
      console.log('❌ Fixed command executor file missing');
      return false;
    }
    
    // Check if imports have been updated (simple check)
    const cliToolContent = fs.readFileSync('src/tools/cli-tool.ts', 'utf8');
    const gitToolContent = fs.readFileSync('src/tools/git-tool.ts', 'utf8');
    
    const cliFixApplied = cliToolContent.includes('command-executor-fixed');
    const gitFixApplied = gitToolContent.includes('command-executor-fixed');
    
    console.log(`CLI Tool Import Fix: ${cliFixApplied ? '✅' : '❌'}`);
    console.log(`Git Tool Import Fix: ${gitFixApplied ? '✅' : '❌'}`);
    
    if (cliFixApplied && gitFixApplied) {
      console.log('🎉 All fixes appear to be applied correctly!');
      return true;
    } else {
      console.log('⚠️  Some fixes may not be applied correctly');
      return false;
    }
    
  } catch (error) {
    console.log('❌ Error checking fixes:', error.message);
    return false;
  }
}

// Run the tests
async function main() {
  const fixesApplied = await checkFixesApplied();
  
  if (fixesApplied) {
    console.log('\n🧪 Testing server startup...');
    await testServerWithTsx();
  } else {
    console.log('\n⚠️  Fixes not properly applied. Please manually apply the fixes:');
    console.log('1. Make sure src/utils/command-executor-fixed.ts exists');
    console.log('2. Update imports in src/tools/cli-tool.ts and src/tools/git-tool.ts');
    console.log('3. Use tsx to run the server: npx tsx src/modular-mcp-server.ts');
  }
  
  console.log('\n📋 To run your server with the fixes:');
  console.log('npm run start:dev  # Uses tsx, no compilation needed');
  console.log('or');
  console.log('npx tsx src/modular-mcp-server.ts');
}

main().catch(console.error);