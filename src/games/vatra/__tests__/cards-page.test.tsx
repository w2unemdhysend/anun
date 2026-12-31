import { signal } from '@preact/signals';
import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Choice } from '../hud/choice';
import type { Play } from '../hud/play';

/** Just enough of a page for Preact, with a focus that tells of itself at once, as in every browser. */
class El {
  parentNode: El | null = null;
  childNodes: El[] = [];
  readonly attrs = new Map<string, string>();
  readonly heard = new Map<string, (e: object) => void>();
  readonly style: Record<string, string> & { setProperty(k: string, v: string): void } = { setProperty: () => {} } as never;
  data = '';
  constructor(
    readonly localName: string,
    readonly ownerDocument: Page,
  ) {}
  get nodeType(): number {
    return this.localName === '#text' ? 3 : 1;
  }
  get firstChild(): El | null {
    return this.childNodes[0] ?? null;
  }
  get nextSibling(): El | null {
    const all = this.parentNode?.childNodes ?? [];
    return all[all.indexOf(this) + 1] ?? null;
  }
  get attributes(): { name: string; value: string }[] {
    return [...this.attrs].map(([name, value]) => ({ name, value }));
  }
  insertBefore(el: El, before: El | null): El {
    el.remove();
    const at = before ? this.childNodes.indexOf(before) : -1;
    this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, el);
    el.parentNode = this;
    return el;
  }
  appendChild(el: El): El {
    return this.insertBefore(el, null);
  }
  removeChild(el: El): El {
    el.remove();
    return el;
  }
  contains(el: El | null): boolean {
    return !!el && (el === this || this.contains(el.parentNode));
  }
  remove(): void {
    const all = this.parentNode?.childNodes;
    if (all) all.splice(all.indexOf(this), 1);
    this.parentNode = null;
  }
  setAttribute(k: string, v: unknown): void {
    this.attrs.set(k, String(v));
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k);
  }
  addEventListener(k: string, f: (e: object) => void): void {
    this.heard.set(k, f);
  }
  removeEventListener(k: string): void {
    this.heard.delete(k);
  }
  querySelectorAll(what: string): El[] {
    const [, cls, attr] = /^\.([\w-]+)(?:\[([\w-]+)\])?$/.exec(what)!;
    const own = (el: El): boolean => (el.attrs.get('class') ?? '').split(' ').includes(cls!) && (!attr || el.attrs.has(attr));
    return this.childNodes.flatMap((el) => [...(own(el) ? [el] : []), ...el.querySelectorAll(what)]);
  }
  querySelector(what: string): El | null {
    return this.querySelectorAll(what)[0] ?? null;
  }
  focus(): void {
    const page = this.ownerDocument;
    // Where one answers the other without end the page would never come back, and neither would this test.
    if (page.activeElement === this || ++page.turns > 50) return;
    page.activeElement = this;
    this.heard.get('focus')?.call(this, { type: 'focus', target: this, currentTarget: this });
  }
}
class Page {
  readonly documentElement = { lang: '', dataset: {}, style: {}, classList: { toggle: () => {} }, setAttribute: () => {} };
  activeElement: El | null = null;
  turns = 0;
  createElement(name: string): El {
    return new El(name, this);
  }
  createElementNS(_: string, name: string): El {
    return new El(name, this);
  }
  createTextNode(text: string): El {
    return Object.assign(new El('#text', this), { data: text });
  }
}

describe('the page of cards', () => {
  const settled = (): Promise<void> => new Promise((go) => setTimeout(go, 120));
  let page: Page;
  beforeEach(() => void vi.stubGlobal('document', (page = new Page())));
  afterEach(() => void vi.unstubAllGlobals());

  const offer = (id: number): Choice => ({ id, of: 'card', list: ['wide', 'shelter', 'leap'], have: [0, 0, 0], more: 0 });
  async function open() {
    const { Choose } = await import('../hud/Cards');
    const at = signal(0);
    const choice = signal<Choice | null>(offer(1));
    const g = { watch: { choice, at }, touch: signal(false), take: vi.fn(), ref: () => () => {} } as unknown as Play;
    const root = page.createElement('div');
    render(<Choose g={g} over />, root as unknown as Element);
    await settled();
    const cards = () => root.querySelectorAll('.ic-card');
    const chosen = () => cards().findIndex((c) => c.attrs.has('data-on'));
    return { at, choice, cards, chosen, shut: () => render(null, root as unknown as Element) };
  }

  it('comes to rest when another card is looked at twice before the page has answered', async () => {
    const p = await open();
    page.turns = 0;
    // One picture has been drawn, and what follows from it has not happened yet.
    p.at.value = 1;
    for (let i = 0; i < 9; i++) await null;
    expect(p.chosen()).toBe(1);
    p.at.value = 2;
    await settled();
    expect(page.turns).toBeLessThan(6);
    expect([p.at.value, p.chosen(), p.cards().indexOf(page.activeElement!)]).toEqual([2, 2, 2]);
    p.shut();
  });
  it('comes to rest when the next choice lies there right after one was taken', async () => {
    const p = await open();
    // The mouse has pressed the middle one: it has the focus, and three others come in its place.
    p.cards()[1]!.focus();
    await settled();
    expect(p.chosen()).toBe(1);
    page.turns = 0;
    p.at.value = 0;
    for (let i = 0; i < 9; i++) await null;
    p.choice.value = offer(2);
    p.at.value = 1;
    for (let i = 0; i < 9; i++) await null;
    p.at.value = 0;
    await settled();
    expect(page.turns).toBeLessThan(6);
    expect([p.at.value, p.chosen(), p.cards().indexOf(page.activeElement!)]).toEqual([0, 0, 0]);
    p.shut();
  });
  it('means the card that somebody goes to by themselves', async () => {
    const p = await open();
    p.cards()[2]!.focus();
    await settled();
    expect([p.at.value, p.chosen()]).toEqual([2, 2]);
    p.shut();
  });
});
