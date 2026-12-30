import { DoubleSide, GreaterDepth, Object3D, Vector3, type Texture } from 'three';
import type { Joints } from '../stage/cast';
import { model, Row, type Blow, type How, type Hue, type Model, type More } from '../stage/figures';
import type { FoeKind } from '../realm/types';
import { FIGURE, HIDDEN } from '../stage/glsl';
import { OVER, TONE, type Materials } from './pbrMaterials';
import { standIn, standsOf } from './seen';
import { plain, type Uniforms } from './shared';
import { BASE, type Store } from './store';

interface Figures {
  model: Model;
  rows: Row[];
  /** How wide it stands on the ground, in metres from its middle. */
  foot: number;
}
/** Things of stone. */
const HEWN = new Set(['tomb', 'tomb2', 'rubble', 'stump', 'altar', 'pedestal']);
/** Those that also come in a small size. */
export const SMALL: ReadonlySet<string> = new Set(['hound', 'bat', 'spider', 'puff', 'wisp', 'lancer', 'drowned', 'censer', 'thorn', 'glass', 'scarab', 'dancer', 'ogre', 'stag', 'serpent', 'ringer', 'husk', 'crawler', 'mara', 'stalker', 'sentinel', 'warden', 'colossus', 'grove', 'herald', 'regent', 'artificer', 'altar', 'archer', 'bones', 'cleric', 'dummy', 'knight', 'weaver', 'morok', 'pyre', 'ranger', 'gravimancer', 'reaper', 'warlock', 'warrior']);

/** Those whose pictures are 2048 wide. */
const LARGE = new Set<string>(['warrior', 'warlock', 'ranger', 'cleric', 'gravimancer', 'reaper', 'weaver', 'artificer']);

/** Baked by the tool of before, whose green is up in the picture while v counts downwards. Whoever is baked anew leaves this list. */
export const BEFORE: ReadonlySet<string> = new Set(['altar', 'amphora', 'anvil', 'barrel', 'brazier', 'chest', 'crate', 'dummy', 'guard', 'pedestal', 'pyre', 'rubble', 'shrine', 'snare', 'spikes', 'stump', 'tomb', 'tomb2', 'urn', 'vent']);

/** Everybody who moves, and the small things that are baked like them. */
export class Bodies {
  readonly root = new Object3D();
  readonly shades = new Object3D();
  private readonly all = new Map<string, Figures>();

  constructor(
    private readonly store: Store,
    private readonly paint: Materials,
    /** The dressed stone of the place, for everything that is hewn out of it. */
    private readonly hewn: Uniforms,
  ) {}

