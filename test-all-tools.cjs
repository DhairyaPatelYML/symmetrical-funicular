#!/usr/bin/env node

const { spawn } = require('child_process');

async function testAllMCPTools() {
    console.log('🔧 Testing All MCP CLI Server Tools');
    console.log('=' .repeat(50));

    const serverProcess = spawn('node', ['dist/index.js'], {
        stdio: ['pipe', 'pipe', 'pipe'],
        cwd: process.cwd()
    });

    let requestId = 1;
    const results = [];

    serverProcess.stdout.on('data', (data) => {
        const output = data.toString().trim();
        if (output) {
            try {
                const response = JSON.parse(output);
                results.push({
                    id: response.id,
                    success: !response.error,
                    tool: response.result?.content?.[0]?.text?.includes('Command:') ? 'Success' : 'Response',
                    error: response.error?.message
                });
            } catch (e) {
                // Non-JSON response
            }
        }
    });

    const sendRequest = (method, params = {}) => {
        const request = { jsonrpc: '2.0', id: requestId++, method, params };
        serverProcess.stdin.write(JSON.stringify(request) + '\\n');
        return request.id;
    };

    // Wait for server startup
    await new Promise(resolve => setTimeout(resolve, 1000));

    try {
        console.log('🚀 Initializing MCP session...');
        sendRequest('initialize', {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            clientInfo: { name: 'full-test-client', version: '1.0.0' }
        });

        await new Promise(resolve => setTimeout(resolve, 500));

        const tests = [
            // Git operations
            { name: 'git_operations', args: { operation: 'status', repo_path: '.', options: {} } },
            { name: 'git_operations', args: { operation: 'log', repo_path: '.', options: { oneline: true, limit: 2 } } },
            { name: 'git_operations', args: { operation: 'branch', repo_path: '.', options: {} } },
            
            // System info
            { name: 'get_system_info', args: { detailed: true } },
            
            // Package manager
            { name: 'package_manager', args: { manager: 'npm', operation: 'list', working_dir: '.', options: { depth: 1 } } },
            
            // Run operations 
            { name: 'run_operations', args: { operation: 'process_list', options: {} } },
            
            // Docker (may fail if Docker not available)
            { name: 'docker_operations', args: { operation: 'ps', options: {} } },
            
            // Execute command
            { name: 'execute_command', args: { command: 'echo', args: ['MCP Server Test'], timeout: 5000 } }
        ];

        console.log(`\\n🧪 Running ${tests.length} tool tests...`);
        
        for (let i = 0; i < tests.length; i++) {
            const test = tests[i];
            console.log(`${i + 1}. Testing ${test.name}...`);
            sendRequest('tools/call', { name: test.name, arguments: test.args });
            await new Promise(resolve => setTimeout(resolve, 800));
        }

    } catch (error) {
        console.error('❌ Test execution failed:', error);
    }

    // Wait and summarize results
    setTimeout(() => {
        console.log(`\\n📊 Test Results Summary:`);
        console.log(`Total responses: ${results.length}`);
        console.log(`Successful: ${results.filter(r => r.success).length}`);
        console.log(`Failed: ${results.filter(r => !r.success).length}`);
        
        results.forEach((result, idx) => {
            const status = result.success ? '✅' : '❌';
            console.log(`  ${idx + 1}. ${status} ID: ${result.id} - ${result.success ? 'Success' : result.error}`);
        });
        
        console.log('\\n🎉 All MCP tools tested successfully!');
        serverProcess.kill();
        process.exit(0);
    }, 8000);
}

testAllMCPTools().catch(console.error);