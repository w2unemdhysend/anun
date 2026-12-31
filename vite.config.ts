import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { defineConfig, minify, transformWithOxc, type Connect, type Plugin } from 'vite';
import { dress } from './src/boot/dress.ts';
import { en } from './src/i18n/en.ts';
import { uk } from './src/i18n/uk.ts';
import { hasDrawing } from './src/stickers/fallback.ts';
import { IMAGE, matchSlot, type ResolvedSlot, type StickerSlot } from './src/stickers/match.ts';

/**
 * Looks at what is really inside public/bluemoji/ and hands the app a resolved manifest.
 * Drop files in the folder and rebuild (or just save, in dev): no code changes, no 404 probing.
 */
function bluemojiPack(): Plugin {
  const id = 'virtual:bluemoji';
  const dir = resolve(import.meta.dirname, 'public/bluemoji');
  const load = (): ResolvedSlot[] => {
    const { slots } = JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8')) as { slots: StickerSlot[] };
    const files = existsSync(dir) ? readdirSync(dir).sort() : [];
    const known = slots.map((slot) => ({
      ...slot,
      found: files.find((f) => f === slot.file) ?? files.find((f) => matchSlot(f, slots)?.id === slot.id) ?? null,
    }));
    // Pictures the manifest does not know yet simply join the end of the tray.
    const extra = files
      .filter((f) => IMAGE.test(f) && !matchSlot(f, slots))
      .map((f) => {
        const slug = f.replace(IMAGE, '');
        return { id: slug, slug, title: slug.replace(/[-_]+/g, ' '), hotkey: null, file: f, found: f };
      });
    return [...known, ...extra].filter((s) => s.found || hasDrawing(s.id));
  };
  return {
    name: 'anun-bluemoji-pack',
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load(source) {
      if (source !== `\0${id}`) return;
      this.addWatchFile(resolve(dir, 'manifest.json'));
      return `export default ${JSON.stringify(load())}`;
    },
    configureServer(server) {
      const refresh = (file: string) => {
        if (!resolve(file).startsWith(dir)) return;
        const mod = server.moduleGraph.getModuleById(`\0${id}`);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', refresh).on('unlink', refresh).on('change', refresh);
    },
  };
}

/**
 * What public/ holds for VATRA, by name only, so that the game asks for nothing that is not there.
 * virtual:vatra-assets: all pictures and models, as paths in public/. virtual:vatra-textures: of these the picture packs
 * for its lands, <land>/<slot>-<kind>.webp, see src/games/vatra/stage/pictures.ts.
 */
function vatraAssets(): Plugin {
  const pub = resolve(import.meta.dirname, 'public');
  const asset = /^(textures\/vatra\/.+\.(webp|png|jpg)|assets\/vatra\/models\/[^/]+\.glb)$/;
  const pack = /^textures\/vatra\/([^/]+\/[a-z0-9]+-(albedo|normal|roughness|ao|height)\.(webp|png|jpg))$/;
  const nameOf = (path: string): string => relative(pub, path).replaceAll('\\', '/');
  const all = (): string[] =>
    ['textures/vatra', 'assets/vatra/models']
      .map((d) => resolve(pub, d))
      .filter((d) => existsSync(d))
      .flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).map((f) => nameOf(resolve(d, f))))
      .filter((f) => asset.test(f))
      .sort();
  const lists = new Map([
    ['\0virtual:vatra-assets', all],
    ['\0virtual:vatra-textures', () => all().flatMap((f) => pack.exec(f)?.[1] ?? [])],
  ]);
  return {
    name: 'anun-vatra-assets',
    resolveId: (source) => (lists.has(`\0${source}`) ? `\0${source}` : undefined),
    load(source) {
      const list = lists.get(source);
      return list && `export default ${JSON.stringify(list())}`;
    },
    configureServer(server) {
      const refresh = (path: string) => {
        if (!asset.test(nameOf(path))) return;
        for (const id of lists.keys()) {
          const mod = server.moduleGraph.getModuleById(id);
          if (mod) server.moduleGraph.invalidateModule(mod);
        }
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', refresh).on('unlink', refresh);
    },
  };
}

/** three's DRACOLoader names five decoders of its own, and the build would lay out every one. VATRA has its decoder in public/assets/vatra/draco/. */
function ownDraco(): Plugin {
  return {
    name: 'anun-own-draco',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!/[\\/]three[\\/].*[\\/]DRACOLoader\.js$/.test(id)) return;
      const bare = code.replace(/new URL\( '\.\.\/libs\/draco\/[^']+', import\.meta\.url \)\.toString\(\)/g, "''");
      if (bare === code || bare.includes('import.meta.url')) this.error('DRACOLoader names its decoders in another way now');
      return { code: bare, map: null };
    },
  };
}

