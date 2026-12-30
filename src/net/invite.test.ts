import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { codeIn, inviteUrl, vatraCodeIn, vatraUrl } from './adapter';

const SITE = 'https://w2unemdhysend.github.io/anun/';

describe('the invite link', () => {
  it('leads to the invite page next to the game', () => {
    expect(inviteUrl('AB2CD3', SITE, './')).toBe(`${SITE}join#AB2CD3`);
    expect(inviteUrl('AB2CD3', 'http://localhost:5173/', '/')).toBe('http://localhost:5173/join#AB2CD3');
  });

  it('leaves behind everything else in the address of the host', () => {
    expect(inviteUrl('AB2CD3', `${SITE}index.html?room=ZZ9ZZ9&lang=uk#x`, './')).toBe(`${SITE}join#AB2CD3`);
  });

  it('keeps the way the room is connected', () => {
    expect(inviteUrl('AB2CD3', `${SITE}?net=local&room=AB2CD3`, './')).toBe(`${SITE}join?net=local#AB2CD3`);
  });
});

describe('the code in what a player types or pastes', () => {
  it.each([
    ['ab2-cd3', 'AB2CD3'],
    ['AB2', 'AB2'],
    [`${SITE}join#AB2CD3`, 'AB2CD3'],
    [`${SITE}join/#ab2cd3`, 'AB2CD3'],
    [`${SITE}join?net=local#AB2CD3`, 'AB2CD3'],
    [`Come and play: ${SITE}join#AB2CD3 :)`, 'AB2CD3'],
    [`${SITE}?room=AB2CD3`, 'AB2CD3'],
    [`${SITE}?net=local&room=AB2CD3`, 'AB2CD3'],
    [`${SITE}join/?room=AB2CD3`, 'AB2CD3'],
  ])('%s', (raw, code) => {
    expect(codeIn(raw)).toBe(code);
  });
});

describe('an invitation to VATRA', () => {
  it('says in the link which game it is for', () => {
    expect(vatraUrl('AB2CD3', SITE, './')).toBe(`${SITE}join#VATRA-AB2CD3`);
    expect(vatraUrl('AB2CD3', `${SITE}?net=local&room=ZZ9ZZ9`, './')).toBe(`${SITE}join?net=local#VATRA-AB2CD3`);
  });

  it.each([
    ['ab2-cd3', 'AB2CD3'],
    ['AB2', 'AB2'],
    // A code may begin with the very same letters.
    ['VATRAB', 'VATRAB'],
    ['vatra-ab2cd3', 'AB2CD3'],
    ['VATRA-', ''],
    [`${SITE}join#VATRA-AB2CD3`, 'AB2CD3'],
    [`${SITE}join/#vatra-ab2cd3`, 'AB2CD3'],
    [`Come and play: ${SITE}join?net=local#VATRA-AB2CD3 :)`, 'AB2CD3'],
    [`${SITE}?vatra=AB2CD3`, 'AB2CD3'],
    [`${SITE}?net=local&vatra=AB2CD3#x`, 'AB2CD3'],
    [`${SITE}?game=vatra&room=AB2CD3`, 'AB2CD3'],
    // Not a room of this game, but still better than the first letters of the address.
    [`${SITE}join#AB2CD3`, 'AB2CD3'],
  ])('finds the code in %s', (raw, code) => {
    expect(vatraCodeIn(raw)).toBe(code);
  });

  it('is never taken for a card room', () => {
    expect(codeIn(`${SITE}join#VATRA-AB2CD3`)).not.toHaveLength(6);
  });
});

