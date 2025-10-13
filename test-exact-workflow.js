#!/usr/bin/env node

/**
 * Test the exact workflow the user requested via MCP
 */

console.log('🎯 Testing Your Exact MCP Workflow...\n');

async function executeExactWorkflow() {
    try {
        const { IntelligentGitTool } = await import('./dist-prod/tools/intelligent-git-tool.js');
        const gitTool = new IntelligentGitTool();

        // Read the GitHub token from the .env file
        const fs = await import('fs/promises');
        const envContent = await fs.readFile('C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir\\.env', 'utf8');
        const githubToken = envContent.trim();

        console.log('🔑 GitHub token loaded from .env file');
        console.log('📁 Target directory: C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir');
        console.log('🎯 Target repository: https://github.com/DhairyaPatelYML/MCP-Test-Repo.git');
        console.log('🌿 Target branch: MCP-A\n');

        // Execute the smart push with repo creation operation
        console.log('🚀 Executing smart_push_with_repo_creation...\n');
        
        const result = await gitTool.execute({
            operation: 'smart_push_with_repo_creation',
            repository: 'C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir',
            repoName: 'MCP-Test-Repo',
            githubToken: githubToken,
            username: 'MCP User',
            email: 'mcp@example.com',
            branch: 'MCP-A',
            message: 'First version',
            description: 'Test repository created via MCP tools',
            private: false,
            autoCommit: true
        });

        console.log('📊 Workflow Result:');
        console.log('Success:', !result.isError);
        console.log('Has Content:', result.content && result.content.length > 0);
        
        if (result.content) {
            result.content.forEach((item, index) => {
                if (item.type === 'text') {
                    console.log(`\n--- Workflow Report ${index + 1} ---`);
                    console.log(item.text);
                }
            });
        }

        if (result.isError) {
            console.log('\n❌ Workflow failed - this explains why your original prompt didn\'t work as expected');
        } else {
            console.log('\n✅ Workflow completed - your MCP tools should have worked!');
        }

    } catch (error) {
        console.error('❌ Workflow test failed:', error.message);
        console.log('\n💡 This error might explain why your MCP prompt didn\'t work as expected');
    }
}

async function checkCurrentRepoState() {
    console.log('🔍 Checking current state of target directory...\n');
    
    try {
        const { executeCommand } = await import('./dist-prod/utils/command-executor-fixed.js');
        
        // Check if it's already a Git repository
        const gitCheckResult = await executeCommand({
            command: 'git',
            args: ['status'],
            cwd: 'C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir'
        });

        console.log('📁 Git repository status:', gitCheckResult.success ? 'Is a Git repo' : 'Not a Git repo');
        
        if (gitCheckResult.success) {
            // Check current branch
            const branchResult = await executeCommand({
                command: 'git',
                args: ['branch', '--show-current'],
                cwd: 'C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir'
            });
            
            // Check remotes
            const remoteResult = await executeCommand({
                command: 'git',
                args: ['remote', '-v'],
                cwd: 'C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir'
            });
            
            console.log('🌿 Current branch:', branchResult.output?.trim() || 'unknown');
            console.log('🔗 Configured remotes:');
            console.log(remoteResult.output || 'No remotes');
        }

        // List files in directory
        const fs = await import('fs/promises');
        const files = await fs.readdir('C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir');
        console.log('📋 Files in directory:', files.join(', '));

    } catch (error) {
        console.error('❌ Failed to check repository state:', error.message);
    }
}

async function runFullTest() {
    await checkCurrentRepoState();
    console.log('\n' + '='.repeat(70) + '\n');
    await executeExactWorkflow();
}

runFullTest().catch(console.error);