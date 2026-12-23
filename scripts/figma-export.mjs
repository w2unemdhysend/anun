/**
 * npm run figma:export
 * Writes the figma-export folder from the source code: colours from src/theme.css, drawings from the components.
 * Only files that this script makes are touched; the README beside them is written by hand.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'figma-export');
const vite = await createServer({ root, appType: 'custom', logLevel: 'warn', server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const { kitFiles } = await vite.ssrLoadModule('/src/kit/files.tsx');
  const files = kitFiles(readFileSync(resolve(root, 'src/theme.css'), 'utf8'));
  for (const folder of ['icons', 'art', 'cards', 'variables']) rmSync(resolve(out, folder), { recursive: true, force: true });
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(resolve(out, name)), { recursive: true });
    writeFileSync(resolve(out, name), body);
  }
  const size = Object.values(files).reduce((n, body) => n + Buffer.byteLength(body), 0);
  console.log(`figma-export: ${Object.keys(files).length} files, ${Math.round(size / 1024)} kB`);
} finally {
  await vite.close();
}
