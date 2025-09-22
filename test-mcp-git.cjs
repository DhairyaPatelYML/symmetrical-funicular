#!/usr/bin/env node

const { spawn } = require('child_process');
const { EOL } = require('os');

async function testMCPServer() {
    console.log('🚀 Testing MCP CLI Server with Git Operations');
    console.log('=' .repeat(50));

    // Start the MCP server process
    const serverProcess = spawn('node', ['dist/index.js'], {
        stdio: ['pipe', 'pipe', 'pipe'],
        cwd: process.cwd()
    });

    let requestId = 1;
    const responses = [];

    // Handle server responses
    serverProcess.stdout.on('data', (data) => {
        const output = data.toString().trim();
        if (output) {
            console.log('📨 Server Response:');
            console.log(output);
            console.log('-'.repeat(30));
            
            try {
                const response = JSON.parse(output);
                responses.push(response);
            } catch (e) {
                console.log('(Non-JSON response)');
            }
        }
    });

    serverProcess.stderr.on('data', (data) => {
        console.log('❌ Server Error:', data.toString());
    });

    // Helper to send MCP requests
    const sendRequest = (method, params = {}) => {
        const request = {
            jsonrpc: '2.0',
            id: requestId++,
            method: method,
            params: params
        };
        console.log(`\n🔄 Request ${request.id}: ${method}`);
        console.log(JSON.stringify(request, null, 2));
        serverProcess.stdin.write(JSON.stringify(request) + '\n');
        return request.id;
    };

    // Wait for server to start
    await new Promise(resolve => setTimeout(resolve, 1000));

    try {
        // Test sequence
        console.log('\n🎯 Starting MCP Test Sequence...');
        
        // 1. Initialize MCP session
        sendRequest('initialize', {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            clientInfo: { name: 'git-test-client', version: '1.0.0' }
        });

        await new Promise(resolve => setTimeout(resolve, 500));

        // 2. List available tools
        sendRequest('tools/list');
        
        await new Promise(resolve => setTimeout(resolve, 500));

        // 3. Test git status
        sendRequest('tools/call', {
            name: 'git_operations',
            arguments: {
                operation: 'status',
                repo_path: '.',
                options: { short: true }
            }
        });

        await new Promise(resolve => setTimeout(resolve, 500));

        // 4. Test git log
        sendRequest('tools/call', {
            name: 'git_operations',
            arguments: {
                operation: 'log',
                repo_path: '.',
                options: { oneline: true, limit: 3 }
            }
        });

        await new Promise(resolve => setTimeout(resolve, 500));

        // 5. Test git branch
        sendRequest('tools/call', {
            name: 'git_operations',
            arguments: {
                operation: 'branch',
                repo_path: '.',
                options: { all: false }
            }
        });

        await new Promise(resolve => setTimeout(resolve, 500));

        // 6. Test system info
        sendRequest('tools/call', {
            name: 'get_system_info',
            arguments: { detailed: false }
        });

        await new Promise(resolve => setTimeout(resolve, 500));

        // 7. Test package manager
        sendRequest('tools/call', {
            name: 'package_manager',
            arguments: {
                manager: 'npm',
                operation: 'list',
                working_dir: '.',
                options: { depth: 0 }
            }
        });

    } catch (error) {
        console.error('❌ Test failed:', error);
    }

    // Wait for all responses and cleanup
    setTimeout(() => {
        console.log(`\n✅ Test completed. Received ${responses.length} responses.`);
        console.log('📊 Response Summary:');
        responses.forEach((resp, idx) => {
            console.log(`  ${idx + 1}. ID: ${resp.id}, Method: ${resp.method || 'N/A'}, Success: ${!resp.error}`);
        });
        
        serverProcess.kill();
        process.exit(0);
    }, 5000);
}

// Handle process cleanup
process.on('SIGINT', () => {
    console.log('\n🛑 Test interrupted');
    process.exit(0);
});

testMCPServer().catch(console.error);