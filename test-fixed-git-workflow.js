#!/usr/bin/env node

/**
 * Test the FIXED enhanced Git tool with your exact prompt workflow
 */

console.log('🧪 Testing FIXED Enhanced Git Tool - Your Exact Workflow...\n');

async function testFixedWorkflow() {
    try {
        // Import the fixed tool
        const { EnhancedGitToolFixed } = await import('./dist-prod/tools/enhanced-git-tool-fixed.js');
        const gitTool = new EnhancedGitToolFixed();

        console.log(`✅ Fixed tool loaded: ${gitTool.name}`);
        console.log(`📝 Description: ${gitTool.description}`);
        
        // Test your exact workflow parameters
        const targetDirectory = 'C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir';
        const targetRepo = 'https://github.com/DhairyaPatelYML/nebula-core.git';
        const targetBranch = 'MCP-A';
        const commitMessage = 'First version';

        console.log('\n🎯 Testing your exact workflow:');
        console.log(`📁 Directory: ${targetDirectory}`);
        console.log(`🔗 Repository: ${targetRepo}`);
        console.log(`🌿 Branch: ${targetBranch}`);
        console.log(`💬 Message: ${commitMessage}\n`);

        // Test the complete workflow operation
        console.log('🚀 Executing complete_workflow...\n');
        
        const result = await gitTool.execute({
            operation: 'complete_workflow',
            repository: targetDirectory,
            branch: targetBranch,
            remote: 'origin',
            url: targetRepo,
            message: commitMessage,
            autoFix: true
        });

        console.log('📊 Workflow Result:');
        console.log('Success:', !result.isError);
        console.log('Has Content:', result.content && result.content.length > 0);
        
        if (result.content) {
            result.content.forEach((item, index) => {
                if (item.type === 'text') {
                    console.log(`\n--- Fixed Workflow Report ${index + 1} ---`);
                    console.log(item.text);
                }
            });
        }

        if (result.isError) {
            console.log('\n❌ Fixed workflow failed');
            return false;
        } else {
            console.log('\n✅ Fixed workflow completed successfully!');
            return true;
        }

    } catch (error) {
        console.error('❌ Fixed workflow test failed:', error.message);
        return false;
    }
}

async function testIndividualSteps() {
    console.log('\n🔧 Testing individual steps of the fixed tool...\n');
    
    try {
        const { EnhancedGitToolFixed } = await import('./dist-prod/tools/enhanced-git-tool-fixed.js');
        const gitTool = new EnhancedGitToolFixed();

        const targetDirectory = 'C:\\Users\\dhairya.bhanderi\\Documents\\Test MCP Dir';
        const targetRepo = 'https://github.com/DhairyaPatelYML/nebula-core.git';

        // Test 1: init_and_setup
        console.log('1️⃣ Testing init_and_setup...');
        const initResult = await gitTool.execute({
            operation: 'init_and_setup',
            repository: targetDirectory,
            remote: 'origin',
            url: targetRepo,
            autoFix: true
        });

        console.log('Init and Setup Result:', !initResult.isError ? '✅ Success' : '❌ Failed');
        
        if (initResult.content) {
            console.log('Output:');
            initResult.content.forEach(item => {
                if (item.type === 'text') {
                    console.log(item.text.substring(0, 200) + '...');
                }
            });
        }

        // Test 2: prepare_for_push
        console.log('\n2️⃣ Testing prepare_for_push...');
        const prepareResult = await gitTool.execute({
            operation: 'prepare_for_push',
            repository: targetDirectory,
            branch: 'MCP-A',
            message: 'First version',
            autoFix: true
        });

        console.log('Prepare for Push Result:', !prepareResult.isError ? '✅ Success' : '❌ Failed');

        return !initResult.isError && !prepareResult.isError;

    } catch (error) {
        console.error('❌ Individual steps test failed:', error.message);
        return false;
    }
}

async function runAllTests() {
    console.log('🎬 Starting Fixed Git Tool Tests\n');
    
    const workflowSuccess = await testFixedWorkflow();
    console.log('\n' + '='.repeat(60) + '\n');
    const stepsSuccess = await testIndividualSteps();
    
    console.log('\n🏁 Test Results Summary:');
    console.log('Fixed Complete Workflow:', workflowSuccess ? '✅ Success' : '❌ Failed');
    console.log('Individual Steps:', stepsSuccess ? '✅ Success' : '❌ Failed');
    
    if (workflowSuccess && stepsSuccess) {
        console.log('\n🎉 All tests passed! The fixed Git tool should resolve your workflow issues.');
    } else {
        console.log('\n🔧 Some tests failed. The tool may need further adjustments.');
    }
}

runAllTests().catch(console.error);