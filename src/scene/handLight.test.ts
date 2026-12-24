import { Color, ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { FRESH, pick, planOf } from '../perf/tiers';
import { cardMaterial } from './cardMesh';
import { sceneLight } from './handLight';
import { HIGHLIGHTS, markOf } from './highlight';
import { SUITS, THEME, THEMES } from './palette';
import { showOf } from './show';

const hue = (c: string): number => new Color(c).getHSL({ h: 0, s: 0, l: 0 }).h * 360;
const warm = (c: string): boolean => hue(c) < 60 || hue(c) > 330;
const cool = (c: string): boolean => hue(c) > 170 && hue(c) < 265;

describe('the light on the own hand', () => {
  it.each(THEMES)('comes from the board: %s', (id) => {
    const l = sceneLight(id, null);
    for (const c of [l.key, l.air, l.floor, l.rims[0], l.rims[1], l.bounce]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(l.bounce).toBe(THEME[id].idle.line);
    expect(Math.hypot(...l.from)).toBeCloseTo(1, 5);
    expect(l.from[1]).toBeGreaterThan(0);
    expect(l.flicker).toBeGreaterThanOrEqual(0);
    expect(l.flicker).toBeLessThanOrEqual(1);
  });

  it('is different at every table', () => {
    const all = THEMES.map((id) => JSON.stringify(sceneLight(id, 0)));
    expect(new Set(all).size).toBe(THEMES.length);
  });

  it('has the mood of the place', () => {
    const rain = sceneLight('rain', null);
    expect(warm(rain.rims[0])).toBe(true);
    expect(cool(rain.rims[1])).toBe(true);
    expect(cool(rain.air)).toBe(true);
    const tavern = sceneLight('tavern', null);
    expect(tavern.rims.every(warm)).toBe(true);
    expect(tavern.flicker).toBeGreaterThan(0.5);
    const orbital = sceneLight('orbital', null);
    expect(orbital.rims.every(cool)).toBe(true);
    expect(orbital.flicker).toBe(0);
    const arcade = sceneLight('arcade', null);
    expect(cool(arcade.rims[0])).toBe(true);
    expect(hue(arcade.rims[1])).toBeGreaterThan(290);
  });

  it.each(THEMES)('takes on the colour in play at %s and nothing else changes', (id) => {
    const idle = sceneLight(id, null);
    SUITS.forEach((_, suit) => {
      const l = sceneLight(id, suit);
      expect(l.bounce).toBe(THEME[id].suits[suit as 0]!.line);
      expect({ ...l, bounce: '' }).toEqual({ ...idle, bounce: '' });
    });
  });
});

describe('the highlight of playable cards', () => {
  it('has three steps, from no light to plenty', () => {
    const halo = HIGHLIGHTS.map((h) => markOf(h, 0).halo);
    expect(halo[0]).toBe(0);
    expect(halo[1]!).toBeGreaterThan(0);
    expect(halo[2]!).toBeGreaterThan(halo[1]! * 1.5);
  });

  it('is softer and does not pulse in Eye-Comfort', () => {
    for (const h of ['subtle', 'vivid'] as const) {
      expect(markOf(h, 1).halo).toBeLessThan(markOf(h, 0).halo);
      expect(markOf(h, 1).halo).toBeGreaterThan(0);
      expect(markOf(h, 1).pulse).toBe(0);
    }
  });

  it('does not know the glow of the arena, which still goes from nothing to full', () => {
    const plan = planOf(pick(FRESH, 'ultra'), 'high');
    const arena = [0, 0.5, 1].map((glow) => showOf(plan, glow, 0).bloom);
    expect(arena[0]).toBe(0);
    expect(arena[2]!).toBeGreaterThan(arena[1]!);
  });
});

/** The fragment shader of a card as the GPU gets it: with the branches of the other kinds of card left out. */
function shaderOf(coat: boolean, lacquer: boolean, held: boolean): string {
  const m = cardMaterial(lacquer, coat, held);
  const base = lacquer ? ShaderLib.standard : ShaderLib.lambert;
  const s = { uniforms: {}, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader };
  m.onBeforeCompile(s as never, null as never);
  const defines = (m.defines ?? {}) as Record<string, unknown>;
  const out: string[] = [];
  const open: { on: boolean; ours: boolean }[] = [];
  for (const line of s.fragmentShader.split('\n')) {
    const rule = /^\s*#(ifdef|ifndef|if|else|elif|endif)\b\s*(.*)$/.exec(line);
    if (!rule) {
      if (open.every((o) => o.on)) out.push(line);
      continue;
    }
    const [, word, test = ''] = rule;
    const ours = /HELD|COAT/.test(test);
    if (word === 'endif') open.pop();
    else if (word === 'else') open.at(-1)!.on = !open.at(-1)!.ours || !open.at(-1)!.on;
    else if (word !== 'elif') {
      const known = (name: string): boolean => name in defines;
      const deep = />\s*(\d)/.exec(test);
      const on = !ours || (word === 'ifdef' ? known(test.trim()) : word === 'ifndef' ? !known(test.trim()) : (/defined\(HELD\)|^HELD/.test(test) && known('HELD') && (!deep || Number(defines.HELD) > Number(deep[1]))) || (/defined\(COAT\)/.test(test) && known('COAT')));
      open.push({ on, ours });
    }
  }
  return out.filter((l) => !/^\s*(uniform|\/\/)/.test(l)).join('\n');
}

describe.each([['Ultra-Lite and Low', false, false], ['Balanced', true, false], ['High and Ultra', true, true]] as const)('cards on %s', (_, lacquer, coat) => {
  it('take no glow of the arena into the own hand, only its own highlight', () => {
    const hand = shaderOf(coat, lacquer, true);
    expect(hand).not.toContain('uGlowK');
    expect(hand).toContain('uHalo');
    expect(hand).toMatch(/unfilm\(gl_FragColor\.rgb\), 0\.0\)/);
  });

  it('lay no white over the print of the own hand', () => {
    const hand = shaderOf(coat, lacquer, true).split('\n');
    // Whatever shines on the face makes the print itself brighter. Light of its own colour stays on the rounded edge.
    for (const l of hand.filter((x) => x.includes('totalEmissiveRadiance +='))) expect(l).toMatch(/\bart\b|bevel|inset/);
    for (const l of hand.filter((x) => /^\s*art = /.test(x))) expect(l).not.toMatch(/\+ uBounce/);
    if (!lacquer) return;
    for (const part of ['directSpecular', 'indirectSpecular']) expect(hand.find((x) => x.includes(`reflectedLight.${part} *=`)), part).toContain('bevel');
  });

  it('keep their full colours in the shade', () => {
    const hand = shaderOf(coat, lacquer, true).split('\n');
    const shaded = hand.filter((x) => /art = .*\bshade\)/.test(x));
    expect(shaded).toHaveLength(1);
    expect(shaded[0]!.slice(0, shaded[0]!.indexOf('shade)'))).not.toContain('grey');
  });

  it('keep following the glow on the table', () => {
    const table = shaderOf(coat, lacquer, false);
    expect(table).toContain('uGlowK');
    expect(table).not.toContain('uHalo');
  });
});
