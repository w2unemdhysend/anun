import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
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

export default defineConfig({
  // Relative base: the same build works on user pages, project pages and any static host.
  base: './',
  plugins: [bluemojiPack()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: (path) => (/node_modules[\\/]three/.test(path) ? 'three' : undefined),
      },
    },
  },
});
