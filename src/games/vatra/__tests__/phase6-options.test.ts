import { PerspectiveCamera, Scene, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FRESH, pick, planOf, TIERS } from '../../../perf/tiers';
import { patch, settings } from '../../../app/settings';
import { change, cleanGraphics, graded, GRAPHICS, isOwn, plainly, type Graphics } from '../config/graphics';
import { ACTIONS, bind, BINDS, CLASSIC, clashes, cleanHandling, HANDLING, holders, PAIRS, refused, unbind, type ActionId, type Binds } from '../player/binds';
import { Controls } from '../player/controls';
import { capName, keyName, keysOf } from '../player/keys';
import { Pipeline } from '../rendering/pipeline';
import { shared } from '../rendering/shared';
import { Store } from '../rendering/store';
import { GRADES } from '../rendering/tiers';
import { choosePreset, graphics, handling, KEPT, resetHandling, setGraphics, setHandling } from '../ui/settings/kept';
import { Meter } from '../ui/settings/meter';
import { en } from '../words/options.en';
import { uk } from '../words/options.uk';

const shelf = vi.hoisted(() => {
  const all = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v), removeItem: (k: string) => void all.delete(k) } });
  Object.assign(globalThis, { document: { documentElement: { lang: 'en' } }, matchMedia: () => ({ matches: false, addEventListener: () => {} }) });
  return all;
});
const kept = (key: string): unknown => JSON.parse(localStorage.getItem(key) ?? 'null');

beforeEach(() => {
  shelf.clear();
  graphics.value = GRAPHICS;
  handling.value = HANDLING;
});

