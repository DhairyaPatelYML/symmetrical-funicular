import { spawn } from 'child_process';

console.log('🚀 Testing production MCP CLI server...');

const server = spawn('node', ['dist/real-mcp-server.js'], {
  stdio: ['pipe', 'pipe', 'pipe']
});

let hasStarted = false;

server.stderr.on('data', (data) => {
  const output = data.toString();
  console.log('📋 Server output:', output.trim());
  
  if (output.includes('Comprehensive MCP CLI Server initialized with 31 tools')) {
    hasStarted = true;
    console.log('✅ Server initialized successfully with all 31 tools!');
  }
  
  if (output.includes('connected and running')) {
    console.log('✅ Server is connected and ready!');
    console.log('🎉 SUCCESS: Your comprehensive MCP CLI server is working!');
    server.kill();
    process.exit(0);
  }
});

server.stdout.on('data', (data) => {
  console.log('📝 Server stdout:', data.toString().trim());
});

server.on('error', (error) => {
  console.error('❌ Server failed to start:', error.message);
  process.exit(1);
});

server.on('close', (code) => {
  if (code !== 0) {
    console.error(`❌ Server exited with code ${code}`);
    process.exit(1);
  }
});

// Give server 15 seconds to initialize
setTimeout(() => {
  if (!hasStarted) {
    console.log('⏰ Timeout reached');
    server.kill();
    process.exit(1);
  }
}, 15000);

console.log('🎬 Starting compiled server...');