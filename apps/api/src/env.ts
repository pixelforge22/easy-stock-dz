import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function parseAndApplyEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function loadApiEnv(): void {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const apiDir = path.resolve(currentDir, '..');
  const rootDir = path.resolve(apiDir, '../..');

  const candidates = [
    path.join(apiDir, '.env.local'),
    path.join(apiDir, '.env'),
    path.join(rootDir, '.env.local'),
    path.join(rootDir, '.env'),
  ];

  for (const candidate of candidates) {
    parseAndApplyEnvFile(candidate);
  }
}
