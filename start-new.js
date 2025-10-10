#!/usr/bin/env node

/**
 * Fresh MCP Git Server Launcher
 * Simple, reliable launcher for the new git tools server
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const serverPath = join(__dirname, 'src', 'complete-git-server.ts');

// Launch the server using tsx
const server = spawn('npx', ['tsx', serverPath], {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    NODE_ENV: 'production'
  }
});

// Handle server events
server.on('error', (error) => {
  console.error('Server startup error:', error);
  process.exit(1);
});

server.on('exit', (code, signal) => {
  if (code !== null && code !== 0) {
    console.error(`Server exited with code ${code}`);
  }
  if (signal) {
    console.error(`Server terminated by signal ${signal}`);
  }
  process.exit(code || 0);
});

// Handle process signals
process.on('SIGINT', () => {
  console.error('Received SIGINT, shutting down server...');
  server.kill('SIGTERM');
});

process.on('SIGTERM', () => {
  console.error('Received SIGTERM, shutting down server...');
  server.kill('SIGTERM');
});