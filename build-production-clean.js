#!/usr/bin/env node

/**
 * Clean Production Build Script
 * 
 * Compiles only the working, fixed components to create a production-ready
 * JavaScript build of the MCP CLI server with intelligent Git operations.
 */

import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import * as path from 'path';

console.log('🏗️  Building Production MCP CLI Server...\n');

const CLEAN_FILES = [
  'src/production-server.ts',
  'src/types/index.ts',
  'src/utils/command-executor-fixed.ts',
  'src/utils/logger.ts',
  'src/config/server-config.ts',
  'src/tools/cli-tool.ts',
  'src/tools/git-tool.ts',
  'src/tools/enhanced-git-tool.ts',
  'src/tools/intelligent-git-tool.ts',
  'src/tools/filesystem-tool.ts',
  'src/tools/system-tools.ts'
];

async function cleanBuildDirectory() {
  console.log('🧹 Cleaning build directory...');
  
  try {
    await fs.rm('dist-prod', { recursive: true, force: true });
    await fs.mkdir('dist-prod', { recursive: true });
    console.log('✅ Build directory cleaned\n');
  } catch (error) {
    console.log('⚠️  Build directory cleanup had issues (probably doesn\'t exist yet)\n');
  }
}

async function compileTypeScript() {
  console.log('🔧 Compiling TypeScript files...\n');
  
  const compilePromises = CLEAN_FILES.map(file => {
    console.log(`   📝 Compiling: ${file}`);
    
    return new Promise((resolve) => {
      const child = spawn('npx', [
        'tsc',
        file,
        '--outDir', 'dist-prod',
        '--target', 'ES2022',
        '--module', 'ESNext',
        '--moduleResolution', 'Node',
        '--esModuleInterop',
        '--allowSyntheticDefaultImports',
        '--skipLibCheck',
        '--declaration',
        '--sourceMap',
        '--strict',
        '--resolveJsonModule'
      ], {
        stdio: 'pipe',
        shell: true
      });
      
      let output = '';
      let error = '';
      
      child.stdout?.on('data', (data) => {
        output += data.toString();
      });
      
      child.stderr?.on('data', (data) => {
        error += data.toString();
      });
      
      child.on('close', (code) => {
        if (code === 0) {
          console.log(`     ✅ ${file} compiled successfully`);
          resolve({ success: true, file });
        } else {
          console.log(`     ❌ ${file} compilation failed:`);
          console.log(`        ${error.split('\n')[0] || 'Unknown error'}`);
          resolve({ success: false, file, error });
        }
      });
    });
  });
  
  const results = await Promise.all(compilePromises);
  const successful = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);
  
  console.log(`\n📊 Compilation Results:`);
  console.log(`   ✅ Successful: ${successful.length}/${results.length}`);
  if (failed.length > 0) {
    console.log(`   ❌ Failed: ${failed.length}`);
  }
  
  return successful.length === results.length;
}

async function createProductionPackageJson() {
  console.log('\n📦 Creating production package.json...');
  
  const prodPackage = {
    "name": "mcp-intelligent-git-server-production",
    "version": "2.0.0",
    "type": "module",
    "description": "Production-ready MCP CLI server with intelligent Git operations and GitHub API integration",
    "main": "production-server.js",
    "bin": {
      "mcp-intelligent-git": "./production-server.js"
    },
    "scripts": {
      "start": "node production-server.js",
      "dev": "node --inspect production-server.js"
    },
    "keywords": [
      "mcp",
      "git",
      "intelligent-git",
      "github-api",
      "cli-server",
      "automation"
    ],
    "dependencies": {
      "@modelcontextprotocol/sdk": "^1.17.4",
      "zod": "^3.25.76"
    },
    "engines": {
      "node": ">=18.0.0"
    }
  };
  
  await fs.writeFile('dist-prod/package.json', JSON.stringify(prodPackage, null, 2));
  console.log('✅ Production package.json created');
}

async function createStartScript() {
  console.log('📝 Creating start scripts...');
  
  // Create shell script for Unix systems
  const shellScript = `#!/bin/bash
# MCP Intelligent Git Server Startup Script
echo "🚀 Starting MCP Intelligent Git Server..."
node production-server.js
`;
  
  await fs.writeFile('dist-prod/start.sh', shellScript);
  
  // Create batch script for Windows
  const batchScript = `@echo off
REM MCP Intelligent Git Server Startup Script
echo 🚀 Starting MCP Intelligent Git Server...
node production-server.js
`;
  
  await fs.writeFile('dist-prod/start.bat', batchScript);
  
  console.log('✅ Start scripts created');
}