describe('the wishes for the picture', () => {
  const all: { [K in keyof Graphics]?: readonly Graphics[K][] } = {
    scale: [0.5, 1.5], fps: [30, 144, 0], shadows: [0, 1024, 2048, 4096], shadowFar: [20, 70], bounce: ['off', 'sky', 'full'], ao: ['off', 'light', 'full'], stone: ['flat', 'slopes', 'deep'], sharp: [1, 2, 4, 8, 16],
    rays: [0, 1, 2, 3], plants: [0, 0.5, 1], far: ['near', 'balanced', 'far', 'horizon'], edges: ['off', 'msaa', 'fxaa'], grain: [0, 1], vignette: [0, 1],
  };

  it('are the table of the preset when there are none, and never the table itself', () => {
    for (const t of TIERS) {
      expect(graded(t)).toEqual(GRADES[t]);
      expect(graded(t)).not.toBe(GRADES[t]);
    }
  });
  it('change the grade, every one of them on every preset', () => {
    for (const t of TIERS) for (const [k, values] of Object.entries(all)) {
      const seen = new Set((values as unknown[]).map((v) => JSON.stringify(graded(t, { ...GRAPHICS, [k]: v }))));
      expect(seen.size, `${t} ${k}`).toBe((values as unknown[]).length);
    }
  });
  it('bring along what they cannot do without', () => {
    // Corners get darker in the last pass, so there has to be one.
    expect(graded('low', { ...GRAPHICS, ao: 'full' })).toMatchObject({ ao: 3, post: true });
    expect(graded('ultra', { ...GRAPHICS, ao: 'off' })).toMatchObject({ ao: 0, post: true });
    // No picture of shadows: no fire that throws them, and nothing to follow through the air.
    expect(graded('ultra', { ...GRAPHICS, shadows: 0 })).toMatchObject({ shadow: 0, fires: false, shafts: false });
    expect(graded('high', { ...GRAPHICS, rays: 3 })).toMatchObject({ rays: 3, shafts: true });
    expect(graded('ultra', { ...GRAPHICS, rays: 1 })).toMatchObject({ rays: 1, shafts: false });
    // Depth of joints needs their slopes, and so does everything that mirrors.
    expect(graded('low', { ...GRAPHICS, stone: 'deep' })).toMatchObject({ detail: 2, deep: true });
    expect(graded('ultra', { ...GRAPHICS, stone: 'flat' })).toMatchObject({ detail: 1, deep: false, bounce: 'sky', mirrors: false });
    expect(graded('low', { ...GRAPHICS, bounce: 'full' })).toMatchObject({ detail: 2, bounce: 'full' });
    expect(graded('ultra', { ...GRAPHICS, bounce: 'sky' }).mirrors).toBe(false);
    // How far one sees is one thing: the edge, the steps to it and the dark belong together.
    const near = graded('ultra', { ...GRAPHICS, far: 'near' });
    expect([near.far, near.lods, near.dark]).toEqual([GRADES.low.far, GRADES.low.lods, GRADES.low.dark]);
  });
  it('say how much of the picture has to be made anew', () => {
    const was = graded('ultra');
    const how = (g: Partial<Graphics>) => change(was, graded('ultra', { ...GRAPHICS, ...g }));
    expect(how({})).toBe('same');
    for (const g of [{ scale: 0.7 }, { fps: 30 }, { shadows: 1024 }, { shadowFar: 60 }, { bounce: 'off' }, { bounce: 'sky' }, { ao: 'off' }, { ao: 'light' }, { sharp: 2 }, { edges: 'fxaa' }, { edges: 'off' }, { grain: 0 }, { vignette: 1 }] as const) expect(how(g), JSON.stringify(g)).toBe('live');
    for (const g of [{ plants: 0.2 }, { rays: 1 }, { far: 'near' }] as const) expect(how(g), JSON.stringify(g)).toBe('place');
    for (const g of [{ shadows: 0 }, { stone: 'slopes' }, { stone: 'flat' }] as const) expect(how(g), JSON.stringify(g)).toBe('stage');
    expect(change(was, graded('high'))).toBe('stage');
    expect(change(graded('balanced'), graded('balanced', { ...GRAPHICS, ao: 'light' }))).toBe('stage');
  });
  it('are kept in this browser and come back', () => {
    const wish: Graphics = { scale: 0.8, fps: 144, shadows: 1024, shadowFar: 50, bounce: 'sky', ao: 'light', stone: 'slopes', sharp: 4, rays: 2, plants: 0.4, far: 'far', edges: 'fxaa', grain: 0.1, vignette: 0.9, hitstop: false, meter: true };
    setGraphics(wish);
    expect(cleanGraphics(kept(KEPT.graphics))).toEqual(wish);
  });
  it('are not lost and not believed when what was kept is broken', () => {
    for (const junk of [null, 7, 'x', [], {}, { scale: 'big', fps: 61, shadows: 3000, shadowFar: NaN, bounce: 1, ao: 'much', stone: null, sharp: 3, rays: 9, plants: {}, far: '', edges: true, grain: '1', vignette: null, hitstop: 'no', meter: 1 }]) expect(cleanGraphics(junk)).toEqual(GRAPHICS);
    expect(cleanGraphics({ scale: 9, plants: -4, shadowFar: 1e9, grain: 7, fps: 30, other: 1 })).toEqual({ ...GRAPHICS, scale: 1.5, plants: 0, shadowFar: 70, grain: 1, fps: 30 });
  });
  it('go when a preset is chosen, and what is a matter of taste stays', () => {
    setGraphics({ ao: 'off', scale: 0.6, meter: true, hitstop: false, grain: 0 });
    expect(isOwn(graphics.value)).toBe(true);
    choosePreset('high');
    expect(settings.value.perf.preset).toBe('high');
    expect(graphics.value).toEqual({ ...GRAPHICS, meter: true, hitstop: false, grain: 0 });
    expect(isOwn(graphics.value)).toBe(false);
    expect(cleanGraphics(kept(KEPT.graphics))).toEqual(graphics.value);
    expect(plainly({ ...GRAPHICS, sharp: 2 })).toEqual(GRAPHICS);
    patch({ perf: { ...settings.value.perf, preset: 'auto' } });
  });
});