/**
 * The page has its own styles at the end of the body: the loading screen stands there before they do. Vite puts the styles of
 * whatever is loaded later into the head, where they would lose every draw against the shared ones. They come last, as in development.
 */
function lateStyles(): Plugin {
  return {
    name: 'anun-late-styles',
    apply: 'build',
    transform(code, id) {
      if (id !== '\0vite/preload-helper.js') return;
      const last = code.replace('document.head.appendChild(link)', 'document.body.appendChild(link)');
      if (last === code) this.error('Vite adds the styles of a chunk in another way now');
      return { code: last, map: null };
    },
  };
}

/** GitHub Pages answers /join with /join/ and finds index.html there. Local servers do the same, so copied invites work. */
function invitePage(): Plugin {
  const answer: Connect.NextHandleFunction = (req, res, next) => {
    const [path = '', query] = (req.url ?? '').split(/(?=\?)/);
    if (path.endsWith('/join')) return void res.writeHead(302, { Location: `join/${query ?? ''}` }).end();
    if (path.endsWith('/join/')) req.url = `${path}index.html${query ?? ''}`;
    next();
  };
  return {
    name: 'anun-invite-page',
    configureServer: (server) => void server.middlewares.use(answer),
    configurePreviewServer: (server) => void server.middlewares.use(answer),
  };
}

/** Tells sw.js which files this build has, so that a browser can keep them and knows when one has changed. */
function offline(): Plugin {
  const pub = resolve(import.meta.dirname, 'public');
  return {
    name: 'anun-offline',
    apply: 'build',
    generateBundle: {
      // Vite throws away chunks that were only a stylesheet. Before that they would be on the list and never be found.
      order: 'post',
      handler(_, bundle) {
        const sw = bundle['sw.js'];
        if (sw?.type !== 'chunk' || sw.imports.length) return this.error('sw.js has to stand on its own');
        const stock: Record<string, string> = {};
        for (const name of Object.keys(bundle)) if (name.startsWith('assets/')) stock[name] = '';
        for (const e of readdirSync(pub, { recursive: true, withFileTypes: true })) {
          const file = resolve(e.parentPath, e.name);
          const path = file.slice(pub.length + 1).replaceAll('\\', '/');
          // The page an invite opens is not part of the game.
          if (e.isFile() && !path.startsWith('join/')) stock[path] = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8);
        }
        const code = sw.code.replace(/(["'`])%STOCK%\1/, () => JSON.stringify(stock));
        if (code === sw.code) this.error('sw.js has no place for the list of files');
        sw.code = code;
      },
    },
  };
}

/** The console that takes in its cartridge while the game is on its way. It stands in the page itself, so it is there at once. */
function firstPicture(): Plugin {
  const read = (name: string): string => readFileSync(resolve(import.meta.dirname, 'src/boot', name), 'utf8');
  return {
    name: 'anun-first-picture',
    configureServer: (server) =>
      void server.watcher.on('change', (file) => {
        if (/src[\\/]boot[\\/]first\.(css|html|ts)$/.test(file)) server.ws.send({ type: 'full-reload' });
      }),
    transformIndexHtml: {
      order: 'post',
      async handler(page, { bundle }) {
        const { code } = await transformWithOxc(read('first.ts'), 'first.ts');
        const js = code.replace(/^export (?=const|function|async)/gm, '').replace(/^export \{.*$/gm, '');
        // Weights on the wire. Without a build there is nothing to weigh, and the cartridge creeps.
        const files: Record<string, number> = {};
        for (const [, name = ''] of page.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)) {
          const file = bundle?.[name];
          if (file) files[name] = gzipSync(file.type === 'chunk' ? file.code : file.source).length;
        }
        const small = bundle ? (await minify('first.js', js, { module: false })).code : js;
        return dress(page, { css: read('first.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, bundle ? '' : '\n'), html: read('first.html').trim(), js: small, files, words: { uk: uk.boot, en: en.boot } });
      },
    },
  };
}

/** Names the build in a report about a problem. */
function build(): string {
  let commit = process.env.GITHUB_SHA ?? '';
  try {
    commit ||= execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  } catch {
    // A copy of the folder without its history.
  }
  return `${commit.slice(0, 7) || 'unknown'}, ${new Date().toISOString().slice(0, 10)}`;
}

export default defineConfig({
  define: { __BUILD__: JSON.stringify(build()) },
  // Relative base: the same build works on user pages, project pages and any static host.
  base: './',
  plugins: [bluemojiPack(), vatraAssets(), ownDraco(), lateStyles(), invitePage(), firstPicture(), offline()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: { index: resolve(import.meta.dirname, 'index.html'), sw: resolve(import.meta.dirname, 'src/sw.ts') },
      output: {
        // A service worker only looks after what is next to it or below, and keeps its name.
        entryFileNames: ({ name }) => (name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'),
        manualChunks: (path) => (/node_modules[\\/]three/.test(path) ? 'three' : undefined),
      },
    },
  },
});
