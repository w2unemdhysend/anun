import { afterEach, describe, expect, it, vi } from 'vitest';
import { upright } from './upright';

/** The page as far as measuring needs it: one element that can be drawn somewhere else. */
function page(journey?: string) {
  const style = new Map<string, string>();
  const ui = { style: { setProperty: (k: string, v: string, p: string) => void style.set(k, `${v} ${p}`), removeProperty: (k: string) => void style.delete(k) } };
  vi.stubGlobal('document', { documentElement: { dataset: { journey } }, getElementById: (id: string) => (id === 'ui' ? ui : null) });
  return style;
}

describe('measuring the page', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sees it where it belongs while it is drawn into the television', () => {
    const style = page('glass');
    expect(upright(() => style.get('transform'))).toBe('none important');
    expect(style.size).toBe(0);
  });

  it('puts it back even if measuring fails', () => {
    const style = page('glass');
    expect(() => upright(() => { throw new Error('gone'); })).toThrow('gone');
    expect(style.size).toBe(0);
  });

  it('leaves it alone at any other time', () => {
    const style = page();
    expect(upright(() => style.size)).toBe(0);
  });

  it('can be asked for inside of itself', () => {
    const style = page('glass');
    expect(upright(() => [upright(() => style.size), style.size])).toEqual([1, 1]);
    expect(style.size).toBe(0);
  });
});