describe('the table of keys', () => {
  const codes = (b: Binds): string[] => ACTIONS.flatMap((a) => b[a]);

  it('has no quarrel in either of the two sets, and forgets no action', () => {
    for (const set of [BINDS, CLASSIC]) {
      expect(clashes(set)).toEqual([]);
      for (const a of ACTIONS) {
        expect(set[a].length, a).toBeLessThanOrEqual(2);
        if (a !== 'climb') expect(set[a].length, a).toBeGreaterThan(0);
      }
      for (const c of codes(set)) expect(refused(c), c).toBeNull();
    }
    expect(BINDS.jump[0]).toBe('Space');
    expect([CLASSIC.roll[0], CLASSIC.jump[0], CLASSIC.sprint[0]]).toEqual(['Space', 'KeyF', 'ShiftLeft']);
    expect(CLASSIC.roll).not.toContain('ShiftLeft');
  });
  it('gives a free key at once', () => {
    const next = bind(BINDS, 'use', 0, 'KeyZ');
    expect(next.use).toEqual(['KeyZ']);
    expect(bind(BINDS, 'use', 1, 'KeyZ').use).toEqual(['KeyE', 'KeyZ']);
    // The same key is not there twice.
    expect(bind(BINDS, 'jump', 0, 'KeyF').jump).toEqual(['KeyF']);
  });
  it('says who has a key already, and takes it only when it is told to', () => {
    expect(holders(BINDS, 'use', 'KeyQ')).toEqual(['special']);
    const both = bind(BINDS, 'use', 0, 'KeyQ');
    expect(both.use).toEqual(['KeyQ']);
    expect(both.special).toEqual([]);
    expect(clashes(both)).toEqual([]);
    expect(holders(BINDS, 'ahead', 'KeyF')).toEqual(['jump']);
  });
  it('lets a pair share a key and nobody else', () => {
    for (const [a, b] of PAIRS) {
      expect(holders({ ...BINDS, [b]: ['KeyZ'] }, a, 'KeyZ')).toEqual([]);
      expect(holders({ ...BINDS, [a]: ['KeyZ'] }, b, 'KeyZ')).toEqual([]);
    }
    const shared = bind(BINDS, 'climb', 0, 'Space');
    expect([shared.climb, shared.jump]).toEqual([['Space'], ['Space', 'KeyF']]);
    expect(clashes({ ...BINDS, use: ['KeyQ'] })).toEqual([{ code: 'KeyQ', actions: ['special', 'use'] }]);
  });
  it('refuses what the browser needs, and says why', () => {
    for (const [code, why] of [['Escape', 'pause'], ['F5', 'browser'], ['F11', 'browser'], ['Tab', 'browser'], ['ControlLeft', 'ctrl'], ['AltRight', 'browser'], ['MetaLeft', 'browser'], ['Digit3', 'numbers'], ['Numpad1', 'numbers'], ['Digit0', 'numbers'], ['', 'unknown'], ['Unidentified', 'unknown']] as const) expect(refused(code), code).toBe(why);
    for (const code of ['KeyZ', 'Mouse4', 'Mouse1', 'Comma', 'Numpad8', 'CapsLock']) expect(refused(code), code).toBeNull();
    for (const l of [en, uk]) for (const why of ['pause', 'browser', 'ctrl', 'numbers', 'unknown'] as const) expect(l.keys.refused[why].length).toBeGreaterThan(8);
  });
  it('can be without a key, and gets its own back', () => {
    const none = unbind(BINDS, 'jump', 0);
    expect(none.jump).toEqual(['KeyF']);
    setHandling({ binds: unbind(none, 'jump', 0) });
    expect(handling.value.binds.jump).toEqual([]);
    resetHandling();
    expect(handling.value).toEqual(HANDLING);
  });
  it('is kept in this browser, and broken words do not break it', () => {
    setHandling({ binds: bind(BINDS, 'use', 1, 'Mouse4'), fov: 90, side: 0, runs: 'toggle', strikes: 'toggle', climbs: 'always', dodges: 'aim', invert: true, mouseX: 2, rests: 0.3 });
    expect(cleanHandling(kept(KEPT.handling))).toEqual(handling.value);
    for (const junk of [null, 1, 'x', [], { binds: 5 }, { binds: { jump: 'Space', use: [1, null, 'Escape'], fly: ['KeyJ'] }, fov: 'wide', side: 4, runs: 1, climbs: 'x', dodges: [], invert: 1 }]) {
      const c = cleanHandling(junk);
      expect(Object.keys(c.binds).sort()).toEqual([...ACTIONS].sort());
      expect({ ...c, binds: null }).toEqual({ ...HANDLING, binds: null });
      for (const a of ACTIONS) if (a !== 'climb') expect(c.binds[a].length, a).toBeGreaterThan(0);
      expect(clashes(c.binds)).toEqual([]);
    }
    expect(cleanHandling({ fov: 300, arm: 0, mouseX: -2, thumbs: 99, rests: 1 })).toMatchObject({ fov: 105, arm: 0.6, mouseX: 0.1, thumbs: 1.6, rests: 0.5 });
    // Two who got the same key by hand: the first one keeps it, the other has its own again if that is free.
    const twice = cleanHandling({ binds: { ...BINDS, special: ['KeyZ'], use: ['KeyZ'] } });
    expect(clashes(twice.binds)).toEqual([]);
    expect(twice.binds.special).toEqual(['KeyZ']);
    expect(twice.binds.use).toEqual(['KeyE']);
    // Taken away on purpose stays taken away.
    expect(cleanHandling({ binds: { ...BINDS, auto: [] } }).binds.auto).toEqual([]);
  });
});