  /** A figure or a thing. `stone` makes a statue of it, which needs no pictures. */
  need(name: string, most: number, stone = false): Promise<void> {
    const key = stone ? `${name}!` : name;
    const { store } = this;
    const { grade } = this.paint;
    return store.once(`figure:${key}`, async () => {
      const at = `${BASE}vatra/3d/${name}`;
      const small = grade.small && (SMALL.has(name) || name.includes('-arm')) ? '-s' : '';
      // Heroes have pictures of 2048: that much only the two upper tiers can hold.
      const o = !small && grade.tex < 1024 && LARGE.has(name) ? { size: 1024 } : {};
      const [m, c, d, n] = await Promise.all([
        store.once(`model:${name}`, () => model(`${at}.bin`)),
        stone ? null : store.picture(`${at}-c${small}.webp`, true, o),
        stone ? null : store.picture(`${at}-m${SMALL.has(name) && !LARGE.has(name) ? '' : small}.webp`, false, o),
        stone || grade.detail < 2 ? null : store.picture(`${at}-n.webp`, false, o),
      ]);
      if (store.gone) return;
      const at0 = m.lods[m.lods.length - 1]!.getAttribute('position');
      let foot = 0;
      for (let i = 0; i < at0.count; i++) foot = Math.max(foot, Math.abs(at0.getX(i)), Math.abs(at0.getZ(i)));
      const f: Figures = { model: m, rows: [], foot: foot * m.scale };
      for (const g of grade.near > 0 && !stone ? m.lods : m.lods.slice(-1)) {
        // Of a crowd nobody sees in its shadows how fine it is.
        const row = new Row(g, m.joints, most, most > 12 && g !== m.lods.at(-1) ? m.lods.at(-1) : undefined);
        this.show(row, m, { c, d, n }, name, stone);
        f.rows.push(row);
      }
      this.all.set(key, f);
    });
  }
  private show(row: Row, m: Model, { c, d, n }: { c: Texture | null; d: Texture | null; n: Texture | null }, name: string, stone: boolean): void {
    const own: Uniforms = { uBones: { value: row.bones }, uSize: { value: m.scale }, uWide: { value: row.wide }, uDrape: { value: new Vector3(...(['cloak1', 'cloak2', 'cloak3'] as const).map((j) => m.joints.indexOf(j))) } };
    const stands = stone ? null : standsOf(name);
    const rim = (q: readonly [number, number, number]) => ({ value: new Vector3(...q) });
    const mat = this.paint.lit(FIGURE, { ...own, ...(stands ? { uStands: { value: stands.much }, uRim: rim(stands.rim), uLine: rim(stands.line) } : {}), ...this.hewn, uPlain: { value: new Vector3(0.1, 0.105, 0.112) }, uC: { value: c }, uM: { value: d }, uN: { value: n }, uGreen: { value: BEFORE.has(name) ? -1 : 1 } }, [stone ? 'STATUE' : 'MAPS', ...(stone || HEWN.has(name) ? ['HEWN'] : []), ...(stands ? ['ALIVE'] : [])], { side: DoubleSide });
    this.root.add(plain(row.geometry, mat, 1.6));
    // Behind leaves and walls. It comes after everything that stands and before everybody who moves: nobody is an outline behind somebody else.
    if (stands) this.root.add(plain(row.shade, this.paint.bare({ vertex: HIDDEN.vertex, fragment: HIDDEN.fragment(TONE) }, { ...own, uRim: rim(stands.line), uAhead: { value: 0.7 } }, { ...OVER, transparent: false, depthFunc: GreaterDepth, side: DoubleSide }), 1.4));
    if (this.paint.grade.shadow) this.shades.add(plain(row.shade, this.paint.bare({ vertex: FIGURE.shade, fragment: 'void main() { gl_FragColor = vec4(1.0); }' }, own, { side: DoubleSide })));
  }
  joints(name: string): Model['joints'] {
    return this.all.get(name)?.model.joints ?? [];
  }

  /** Metres from its middle to its side, 0 when it is not here. */
  foot(name: string): number {
    return this.all.get(name)?.foot ?? 0;
  }

  begin(): void {
    for (const f of this.all.values()) for (const r of f.rows) r.count = 0;
  }
  /** One more of a figure. Says no when it is not here yet, or too far away. */
  put(eye: Vector3, name: string, joints: Joints, x: number, y: number, z: number, turn: number, how: How, hue: Hue, size: number, more?: More, blow?: Blow): boolean {
    const f = this.all.get(name);
    if (!f) return false;
    const { near, far } = this.paint.grade;
    const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
    if (d > far + 8) return false;
    const [first, second] = d > near ? [f.rows[1] ?? f.rows[0]!, f.rows[0]!] : [f.rows[0]!, f.rows[1] ?? f.rows[0]!];
    // Where one row is full there is room in the other.
    for (const row of [first, second])
      if (row.add(joints, x, y, z, turn, size, how, hue, more, blow)) {
        row.behind(this.hides);
        return true;
      }
    return false;
  }
  /** How much of an outline is left behind a wall of those who are put there from now on, 0 to 3. */
  hides = 0;
  has(name: string): boolean {
    return this.all.has(name);
  }
  /** Whose body is here and can stand for one that is not. */
  instead(kind: FoeKind): FoeKind | null {
    for (const k of standIn(kind)) if (this.all.has(k)) return k;
    return null;
  }
  /** Whoever lies there: every joint has its place in the world. */
  lie(eye: Vector3, name: string, world: readonly (readonly number[])[], how: How, hue: Hue, more?: More): void {
    const f = this.all.get(name);
    const m = world[0];
    if (!f || !m) return;
    const d = Math.hypot(m[3]! - eye.x, m[7]! - eye.y, m[11]! - eye.z);
    if (d > this.paint.grade.far + 8) return;
    f.rows[d > this.paint.grade.near * 0.5 && f.rows.length > 1 ? 1 : 0]!.lay(world, how, hue, more);
  }
  end(): void {
    for (const f of this.all.values()) for (const r of f.rows) r.flush();
  }
  dispose(): void {
    for (const f of this.all.values()) for (const r of f.rows) r.dispose();
  }
}
