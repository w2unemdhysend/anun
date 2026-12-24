import { describe, expect, it } from 'vitest';
import { BOARD } from './boards';
import { furniture, onRail, type Kit } from './furniture';
import { FRESH, planOf } from '../perf/tiers';
import { FORMS, FORM_ID, OUTLINE, rimOf, reach } from './outline';
import { THEMES } from './palette';
import { Mesh } from 'three';

const TURN = Math.PI * 2;
const around = Array.from({ length: 720 }, (_, i) => (i / 720) * TURN);

describe('the outline of a table', () => {
  it.each(FORMS)('%s closes, has no jumps, and its edge is where both sides say it is', (form) => {
    for (const a of around) {
      const k = reach(form, a);
      expect(rimOf(form, Math.cos(a) * k, Math.sin(a) * k)).toBeCloseTo(1, 5);
      // Twice as far out is twice the number: the picture on a table can follow the edge inwards.
      expect(rimOf(form, Math.cos(a) * k * 0.5, Math.sin(a) * k * 0.5)).toBeCloseTo(0.5, 5);
      expect(Math.abs(reach(form, a + TURN / 720) - k)).toBeLessThan(0.02);
    }
    expect(reach(form, 0)).toBeCloseTo(reach(form, TURN), 6);
  });

  it('never cuts into the oval on which the hands stand', () => {
    for (const form of FORMS) for (const a of around) {
      expect(reach(form, a), form).toBeGreaterThan(0.975);
      expect(reach(form, a), form).toBeLessThan(1.3);
    }
  });

  it('is the same sum on the graphics card', () => {
    // The shader's own text, read as JavaScript.
    const body = /float rimOf\(vec2 q\) \{([\s\S]*?)\n\}/.exec(OUTLINE)![1]!
      .replace(/vec2 a = abs\(q\);/, 'const ax = Math.abs(x), ay = Math.abs(z);')
      .replace(/a\.x/g, 'ax')
      .replace(/a\.y/g, 'ay')
      .replace(/q\.x/g, 'x')
      .replace(/q\.y/g, 'z')
      .replace(/length\(q\)/g, 'Math.hypot(x, z)')
      .replace(/float t/, 'const t')
      .replace(/atan\(/g, 'Math.atan2(')
      .replace(/\b(pow|max|sin)\(/g, 'Math.$1(');
    const shader = new Function('uForm', 'x', 'z', body) as (form: number, x: number, z: number) => number;
    for (const form of FORMS) for (const a of around) expect(shader(FORM_ID[form], Math.cos(a) * 0.8, Math.sin(a) * 0.8)).toBeCloseTo(rimOf(form, Math.cos(a) * 0.8, Math.sin(a) * 0.8), 3);
  });
});

describe('the places to play', () => {
  it('are not all round tables', () => {
    const forms = THEMES.map((id) => BOARD[id].form ?? 'oval');
    expect(new Set(forms).size).toBe(FORMS.length);
    expect(forms.filter((f) => f !== 'oval').length).toBeGreaterThan(5);
  });

  it('take players out of the room: onto grass, water, and up into the air', () => {
    for (const id of ['glade', 'camp', 'raft', 'carpet'] as const) expect(THEMES).toContain(id);
    expect(BOARD.glade.floor!.art).toBe('grass');
    expect(BOARD.camp.floor!.art).toBe('grass');
    expect(BOARD.raft.floor!.art).toBe('lake');
    expect(BOARD.carpet.floor).toBeNull();
    // A blanket lies on the ground; nobody sits at a table there.
    expect(BOARD.glade.floor!.drop).toBeLessThan(0.3);
    expect(BOARD.glade.rail.high).toBeLessThan(0.1);
  });

  const kit = { plan: { ...planOf({ ...FRESH, preset: 'ultra' }, 'ultra'), tex: 0 }, room: null, uniforms: { bLine: { value: null }, uExtent: { value: null } } } as unknown as Kit;
  it.each(THEMES)('%s: the rail runs all the way round, right outside the cloth', (id) => {
    const board = BOARD[id];
    const oval = { x: 5.7, z: 4.3, form: board.form };
    const rail = furniture(board, oval, kit).children[0] as Mesh;
    const p = rail.geometry.getAttribute('position');
    let [least, most] = [9, 0];
    for (let i = 0; i < p.count; i++) {
      expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))).toBe(true);
      const r = rimOf(board.form ?? 'oval', p.getX(i) / oval.x, p.getZ(i) / oval.z);
      least = Math.min(least, r);
      most = Math.max(most, r);
    }
    expect(least).toBeGreaterThan(0.95);
    expect(most).toBeLessThan(1.35);
    for (const a of around) {
      const [x, z] = onRail(oval, a, 0);
      expect(rimOf(board.form ?? 'oval', x / oval.x, z / oval.z)).toBeCloseTo(1, 4);
    }
  });
});