describe('the hands', () => {
  const press = (c: Controls, ...codes: string[]): void => codes.forEach((q) => c.key(q, true));
  const fresh = (more: Partial<typeof HANDLING> = {}): Controls => {
    const c = new Controls();
    c.hand = { ...HANDLING, ...more };
    return c;
  };

  it('hear every key of both sets', () => {
    const deed: Record<ActionId, (c: Controls, heard: string[]) => unknown> = {
      ahead: (c) => c.read().z > 0, back: (c) => c.read().z < 0, left: (c) => c.read().x < 0, right: (c) => c.read().x > 0,
      jump: (c) => c.read().jump, roll: (c) => c.read().roll, sprint: (c) => c.read().sprint, climb: (c) => c.read().climb,
      primary: (c) => c.read().primary, heavy: (c) => c.read().heavy, special: (c) => c.read().special, use: (c) => c.read().use, gift: (c) => c.read().gift,
      heal: (c) => c.read().flask === 0, swift: (c) => c.read().flask === 1,
      bag: (_, h) => h.includes('bag'), skills: (_, h) => h.includes('skills'), ways: (_, h) => h.includes('ways'), stones: (_, h) => h.includes('stones'), home: (_, h) => h.includes('home'),
      camera: (_, h) => h.includes('camera'), shoulder: (_, h) => h.includes('shoulder'), auto: (_, h) => h.includes('auto'), pause: (_, h) => h.includes('pause'),
    };
    for (const set of [BINDS, CLASSIC, { ...BINDS, climb: ['KeyZ'] }]) for (const a of ACTIONS) for (const code of set[a]) {
      const c = fresh({ binds: set });
      const heard: string[] = [];
      c.heard = (t) => void heard.push(t);
      expect(c.ours(code), code).toBe(true);
      press(c, code);
      expect(deed[a](c, heard), `${a} ${code}`).toBe(true);
    }
    expect(fresh().ours('KeyJ')).toBe(false);
  });
  it('dodge at once with Shift and run as long as it is held', () => {
    const c = fresh();
    press(c, 'KeyW', 'ShiftLeft');
    const w = c.read();
    expect([w.roll, w.sprint]).toEqual([true, true]);
    const later = c.read();
    expect([later.roll, later.sprint]).toEqual([false, true]);
    c.key('ShiftLeft', false);
    expect(c.read().sprint).toBe(false);
  });
  it('tell how long jump is held', () => {
    const c = fresh();
    press(c, 'Space');
    expect([c.read().held, c.read().jump]).toEqual([true, false]);
    c.key('Space', false);
    expect(c.read().held).toBe(false);
  });
  it('run on and strike on after one press, when that is wished', () => {
    const c = fresh({ runs: 'toggle', strikes: 'toggle' });
    press(c, 'KeyW', 'ShiftRight');
    c.key('ShiftRight', false);
    expect(c.read().sprint).toBe(true);
    press(c, 'ShiftRight');
    c.key('ShiftRight', false);
    expect(c.read().sprint).toBe(false);
    press(c, 'ShiftRight');
    c.key('ShiftRight', false);
    // Whoever stands still has stopped running.
    c.key('KeyW', false);
    expect(c.read().sprint).toBe(false);
    press(c, 'KeyW');
    expect(c.read().sprint).toBe(false);
    // The key that dodges as well only starts to run: a dodge in the middle of a run does not end it.
    press(c, 'ShiftLeft');
    c.key('ShiftLeft', false);
    press(c, 'ShiftLeft');
    c.key('ShiftLeft', false);
    expect(c.read().sprint).toBe(true);
    press(c, 'Mouse0');
    c.key('Mouse0', false);
    expect([c.read().primary, c.read().primary]).toEqual([true, true]);
    press(c, 'Mouse0');
    c.key('Mouse0', false);
    expect(c.read().primary).toBe(false);
  });
  it('turn the view as fast, as smoothly and in the way it is wished', () => {
    const turned = (more: Partial<typeof HANDLING>): { x: number; y: number } => {
      const c = fresh(more);
      c.turning = true;
      c.swing(100, 50);
      const w = c.read(1 / 60);
      return { x: w.lookX, y: w.lookY };
    };
    const was = turned({});
    expect(turned({ mouseX: 2 }).x).toBeCloseTo(was.x * 2);
    expect(turned({ mouseX: 2 }).y).toBeCloseTo(was.y);
    expect(turned({ mouseY: 0.5 }).y).toBeCloseTo(was.y / 2);
    expect(turned({ invert: true }).y).toBeCloseTo(-was.y);
    const c = fresh({ soft: 1 });
    c.swing(100, 0);
    const steps = Array.from({ length: 90 }, () => c.read(1 / 60).lookX);
    expect(steps[0]!).toBeLessThan(was.x * 0.5);
    expect(steps[0]!).toBeGreaterThan(steps[5]!);
    expect(steps.reduce((a, b) => a + b, 0)).toBeCloseTo(was.x, 4);
  });
  it('have a middle in which a stick rests, as large as it is wished', () => {
    const stick = (more: Partial<typeof HANDLING>, x: number): number => fresh(more).leaned({ axes: [x, 0, 0, 0], buttons: [] }).x;
    expect(stick({ padRests: 0.4 }, 0.3)).toBe(0);
    expect(stick({ padRests: 0.1 }, 0.3)).toBeGreaterThan(0);
    expect(stick({ padRests: 0.4 }, 1)).toBeCloseTo(1);
  });
  it('let go of everything', () => {
    const c = fresh({ runs: 'toggle', strikes: 'toggle' });
    press(c, 'KeyW', 'ShiftRight', 'Mouse0', 'Space');
    c.clear();
    expect(c.read()).toMatchObject({ x: 0, z: 0, sprint: false, primary: false, held: false, jump: false });
  });
});

