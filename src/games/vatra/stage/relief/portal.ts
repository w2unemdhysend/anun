import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Mesh, OneFactor, OneMinusSrcAlphaFactor, Sphere, Vector3, type ShaderMaterial } from 'three';
import type { Uniforms } from '../../rendering/shared';
import type { Building } from '../../rendering/scenery';
import type { Slices } from '../../rendering/slices';
import { luck } from '../../world/chance';
import type { Place } from '../../world/plan';
import { passingsOf, portalOf, spanOf, type Passing, type Portal } from '../../world/transitions';
import { GATEWAY } from '../glsl-gate';
import { boulder } from './fronts';
import { CRAFT } from './lands';
import { Mass } from './mass';

/** What moves about an arch between two lands (gates.ts builds the arch): the veil in it, and the stones that have come loose and circle. */
export function* portals(ctx: Building, stone: (zone: 0 | 1, more: Uniforms) => ShaderMaterial): Slices {
  const p = ctx.place;
  for (const q of passingsOf(p)) {
    if (q.kind !== 'portal') continue;
    const at = portalOf(p, q, ...spanOf(p, q));
    const tide = { value: luck(p.seed, 1, 711) * 50 };
    const veil = new Mesh(ctx.own(film(q, at)), ctx.lit(GATEWAY, { uTide: tide, uHues: { value: [new Vector3(0.62, 0.55, 1.35), new Vector3(0.12, 0.42, 0.95)] } }, [], { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, side: DoubleSide }));
    ctx.add(veil, { order: 4, culled: true });
    const zone = p.from === 'astral' ? 1 : 0;
    const middle = new Vector3(q.x + q.nz * at.a, at.foot, q.z - q.nx * at.a);
    const stones = new Mesh(ctx.own(loose(p, q, at, ctx.grade.fine, middle)), stone(zone, { uTide: tide, uRing: { value: middle }, uAlong: { value: new Vector3(q.nz, 0, -q.nx) }, uOut: { value: new Vector3(q.nx, 0, q.nz) } }));
    ctx.add(stones, { culled: true });
    const { uCalm } = ctx.uniforms;
    ctx.each((dt) => void (tide.value += dt * (uCalm!.value ? 0.3 : 1)));
    yield;
  }
}

/** The arch from foot to foot, and from every point of it to the middle of the threshold. */
function film(q: Passing, at: Portal): BufferGeometry {
  const line: [number, number][] = [];
  const low = q.y - 0.1;
  for (let n = 0; n < 4; n++) line.push([at.a - at.half, low + ((at.foot - low) * n) / 4]);
  const N = 40;
  for (let n = 0; n <= N; n++) {
    const t = Math.PI * (1 - n / N);
    line.push([at.a + Math.cos(t) * at.half, at.foot + Math.sin(t) * (at.top - at.foot)]);
  }
  for (let n = 3; n >= 0; n--) line.push([at.a + at.half, low + ((at.foot - low) * n) / 4]);
  const [pos, more, idx]: [number[], number[], number[]] = [[], [], []];
  const STEPS = [-0.06, 0.12, 0.35, 0.8, 1.5, 2.6];
  let far = 0;
  for (const [i, [a, h]] of line.entries()) {
    if (i) far += Math.hypot(a - line[i - 1]![0], h - line[i - 1]![1]);
    const [da, dh] = [at.a - a, low - h];
    const l = Math.hypot(da, dh);
    for (const [n, s] of [...STEPS, l].entries()) {
      const k = Math.min(1, s / l);
      const [e, y] = [a + da * k, h + dh * k];
      pos.push(q.x + q.nz * e, y, q.z - q.nx * e);
      more.push(far, Math.min(s, l), y - q.y);
      if (i && n) {
        const c = i * (STEPS.length + 1) + n;
        const b = c - STEPS.length - 1;
        idx.push(b - 1, b, c, b - 1, c, c - 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3));
  g.setAttribute('aAt', new BufferAttribute(Float32Array.from(more), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** All loose stones in one mesh. Each lies around zero; aOrbit: half axes of its way, where on it, how fast. aSway: how far before the arch, how much it goes up and down. */
function loose(p: Place, q: Passing, at: Portal, fine: number, middle: Vector3): BufferGeometry {
  const m = new Mass(0, false);
  const orbit: number[] = [];
  const sway: number[] = [];
  const seed = p.seed + Math.round(q.x);
  const moss = CRAFT.astral.mossy;
  const put = (r: number, built: boolean, n: number, way: readonly number[], off: readonly number[]): void => {
    const from = m.n;
    boulder(m, 0, 0, 0, r, seed + n * 19, built, moss * luck(seed, n, 712), Math.max(2, fine));
    for (let i = from; i < m.n; i++) {
      orbit.push(...way);
      sway.push(...off);
    }
  };
  // The stones of the arch that are missing hang near the place they had.
  const [g0, g1] = at.gone;
  for (let n = 0; n < 4; n++) {
    const t = Math.PI * (1 - (g0 + ((n + 0.5) / 4) * (g1 - g0)));
    const out = 0.5 + 0.35 * luck(seed, n, 713);
    put(0.42, true, n, [at.half + out, at.top - at.foot + out, t, 0], [(luck(seed, n, 714) - 0.5) * 0.9, 0.07 + 0.08 * luck(seed, n, 715)]);
  }
  const many = fine > 1 ? 16 : 9;
  for (let n = 0; n < many; n++) {
    const g = luck(seed, n, 716);
    const wide = 1.35 + 1.1 * luck(seed, n, 717);
    put(0.1 + 0.34 * g * g, luck(seed, n, 718) < 0.3, n + 10, [at.half + wide, at.top - at.foot + wide * 0.8, ((n + 0.6 * luck(seed, n, 719)) / many) * 6.2832, 0.045 + 0.05 * (1 - g)], [(luck(seed, n, 720) < 0.5 ? -1 : 1) * (0.95 + 0.7 * luck(seed, n, 721)), 0.12]);
  }
  const g = m.geometry();
  g.setAttribute('aOrbit', new BufferAttribute(Float32Array.from(orbit), 4));
  g.setAttribute('aSway', new BufferAttribute(Float32Array.from(sway), 2));
  g.boundingSphere = new Sphere(middle, at.half + 4);
  return g;
}
