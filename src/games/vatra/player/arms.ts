import { ground } from '../alchemy/surfaces';
import { wall } from '../combat/works';
import { WAY } from '../items/cards';
import { throwAt, timeOf } from '../physics/flight';
import { pierced } from '../realm/masonry';
import type { Harm, Realm } from '../realm/realm';
import type { Foe, Hero } from '../realm/types';
import { floorAt, openAt, sees } from '../world/ground';
import type { Spot } from '../world/plan';
import type { Skill } from './classes';
import { aloft } from './parkourCombat';
import type { Slot } from './moves';
import type { Brew } from './weave';

/** Where shots leave the hand, above the feet. */
export const HAND = 1.25;
/** A shot that looks for somebody by itself. */
export const SEEKS = -2;
/** How high over the higher end a thrown thing goes, the farther the higher. */
export const arcOver = (far: number): number => 0.5 + far * 0.13;

/** The place a blow is meant for: under the aim, but not farther than the skill reaches. */
export function goal(r: Realm, h: Hero, s: Skill, aim: Spot = h.aim): Spot {
  const [dx, dz] = [aim.x - h.x, aim.z - h.z];
  const d = Math.hypot(dx, dz) || 0.01;
  const k = Math.min(1, s.reach / d);
  // Back towards the hero until there is ground.
  for (let t = k; t > 0.02; t -= 0.04) {
    const [x, z] = [h.x + dx * t, h.z + dz * t];
    const f = floorAt(r.place, x, z);
    if (Number.isFinite(f) && openAt(r.place, x, f + 0.6, z, 0.3)) return { x, y: f, z };
  }
  return { x: h.x, y: h.y, z: h.z };
}

export const muzzle = (h: Hero): Spot => ({ x: h.x + Math.cos(h.yaw) * 0.5, y: h.y + HAND, z: h.z + Math.sin(h.yaw) * 0.5 });
/** The direction from the hand to the aim, up and down as well. */
export function way(h: Hero): Spot {
  const m = muzzle(h);
  const [dx, dy, dz] = [h.aim.x - m.x, h.aim.y - m.y, h.aim.z - m.z];
  const n = Math.hypot(dx, dy, dz);
  // Too close to have a direction: straight ahead.
  if (n < 0.8 || dx * Math.cos(h.yaw) + dz * Math.sin(h.yaw) < 0) return { x: Math.cos(h.yaw), y: 0, z: Math.sin(h.yaw) };
  return { x: dx / n, y: dy / n, z: dz / n };
}

