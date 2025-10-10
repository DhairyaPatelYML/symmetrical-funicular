#!/usr/bin/env node

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.error('🧪 Starting minimal MCP test server');

const tsxPath = join(__dirname, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const serverPath = join(__dirname, 'src', 'minimal-test-server.ts');

const server = spawn(process.execPath, [tsxPath, serverPath], {
  stdio: ['inherit', 'inherit', 'inherit']
});

server.on('exit', (code) => {
  process.exit(code || 0);
});

server.on('error', (error) => {
  console.error('Server error:', error);
  process.exit(1);
});