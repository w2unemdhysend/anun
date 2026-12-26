import { BoxGeometry, CanvasTexture, Color, Euler, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, MeshStandardMaterial, Path, Quaternion, Shape, SRGBColorSpace, Vector3, type Material } from 'three';
import type { Arena, Guest } from '../../../scene/arena';
import type { ContactShade } from '../../../scene/effects';
import { LEDGE } from '../../../scene/mesa';
import { MIRROR_LAYER } from '../../../scene/surface';
import { Cord } from './cord';

/** The marks from cold iron to white heat, the same colours as on the page. */
export const STEPS = ['#6b6476', '#b14734', '#f06a2c', '#ffb02e', '#ffe9b0'] as const;
const IRON = '#4c3d45';
const STEEL = '#8a7f88';
/** A sheet that lies on the table, in card widths. */
const SHEET = { w: 1.3, d: 0.96, h: 0.016 };
const FULL = 12;
/** How deep the ledge is, and how much of that lies in front of the picture. */
const DEEP = 0.98;
const FRONT = 0.62;
const TAU = Math.PI * 2;

export interface Px {
  x: number;
  y: number;
}
/** A block of the podium: the front of it as the page wants to write on it. */
export interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
  /** How much of its upper side is seen behind its front. */
  top: number;
  tone: string;
  /** Seconds before it begins to rise. */
  wait: number;
}
/** Seconds a step of the podium takes to rise. */
const RISE = 0.7;

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
const out = (u: number): number => 1 - (1 - u) ** 3;
const both = (u: number): number => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
/** The largest number between these two for which it still holds. */
const search = (low: number, high: number, holds: (v: number) => boolean): number => {
  for (let i = 0; i < 16; i++) {
    const mid = (low + high) / 2;
    if (holds(mid)) low = mid;
    else high = mid;
  }
  return low;
};
const rise = (t: number): number => out(clamp(t / RISE));
/** Falls, and jumps twice before it lies still. */
const bounce = (u: number): number => (u < 0.55 ? 1 - (u / 0.55) ** 2 : u < 0.82 ? 0.16 * (1 - ((u - 0.685) / 0.135) ** 2) : 0.035 * (1 - ((u - 0.91) / 0.09) ** 2));
/** Always the same number, -1..1, for the same place. */
const wild = (n: number): number => {
  const v = Math.sin(n * 91.7 + 4.1) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

interface Sheet {
  mesh: Mesh;
  t: number;
  dur: number;
  from: Vector3;
  spin: number;
  slot: number;
}
/** How long a token is in the air, in seconds. */
const FLIGHT = 0.42;
interface Token {
  t: number;
  /** Seconds since it was turned over; below 0 it still lies face down. */
  open: number;
  gone: number;
  mark: number;
  /** Where on the table it was thrown from. Without that it just drops. */
  from: Vector3 | null;
}

/** The back of every sheet: rough paper with the anvil stamped on it. Whose it is, nobody can tell. */
function paintSheet(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  [c.width, c.height] = [320, 236];
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#e9d9b8';
  g.fillRect(0, 0, 320, 236);
  // Fibres, denser towards the edges, where many hands have held it.
  for (let i = 0; i < 260; i++) {
    const [x, y, a] = [(wild(i) + 1) * 160, (wild(i + 400) + 1) * 118, wild(i + 800) * Math.PI];
    g.strokeStyle = i % 3 ? '#b89a6a30' : '#fff6de55';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * 13, y + Math.sin(a) * 13);
    g.stroke();
  }
  g.strokeStyle = '#7a2a1c';
  g.lineWidth = 4;
  g.strokeRect(15, 15, 290, 206);
  g.lineWidth = 1.5;
  g.strokeRect(23, 23, 274, 190);
  g.translate(160 - 66, 118 - 66);
  g.scale(5.5, 5.5);
  g.fillStyle = '#7a2a1c';
  g.fill(new Path2D('M2 6.500h5V5h15v3.200c-3.600.3-5.800 1.900-6.300 4.300-.3 1.600.6 2.900 2.300 3.500V19H6.500v-3c1.900-.6 2.900-1.900 2.700-3.500C5.400 12.300 2.700 10.200 2 6.500z'));
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** A block with broken edges: nothing that was forged has sharp ones. */
function slab(w: number, h: number, d: number, edge: number): ExtrudeGeometry {
  const s = new Shape();
  const [x, y] = [w / 2 - edge, h / 2 - edge];
  s.moveTo(-x, -y).lineTo(x, -y).lineTo(x, y).lineTo(-x, y).closePath();
  const g = new ExtrudeGeometry(s, { depth: d - edge * 2, bevelEnabled: true, bevelSize: edge, bevelThickness: edge, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, h / 2, -d / 2 + edge);
  return g;
}

/** A nut lying flat, its middle at the height 0. */
function hexNut(r: number, h: number): ExtrudeGeometry {
  const s = new Shape();
  for (let i = 0; i < 6; i++) s[i ? 'lineTo' : 'moveTo'](Math.cos((i / 6) * TAU) * r, Math.sin((i / 6) * TAU) * r);
  s.closePath();
  s.holes.push(new Path().absarc(0, 0, r * 0.42, 0, TAU, true));
  const g = new ExtrudeGeometry(s, { depth: h - 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -h / 2 + 0.02);
  g.rotateX(-Math.PI / 2);
  return g;
}

/**
 * What MemeForge puts on the table: the iron stand the picture is set into, the pile of finished sheets, a token for every
 * vote, the fuse on the rail and, at the very end, the steps of the podium. The page draws the pictures themselves.
 */
export class Smithy implements Guest {
  readonly group = new Group();
  readonly cord = new Cord();
  private readonly junk: { dispose(): void }[] = [];
  private readonly iron: Material & { color: Color };
  private readonly ember: MeshStandardMaterial | MeshLambertMaterial;
  private readonly bar: Mesh;
  private readonly ends: Mesh[];
  private readonly coal: Mesh;
  private readonly rest = new Group();
  private readonly sheets: Sheet[] = [];
  /** What has been shown lies on the other side of the table. */
  private readonly seen: Sheet[] = [];
  private readonly sheetShape = new BoxGeometry(SHEET.w, SHEET.h, SHEET.d);
  private readonly paper: Material[];
  private readonly coins: InstancedMesh;
  private readonly heap: Token[] = [];
  private readonly steps: { mesh: Mesh; t: number; high: number; x: number; z: number; w: number; deep: number }[] = [];
  /** Sheets in the air that nobody will catch. */
  private readonly loose: { mesh: Mesh; v: Vector3; t: number; n: number }[] = [];
  private wide = 0;
  private wideTo = 0;
  private hot = 0;
  private hotTo = 0;
  private spark = 0;
  /** Share of the time that is left, asked with every frame. */
  left: () => number | null = () => null;

  constructor(private readonly arena: Arena, paint: () => CanvasTexture | null = paintSheet) {
    const keep = <T extends { dispose(): void }>(it: T): T => {
      this.junk.push(it);
      return it;
    };
    const metal = (color: string, rough: number, shine = 1): MeshStandardMaterial | MeshLambertMaterial =>
      keep(arena.solid ? new MeshStandardMaterial({ color, roughness: rough, metalness: 0.72, envMapIntensity: shine }) : new MeshLambertMaterial({ color }));
    this.iron = metal(IRON, 0.5, 0.75);
    this.ember = keep(arena.solid ? new MeshStandardMaterial({ color: '#2b1512', roughness: 0.7, emissive: '#ff6a1a' }) : new MeshLambertMaterial({ color: '#2b1512', emissive: '#ff6a1a' }));
    this.bar = new Mesh(keep(slab(1, LEDGE, DEEP, 0.03)), this.iron);
    // Two blocks hold the picture at its lower corners.
    const end = keep(slab(0.26, LEDGE + 0.24, DEEP * 0.62, 0.035));
    this.ends = [new Mesh(end, this.iron), new Mesh(end, this.iron)];
    // A groove full of live coal along the front of the ledge: the better a meme is liked, the hotter it gets.
    this.coal = new Mesh(keep(new BoxGeometry(1, 0.03, 0.055)), this.ember);
    this.rest.add(this.bar, ...this.ends, this.coal);
    this.rest.visible = false;
    const map = paint();
    if (map) keep(map);
    const side = keep(new MeshLambertMaterial({ color: '#c9b48c' }));
    const face = keep(new MeshLambertMaterial({ color: '#d8d0c2', ...(map && { map }) }));
    this.paper = [side, side, face, face, side, side];
    const nut = keep(hexNut(0.22, 0.085));
    this.coins = new InstancedMesh(nut, metal('#ffffff', 0.38, 1.2), FULL);
    this.coins.frustumCulled = false;
    this.coins.count = 0;
    this.group.add(this.rest, this.coins, this.cord.mesh);
    for (const m of [this.bar, ...this.ends, this.coal, this.coins]) this.enlist(m);
    keep(this.sheetShape);
  }

  private enlist(m: Mesh): void {
    m.castShadow = m.receiveShadow = true;
    m.layers.enable(MIRROR_LAYER);
  }

  /* ------------------------------------------------------------ the stand */

  /** Half as wide again as it is deep, so that the picture cannot tip over. `px` is the width of the picture, null puts the stand away. */
  stand(px: number | null): void {
    if (px === null) this.wideTo = 0;
    else {
      const p = this.arena.layout.discardPos;
      const at = (x: number): number => this.arena.toScreen(P.set(x, LEDGE, p.z)).x;
      this.wideTo = px / (at(p.x + 0.5) - at(p.x - 0.5));
    }
  }
  get width(): number {
    return this.wide;
  }

  /** How well the meme on the stand is liked, 0..1. */
  heat(k: number): void {
    this.hotTo = clamp(k);
  }

  /* ------------------------------------------------------------ sheets */

  private slot(i: number, at: Vector3, turn: Euler, side: 1 | -1 = 1): void {
    at.copy(this.arena.layout.drawPos);
    at.x *= side;
    at.x += wild(i) * 0.09;
    at.z += wild(i + 50) * 0.06;
    at.y = SHEET.h * (i + 0.6);
    turn.set(0, wild(i + 90) * 0.24, 0);
  }

  private sheet(slot: number, list = this.sheets): Sheet {
    const mesh = new Mesh(this.sheetShape, this.paper);
    this.enlist(mesh);
    this.group.add(mesh);
    const s: Sheet = { mesh, t: 1, dur: 1, from: new Vector3(), spin: 0, slot };
    list.push(s);
    this.lay(s);
    return s;
  }

  private lay(s: Sheet): void {
    this.slot(s.slot, s.mesh.position, s.mesh.rotation, this.seen.includes(s) ? -1 : 1);
    s.mesh.scale.setScalar(this.size);
  }
  /** On a small table a sheet takes up less of it. */
  private get size(): number {
    return Math.min(1, 96 / (this.arena.layout.ppu * SHEET.w));
  }

  /** Somebody is done: their sheet sails over to the pile, face down. */
  send(from: Px): void {
    if (this.sheets.length >= FULL) return;
    const s = this.sheet(this.sheets.length);
    s.t = 0;
    s.dur = this.arena.layout.mesa ? 0.78 : 0.01;
    s.from.copy(this.arena.groundAt(from.x, from.y)).setY(0.7);
    s.spin = 1.3 + wild(s.slot + 7) * 0.5;
    s.mesh.position.copy(s.from);
  }

  /** Exactly so many lie on the pile, and so many on that of what has been shown. */
  stack(n: number, seen = 0): void {
    for (const [list, count] of [[this.sheets, n], [this.seen, seen]] as const) {
      while (list.length > count) list.pop()!.mesh.removeFromParent();
      while (list.length < Math.min(FULL, count)) this.sheet(list.length, list);
    }
  }
  get seenCount(): number {
    return this.seen.length;
  }
  get lying(): number {
    return this.sheets.filter((s) => s.t >= 1).length;
  }
  /** All of them, also those that are still in the air. */
  get sheetCount(): number {
    return this.sheets.length;
  }

  /** Everybody has sent theirs: the pile is knocked into shape. */
  shuffle(): void {
    this.sheets.forEach((s, i) => {
      s.from.copy(s.mesh.position);
      s.from.x += (i % 2 ? 1 : -1) * 0.75 * this.size;
      s.from.y += 0.22 + i * 0.05;
      Object.assign(s, { t: 0, dur: 0.34 + i * 0.03, spin: 0 });
    });
  }

  /** Where the top sheet of a pile lies and how wide it is there, in pixels. */
  pile(which: 'next' | 'seen' = 'next'): (Px & { w: number }) | null {
    const { arena } = this;
    if (!arena.layout.mesa) return null;
    const [list, side] = which === 'next' ? [this.sheets, 1] : [this.seen, -1];
    const p = arena.layout.drawPos.clone();
    p.x *= side;
    const w = arena.toScreen(p.clone().setX(p.x + SHEET.w * this.size)).x - arena.toScreen(p).x;
    return { ...arena.toScreen(p.setY(SHEET.h * list.length)), w };
  }

  /* ------------------------------------------------------------ votes */

  /** So many have voted. What they gave stays under the token. `from` is the place on screen from which the last one flies over. */
  vote(n: number, from: Px | null = null): void {
    const live = this.heap.filter((t) => t.gone < 0);
    if (n < live.length) for (const t of live) t.gone = 0;
    for (let i = n < live.length ? 0 : live.length; i < Math.min(FULL, n); i++) {
      this.heap.push({ t: -0.06 * (i - live.length), open: -1, gone: -1, mark: 0, from: from && i === n - 1 ? this.arena.groundAt(from.x, from.y).clone() : null });
    }
    while (this.heap.length > FULL) this.heap.shift();
  }

  /** The tokens are turned over, from the lowest mark to the highest. */
  open(marks: readonly number[]): void {
    const sorted = [...marks].sort((a, b) => a - b);
    this.vote(sorted.length);
    this.heap.filter((t) => t.gone < 0).forEach((t, i) => Object.assign(t, { mark: sorted[i]!, open: -0.07 * i - 0.05, t: Math.max(t.t, 0.9) }));
  }
  get tokens(): number {
    return this.heap.filter((t) => t.gone < 0).length;
  }
  get marks(): number[] {
    return this.heap.filter((t) => t.gone < 0).map((t) => t.mark);
  }

  /* ------------------------------------------------------------ podium */

  /**
   * The steps of the podium rise out of the table, each as large on the screen as the page has asked for. The same number of steps
   * again: only their size is new, and they go on from where they are.
   */
  podium(blocks: readonly Block[]): void {
    const old = this.steps.splice(0);
    for (const s of old) {
      s.mesh.removeFromParent();
      s.mesh.geometry.dispose();
      (s.mesh.material as Material).dispose();
    }
    const { arena } = this;
    blocks.forEach(({ x, y, w, h, top, tone, wait }, i) => {
      const at = arena.groundAt(x + w / 2, y + h);
      // Seen from above and from nearby: what fits is found by trying. First its front, then as deep as the plate on top needs.
      const high = search(0.05, 4, (v) => arena.toScreen(P.copy(at).setY(v)).y > y);
      const deep = search(0.1, 3, (v) => arena.toScreen(P.set(at.x, high, at.z - v)).y > y - top);
      // Its upper edge is nearer to the eye than its foot and has to fit between those beside it.
      const px = (v: number): number => arena.toScreen(P.set(v, high, at.z)).x;
      const unit = px(at.x + 0.5) - px(at.x - 0.5);
      const wide = w / unit;
      at.x += (x + w / 2 - px(at.x)) / unit;
      const mesh = new Mesh(slab(wide, high, deep, 0.05), arena.solid ? new MeshStandardMaterial({ color: tone, roughness: 0.38, metalness: 0.45, envMap: arena.roomMap, envMapIntensity: 1.1 }) : new MeshLambertMaterial({ color: tone }));
      this.enlist(mesh);
      this.group.add(mesh);
      const step = { mesh, t: arena.calm ? RISE : old.length === blocks.length ? old[i]!.t : -wait, high, x: at.x, z: at.z - deep / 2, w: wide, deep };
      mesh.position.set(step.x, -high * (1 - rise(step.t)), step.z);
      mesh.visible = step.t > 0;
      this.steps.push(step);
    });
  }
  /** The winner stands up there: a handful of sheets goes up from behind the podium and comes down all over the table. */
  cheer(): void {
    const { arena } = this;
    if (arena.calm) return;
    const from = arena.layout.discardPos;
    for (let i = 0; i < 18; i++) {
      const mesh = new Mesh(this.sheetShape, this.paper);
      this.enlist(mesh);
      mesh.scale.setScalar(this.size * 0.7);
      mesh.position.set(from.x + wild(i) * 1.4, 0.3, from.z - 1.6);
      mesh.visible = false;
      this.group.add(mesh);
      this.loose.push({ mesh, v: new Vector3(wild(i + 20) * 3.4, 6.2 + wild(i + 40) * 1.6, wild(i + 60) * 1.5), t: -0.028 * i, n: i });
    }
  }
  private drift(dt: number): void {
    for (const s of [...this.loose]) {
      const { mesh, v, n } = s;
      s.t += dt;
      if (s.t <= 0) continue;
      mesh.visible = true;
      // Up like a stone, down like paper: from side to side.
      v.y = Math.max(-1.9, v.y - dt * 7.5);
      v.x *= 1 - dt * 0.9;
      mesh.position.addScaledVector(v, dt);
      const fall = clamp(-v.y);
      mesh.position.x += Math.sin(s.t * 3.4 + n) * fall * dt * 1.3;
      mesh.rotation.set(Math.sin(s.t * 3.4 + n * 2) * 0.7 + (1 - fall) * s.t * 5, n + s.t * wild(n + 5) * 1.6, Math.cos(s.t * 3.4 + n) * 0.6 * fall);
      if (mesh.position.y > -0.3 && s.t < 4.5) continue;
      mesh.removeFromParent();
      this.loose.splice(this.loose.indexOf(s), 1);
    }
  }
  /** Told with every frame how far a step has come up, 0..1, and in how many seconds it begins to. The page lifts what stands on it. */
  lifts: (i: number, up: number, soon: number) => void = () => {};
  /** Called when a step has come to rest. */
  raised: (i: number) => void = () => {};
  /** How high and deep the steps are, and how far each has come up, from 0 to 1. */
  get blocks(): { high: number; deep: number; up: number }[] {
    return this.steps.map(({ high, deep, t }) => ({ high, deep, up: rise(t) }));
  }

  /* ------------------------------------------------------------ frames */

  update(dt: number, time: number, calm: number): void {
    const { arena } = this;
    const { layout: l } = arena;
    this.group.visible = !!l.mesa;
    if (!l.mesa) return;
    const map = arena.roomMap;
    for (const m of [this.iron, this.coins.material as Material]) if (m instanceof MeshStandardMaterial && m.envMap !== map) {
      m.envMap = map;
      m.needsUpdate = true;
    }
    this.cord.left = this.left();
    this.cord.lay(l.table, arena.railing);
    this.cord.update(dt, time);
    this.burn(dt, calm);
    this.wide += (this.wideTo - this.wide) * (1 - Math.exp(-dt * 9));
    if (this.wideTo === 0 && this.wide < 0.05) this.wide = 0;
    this.hot += (this.hotTo - this.hot) * (1 - Math.exp(-dt * 3));
    this.setStand(l.discardPos, time, calm);
    for (const s of this.sheets) this.sail(s, dt, calm);
    for (const s of this.seen) this.lay(s);
    this.toss(dt, calm);
    this.drift(dt);
    this.steps.forEach((s, i) => {
      if (s.t >= RISE) return;
      s.t += dt;
      s.mesh.visible = s.t > 0;
      s.mesh.position.y = -s.high * (1 - rise(s.t));
      this.lifts(i, rise(s.t), Math.max(0, -s.t));
      if (s.t >= RISE) this.raised(i);
    });
  }

  private setStand(at: Vector3, time: number, calm: number): void {
    const w = this.wide;
    this.rest.visible = w > 0;
    if (!w) return;
    this.rest.position.copy(at);
    // The picture stands at the back of it.
    this.rest.position.z += FRONT - DEEP / 2;
    this.bar.scale.x = Math.max(0.1, w + 0.2);
    this.ends.forEach((m, i) => m.position.set((i ? 1 : -1) * (w / 2 + 0.1), 0, -DEEP * 0.19));
    this.coal.scale.x = Math.max(0.1, w - 0.1);
    this.coal.position.set(0, LEDGE - 0.006, DEEP / 2 - 0.1);
    const flick = 1 + 0.12 * Math.sin(time * 5.3) * Math.sin(time * 2.1) * (1 - calm);
    this.ember.emissive.set('#ff4a0c').lerp(WHITE, this.hot ** 2 * 0.55);
    this.ember.emissiveIntensity = (0.35 + 2.1 * this.hot) * flick;
  }

  private burn(dt: number, calm: number): void {
    if (calm > 0.5) return;
    this.spark -= dt;
    if (this.spark > 0) return;
    const late = (this.cord.left ?? 1) < 0.2;
    this.spark = late ? 0.05 : 0.11;
    for (const at of this.cord.heads()) this.arena.particles.emit({ at, count: late ? 3 : 2, colors: ['#ffd36a', '#ff8a1f', '#fff3cf'], sprite: 'streak', speed: late ? 2.1 : 1.4, up: 1.1, gravity: 5, size: 0.06, life: 0.42 });
  }

  private sail(s: Sheet, dt: number, calm: number): void {
    if (s.t >= 1) return this.lay(s);
    s.t = Math.min(1, s.t + dt / s.dur);
    const u = both(s.t);
    this.slot(s.slot, P, E);
    s.mesh.position.lerpVectors(s.from, P, u);
    const air = Math.sin(s.t * Math.PI);
    s.mesh.position.y += air * (s.spin ? 1.5 : 0.1) * (1 - 0.6 * calm);
    // Paper glides on the air: it dips one wing, then the other.
    s.mesh.rotation.set(air * 0.42, E.y + (1 - u) * s.spin * TAU * 0.6, Math.sin(s.t * TAU * 1.2) * 0.34 * (s.spin ? 1 : 0.2) * (1 - s.t));
    s.mesh.scale.setScalar(this.size);
    if (s.t >= 1) this.lay(s);
  }

  private toss(dt: number, calm: number): void {
    const { particles } = this.arena;
    for (const t of this.heap) {
      const before = t.t;
      t.t += dt;
      const lands = t.from ? FLIGHT : 0.24;
      if (before < lands && t.t >= lands && calm < 0.5) particles.emit({ at: this.placeOf(this.heap.indexOf(t), P).setY(LEDGE + 0.05), count: 5, colors: ['#ffd36a', '#ff8a1f'], sprite: 'streak', speed: 1.6, up: 0.7, gravity: 5, size: 0.06, life: 0.3 });
      if (t.open > -1 || t.mark) t.open += dt;
      if (t.gone >= 0) t.gone += dt;
    }
    for (let i = this.heap.length - 1; i >= 0; i--) if (this.heap[i]!.gone > 0.45) this.heap.splice(i, 1);
    this.coins.count = this.heap.length;
    this.coins.visible = this.heap.length > 0;
    const size = Math.min(1, (this.wide || 6) / 0.46 / Math.max(1, this.heap.length));
    this.heap.forEach((t, i) => {
      this.placeOf(i, P);
      const fall = bounce(clamp(t.t / 0.44));
      const turn = t.open > 0 ? both(clamp(t.open / 0.36)) : 0;
      const way = t.from && calm < 0.5 ? clamp(t.t / FLIGHT) : 1;
      P.y = LEDGE + 0.043 + (calm > 0.5 ? 0 : way < 1 ? Math.sin(way * Math.PI) * 1.15 : t.from ? 0 : Math.max(0, fall) * 1.9) + Math.sin(turn * Math.PI) * 0.42;
      if (way < 1) {
        P.x += (t.from!.x - P.x) * (1 - way);
        P.z += (t.from!.z - P.z) * (1 - way);
      }
      const go = t.gone >= 0 ? clamp(t.gone / 0.4) : 0;
      P.z += go * go * 1.1;
      Q.setFromEuler(E.set(turn * Math.PI + (way < 1 ? (1 - way) * TAU : t.from ? 0 : (1 - clamp(t.t / 0.3)) * 1.1), wild(i + 31) * 0.5 + Math.PI / 6, 0));
      S.setScalar(t.t < 0 ? 0 : size * (1 - go));
      this.coins.setMatrixAt(i, M.compose(P, Q, S));
      this.coins.setColorAt(i, C.set(STEEL).lerp(D.set(STEPS[(t.mark || 1) - 1]!), t.mark ? clamp(turn * 2 - 1) : 0));
    });
    if (!this.heap.length) return;
    this.coins.instanceMatrix.needsUpdate = true;
    if (this.coins.instanceColor) this.coins.instanceColor.needsUpdate = true;
  }

  /** In a row on the ledge, in the order they came. */
  private placeOf(i: number, at: Vector3): Vector3 {
    const { discardPos: p } = this.arena.layout;
    const n = this.heap.length;
    const step = Math.min(0.62, (this.wide || 6) / Math.max(1, n));
    return at.set(p.x + (i - (n - 1) / 2) * step, 0, p.z + 0.24 + wild(i + 3) * 0.02);
  }

  shade(contact: ContactShade): void {
    const { layout: l } = this.arena;
    if (!l.mesa) return;
    const w = this.wide;
    if (w) {
      const p = l.discardPos;
      contact.add(p.x + 0.03, p.z + FRONT - DEEP / 2 + 0.06, w + 0.62, DEEP + 0.42, 0);
      // The picture keeps the lamp off the cloth behind it, more on the side away from the light.
      contact.add(p.x + w * 0.07, p.z - 0.75, w * 1.3, 2.6, 0, 0.6);
      contact.add(p.x + w * 0.52, p.z - 0.35, w * 0.32, 1.7, 0.2, 0.42);
    }
    for (const [side, n] of [[1, this.lying], [-1, this.seen.length]] as const) if (n) contact.add(l.drawPos.x * side + 0.04, l.drawPos.z + 0.05, SHEET.w * 1.24 * this.size, SHEET.d * 1.3 * this.size, 0.05);
    for (const s of this.sheets) if (s.t < 1) contact.add(s.mesh.position.x + 0.1, s.mesh.position.z + 0.15, 1.7, 1.3, 0, 0.42 * (1 - Math.min(0.8, s.mesh.position.y / 2.4)));
    for (const s of this.steps) if (s.t > 0) contact.add(s.x + 0.06, s.z + 0.1, s.w * 1.16, s.deep * 1.34, 0);
  }

  dispose(): void {
    this.podium([]);
    this.stack(0);
    for (const { mesh } of this.loose.splice(0)) mesh.removeFromParent();
    this.cord.dispose();
    this.coins.dispose();
    for (const it of this.junk) it.dispose();
    this.group.removeFromParent();
  }
}
const [P, S, M, Q, E, C, D] = [new Vector3(), new Vector3(), new Matrix4(), new Quaternion(), new Euler(), new Color(), new Color()];
const WHITE = new Color('#fff0c8');
