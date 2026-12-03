import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const edition = (process.argv[2] ?? 'PRO').toUpperCase();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const electronBin = require('electron');

const child = spawn(String(electronBin), [desktopDir], {
  stdio: 'inherit',
  env: { ...process.env, SAHL_EDITION: edition },
});

child.on('exit', (code) => process.exit(code ?? 0));
