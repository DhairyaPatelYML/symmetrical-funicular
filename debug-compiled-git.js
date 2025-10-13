#!/usr/bin/env node

/**
 * Debug script to test the compiled MCP Intelligent Git Tool operations
 */

console.log('🔍 Debugging Compiled MCP Git Tool Operations...\n');

// Test the command executor from the compiled build
async function testCompiledCommandExecutor() {
    console.log('⚙️  Testing compiled command executor...');
    
    try {
        const { executeCommand } = await import('./dist-prod/utils/command-executor-fixed.js');
        
        // Test simple Git command
        console.log('🔧 Running: git status --porcelain');
        const result = await executeCommand({
            command: 'git',
            args: ['status', '--porcelain'],
            cwd: process.cwd()
        });

        console.log('✅ Command executor test:');
        console.log('Success:', result.success);
        console.log('Output length:', result.output?.length || 0);
        if (result.error) {
            console.log('Error:', result.error);
        }

        return result.success;

    } catch (error) {
        console.error('❌ Command executor test failed:', error.message);
        return false;
    }
}

// Test the compiled Git tool directly
async function testCompiledGitTool() {
    console.log('\n🔧 Testing compiled intelligent Git tool...');
    
    try {
        const { IntelligentGitTool } = await import('./dist-prod/tools/intelligent-git-tool.js');
        const gitTool = new IntelligentGitTool();

        console.log(`✅ Tool loaded: ${gitTool.name}`);
        console.log(`📝 Description: ${gitTool.description}`);
        
        // Test the detect_and_fix_issues operation
        console.log('\n🔍 Testing detect_and_fix_issues operation...');
        
        const result = await gitTool.execute({
            operation: 'detect_and_fix_issues',
            repository: process.cwd(),
            username: 'Test User',  
            email: 'test@example.com'
        });

        console.log('\n📊 Result:');
        console.log('Success:', !result.isError);
        console.log('Has Content:', result.content && result.content.length > 0);
        
        if (result.content) {
            result.content.forEach((item, index) => {
                if (item.type === 'text') {
                    console.log(`\n--- Content ${index + 1} ---`);
                    console.log(item.text.substring(0, 500) + (item.text.length > 500 ? '...' : ''));
                }
            });
        }

        return !result.isError;

    } catch (error) {
        console.error('❌ Compiled Git tool test failed:', error.message);
        console.error('Stack:', error.stack);
        return false;
    }
}

// Test enhanced Git tool  
async function testEnhancedGitTool() {
    console.log('\n🚀 Testing enhanced Git tool...');
    
    try {
        const { EnhancedGitTool } = await import('./dist-prod/tools/enhanced-git-tool.js');
        const gitTool = new EnhancedGitTool();

        console.log(`✅ Tool loaded: ${gitTool.name}`);
        
        // Test smart_push operation
        console.log('\n🔍 Testing smart_push operation...');
        
        const result = await gitTool.execute({
            operation: 'smart_push',
            repository: process.cwd(),
            branch: 'MCP-A',
            remote: 'origin',
            message: 'Test commit from MCP tool'
        });

        console.log('\n📊 Result:');
        console.log('Success:', !result.isError);
        console.log('Has Content:', result.content && result.content.length > 0);
        
        if (result.content) {
            result.content.forEach((item, index) => {
                if (item.type === 'text') {
                    console.log(`\n--- Enhanced Git Content ${index + 1} ---`);
                    console.log(item.text.substring(0, 800) + (item.text.length > 800 ? '...' : ''));
                }
            });
        }

        return !result.isError;

    } catch (error) {
        console.error('❌ Enhanced Git tool test failed:', error.message);
        return false;
    }
}

// Check current Git status to understand the state
async function checkGitStatus() {
    console.log('\n📊 Checking current Git status...');
    
    try {
        const { executeCommand } = await import('./dist-prod/utils/command-executor-fixed.js');
        
        // Check Git status
        const statusResult = await executeCommand({
            command: 'git',
            args: ['status', '--short'],
            cwd: process.cwd()
        });
        
        // Check remotes
        const remoteResult = await executeCommand({
            command: 'git',
            args: ['remote', '-v'],
            cwd: process.cwd()
        });
        
        // Check current branch
        const branchResult = await executeCommand({
            command: 'git',
            args: ['branch', '--show-current'],
            cwd: process.cwd()
        });

        console.log('🌿 Current branch:', branchResult.output?.trim() || 'unknown');
        console.log('🔗 Remotes:');
        console.log(remoteResult.output || 'No remotes configured');
        console.log('📝 Status:');
        console.log(statusResult.output || 'Working tree clean');

    } catch (error) {
        console.error('❌ Git status check failed:', error.message);
    }
}

// Run all tests
async function runAllTests() {
    await checkGitStatus();
    
    const commandExecutorOk = await testCompiledCommandExecutor();
    const intelligentGitOk = await testCompiledGitTool();  
    const enhancedGitOk = await testEnhancedGitTool();
    
    console.log('\n🏁 Test Summary:');
    console.log('Command Executor:', commandExecutorOk ? '✅ OK' : '❌ Failed');
    console.log('Intelligent Git Tool:', intelligentGitOk ? '✅ OK' : '❌ Failed');
    console.log('Enhanced Git Tool:', enhancedGitOk ? '✅ OK' : '❌ Failed');
}

runAllTests().catch(console.error);