/** The blow itself. In the browser of a guest it only looks like one: `harm` and `blast` leave everybody alone there. */
export function act(r: Realm, h: Hero, skill: Skill, slot: Slot, b: Brew | null): void {
  // Out of the air a primer spreads on its way down.
  const { s, deep } = aloft(r, h, skill);
  const heavy = slot !== 'primary';
  const how = b?.how ?? s.how ?? 'slam';
  const more: Harm = { burn: b?.burn ?? 0, chill: b?.chill ?? 0, wet: b?.wet ?? 0, oil: b?.oil ?? 0, stun: Math.max(b?.stun ?? 0, s.stun ?? 0), heavy, ail: s.ail, lasts: s.lasts, det: s.det, el: how === 'storm' ? 'storm' : how === 'cold' ? 'frost' : how === 'fire' ? 'fire' : undefined };
  const dmg = s.dmg * (b?.dmg ?? 1);
  // A scythe that has grown throws farther as well.
  const long = r.reach(h);
  const push = s.push * (b?.push ?? 1) * (1 + (long - 1) * 1.2);
  const up = s.up + (b?.up ?? 0);

  switch (s.kind) {
    case 'sweep':
    case 'whirl': {
      const half = s.kind === 'whirl' ? Math.PI : (s.half ?? 1);
      const reach = s.reach * long;
      r.tell({ e: 'swing', by: h.id, x: h.x, y: h.y + 1, z: h.z, yaw: h.yaw, reach, half, heavy, swing: h.swing });
      // The vortex takes hold of everybody before the blade does.
      if (h.path === 'whirl' && s.kind === 'whirl') r.pull(h, 8.5, 8, 0.2);
      let first: Foe | null = null;
      for (const f of r.near(h.x, h.z, reach)) {
        const [dx, dz] = [f.x - h.x, f.z - h.z];
        const d = Math.hypot(dx, dz) || 0.01;
        const off = Math.atan2(dz, dx) - h.yaw;
        if (f.y > h.y + 2.4 || f.y + f.h < h.y - 0.8 - deep) continue;
        if (d > f.r + 0.6 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > half + Math.asin(Math.min(1, f.r / d))) continue;
        if (!sees(r.place, h.x, h.y + 1.1, h.z, f.x, f.y + 1, f.z)) continue;
        // Straight blows push where they are aimed, wide ones away from the hero.
        const k = s.kind === 'whirl' ? 1 : 0.45;
        const [px, pz] = [(dx / d) * k + Math.cos(h.yaw) * (1 - k), (dz / d) * k + Math.sin(h.yaw) * (1 - k)];
        r.harm(f, dmg, h, { ...more, dx: px, dz: pz, push: h.path === 'whirl' && s.kind === 'whirl' ? 0 : push, up });
        first ??= f;
      }
      const ahead = { x: h.x + Math.cos(h.yaw) * reach * 0.6, y: h.y, z: h.z + Math.sin(h.yaw) * reach * 0.6 };
      if (b) r.flare(first ? { x: first.x, y: first.y, z: first.z, id: first.id } : { ...ahead, id: -1 }, b, h, s.dmg);
      for (const c of r.barrels) {
        const [dx, dz] = [c.x - h.x, c.z - h.z];
        const d = Math.hypot(dx, dz) || 0.01;
        const off = Math.atan2(dz, dx) - h.yaw;
        if (r.auth && d < reach + c.r && Math.abs(c.y - h.y) < 1.6 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < half + 0.3) r.kick(c, Math.cos(h.yaw), Math.sin(h.yaw), Math.max(420, push), h.id);
      }
      const mid = s.kind === 'whirl' ? h : ahead;
      r.smash(mid.x, h.y, mid.z, reach * (s.kind === 'whirl' ? 1 : 0.6), h);
      if (heavy) r.chip({ x: mid.x, y: h.y + 0.6, z: mid.z }, reach * 0.5, dmg, h);
      break;
    }
    case 'slam': {
      const at = { x: h.x + Math.cos(h.yaw) * s.reach, y: h.y + 0.3, z: h.z + Math.sin(h.yaw) * s.reach };
      const f = floorAt(r.place, at.x, at.z);
      if (!Number.isFinite(f)) Object.assign(at, { x: h.x + Math.cos(h.yaw) * 0.8, z: h.z + Math.sin(h.yaw) * 0.8 });
      else if (h.grounded || h.y - f < 2.5) at.y = f + 0.3;
      r.blast(at, s.r!, dmg, push, up, how === 'wind' ? 'slam' : how, h, more);
      if (b) r.flare({ ...at, id: -1 }, b, h, s.dmg);
      if (how === 'fire') ground(r, 'fire', at, s.r!, h);
      break;
    }
    case 'nova':
      r.tell({ e: 'nova', x: h.x, y: h.y, z: h.z, r: s.r!, how: how === 'steam' ? 'fire' : how, by: h.id });
      r.blast({ x: h.x, y: h.y + 0.6, z: h.z }, s.r!, dmg, push, up, how === 'wind' ? 'slam' : how, h, more);
      if (b) r.flare({ x: h.x, y: h.y, z: h.z, id: -1 }, b, h, s.dmg);
      if (how === 'fire') ground(r, 'fire', h, s.r! * 0.8, h);
      break;
    case 'bolt': {
      const m = muzzle(h);
      const w = way(h);
      // In full focus every arrow is three.
      const three = h.cls === 'ranger' && h.gift > 0 && !s.count;
      // It looks for somebody by itself, but not when one aims at a barrel.
      const home = s.seek && !r.barrels.some((c) => Math.hypot(c.x - h.aim.x, c.y + 0.5 - h.aim.y, c.z - h.aim.z) < 1.1) ? SEEKS : -1;
      const n = three ? 3 : (s.count ?? 1);
      const spread = three ? 0.16 : s.spread!;
      for (let i = 0; i < n; i++) {
        const a = n > 1 ? (i / (n - 1) - 0.5) * spread : 0;
        const [c, d] = [Math.cos(a), Math.sin(a)];
        r.shoot({ by: h.id, look: s.look!, ...m, vx: (w.x * c - w.z * d) * s.speed!, vy: w.y * s.speed!, vz: (w.x * d + w.z * c) * s.speed!, r: s.r!, dmg: s.dmg, push: s.push, up: s.up, pierce: s.pierce ?? 0, blast: 0, fall: 0, life: s.reach / s.speed!, brew: i === n >> 1 ? b : null, home, heavy, bounce: h.path === 'deadeye' ? 3 + WAY.ricochet * h.boon.way : 0, ail: s.ail ?? null, det: !!s.det });
      }
      break;
    }
    case 'lob': {
      const m = muzzle(h);
      const to = goal(r, h, s);
      const v = throwAt(m, to, r.g, arcOver(Math.hypot(to.x - m.x, to.z - m.z)));
      r.shoot({ by: h.id, look: s.look!, ...m, ...v, r: 0.2, dmg: s.dmg, push: s.push, up: s.up, pierce: 0, blast: s.r!, fall: 1, life: 6, brew: b, home: -1, heavy: true, bounce: 0, ail: s.ail ?? null, det: !!s.det });
      break;
    }
    case 'strike': {
      const to = goal(r, h, s);
      r.tell({ e: 'nova', ...to, r: s.r!, how: 'light', by: h.id });
      r.blast({ ...to, y: to.y + 0.6 }, s.r!, dmg, push, up, how === 'wind' ? 'slam' : how, h, more);
      if (b) r.flare({ ...to, id: -1 }, b, h, s.dmg);
      // Whoever stands near it on this side is warded.
      if (s.shield && r.auth) for (const o of r.heroes) if (!o.down && (Math.hypot(o.x - to.x, o.z - to.z) < s.r! + 2 || Math.hypot(o.x - h.x, o.z - h.z) < 7)) o.shield = Math.max(o.shield, s.shield);
      break;
    }
    case 'pool': {
      const to = goal(r, h, s);
      r.tell({ e: 'nova', ...to, r: s.r!, how: s.how ?? 'fire', by: h.id });
      if (s.how === 'force') r.zone(to, 'well', s.r!, 3.4, dmg, 0, h.id, h.path === 'singularity');
      else {
        r.zone(to, s.how === 'oil' ? 'oil' : s.how === 'cold' ? 'cold' : 'light', s.r!, 7, dmg, s.heal ?? 0, h.id);
        if (r.auth && s.how === 'oil' && r.zones.some((z) => z.kind === 'fire' && Math.hypot(z.x - to.x, z.z - to.z) < s.r! + z.r * 0.5)) ground(r, 'fire', to, 1, h);
      }
      for (const f of r.near(to.x, to.z, s.r!)) if (Math.abs(f.y - to.y) < 2) r.harm(f, dmg, h, { ...more, soft: true });
      if (b) r.flare({ ...to, id: -1 }, b, h, s.dmg);
      break;
    }
    case 'leap': {
      r.dives.set(h.id, { s, b });
      if (!h.local) break;
      const to = goal(r, h, s);
      const over = 1.2 + Math.hypot(to.x - h.x, to.z - h.z) * 0.1;
      const v = throwAt(h, to, r.g, over);
      const t = timeOf(h, to, r.g, over);
      Object.assign(h, v, { grounded: false, thrown: t, sure: t });
      h.m.safe = Math.max(h.m.safe, 0.25);
      h.m.act!.long = t + 0.3;
      break;
    }
    case 'chain': {
      const w = way(h);
      const m = muzzle(h);
      let from: Spot = { x: h.x, y: h.y, z: h.z };
      const pts: Spot[] = [m];
      const met = new Set<number>();
      for (let i = 0; i <= s.count!; i++) {
        // The first one is who is aimed at, the others are who stands nearest.
        const reach = i ? 6.5 : s.reach;
        let [best, score] = [null as Foe | null, Infinity];
        for (const f of r.near(from.x, from.z, reach)) {
          const [dx, dy, dz] = [f.x - from.x, f.y + f.h * 0.6 - (i ? from.y + 1 : m.y), f.z - from.z];
          const d = Math.hypot(dx, dy, dz) || 0.01;
          const off = i ? 0 : Math.acos(Math.max(-1, Math.min(1, (dx * w.x + dy * w.y + dz * w.z) / d)));
          if (met.has(f.id) || off > 0.34 + f.r / d || !sees(r.place, from.x, from.y + 1.2, from.z, f.x, f.y + f.h * 0.6, f.z)) continue;
          const q = d + off * 22;
          if (q < score) [best, score] = [f, q];
        }
        if (!best) break;
        met.add(best.id);
        pts.push({ x: best.x, y: best.y + best.h * 0.6, z: best.z });
        const d = Math.hypot(best.x - from.x, best.z - from.z) || 1;
        r.harm(best, dmg * 0.82 ** i, h, { ...more, dx: (best.x - from.x) / d, dz: (best.z - from.z) / d, push, up });
        from = { x: best.x, y: best.y, z: best.z };
      }
      if (pts.length === 1) {
        // Nobody there: it goes out in the air.
        let t = 1;
        while (t < s.reach && openAt(r.place, m.x + w.x * t, m.y + w.y * t, m.z + w.z * t)) t += 0.5;
        const end = { x: m.x + w.x * t, y: m.y + w.y * t, z: m.z + w.z * t };
        pts.push(end);
        r.smash(end.x, end.y - 0.5, end.z, 0.8, h);
        for (const c of r.barrels) if (r.auth && Math.hypot(c.x - end.x, c.z - end.z) < 1.4) r.light(c, 0.1, h.id);
      }
      r.tell({ e: 'chain', pts, by: h.id });
      for (let i = 1; i < pts.length; i++) pierced(r, pts[i - 1]!.x, pts[i - 1]!.y, pts[i - 1]!.z, pts[i]!.x, pts[i]!.y, pts[i]!.z, h.id);
      break;
    }
    case 'dash': {
      const [c, d] = [Math.cos(h.yaw), Math.sin(h.yaw)];
      if (h.local) {
        const v = s.reach / s.long;
        Object.assign(h, { vx: c * v, vz: d * v, thrown: s.long, sure: h.grounded ? 0 : s.long, vy: h.grounded ? 0 : Math.max(0, h.vy) });
        h.m.safe = Math.max(h.m.safe, s.long + 0.08);
      }
      r.tell({ e: 'swing', by: h.id, x: h.x + c * s.reach * 0.5, y: h.y + 1, z: h.z + d * s.reach * 0.5, yaw: h.yaw, reach: s.reach, half: 0.12, heavy: true, swing: h.swing });
      let first: Foe | null = null;
      for (const f of [...r.foes]) {
        const [dx, dz] = [f.x - h.x, f.z - h.z];
        const u = dx * c + dz * d;
        if (f.hp <= 0 || f.act === 'dive' || u < -0.5 || u > s.reach + 1 || Math.abs(dx * d - dz * c) > s.r! * long + f.r || Math.abs(f.y - h.y) > 2.2 || !sees(r.place, h.x, h.y + 1, h.z, f.x, f.y + 1, f.z)) continue;
        r.harm(f, dmg, h, { ...more, dx: c, dz: d, push, up });
        first ??= f;
      }
      if (b && first) r.flare({ x: first.x, y: first.y, z: first.z, id: first.id }, b, h, s.dmg);
      for (let t = 1; t < s.reach; t += 1.6) r.smash(h.x + c * t, h.y, h.z + d * t, 1, h);
      break;
    }
    case 'fissure': {
      // It opens step by step, and everybody it passes is thrown up once.
      const [c, d] = [Math.cos(h.yaw), Math.sin(h.yaw)];
      const met = new Set<number>();
      const [x0, y0, z0] = [h.x, h.y, h.z];
      const steps = Math.round(s.reach / 1.9);
      let y = y0;
      for (let i = 1; i <= steps && r.auth; i++) {
        const [x, z] = [x0 + c * i * 1.9, z0 + d * i * 1.9];
        const f = floorAt(r.place, x, z);
        if (Math.abs(f - y) > 1.7 || !openAt(r.place, x, f + 0.6, z)) break;
        y = f;
        r.after(i * 0.045, () => {
          r.tell({ e: 'boom', x, y: f + 0.2, z, r: s.r!, how, by: h.id });
          for (const o of r.near(x, z, s.r!)) {
            if (met.has(o.id) || Math.abs(o.y - f) > 2) continue;
            met.add(o.id);
            r.harm(o, dmg, h, { ...more, dx: c, dz: d, push, up });
          }
          for (const q of r.barrels) if (Math.hypot(q.x - x, q.z - z) < s.r! + 0.4) r.light(q, 0.1, h.id);
          r.smash(x, f, z, s.r!, h);
          r.chip({ x, y: f + 0.6, z }, s.r!, dmg, h);
          ground(r, 'fire', { x, y: f, z }, s.r! * 0.8, h);
          if (i % 2) r.zone({ x, y: f, z }, 'fire', s.r! * 0.8, 2.6, 13, 0, h.id);
        });
      }
      break;
    }
    case 'rail': {
      const m = muzzle(h);
      const w = way(h);
      let t = 0.6;
      while (t < s.reach && openAt(r.place, m.x + w.x * t, m.y + w.y * t, m.z + w.z * t)) t += 0.3;
      const end = { x: m.x + w.x * t, y: m.y + w.y * t, z: m.z + w.z * t };
      r.tell({ e: 'rail', by: h.id, ...m, tx: end.x, ty: end.y, tz: end.z, how });
      pierced(r, m.x, m.y, m.z, end.x, end.y, end.z, h.id);
      const flat = Math.hypot(w.x, w.z) || 1;
      const touches = (q: { x: number; y: number; z: number; r: number; h: number }): boolean => {
        const u = Math.max(0, Math.min(t, ((q.x - m.x) * w.x + (q.z - m.z) * w.z) / (flat * flat)));
        const y = m.y + w.y * u;
        return Math.hypot(m.x + w.x * u - q.x, m.z + w.z * u - q.z) < q.r + s.r! && y > q.y - 0.3 && y < q.y + q.h + 0.3;
      };
      let last: Spot | null = null;
      for (const f of [...r.foes]) {
        if (f.hp <= 0 || f.act === 'dive' || !touches(f)) continue;
        last = { x: f.x, y: f.y, z: f.z };
        r.harm(f, dmg, h, { ...more, dx: w.x / flat, dz: w.z / flat, push, up });
      }
      if (r.auth) for (const c of r.barrels) if (touches(c)) r.light(c, 0.08, h.id);
      for (let u = 1; u < t; u += 1.8) r.smash(m.x + w.x * u, m.y + w.y * u - 0.6, m.z + w.z * u, 0.8, h);
      r.chip(end, 1.2, dmg, h);
      if (how === 'storm') for (const q of last ? [last, end] : [end]) ground(r, 'storm', q, 1.4, h);
      break;
    }
    case 'hook': {
      const w = way(h);
      const yaw = Math.atan2(w.z, w.x);
      const caught = r
        .near(h.x, h.z, s.reach)
        .filter((f) => {
          const off = Math.atan2(f.z - h.z, f.x - h.x) - yaw;
          return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < s.half! + 0.1 && Math.abs(f.y - h.y) < 3.5 + deep && sees(r.place, h.x, h.y + 1.2, h.z, f.x, f.y + f.h * 0.6, f.z);
        })
        .sort((p, q) => (p.x - h.x) ** 2 + (p.z - h.z) ** 2 - (q.x - h.x) ** 2 - (q.z - h.z) ** 2)
        .slice(0, s.count);
      const m = muzzle(h);
      for (const f of caught) {
        r.tell({ e: 'chain', pts: [m, { x: f.x, y: f.y + f.h * 0.6, z: f.z }], by: h.id });
        const [dx, dz] = [h.x - f.x, h.z - f.z];
        const d = Math.hypot(dx, dz) || 1;
        // In front of the feet, not through them. Whoever is too heavy only stumbles.
        const v = Math.min(14, Math.max(0, d - 2) * 2.4);
        r.harm(f, dmg, h, { ...more, dx: dx / d, dz: dz / d, push: Math.min(3200, v * f.mass), up: Math.min(400, f.mass * 1.6) });
      }
      if (!caught.length) r.tell({ e: 'chain', pts: [m, { x: m.x + w.x * s.reach * 0.7, y: m.y + w.y * s.reach * 0.7, z: m.z + w.z * s.reach * 0.7 }], by: h.id });
      break;
    }
    case 'hurl': {
      const w = way(h);
      const m = muzzle(h);
      const off = (q: Spot & { h: number }): [number, number] => {
        const [dx, dy, dz] = [q.x - m.x, q.y + q.h * 0.5 - m.y, q.z - m.z];
        const d = Math.hypot(dx, dy, dz) || 0.01;
        return [d, Math.acos(Math.max(-1, Math.min(1, (dx * w.x + dy * w.y + dz * w.z) / d)))];
      };
      let [best, score] = [null as Foe | null, Infinity];
      for (const f of r.near(h.x, h.z, s.reach)) {
        const [d, a] = off(f);
        if (a > s.half! + f.r / d || d + a * 14 >= score || !sees(r.place, h.x, h.y + 1.2, h.z, f.x, f.y + f.h * 0.6, f.z)) continue;
        [best, score] = [f, d + a * 14];
      }
      const keg = best ? null : r.barrels.find((c) => off(c)[0] < s.reach && off(c)[1] < s.half!);
      const it = best ?? keg;
      if (!it) {
        // Nobody to take hold of: the push itself.
        r.tell({ e: 'hurl', by: h.id, ...m, dx: Math.cos(h.yaw), dz: Math.sin(h.yaw) });
        r.chip({ x: h.x + Math.cos(h.yaw) * 3, y: h.y + 0.8, z: h.z + Math.sin(h.yaw) * 3 }, 2.5, dmg, h);
        break;
      }
      // To where the aim is behind it, else on along the line.
      const [ax, az] = [h.aim.x - it.x, h.aim.z - it.z];
      const n = Math.hypot(ax, az);
      const on = n > 1.6 && ax * w.x + az * w.z > 0;
      const [dx, dz] = on ? [ax / n, az / n] : [Math.cos(h.yaw), Math.sin(h.yaw)];
      r.tell({ e: 'hurl', by: h.id, x: it.x, y: it.y + it.h * 0.5, z: it.z, dx, dz });
      if (keg && r.auth) r.kick(keg, dx, dz, 1150, h.id);
      if (best) {
        r.harm(best, dmg, h, { ...more, dx, dz, push: Math.min(push, best.mass * 23), up });
        if (b) r.flare({ x: best.x, y: best.y, z: best.z, id: best.id }, b, h, s.dmg);
      }
      break;
    }
    case 'beam':
      // The beam itself is in combat/rays.ts. This only keeps it up.
      h.ray = s.long + 0.12;
      break;
    case 'mine': {
      const to = goal(r, h, s);
      if (h.path === 'cryoarchitect' && b?.ice) {
        if (r.auth) wall(r, h, to, b);
        break;
      }
      const m = muzzle(h);
      const v = throwAt(m, to, r.g, arcOver(Math.hypot(to.x - m.x, to.z - m.z)));
      r.shoot({ by: h.id, look: s.look!, ...m, ...v, r: 0.12, dmg: 0, push: 0, up: 0, pierce: 0, blast: 0, fall: 1, life: 6, brew: b, home: -1, heavy: true, bounce: 0, ail: null, det: false });
      break;
    }
  }

  if (s.blood && r.auth) h.hp = Math.max(1, h.hp - (h.max * s.blood * 0.18) / s.long);
  // The blow throws the hero back. With the feet on the ground only a little of it is left, in the air all of it.
  if (s.recoil && h.local) {
    const w = way(h);
    const k = h.grounded ? 0.35 : 1;
    h.vx -= w.x * s.recoil * k;
    h.vz -= w.z * s.recoil * k;
    if (!h.grounded) h.vy = Math.max(h.vy, 0) * 0.6 + s.recoil * Math.max(0.42, -w.y);
    else h.thrown = Math.max(h.thrown, 0.1);
  }
}

/** The end of a leap: everything around the place where the hero comes down. */
export function land(r: Realm, h: Hero, s: Skill, b: Brew | null): void {
  r.blast({ x: h.x, y: h.y + 0.3, z: h.z }, s.r!, s.dmg * (b?.dmg ?? 1), s.push * (b?.push ?? 1), s.up + (b?.up ?? 0), b?.how ?? 'slam', h, { burn: b?.burn ?? 0, chill: b?.chill ?? 0, stun: b?.stun ?? 0, heavy: true });
  if (b) r.flare({ x: h.x, y: h.y, z: h.z, id: -1 }, b, h, s.dmg);
}