it.each(['index.html', 'public/join/index.html'])('%s shows a picture that every chat accepts', (page) => {
  const html = readFileSync(page, 'utf8');
  const names = [...html.matchAll(/(?:og|twitter):image" content="([^"]+)"/g)].map((m) => m[1]);
  expect(names).toHaveLength(2);
  expect(new Set(names).size).toBe(1);
  const file = `public/${names[0]!.slice(SITE.length)}`;
  // WhatsApp leaves out anything heavier.
  expect(statSync(file).size).toBeLessThan(300_000);
  expect(html).toContain(`og:image:type" content="image/${file.endsWith('.jpg') ? 'jpeg' : 'png'}"`);
});

describe('the invite page', () => {
  const html = readFileSync('public/join/index.html', 'utf8');
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? 'throw new Error("no script")';
  /** Opens the page at an address and tells where it sends the visitor. */
  const open = (href: string): string => {
    const { pathname, search, hash } = new URL(href);
    let to = '';
    const location = { href, pathname, search, hash, replace: (url: URL | string) => void (to = String(url)) };
    new Function('location', 'document', script)(location, { querySelector: () => ({}) });
    return to;
  };

  it('sends a friend on to the room', () => {
    expect(open(`${SITE}join/#AB2CD3`)).toBe(`${SITE}?room=AB2CD3`);
    expect(open(`${SITE}join/?room=AB2CD3`)).toBe(`${SITE}?room=AB2CD3`);
    expect(open('http://localhost:5173/join/#AB2CD3')).toBe('http://localhost:5173/?room=AB2CD3');
  });

  it('finds the game from a host that does not add the slash, and from the file itself', () => {
    expect(open(`${SITE}join#AB2CD3`)).toBe(`${SITE}?room=AB2CD3`);
    expect(open(`${SITE}join/index.html#AB2CD3`)).toBe(`${SITE}?room=AB2CD3`);
  });

  it('lets only letters and digits into the code', () => {
    expect(open(`${SITE}join/#ab2-cd3`)).toBe(`${SITE}?room=AB2CD3`);
    expect(open(`${SITE}join/#%20AB2%20CD3`)).toBe(`${SITE}?room=AB2CD3`);
    expect(open(`${SITE}join/#"><b>`)).toBe(`${SITE}?room=B`);
    expect(open(`${SITE}join/#%E0%A4%A`)).toMatch(/^https:\/\/w2unemdhysend\.github\.io\/anun\/(\?room=[A-Z0-9]+)?$/);
  });

  it('goes to the main page without a code', () => {
    expect(open(`${SITE}join/`)).toBe(SITE);
    expect(open(`${SITE}join/#--`)).toBe(SITE);
  });

  it('sends a friend of VATRA on to VATRA', () => {
    expect(open(`${SITE}join/#VATRA-AB2CD3`)).toBe(`${SITE}?vatra=AB2CD3`);
    expect(open(`${SITE}join#vatra-ab2cd3`)).toBe(`${SITE}?vatra=AB2CD3`);
    expect(open(`${SITE}join/?net=local#VATRA-AB2CD3`)).toBe(`${SITE}?vatra=AB2CD3&net=local`);
    expect(open(`${SITE}join/?vatra=AB2CD3`)).toBe(`${SITE}?vatra=AB2CD3`);
    expect(open(`${SITE}join/?game=vatra&room=AB2CD3`)).toBe(`${SITE}?room=AB2CD3&game=vatra`);
  });

  it('still opens every card room, whatever its letters', () => {
    expect(open(`${SITE}join/#VATRAB`)).toBe(`${SITE}?room=VATRAB`);
    expect(open(`${SITE}join/#VATRA-B`)).toBe(`${SITE}?room=VATRAB`);
    expect(open(`${SITE}join/#VAT-RAB`)).toBe(`${SITE}?room=VATRAB`);
  });

  it('takes along what the game knows and nothing else', () => {
    expect(open(`${SITE}join/?net=local&game=anun&figma-kit=1#AB2CD3`)).toBe(`${SITE}?room=AB2CD3&game=anun&net=local`);
  });

  it('never leaves the site', () => {
    expect(new URL(open('https://w2unemdhysend.github.io//evil.example/join/#AB2CD3')).host).toBe('w2unemdhysend.github.io');
  });
});
