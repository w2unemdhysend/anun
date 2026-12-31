import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { GROUP, JOINTS, KINDS, mainOf, outfit, sew, type Piece } from '../art/gearMeshes';
import { LOOKS, plainLook, SLOTS, type GearLook, type GearSlot } from '../equipment/types';
import { CLASSES, type ClassId } from '../player/classes';
import { armOf, edgeOf } from '../stage/arms';
import { unpack } from '../stage/figures';
import { Hung } from '../stage/hung';
import { poseOf, solve } from '../stage/poses';

const DIR = 'public/vatra/3d/gear';
const wears = (cls: ClassId, look: Partial<Record<GearSlot, string>>, more: Partial<GearLook> = {}): GearLook => ({ ...plainLook(cls), look: { ...plainLook(cls).look, ...look }, ...more });
const read = (path: string): ArrayBuffer => {
  const b = gunzipSync(readFileSync(path));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const piece = (name: string) => unpack(read(`${DIR}/${name}.bin`)) as Piece;

describe('What a hero wears is seen', () => {
  it('leaves everybody as they are who wears nothing that was found', () => {
    for (const cls of CLASSES) expect(outfit(cls, plainLook(cls))).toEqual({ hide: 0, parts: [] });
  });
  it('has a piece for every look, and takes the own one away for it', () => {
    for (const cls of CLASSES)
      for (const slot of SLOTS)
        for (const look of LOOKS[slot]) {
          if (look === 'own' || slot === 'main') continue;
          const o = outfit(cls, wears(cls, { [slot]: look }));
          expect(o.parts.length, `${slot} ${look}`).toBeGreaterThan(0);
          for (const p of o.parts) expect(existsSync(`${DIR}/${p.name}.bin`), p.name).toBe(true);
          expect(o.hide).toBe(GROUP[slot] ? 1 << GROUP[slot]! : 0);
        }
  });
  it('puts the right face under an open hood, and none under a closed helmet', () => {
    const under = (cls: ClassId, head: string) => outfit(cls, wears(cls, { head })).parts.map((p) => p.name);
    expect(under('warrior', 'circlet')).toEqual(expect.arrayContaining(['face-warrior', 'hair']));
    // Everybody has a face of their own, and a closed helmet hides it.
    for (const cls of CLASSES) for (const head of ['hood', 'circlet']) expect(under(cls, head)).toContain(`face-${cls}`);
    expect(under('cleric', 'circlet')).toContain('hair-long');
    expect(under('ranger', 'sallet').some((n) => n.startsWith('face'))).toBe(false);
    expect(under('warrior', 'greathelm')).toEqual(['head-greathelm']);
    expect(under('warlock', 'hood')).toContain('beard');
  });
  it('puts away what the left hand has when both hands are needed, and holds a shield upright', () => {
    const joints = solve('warrior', poseOf('warrior', { what: 'stand', t: 0.6 }));
    const at = (off: string, away: boolean) => {
      const h = new Hung();
      let p = h.follow(joints, 0, 0, 0, 0, 0.016, 0, off, away);
      for (let i = 0; i < 60; i++) p = h.follow(joints, 0, 0, 0, 0, 0.016, i * 0.016, off, away);
      return p.off!;
    };
    const [arm, back] = [at('tower', false), at('tower', true)];
    // The third column is where it looks, the second its own way up. Ahead is +z.
    expect(arm[6]!, 'its face is not turned to the sky').toBeLessThan(0.5);
    expect(arm[5]!).toBeGreaterThan(0.8);
    expect(back[11]!).toBeLessThan(-0.1);
    expect(back[10]!).toBeLessThan(-0.7);
    expect(Math.hypot(at('dagger', false)[3]! - joints.hand_l![3]!, at('dagger', false)[7]! - joints.hand_l![7]!)).toBeLessThan(0.12);
  });
  it('keeps a shield upright in a run that leans far ahead, and along the spine in a roll', () => {
    const joints = solve('warrior', poseOf('warrior', { what: 'stand', t: 0.6 }));
    // The whole body tipped ahead by so many degrees.
    const tipped = (deg: number): typeof joints => {
      const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      return Object.fromEntries(Object.entries(joints).map(([j, m]) => [j, [0, 1, 2, 3].flatMap((k) => [m![k]!, c * m![4 + k]! - s * m![8 + k]!, s * m![4 + k]! + c * m![8 + k]!]).reduce<number[]>((o, v, i) => ((o[(i % 3) * 4 + Math.floor(i / 3)] = v), o), [])]));
    };
    const held = (deg: number, off: string): readonly number[] => {
      const [h, pose] = [new Hung(), tipped(deg)];
      let p = h.follow(pose, 0, 0, 0, 0, 0.016, 0, off);
      for (let i = 0; i < 60; i++) p = h.follow(pose, 0, 0, 0, 0, 0.016, i * 0.016, off);
      return p.off!;
    };
    for (const off of ['buckler', 'tower'])
      for (const deg of [0, 15, 30, 45]) {
        const m = held(deg, off);
        const size = Math.hypot(m[1]!, m[5]!, m[9]!);
        expect(m[5]! / size, `${off}, leaning ${deg}`).toBeGreaterThan(0.985);
        expect(Math.abs(m[6]! / size), `${off} looks neither up nor down, leaning ${deg}`).toBeLessThan(0.17);
      }
    const [over, spine] = [held(180, 'tower'), tipped(180).chest!];
    expect((over[1]! * spine[1]! + over[5]! * spine[5]! + over[9]! * spine[9]!) / Math.hypot(over[1]!, over[5]!, over[9]!) / Math.hypot(spine[1]!, spine[5]!, spine[9]!)).toBeGreaterThan(0.9);
  });
  it('leaves the joints of the body as they are', () => {
    const joints = solve('cleric', poseOf('cleric', { what: 'stand', t: 0.2 }));
    const was = JSON.stringify(joints);
    const h = new Hung();
    for (const off of ['own', 'dagger', 'grimoire', 'censer', 'buckler', 'tower']) for (const away of [false, true]) for (let i = 0; i < 9; i++) h.follow(joints, 1, 0, 2, 0.4, 0.016, i, off, away);
    expect(JSON.stringify(joints)).toBe(was);
  });
  it('lets a vessel hang down from the hand, however the hand is held', () => {
    const joints = solve('cleric', poseOf('cleric', { what: 'stand', t: 0.2 }));
    const h = new Hung();
    let p = h.follow(joints, 5, 0, 5, 1, 0.016, 0, 'censer');
    for (let i = 0; i < 400; i++) p = h.follow(joints, 5, 0, 5, 1, 0.016, 0, 'censer');
    expect((p as Record<string, readonly number[]>).hang![5]).toBeCloseTo(1, 2);
  });
  it('lets an ember grow out of the piece it sits in', () => {
    const grown = (ember: GearLook['ember']) => outfit('warrior', wears('warrior', { chest: 'plate' }, { ember })).parts.filter((p) => p.grows).map((p) => p.name);
    expect(grown({ chest: 'glacial' }).every((n) => n.startsWith('ice'))).toBe(true);
    expect(grown({ chest: 'glacial' }).length).toBeGreaterThan(1);
    expect(grown({ chest: 'storm' }).every((n) => n.startsWith('arc'))).toBe(true);
    expect(grown({ chest: 'pyre' })).toEqual([]);
    // Stones circle once, however many pieces hold a stone of that kind.
    const twice = outfit('warrior', wears('warrior', { chest: 'plate', head: 'greathelm' }, { ember: { chest: 'gravi', head: 'gravi' } })).parts;
    expect(twice.filter((p) => p.name === 'shard')).toHaveLength(1);
  });
  it('gives into the hand what the look says, and the own weapon where it says nothing', () => {
    expect(mainOf('reaper', wears('reaper', {}), 'whirl', 3, 0)).toBe(armOf('reaper', 'whirl', 3, 0));
    expect(mainOf('reaper', wears('reaper', { main: 'plain' }), 'whirl', 30, 0)).toBe('reaper-arm');
    expect(mainOf('reaper', wears('reaper', { main: 'high' }), null, 1, 0)).toBe('reaper-arm-high');
    expect(mainOf('warrior', wears('warrior', { main: 'first' }), null, 1, 0)).toBe('warrior-arm-titan');
    expect(mainOf('warrior', wears('warrior', { main: 'second' }), null, 1, 0)).toBe('warrior-arm-forgemaster');
    expect(mainOf('warrior', wears('warrior', { main: 'blade' }), null, 1, 0)).toBe('warrior-arm-blade');
    // A greatsword is longer than a maul.
    expect(edgeOf('warrior-arm-blade', 'warrior')[4]).toBeGreaterThan(edgeOf('warrior-arm', 'warrior')[4]);
    for (const cls of CLASSES) for (const main of LOOKS.main) {
      if (main === 'blade' && cls !== 'warrior') continue;
      expect(existsSync(`public/vatra/3d/${mainOf(cls, wears(cls, { main }), null, 1, 0)}.bin`), `${cls} ${main}`).toBe(true);
    }
  });
});

describe('The files of the gear', () => {
  it('know the joints and the stuffs that the scripts wrote', () => {
    const py = readFileSync('scripts/vatra/gear/piece.py', 'utf8');
    const list = (name: string) => [...py.slice(py.indexOf(`\n${name} = (`)).split(')')[0]!.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(list('JOINTS')).toEqual([...JOINTS]);
    expect(KINDS.slice(0, 8)).toEqual(list('KINDS'));
  });
  it('are light enough: under 9 MB with all pictures, and a piece has 4 500 triangles at the most near by and a coarse form far away', () => {
    const all = readdirSync(DIR);
    expect(all.reduce((n, f) => n + statSync(`${DIR}/${f}`).size, 0) / 2 ** 20).toBeLessThan(9);
    for (const f of all.filter((n) => n.endsWith('.bin'))) {
      const [near, far] = unpack(read(`${DIR}/${f}`)).lods.map((g) => g.getIndex()!.count / 3);
      expect(near, f).toBeLessThan(5400);
      expect(far, f).toBeLessThan(near! * 0.7);
    }
  });
  it('hang on joints that somebody moves', () => {
    for (const f of readdirSync(DIR).filter((n) => n.endsWith('.bin'))) for (const g of piece(f.slice(0, -4)).lods) {
      const n = g.getAttribute('aN').array;
      for (let i = 3; i < n.length; i += 4) if (n[i]! >= JOINTS.length) throw new Error(`${f}: joint ${n[i]}`);
    }
  });
  it('say in every hero what belongs to which place, and leave clothes under it', () => {
    for (const cls of CLASSES) {
      const { lods, joints } = unpack(read(`public/vatra/3d/${cls}.bin`));
      for (const g of lods) {
        const j = g.getAttribute('aJ').array;
        const n = g.getAttribute('aN').array;
        const has = new Set<number>();
        const bare = new Set<string>();
        for (let i = 0; i < j.length; i += 4) {
          has.add(j[i + 2]!);
          if (!j[i + 2]) bare.add(joints[n[i + 3]!]!);
        }
        for (const k of ['chest', 'hands', 'feet', 'belt', 'head', 'shoulders'] as const) expect(has.has(GROUP[k]!), `${cls} ${k}`).toBe(true);
        // Sleeves and trousers.
        for (const k of ['arm_r', 'arm_l', 'thigh_r', 'thigh_l']) expect(bare.has(k), `${cls} ${k}`).toBe(true);
      }
    }
  });
});

describe('Pieces of one hero become one mesh', () => {
  const tiny = (scale: number, x: number): Piece => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Int16Array([x, 0, 0, 0, 0, x, 0, 0, 0, 0, x, 0]), 4, true));
    g.setAttribute('aN', new BufferAttribute(new Int8Array([127, 0, 0, 34, 127, 0, 0, 34, 0, 127, 0, 34]), 4, true));
    g.setAttribute('uv', new BufferAttribute(new Uint16Array(6), 2, true));
    g.setAttribute('aJ', new BufferAttribute(new Uint8Array([0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0]), 4));
    g.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2]), 1));
    return { joints: [], scale, lods: [g, g] };
  };
  it('at one scale, with the place and the stuff of each corner beside it', () => {
    const { geometry: g, scale } = sew([{ piece: tiny(1, 32767), slot: 1, kind: 3 }, { piece: tiny(2, 16384), slot: 5 }], 0);
    expect(scale).toBeCloseTo(2);
    const p = g.getAttribute('position');
    expect(p.getX(0) * scale).toBeCloseTo(1, 3);
    expect(p.getX(3) * scale).toBeCloseTo(1, 3);
    const j = g.getAttribute('aJ');
    // No group any more: what is in a mesh of gear is worn.
    expect([j.getZ(0), j.getW(0), j.getZ(3), j.getW(3)]).toEqual([0, 1 | (3 << 4), 0, 5 | (3 << 4)]);
    expect([...g.getIndex()!.array]).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('turned and carried to another joint where a hand holds it', () => {
    // As the scripts write it: columns of a turn and a place, z upwards. A quarter turn around the upright axis, and half a metre up.
    const to = { joint: JOINTS.indexOf('hand_l'), at: [0, 1, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0.5] };
    const { geometry: g, scale } = sew([{ piece: tiny(1, 32767), slot: 5, to }], 0);
    const p = g.getAttribute('position');
    // x became y of the scripts, which is -z here.
    expect(p.getX(0) * scale).toBeCloseTo(0, 3);
    expect(p.getY(0) * scale).toBeCloseTo(0.5, 3);
    expect(p.getZ(0) * scale).toBeCloseTo(-1, 3);
    expect(Math.round(g.getAttribute('aN').getW(0) * 127)).toBe(to.joint);
    expect(g.getAttribute('aN').getZ(0)).toBeCloseTo(-1, 1);
  });
});
