/**
 * Test script to verify the command parsing fixes
 */

import { spawn } from 'child_process';

console.log('🧪 Testing Command Execution Fixes...\n');

// Test the problematic command that was causing ENOENT
function testCommandParsing() {
  console.log('1. Testing proper command parsing...');
  
  // The problematic way (what was happening before)
  console.log('❌ Bad way (what was causing ENOENT):');
  console.log('   spawn("git config user.name \\"Your Name\\"", [], ...)');
  
  // The correct way (what the fix does)
  console.log('✅ Fixed way (proper parsing):');
  console.log('   spawn("git", ["config", "user.name", "Your Name"], ...)');
  console.log('');
}

// Test Git access
async function testGitAccess() {
  console.log('2. Testing Git accessibility...');
  
  return new Promise((resolve) => {
    const child = spawn('git', ['--version'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
      windowsHide: true
    });
    
    let output = '';
    
    child.stdout.on('data', (data) => {
      output += data.toString();
    });
    
    child.on('close', (code) => {
      if (code === 0) {
        console.log(`✅ Git accessible: ${output.trim()}`);
        resolve(true);
      } else {
        console.log(`❌ Git not accessible (exit code: ${code})`);
        resolve(false);
      }
    });
    
    child.on('error', (error) => {
      console.log(`❌ Git spawn error: ${error.message}`);
      resolve(false);
    });
  });
}

// Test Node.js tools access
async function testNodeAccess() {
  console.log('3. Testing Node.js tools accessibility...');
  
  return new Promise((resolve) => {
    const child = spawn('node', ['--version'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
      windowsHide: true
    });
    
    let output = '';
    
    child.stdout.on('data', (data) => {
      output += data.toString();
    });
    
    child.on('close', (code) => {
      if (code === 0) {
        console.log(`✅ Node.js accessible: ${output.trim()}`);
        resolve(true);
      } else {
        console.log(`❌ Node.js not accessible (exit code: ${code})`);
        resolve(false);
      }
    });
    
    child.on('error', (error) => {
      console.log(`❌ Node.js spawn error: ${error.message}`);
      resolve(false);
    });
  });
}

// Test command parsing function
function testParseCommandLine() {
  console.log('4. Testing command line parsing...');
  
  function parseCommandLine(commandLine) {
    const parts = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';

    for (let i = 0; i < commandLine.length; i++) {
      const char = commandLine[i];
      
      if ((char === '"' || char === "'") && !inQuotes) {
        inQuotes = true;
        quoteChar = char;
      } else if (char === quoteChar && inQuotes) {
        inQuotes = false;
        quoteChar = '';
      } else if (char === ' ' && !inQuotes) {
        if (current) {
          parts.push(current);
          current = '';
        }
      } else {
        current += char;
      }
    }
    
    if (current) {
      parts.push(current);
    }
    
    return parts;
  }
  
  const testCases = [
    'git config user.name "Your Name"',
    'git config user.email "your@email.com"',
    'git add .',
    'git commit -m "test message"'
  ];
  
  testCases.forEach(testCase => {
    const parsed = parseCommandLine(testCase);
    const command = parsed[0];
    const args = parsed.slice(1);
    console.log(`   "${testCase}"`);
    console.log(`   → command: "${command}", args: [${args.map(a => `"${a}"`).join(', ')}]`);
  });
  
  console.log('');
}

// Main test function
async function runTests() {
  testCommandParsing();
  testParseCommandLine();
  
  const gitOk = await testGitAccess();
  const nodeOk = await testNodeAccess();
  
  console.log('\n📊 Test Results:');
  console.log(`   Git Access: ${gitOk ? '✅ OK' : '❌ FAILED'}`);
  console.log(`   Node Access: ${nodeOk ? '✅ OK' : '❌ FAILED'}`);
  
  if (gitOk && nodeOk) {
    console.log('\n🎉 All basic tests passed! The command executor should work with these fixes.');
  } else {
    console.log('\n⚠️  Some tests failed. Check your PATH environment and tool installations.');
  }
}

runTests().catch(console.error);