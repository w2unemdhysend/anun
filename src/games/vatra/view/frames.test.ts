import { describe, expect, it } from 'vitest';
import { BRAZIERS, CLASSES, FOES, HEARTH, PILLARS } from '../types';
import { boxOf, foeStep, heroStep, shine, sideOf, spanOf, SHEETS, strideOf, THINGS } from './frames';

const deg = (d: number) => (d * Math.PI) / 180;

describe('which side of a figure is seen', () => {
  it('finds the nearest of eight sides, whatever the angle', () => {
    expect(sideOf(deg(90), 8)).toEqual({ line: 0, flip: false });
    expect(sideOf(deg(50), 8)).toEqual({ line: 1, flip: false });
    expect(sideOf(deg(-3), 8)).toEqual({ line: 2, flip: false });
    expect(sideOf(deg(180), 8)).toEqual({ line: 6, flip: false });
    expect(sideOf(deg(-180), 8)).toEqual({ line: 6, flip: false });
    expect(sideOf(deg(135 + 720), 8)).toEqual({ line: 7, flip: false });
  });
  it('mirrors the right side for the left one when there are only five', () => {
    expect(sideOf(deg(180), 5)).toEqual({ line: 2, flip: true });
    expect(sideOf(deg(135), 5)).toEqual({ line: 1, flip: true });
    expect(sideOf(deg(-135), 5)).toEqual({ line: 3, flip: true });
    expect(sideOf(deg(-90), 5)).toEqual({ line: 4, flip: false });
  });
  it('does not break on a face that is no number', () => {
    expect(sideOf(Number.NaN, 5)).toEqual({ line: 0, flip: false });
  });
});

describe('which step of a figure is seen', () => {
  it('stands, walks through all eight steps and strikes', () => {
    expect(heroStep({ moving: false, phase: 0.4, swing: 99, cast: 99, cls: 'warrior' })).toBe(0);
    const walk = Array.from({ length: 8 }, (_, i) => heroStep({ moving: true, phase: i / 8 + 0.01, swing: 99, cast: 99, cls: 'warrior' }));
    expect(walk).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(heroStep({ moving: true, phase: 0, swing: 0, cast: 99, cls: 'warrior' })).toBe(9);
    expect(heroStep({ moving: true, phase: 0, swing: 0.24, cast: 99, cls: 'warrior' })).toBeGreaterThan(10);
    expect(heroStep({ moving: true, phase: 0, swing: 5, cast: 0.05, cls: 'warrior' })).toBe(9);
  });
  it('does not wave the staff of a cleric with every beat of the light', () => {
    expect(heroStep({ moving: false, phase: 0, swing: 0.05, cast: 99, cls: 'cleric' })).toBe(0);
    expect(heroStep({ moving: false, phase: 0, swing: 0.05, cast: 0.1, cls: 'cleric' })).toBeGreaterThan(8);
  });
  it('raises the arm of the dead before the wound and lets it fall with it', () => {
    expect(foeStep('bones', { phase: 0, swing: 0.01, lift: 0.35, still: false })).toBe(8);
    expect(foeStep('bones', { phase: 0, swing: 0.34, lift: 0.35, still: false })).toBe(9);
    expect(foeStep('bones', { phase: 0, swing: 0.44, lift: 0.35, still: false })).toBe(11);
    expect(foeStep('bones', { phase: 0.99, swing: 2, lift: 0.35, still: false })).toBe(7);
  });
  it('lets an archer stand while it aims', () => {
    expect(foeStep('archer', { phase: 0.3, swing: 0.2, lift: 0.5, still: false })).toBe(8);
    expect(foeStep('archer', { phase: 0.3, swing: 9, lift: 0.5, still: true })).toBe(8);
    expect(foeStep('archer', { phase: 0.3, swing: 9, lift: 0.5, still: false })).toBe(2);
  });
  it('never leaves the sheet', () => {
    for (const kind of FOES) {
      for (let swing = 0; swing < 3; swing += 0.05) for (const phase of [0, 0.5, 0.999, 1, -0.2, 17.3]) {
        const step = foeStep(kind, { phase, swing, lift: 0.4, still: false });
        for (const face of [0, 1, 2, 3, 4, 5]) expect(boxOf(kind, step, sideOf(face, SHEETS[kind].sides).line)).toHaveLength(6);
      }
    }
    for (const cls of CLASSES) for (let i = 0; i < 14; i++) for (let line = 0; line < 8; line++) expect(boxOf(cls, i, line)[2]).toBeGreaterThan(20);
  });
  it('walks with steps as long as the way', () => {
    expect(strideOf('morok')).toBeGreaterThan(strideOf('bones'));
    expect(strideOf('crawler')).toBeLessThan(strideOf('bones'));
  });
});

describe('the vault', () => {
  it('puts something where every block is, about as wide as the block', () => {
    expect(THINGS).toHaveLength(PILLARS.length + BRAZIERS.length + 1);
    for (const [x, z] of PILLARS) expect(THINGS.some((t) => t.x === x && t.z === z)).toBe(true);
    for (const t of THINGS) {
      const [, , w] = SHEETS.props.boxes[t.box]!;
      const half = w / SHEETS.props.dense / 2;
      const r = [...PILLARS, [0, 0, HEARTH] as const].find(([x, z]) => x === t.x && z === t.z)?.[2];
      if (r) expect(Math.abs(half - r), t.name).toBeLessThan(0.36);
    }
  });
});

describe('how much is seen', () => {
  it('shows 14 metres on a wide screen, and enough to both sides on a tall one', () => {
    const wide = spanOf(1920, 1080);
    expect(wide.h * 2).toBeCloseTo(14);
    expect(wide.w / wide.h).toBeCloseTo(16 / 9);
    const tall = spanOf(390, 844);
    expect(tall.w * 2).toBeGreaterThan(9);
    expect(tall.w / tall.h).toBeCloseTo(390 / 844);
    const flat = spanOf(844, 390);
    expect(flat.h * 2).toBeGreaterThan(10);
    expect(flat.h * 2).toBeLessThan(14);
  });
});

describe('the light', () => {
  it('is bright near the fire, still there at its edge and gone behind it', () => {
    expect(shine(0, 10)).toBeGreaterThan(1);
    expect(shine(8, 10)).toBeGreaterThan(0.2);
    expect(shine(8, 10)).toBeLessThan(shine(4, 10));
    expect(shine(12, 10)).toBe(0);
    expect(shine(1, 0)).toBe(0);
  });
});
