import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');

let electronPath = process.env.ELECTRON_BIN;
if (!electronPath) {
  const pkg = require('electron');
  electronPath = typeof pkg === 'string' ? pkg : String(pkg);
}

if (!electronPath || !existsSync(electronPath)) {
  console.error('Electron binary not found. Run `npm install` or enter `nix develop`.');
  process.exit(1);
}

const child = spawn(electronPath, [root, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 0);
  }
});
