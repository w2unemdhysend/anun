import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (end: string): string[] => (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith(end) && !f.includes('.test.')).map((f) => readFileSync(join('src', f), 'utf8'));
const css = files('.css').join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
/** Everything that is said about this selector alone. */
const rules = (selector: string): string[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, names]) => names!.split(',').some((n) => n.trim() === selector)).map(([, , body]) => body!);

describe('windows over the table', () => {
  it('take the finger and the mouse themselves', () => {
    expect(rules('.veil').length).toBeGreaterThan(0);
    for (const body of rules('.veil')) expect(body).not.toMatch(/pointer-events:\s*none/);
  });
  it('share no name with the picture that dissolves between two arenas', () => {
    const name = /sheet\.className = '([\w-]+)'/.exec(readFileSync('src/scene/veil.ts', 'utf8'))![1]!;
    expect(rules(`.${name}`)).toHaveLength(1);
    expect(rules(`.${name}`)[0]).toMatch(/pointer-events:\s*none/);
    for (const page of files('.tsx')) expect(page).not.toMatch(new RegExp(`class="[^"]*\\b${name}\\b`));
  });
});