describe('the names of keys', () => {
  it('are short, in the language that is on, and follow the table', () => {
    patch({ lang: 'en' });
    expect([keyName('jump'), keyName('use'), keyName('primary'), keyName('heavy'), keyName('climb')]).toEqual(['Space', 'E', 'LMB', 'RMB', '']);
    setHandling({ binds: bind(BINDS, 'use', 0, 'KeyZ') });
    expect(keyName('use')).toBe('Z');
    expect(keysOf('jump')).toEqual(['Space', 'F']);
    patch({ lang: 'uk' });
    expect([keyName('jump'), keyName('primary'), capName('ArrowUp')]).toEqual(['Пробіл', 'ЛКМ', '↑']);
    for (const lang of ['en', 'uk'] as const) {
      patch({ lang });
      for (const set of [BINDS, CLASSIC]) for (const c of ACTIONS.flatMap((a) => set[a])) {
        expect(capName(c).length, c).toBeGreaterThan(0);
        expect(capName(c).length, c).toBeLessThanOrEqual(6);
      }
    }
  });
  it('say what every action is in both languages', () => {
    for (const a of ACTIONS) for (const l of [en, uk]) expect(l.keys.actions[a]?.length, a).toBeGreaterThan(1);
    const shape = (o: object): string => Object.entries(o).map(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? `${k}{${shape(v as object)}}` : k)).sort().join(',');
    expect(shape(uk)).toBe(shape(en));
  });
});

