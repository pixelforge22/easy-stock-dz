import { EDITIONS, generateLicenseKey } from '@sahl/shared';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const webDistDir = path.resolve(desktopDir, '../web/dist');
const outRoot = path.resolve(desktopDir, 'dist-editions');

rmSync(outRoot, { recursive: true, force: true });

for (const edition of ['STARTER', 'PRO', 'ENTERPRISE']) {
  const folder = path.join(outRoot, edition.toLowerCase());
  mkdirSync(folder, { recursive: true });
  cpSync(path.join(desktopDir, 'dist'), path.join(folder, 'dist'), { recursive: true });
  cpSync(path.join(desktopDir, 'src/preload.cjs'), path.join(folder, 'src/preload.cjs'));
  cpSync(webDistDir, path.join(folder, 'web-dist'), { recursive: true });

  const def = EDITIONS[edition];
  writeFileSync(
    path.join(folder, 'edition.json'),
    JSON.stringify(
      {
        edition,
        name: def.nameEn,
        defaultLicenseKey: generateLicenseKey(edition, 'DZ01'),
        maxWarehouses: def.maxWarehouses,
        maxUsers: def.maxUsers,
        features: def.features,
      },
      null,
      2,
    ),
  );
  console.log(`Built Easy Desktop Edition: ${edition} -> ${folder}`);
}
