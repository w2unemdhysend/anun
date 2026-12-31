import { DoubleSide, GreaterDepth, Object3D, Vector3, type Mesh, type ShaderMaterial, type Texture } from 'three';
import { JOINTS, rack, Wardrobe, type Tailored } from '../art/gearMeshes';
import type { GearLook } from '../equipment/types';
import type { ClassId } from '../player/classes';
import type { Joints } from '../stage/cast';
import type { Joint } from '../stage/poses';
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
  /** What is drawn for each row. A mesh of which there is none just now is not even looked at. */
  meshes: Mesh[][];
  /** How wide it stands on the ground, in metres from its middle. */
  foot: number;
}
const GEAR_JOINTS = JOINTS as readonly string[] as Joint[];
/** Things of stone. */
const HEWN = new Set(['tomb', 'tomb2', 'rubble', 'stump', 'altar', 'pedestal']);
/** Those that also come in a small size. */
export const SMALL: ReadonlySet<string> = new Set(['hound', 'bat', 'spider', 'puff', 'wisp', 'lancer', 'drowned', 'censer', 'thorn', 'glass', 'scarab', 'dancer', 'ogre', 'stag', 'serpent', 'ringer', 'husk', 'crawler', 'mara', 'stalker', 'sentinel', 'warden', 'colossus', 'grove', 'herald', 'regent', 'artificer', 'altar', 'archer', 'bones', 'cleric', 'dummy', 'knight', 'weaver', 'morok', 'pyre', 'ranger', 'gravimancer', 'reaper', 'warlock', 'warrior']);

/** Those whose pictures are 2048 wide. */
const LARGE = new Set<string>(['warrior', 'warlock', 'ranger', 'cleric', 'gravimancer', 'reaper', 'weaver', 'artificer']);

/** Baked by the tool of before, whose green is up in the picture while v counts downwards. Whoever is baked anew leaves this list. */
export const BEFORE: ReadonlySet<string> = new Set(['altar', 'amphora', 'anvil', 'barrel', 'brazier', 'chest', 'crate', 'dummy', 'guard', 'pedestal', 'pyre', 'rubble', 'shrine', 'snare', 'spikes', 'stump', 'tomb', 'tomb2', 'urn', 'vent']);

let count = 0;
/** Everybody who moves, and the small things that are baked like them. */
export class Bodies {
  /** Pictures and shapes in the store may be there for another stage as well. The meshes are its own. */
  private readonly mark = ++count;
  readonly root = new Object3D();
  readonly shades = new Object3D();
  private readonly all = new Map<string, Figures>();
  /** What heroes wear besides what is their own. */
  private readonly wardrobe: Wardrobe;
  /** 1: nothing may flicker. */
  private readonly still = { value: 0 };
  /** Translates and sends what will soon be seen. Whoever has the renderer puts it here. */
  warm: (what: Object3D, shades: Object3D) => Promise<void> = async () => {};

  constructor(
    private readonly store: Store,
    private readonly paint: Materials,
    /** The dressed stone of the place, for everything that is hewn out of it. */
    private readonly hewn: Uniforms,
  ) {
    this.wardrobe = new Wardrobe(store, paint.grade, {
      show: (rows, scale, maps, cls, stone, own) => rows.flatMap((row) => this.show(row, { joints: GEAR_JOINTS, scale, lods: [] }, maps, cls, stone, own)),
      warm: async (meshes) => {
        const [seen, dark] = [meshes.filter((m) => !m.userData.dark), meshes.filter((m) => m.userData.dark)];
        await this.warm(rack(seen), rack(dark));
      },
      hang: (name, what, was) => {
        if (was) this.tear(was);
        if (!what) return void this.all.delete(name);
        for (const m of what.meshes) (m.userData.dark ? this.shades : this.root).add(m);
        const each = what.meshes.length / what.rows.length;
        this.all.set(name, { model: what.model, rows: what.rows, meshes: what.rows.map((_, i) => what.meshes.slice(i * each, (i + 1) * each)), foot: 0.4 });
      },
    });
  }
  private tear(q: Tailored): void {
    for (const m of q.meshes) {
      m.removeFromParent();
      this.paint.drop(m.material as ShaderMaterial);
    }
    for (const r of q.rows) r.dispose();
    for (const g of q.model.lods) g.dispose();
  }
  /** How a hero is dressed, to be said for every picture. Gives back which groups of their own body are not drawn (told(2).x). Then `put` what they wear by the name of `gearOf(id)`. */
  wear(id: number, cls: ClassId, dress: GearLook, stone = false): number {
    return this.wardrobe.wear(id, cls, dress, stone);
  }
  /** Whether everything somebody wears is here. */
  dressed(id: number): boolean {
    return this.wardrobe.done(id);
  }
  /** Eye comfort. */
  set calm(on: boolean) {
    this.still.value = on ? 1 : 0;
  }

