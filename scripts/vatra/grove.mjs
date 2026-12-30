/**
 * Plants of VATRA, grown by ProcThreeTree (TreeGen Studio, MIT, github.com/SamG-Coder/ProcThreeTree) and baked for the game.
 *   node scripts/vatra/grove.mjs [name ...]            grows them (no names: all), writes numbers into RAW
 *   blender -b --factory-startup -P scripts/vatra/grove_pack.py -- models RAW [name ...]     public/assets/vatra/models/g-*.glb
 *   python -I scripts/vatra/grove_pack.py skins RAW    public/textures/vatra/grove/*.webp
 * LIBRARY and RAW can be given in the environment. The library itself is never loaded by players.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const LIBRARY = process.env.LIBRARY ?? 'G:/ANUN-assets/raw/github/ProcThreeTree';
const RAW = process.env.RAW ?? 'G:/ANUN-assets/grove/raw';
mkdirSync(RAW, { recursive: true });
const file = `${RAW}/bake.mjs`;
const three = `${root}/node_modules/three`;
const bundle = await rolldown({ input: `${here}/grove-bake.js`, platform: 'node', logLevel: 'silent', resolve: { alias: { 'three/tsl': `${three}/build/three.tsl.js`, 'three/webgpu': `${three}/build/three.webgpu.js`, 'three/addons': `${three}/examples/jsm`, three: `${three}/build/three.module.js`, treegen: `${LIBRARY}/src/index.js`, 'meshoptimizer/simplifier': `${root}/node_modules/meshoptimizer/meshopt_simplifier.js` } } });
await bundle.write({ file, format: 'esm', codeSplitting: false });
process.exit(spawnSync(process.execPath, ['--max-old-space-size=8000', file, RAW, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1);