describe('changing the picture in the middle of a run', () => {
  it('paints the stone again only when it would come out another way', () => {
    const suits = (was: Partial<Graphics>, now: Partial<Graphics>): boolean => Store.prototype.suits.call({ grade: graded('high', { ...GRAPHICS, ...was }) } as unknown as Store, graded('high', { ...GRAPHICS, ...now }));
    expect(suits({}, { shadows: 0 })).toBe(true);
    expect(suits({}, { rays: 3 })).toBe(true);
    expect(suits({ stone: 'slopes' }, { stone: 'flat' })).toBe(false);
  });
  it('never reads the picture it is drawing into, whatever becomes of the edges', () => {
    for (const edges of ['msaa', 'off', 'fxaa'] as const) {
      const g = graded('high', { ...GRAPHICS, edges });
      const u = shared(g);
      let into: WebGLRenderTarget | null = null;
      const read: string[] = [];
      const r = {
        domElement: { width: 0, height: 0 }, getContextAttributes: () => ({ antialias: false }), setPixelRatio() {}, setSize() {}, clear() {}, setClearAlpha() {}, initRenderTarget() {},
        properties: { get: () => ({}) }, state: { bindFramebuffer() {} }, getContext: () => ({ blitFramebuffer: () => read.push('kept') }),
        setRenderTarget: (t: WebGLRenderTarget | null) => void (into = t),
        render(what: unknown) {
          // Several dots for one: three.js keeps what is drawn apart from what is read.
          if (what === scene && !into?.samples) read.push(u.uDepth!.value === into?.depthTexture || u.uBehind!.value === into?.texture ? 'itself' : 'another');
        },
      };
      const scene = new Scene();
      const p = new Pipeline(r as unknown as WebGLRenderer, g, planOf(pick(FRESH, 'high'), 'high'), u);
      p.resize(320, 180);
      p.render(scene, new PerspectiveCamera(), { glow: 1, wound: 0, bends: null, air: 0, blow: 0, grain: 1, edges: 0.5 });
      // The solid world reads nothing of it. What one sees through comes second.
      expect(read, edges).toEqual(edges === 'msaa' ? [] : ['itself', 'kept', 'another']);
    }
  });
  it('is measured twice a second, and not while the page slept', () => {
    const meter = new Meter();
    let asked = 0;
    const calls = (): number => (asked++, 200);
    for (let i = 0; i < 200; i++) meter.frame(10, calls);
    // Nobody looks: nothing is counted.
    expect(asked).toBe(0);
    const at = { textContent: '' };
    meter.at = at as unknown as HTMLElement;
    for (let i = 0; i < 100; i++) meter.frame(10, calls);
    expect(asked).toBe(2);
    expect(at.textContent).toMatch(/100.+10.0.+200/);
    at.textContent = '';
    meter.frame(60000, calls);
    expect(at.textContent).toBe('');
  });
});
