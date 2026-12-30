// Pictures of the lands for the codex, the altar and the way into a land, taken from the game itself.
//   node scripts/vatra/lands.mjs look <folder> [land,...]   six views of each land, to choose from
//   node scripts/vatra/lands.mjs take [land,...]            the chosen views, into public/vatra/lands
// The page has to be served at http://localhost:5199, and Chrome has to be installed. PORT is for its debugging.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = Number(process.env.PORT ?? 9799);
const TIER = process.env.TIER ?? 'high';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
/** Which of the six, and from which seed the land is dug. */
const VIEWS = {
  crypts: [5, 77], catacombs: [4, 77], nave: [2, 77], foundry: [3, 77], pinewood: [3, 77], jungle: [4, 77], ashwood: [4, 77],
  fungal: [4, 77], citadel: [2, 77], canals: [5, 77], astral: [0, 77], coast: [3, 77], dunes: [4, 77], glacier: [2, 77],
};
const [W, H] = [1280, 800];
const WIDE = 800;

const [mode = 'look', ...rest] = process.argv.slice(2);
const folder = mode === 'look' ? rest[0] : 'public/vatra/lands';
const lands = (rest[mode === 'look' ? 1 : 0] ?? Object.keys(VIEWS).join()).split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs in the page: digs through the place for spots from which one sees far and much, the best six, none beside another. */
const FIND = `(async () => {
  const g = await import('/src/games/vatra/world/ground.ts');
  const r = vatra.party.realm, p = r.place, all = [];
  const things = [...p.lamps.map((q) => ({ ...q, worth: 2 })), ...p.decor.map((q) => ({ ...q, worth: 1.2 })), ...(p.boss ? [{ ...p.boss, worth: 4 }] : [])];
  let s = 1; const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  for (const room of p.rooms) for (let n = 0; n < 7; n++) {
    const x = (room.x + rnd() * room.w) * 4, z = (room.z + rnd() * room.d) * 4;
    // The first part of a place may still belong to the land one comes from.
    if (p.from && p.zone[Math.floor(z / 4) * p.w + Math.floor(x / 4)] === 1) continue;
    const y = g.floorAt(p, x, z);
    if (!Number.isFinite(y) || y < -40 || !g.openAt(p, x, y + 2, z, 0.9)) continue;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2; let far = 0, near = 99;
      for (let j = -3; j <= 3; j++) {
        const b = a + j * 0.16; let d = 0;
        for (d = 1; d < 40; d += 1.5) if (!g.openAt(p, x + Math.cos(b) * d, y + 2.2, z + Math.sin(b) * d, 0.1)) break;
        far += Math.min(d, 36) / 7; near = Math.min(near, d);
      }
      if (near < 4) continue;
      let worth = far * 0.5 + Math.min(near, 9);
      for (const q of things) { const d = Math.hypot(q.x - x, q.z - z); if (d < 4 || d > 34) continue; let off = Math.abs(Math.atan2(q.z - z, q.x - x) - a) % (Math.PI * 2); off = Math.min(off, Math.PI * 2 - off); if (off < 0.55 && g.sees(p, x, y + 2.2, z, q.x, q.y + 1.5, q.z)) worth += q.worth * (1.3 - d / 34); }
      all.push({ x, y, z, a, worth });
    }
  }
  all.sort((m, n) => n.worth - m.worth);
  const out = [];
  for (const q of all) { if (out.length === 6) break; if (out.every((o) => Math.hypot(o.x - q.x, o.z - q.z) > 9)) out.push(q); }
  return out;
})()`;

const dir = mkdtempSync(join(tmpdir(), 'vatra-lands-'));
const browser = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, '--no-first-run', '--enable-gpu', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 50; i++) {
    if (await fetch(`http://127.0.0.1:${PORT}/json/version`).then(() => true, () => false)) break;
    await sleep(150);
  }
  const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const wait = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    wait.get(m.id)?.(m.result ?? {});
    wait.delete(m.id);
  };
  const cmd = (method, params = {}) => new Promise((r) => (wait.set(++id, r), ws.send(JSON.stringify({ id, method, params }))));
  const ev = async (expression) => {
    const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  const until = async (js, ms = 60000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(120)) if (await ev(js).catch(() => false)) return;
    throw new Error(`never: ${js}`);
  };
  await cmd('Page.enable');
  await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await cmd('Page.navigate', { url: 'http://localhost:5199/' });
  await sleep(900);
  await ev(`localStorage.setItem('anun.settings', JSON.stringify({ lang: 'en', name: 'A', comfort: false, perf: { preset: '${TIER}' } })); location.reload()`);
  await sleep(1200);
  await until(`!!document.querySelector('.hub .gc') && !window.anun?.state.loading.value`);
  await ev(`window.anun.state.screen.value = 'vatra'`);
  await until(`window.vatra?.progress?.value === null`);
  await ev(`vatra.enter()`);
  mkdirSync(folder, { recursive: true });
  for (const land of lands) {
    const [n, seed] = VIEWS[land];
    await ev(`(async () => { const m = await import('/src/games/vatra/maps/waystones.ts'); let i = 1; while (m.stone(i, 4).biome !== '${land}' || m.stone(i, 4).affixes.length) i++; vatra.party.launch({ module: 'expedition', seals: [], stone: m.stone(i, 4), seed: ${seed} }); })()`);
    await sleep(300);
    await until(`vatra.progress.value === null && vatra.party.realm?.mode === 'depths' && vatra.party.realm.place.biome === '${land}'`);
    const views = await ev(FIND);
    // The eye stands still, nobody walks into the picture, and nothing of the page lies over it.
    await ev(`(() => { const r = vatra.party.realm; r.foes.length = 0; vatra.party.realm.packs && (vatra.party.realm.packs.length = 0); document.head.insertAdjacentHTML('beforeend', '<style>.va-hud{display:none!important}</style>'); vatra.eye.update = () => {}; vatra.eye.toggle(0); })()`);
    for (const i of mode === 'look' ? views.keys() : [n]) {
      const q = views[i];
      if (!q) continue;
      await ev(`(() => { const e = vatra.eye, r = vatra.party.realm, h = r.heroes[0]; Object.assign(e.at, { x: ${q.x}, y: ${q.y + 2.5}, z: ${q.z} }); Object.assign(e.way, { x: ${Math.cos(q.a) * 0.995}, y: -0.06, z: ${Math.sin(q.a) * 0.995} }); e.fov = 58; e.above = 0; e.yaw = ${q.a}; clearInterval(window.stay); window.stay = setInterval(() => { h.x = h.ox = ${q.x - Math.cos(q.a) * 2}; h.z = h.oz = ${q.z - Math.sin(q.a) * 2}; h.y = h.oy = ${q.y}; h.hp = h.max; r.foes.length = 0; }, 30); })()`);
      // One land fades into the other: the sky needs that long. The hero may stand over a pit, and what is far from him is not drawn: hence the holding.
      await sleep(4500);
      const { data } = await cmd('Page.captureScreenshot', { format: mode === 'look' ? 'jpeg' : 'webp', quality: mode === 'look' ? 80 : 62, clip: { x: 0, y: 0, width: W, height: H, scale: (mode === 'look' ? 560 : WIDE) / W } });
      writeFileSync(join(folder, mode === 'look' ? `${land}-${i}.jpg` : `${land}.webp`), Buffer.from(data, 'base64'));
    }
    console.log(land, views.length);
  }
} finally {
  browser.kill();
  await sleep(700);
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    console.log(`left behind: ${dir}`);
  }
}
