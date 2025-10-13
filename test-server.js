import { spawn } from 'child_process';

console.log('Testing comprehensive MCP CLI server...');

const server = spawn('npx', ['tsx', 'src/real-mcp-server.ts'], {
  stdio: ['pipe', 'pipe', 'pipe']
});

let hasStarted = false;

server.stderr.on('data', (data) => {
  const output = data.toString();
  console.log('Server output:', output);
  
  if (output.includes('Comprehensive MCP CLI Server initialized with 31 tools')) {
    hasStarted = true;
    console.log('✅ Server started successfully with all 31 tools!');
  }
  
  if (output.includes('connected and running')) {
    console.log('✅ Server is connected and ready to serve requests!');
    server.kill();
    process.exit(0);
  }
});

server.on('error', (error) => {
  console.error('❌ Server failed to start:', error.message);
  process.exit(1);
});

// Timeout after 10 seconds
setTimeout(() => {
  if (!hasStarted) {
    console.log('❌ Server took too long to start');
    server.kill();
    process.exit(1);
  }
}, 10000);

console.log('Starting server...');