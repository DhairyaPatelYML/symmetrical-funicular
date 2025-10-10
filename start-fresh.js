#!/usr/bin/env node

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Simple approach: just run tsx directly
const server = spawn('npx', ['tsx', join(__dirname, 'src', 'server.ts')], {
  stdio: 'inherit',
  shell: true
});

server.on('error', (error) => {
  console.error('Server error:', error);
  process.exit(1);
});

server.on('exit', (code) => {
  process.exit(code || 0);
});