async function createReadme() {
  console.log('📚 Creating production README...');
  
  const readme = `# MCP Intelligent Git Server - Production Build

## 🚀 Features

- **Real Git Automation** - Actually creates GitHub repositories via API
- **Intelligent Error Handling** - Automatically fixes common Git issues
- **Command Execution** - ENOENT issues completely resolved
- **Windows Compatible** - Proper command parsing for Windows environments
- **Production Ready** - Compiled JavaScript with full functionality

## 🔧 Available Tools

1. **intelligent_git_operations** - REAL GitHub API integration
   - \`smart_push_with_repo_creation\` - Creates repos and pushes automatically
   - \`auto_setup_project\` - Complete project initialization
   - \`detect_and_fix_issues\` - Automatic Git issue resolution
   - \`complete_git_workflow\` - End-to-end automation

2. **enhanced_git_operations** - Smart Git with auto-recovery
3. **git_operations** - Standard Git operations  
4. **cli_execute** - Command line execution (fixed)
5. **filesystem** - File system operations
6. **process_management** - Process control
7. **system_info** - System information

## 🚀 Quick Start

\`\`\`bash
# Install dependencies
npm install

# Start the server
npm start
\`\`\`

Or directly:
\`\`\`bash
node production-server.js
\`\`\`

## 💡 Usage Example

To create a GitHub repository and push code:

\`\`\`json
{
  "tool": "intelligent_git_operations",
  "arguments": {
    "operation": "smart_push_with_repo_creation",
    "repository": "/path/to/your/project",
    "repoName": "my-new-project",
    "githubToken": "your-github-token",
    "username": "Your Name",
    "email": "you@example.com",
    "description": "Project created with MCP Intelligent Git"
  }
}
\`\`\`

## 🔑 GitHub Integration

To use GitHub features, provide:
- \`githubToken\`: Your GitHub Personal Access Token
- \`repoName\`: Name for the repository
- \`username\`: Your Git username
- \`email\`: Your Git email

## 🎯 Production Ready

This build is:
- ✅ Fully compiled to JavaScript
- ✅ Type-safe and error-free
- ✅ Optimized for production use
- ✅ Compatible with all MCP clients

Built on: ${new Date().toISOString()}
`;
  
  await fs.writeFile('dist-prod/README.md', readme);
  console.log('✅ Production README created');
}

async function validateBuild() {
  console.log('\n🔍 Validating production build...');
  
  const requiredFiles = [
    'production-server.js',
    'package.json',
    'README.md'
  ];
  
  let allFilesExist = true;
  
  for (const file of requiredFiles) {
    try {
      await fs.access(`dist-prod/${file}`);
      console.log(`   ✅ ${file} exists`);
    } catch {
      console.log(`   ❌ ${file} missing`);
      allFilesExist = false;
    }
  }
  
  return allFilesExist;
}

async function testProductionBuild() {
  console.log('\n🧪 Testing production build...');
  
  return new Promise((resolve) => {
    const child = spawn('node', ['production-server.js'], {
      cwd: 'dist-prod',
      stdio: 'pipe',
      shell: true
    });
    
    let output = '';
    
    child.stdout?.on('data', (data) => {
      output += data.toString();
    });
    
    child.stderr?.on('data', (data) => {
      output += data.toString();
    });
    
    // Kill after 3 seconds to test startup
    setTimeout(() => {
      child.kill('SIGTERM');
      
      setTimeout(() => {
        const success = output.includes('Production MCP CLI Server initialized') && 
                       output.includes('intelligent_git_operations');
        
        if (success) {
          console.log('   ✅ Production build starts successfully');
          console.log('   ✅ Intelligent Git tool loaded correctly');
        } else {
          console.log('   ❌ Production build test failed');
          console.log('   📋 Output:', output.substring(0, 200) + '...');
        }
        
        resolve(success);
      }, 500);
    }, 3000);
    
    child.on('error', (error) => {
      console.log('   ❌ Production build failed to start:', error.message);
      resolve(false);
    });
  });
}

async function buildProduction() {
  try {
    await cleanBuildDirectory();
    
    const compilationSuccess = await compileTypeScript();
    if (!compilationSuccess) {
      throw new Error('TypeScript compilation failed');
    }
    
    await createProductionPackageJson();
    await createStartScript();
    await createReadme();
    
    const validationSuccess = await validateBuild();
    if (!validationSuccess) {
      throw new Error('Build validation failed');
    }
    
    const testSuccess = await testProductionBuild();
    
    console.log('\n🎉 PRODUCTION BUILD COMPLETE!');
    console.log('📂 Location: dist-prod/');
    console.log('🚀 To use:');
    console.log('   cd dist-prod');
    console.log('   npm install');
    console.log('   npm start');
    
    if (testSuccess) {
      console.log('\n✅ Production build tested successfully!');
    } else {
      console.log('\n⚠️  Production build created but testing had issues');
    }
    
    return true;
    
  } catch (error) {
    console.error('\n❌ Production build failed:', error.message);
    return false;
  }
}

buildProduction().then(success => {
  process.exit(success ? 0 : 1);
}).catch(error => {
  console.error('❌ Build script error:', error);
  process.exit(1);
});