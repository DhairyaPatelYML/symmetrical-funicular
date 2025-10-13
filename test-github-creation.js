#!/usr/bin/env node

/**
 * Test the smart_push_with_repo_creation operation to see if it actually creates GitHub repos
 */

console.log('🧪 Testing GitHub Repository Creation via MCP Tools...\n');

async function testGithubRepoCreation() {
    try {
        const { IntelligentGitTool } = await import('./dist-prod/tools/intelligent-git-tool.js');
        const gitTool = new IntelligentGitTool();

        console.log('🔧 Testing smart_push_with_repo_creation operation...');
        
        // Create a test directory
        import('fs').then(async (fs) => {
            const testDir = 'test-repo-creation';
            
            try {
                await fs.promises.mkdir(testDir, { recursive: true });
                console.log(`📁 Created test directory: ${testDir}`);
                
                // Create a simple test file
                await fs.promises.writeFile(`${testDir}/README.md`, `# Test Repository\n\nCreated by MCP Intelligent Git Tool at ${new Date().toISOString()}\n`);
                console.log(`📝 Created test file: ${testDir}/README.md`);
                
                // Test the smart_push_with_repo_creation without actually using GitHub token
                // This will show us what operations would be performed
                const result = await gitTool.execute({
                    operation: 'smart_push_with_repo_creation',
                    repository: `./${testDir}`,
                    repoName: 'test-mcp-repo-creation',
                    // githubToken: 'dummy-token', // Omit to see what happens without token
                    username: 'MCP Test User',
                    email: 'mcp-test@example.com',
                    branch: 'main',
                    message: 'Initial commit from MCP tool test',
                    description: 'Test repository created by MCP Intelligent Git Tool',
                    private: false,
                    autoCommit: true
                });

                console.log('\n📊 Test Result:');
                console.log('Success:', !result.isError);
                console.log('Has Content:', result.content && result.content.length > 0);
                
                if (result.content) {
                    result.content.forEach((item, index) => {
                        if (item.type === 'text') {
                            console.log(`\n--- Operation Report ${index + 1} ---`);
                            console.log(item.text);
                        }
                    });
                }

                // Clean up test directory
                await fs.promises.rm(testDir, { recursive: true, force: true });
                console.log(`\n🧹 Cleaned up test directory`);

            } catch (error) {
                console.error('❌ Test failed:', error.message);
            }
        });

    } catch (error) {
        console.error('❌ Failed to import Git tool:', error.message);
    }
}

async function checkCurrentMCPOperation() {
    console.log('🔍 Checking what operations are available in the intelligent Git tool...\n');
    
    try {
        const { IntelligentGitTool } = await import('./dist-prod/tools/intelligent-git-tool.js');
        const gitTool = new IntelligentGitTool();

        console.log('📋 Tool Name:', gitTool.name);
        console.log('📝 Description:', gitTool.description);
        
        // Check the input schema to see available operations
        const operations = gitTool.inputSchema.properties.operation.enum;
        console.log('\n🛠️  Available Operations:');
        operations.forEach((op, index) => {
            console.log(`  ${index + 1}. ${op}`);
        });

        // Test the setupGithubRepository method exists by checking if detect_and_fix_issues works
        console.log('\n🔍 Testing detect_and_fix_issues to verify tool functionality...');
        
        const testResult = await gitTool.execute({
            operation: 'detect_and_fix_issues',
            repository: process.cwd(),
            username: 'Test User',
            email: 'test@example.com'
        });

        console.log('✅ Tool is functional:', !testResult.isError);

    } catch (error) {
        console.error('❌ Failed to check operations:', error.message);
    }
}

async function runTests() {
    await checkCurrentMCPOperation();
    console.log('\n' + '='.repeat(60) + '\n');
    await testGithubRepoCreation();
}

runTests().catch(console.error);