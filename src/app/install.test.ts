import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wayIn } from './install';

const page = readFileSync('index.html', 'utf8');
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { name: string; start_url: string; scope: string; id: string; display: string; background_color: string; theme_color: string; icons: { src: string; sizes: string; type: string; purpose: string }[] };
/** Width and height as the file itself tells them. */
const sizeOf = (file: string): string => {
  const b = readFileSync(file);
  expect(b.subarray(1, 4).toString()).toBe('PNG');
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

describe('the game on a home screen', () => {
  it('is described for the browser, wherever the site lives', () => {
    expect(page).toContain('<link rel="manifest" href="./manifest.webmanifest" />');
    expect(manifest.name).toBe('ANUN.io');
    expect(manifest.display).toBe('standalone');
    for (const path of [manifest.start_url, manifest.scope, ...manifest.icons.map((i) => i.src)]) expect(path).toMatch(/^\.\//);
  });

  it('has icons of the sizes it promises, one of them for launchers that cut their own shape', () => {
    for (const { src, sizes } of manifest.icons) expect(sizeOf(`public/${src.slice(2)}`)).toBe(sizes);
    expect(manifest.icons.map((i) => `${i.sizes} ${i.purpose}`).sort()).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
    const [, apple] = /<link rel="apple-touch-icon" href="\.\/([^"]+)" \/>/.exec(page)!;
    expect(existsSync(`public/${apple}`) && sizeOf(`public/${apple}`)).toBe('180x180');
  });

  it('opens in the colour of the page', () => {
    const surface = /:root,\s*\[data-theme='dark'\] \{[\s\S]*?--bg-surface: (#\w+);/.exec(readFileSync('src/theme.css', 'utf8'))![1];
    expect([manifest.background_color, manifest.theme_color]).toEqual([surface, surface]);
  });

  it('is offered where there is a way to put it there', () => {
    expect(wayIn({ installed: true, prompt: true, apple: false })).toBeNull();
    expect(wayIn({ installed: false, prompt: true, apple: false })).toBe('button');
    expect(wayIn({ installed: false, prompt: false, apple: true })).toBe('steps');
    expect(wayIn({ installed: false, prompt: false, apple: false })).toBeNull();
  });
});
