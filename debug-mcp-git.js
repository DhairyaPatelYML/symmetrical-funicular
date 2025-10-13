#!/usr/bin/env node

/**
 * Debug script to test MCP Intelligent Git Tool operations
 */

import { spawn } from 'child_process';
import fs from 'fs/promises';
import path from 'path';

console.log('🔍 Debugging MCP Git Tool Operations...\n');

// Test the production server's intelligent Git operations
async function testIntelligentGitTool() {
    console.log('🧪 Testing intelligent Git tool via production server...');
    
    try {
        // Start the production server in a separate process
        const serverProcess = spawn('node', ['dist-prod/production-server.js'], {
            stdio: ['pipe', 'pipe', 'pipe'],
            cwd: process.cwd()
        });

        let serverOutput = '';
        let serverError = '';

        serverProcess.stdout.on('data', (data) => {
            serverOutput += data.toString();
        });

        serverProcess.stderr.on('data', (data) => {
            serverError += data.toString();
        });

        // Wait a moment for server to start
        await new Promise(resolve => setTimeout(resolve, 2000));

        console.log('📡 Server started, testing intelligent Git operations...');

        // Test the intelligent Git operation
        const testRequest = {
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: {
                name: 'intelligent_git_operations',
                arguments: {
                    operation: 'detect_and_fix_issues',
                    repository: process.cwd(),
                    username: 'Test User',
                    email: 'test@example.com'
                }
            }
        };

        console.log('📨 Sending test request:', JSON.stringify(testRequest, null, 2));

        // Send the request to server
        serverProcess.stdin.write(JSON.stringify(testRequest) + '\n');

        // Wait for response
        await new Promise(resolve => setTimeout(resolve, 5000));

        // Kill the server process
        serverProcess.kill();

        console.log('\n📤 Server Output:');
        console.log(serverOutput);

        if (serverError) {
            console.log('\n❌ Server Errors:');
            console.log(serverError);
        }

    } catch (error) {
        console.error('❌ Test failed:', error);
    }
}

// Test direct Git tool import
async function testDirectGitTool() {
    console.log('\n🔧 Testing direct Git tool import...');
    
    try {
        // Import the intelligent Git tool directly
        const { IntelligentGitTool } = await import('./src/tools/intelligent-git-tool.js');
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
        console.log('Content:');
        result.content.forEach(item => {
            if (item.type === 'text') {
                console.log(item.text);
            }
        });

    } catch (error) {
        console.error('❌ Direct tool test failed:', error);
    }
}

// Test command executor
async function testCommandExecutor() {
    console.log('\n⚙️  Testing command executor...');
    
    try {
        const { executeCommand } = await import('./src/utils/command-executor-fixed.js');
        
        // Test simple Git command
        const result = await executeCommand({
            command: 'git',
            args: ['status', '--porcelain'],
            cwd: process.cwd()
        });

        console.log('✅ Command executor test:');
        console.log('Success:', result.success);
        console.log('Output:', result.output);
        if (result.error) {
            console.log('Error:', result.error);
        }

    } catch (error) {
        console.error('❌ Command executor test failed:', error);
    }
}

// Run all tests
async function runAllTests() {
    await testCommandExecutor();
    await testDirectGitTool(); 
    await testIntelligentGitTool();
}

runAllTests().catch(console.error);