  /** A figure or a thing. `stone` makes a statue of it, which needs no pictures. */
  need(name: string, most: number, stone = false): Promise<void> {
    const key = stone ? `${name}!` : name;
    const { store } = this;
    const { grade } = this.paint;
    return store.once(`figure:${this.mark}:${key}`, async () => {
      const at = `${BASE}vatra/3d/${name}`;
      const small = grade.small && (SMALL.has(name) || name.includes('-arm')) ? '-s' : '';
      // Heroes have pictures of 2048: that much only the two upper tiers can hold.
      const o = !small && grade.tex < 1024 && LARGE.has(name) ? { size: 1024 } : {};
      const [m, [c, d, n]] = await Promise.all([
        store.once(`model:${name}`, () => model(`${at}.bin`)),
        stone
          ? [null, null, null]
          : store.once(`worn:${name}`, () =>
              Promise.all([
                store.picture(`${at}-c${small}.webp`, true, o),
                store.picture(`${at}-m${SMALL.has(name) && !LARGE.has(name) ? '' : small}.webp`, false, o),
                grade.detail < 2 ? null : store.picture(`${at}-n.webp`, false, o),
              ]),
            ),
      ]);
      if (store.gone) return;
      const at0 = m.lods[m.lods.length - 1]!.getAttribute('position');
      let foot = 0;
      for (let i = 0; i < at0.count; i++) foot = Math.max(foot, Math.abs(at0.getX(i)), Math.abs(at0.getZ(i)));
      const f: Figures = { model: m, rows: [], meshes: [], foot: foot * m.scale };
      for (const g of grade.near > 0 && !stone ? m.lods : m.lods.slice(-1)) {
        // Of a crowd nobody sees in its shadows how fine it is.
        const row = new Row(g, m.joints, most, most > 12 && g !== m.lods.at(-1) ? m.lods.at(-1) : undefined);
        const meshes = this.show(row, m, { c, d, n }, name, stone);
        for (const q of meshes) (q.userData.dark ? this.shades : this.root).add(q);
        f.rows.push(row);
        f.meshes.push(meshes);
      }
      this.all.set(key, f);
    });
  }
  /** The meshes of a row. `userData.dark`: it only throws the shadow. worn: this is what heroes wear, and these are its colours. */
  private show(row: Row, m: Model, { c, d, n }: { c: Texture | null; d: Texture | null; n: Texture | null }, name: string, stone: boolean, worn?: Uniforms): Mesh[] {
    const out: Mesh[] = [];
    const own: Uniforms = { uBones: { value: row.bones }, uSize: { value: m.scale }, uWide: { value: row.wide }, uDrape: { value: new Vector3(...(['cloak1', 'cloak2', 'cloak3'] as const).map((j) => m.joints.indexOf(j))) } };
    const stands = stone ? null : standsOf(name);
    const rim = (q: readonly [number, number, number]) => ({ value: new Vector3(...q) });
    const mat = this.paint.lit(FIGURE, { ...own, ...(stands ? { uStands: { value: stands.much }, uRim: rim(stands.rim), uLine: rim(stands.line) } : {}), ...this.hewn, uPlain: { value: new Vector3(0.1, 0.105, 0.112) }, uC: { value: c }, uM: { value: d }, uN: { value: n }, uGreen: { value: BEFORE.has(name) ? -1 : 1 }, uStill: this.still, ...worn }, [stone ? 'STATUE' : 'MAPS', ...(worn && !stone ? ['WORN'] : []), ...(!stone && name.includes('-arm') ? ['ETCHED'] : []), ...(stone || HEWN.has(name) ? ['HEWN'] : []), ...(stands ? ['ALIVE'] : [])], { side: DoubleSide });
    out.push(plain(row.geometry, mat, 1.6));
    // Behind leaves and walls. It comes after everything that stands and before everybody who moves: nobody is an outline behind somebody else.
    if (stands) out.push(plain(row.shade, this.paint.bare({ vertex: HIDDEN.vertex, fragment: HIDDEN.fragment(TONE) }, { ...own, uRim: rim(stands.line), uAhead: { value: 0.7 } }, { ...OVER, transparent: false, depthFunc: GreaterDepth, side: DoubleSide }), 1.4));
    if (this.paint.grade.shadow) {
      const dark = plain(row.shade, this.paint.bare({ vertex: FIGURE.shade, fragment: 'void main() { gl_FragColor = vec4(1.0); }' }, own, { side: DoubleSide }));
      dark.userData.dark = true;
      out.push(dark);
    }
    return out;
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
    for (const f of this.all.values()) for (let i = 0; i < f.rows.length; i++) {
      const row = f.rows[i]!;
      row.flush();
      for (const m of f.meshes[i]!) m.visible = row.count > 0;
    }
  }
  dispose(): void {
    this.wardrobe.dispose();
    for (const f of this.all.values()) for (const r of f.rows) r.dispose();
  }
}
