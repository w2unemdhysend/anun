import type { Pen } from '../../letters';
import { clamp01, easeOut, mix, span, type Forge } from '../kit';
import { brink, burst, finish, glide, halo, homeward, IRON, landing, matter, PALEWOOD, pit, pose, rectOn, RED, ringing, rise, spray, standOf, STEEL, track, trapdoor, WOOD, type Ease } from '../props';
import { add, block, cross, INK, lathe, loft, mul, onSide, paint, place, shadow, sub, toWorld, turn, unit, type Eye, type Glow, type M, type Matter, type Part, type Solid, type V } from '../solid';
import { aim, blend, coat, hull, joint, lerp, limb, line, mark, mirror, skin, twins } from '../living';

/* ------------------------------------------------------------ the cat */

const FUR = matter([42, 34, 62], [70, 70, 104], [108, 120, 156], [150, 168, 202], [216, 226, 242]);
const DARK = matter([24, 18, 38], [40, 36, 62], [60, 62, 92], [84, 90, 124], [136, 144, 172]);
const CREAM = matter([146, 112, 108], [200, 172, 156], [242, 226, 204], [255, 247, 232], [255, 253, 246]);
const PINK = matter([116, 42, 62], [168, 76, 92], [216, 118, 126], [240, 156, 154], [255, 206, 196]);
const COAT = [FUR, DARK, CREAM] as const;

/* Its head looks along z. Zero is the middle of the skull, a head is some 46 units wide. Each half of the face is one plane. */
const LOOK = unit([0.4, -0.04, 0.9]);
const onFace = (x: number, y: number): V => [x, y, (15.9 - LOOK[0] * Math.abs(x) - LOOK[1] * y) / LOOK[2]];
const SKULL = coat(
  hull(twins(onFace(0, -8), onFace(6.5, -12), onFace(17.5, -9.5), onFace(21, 3), onFace(12, 14), onFace(0, 13), [8, -19.5, 4], [9.5, -19.5, -6], [19.5, -12.5, -3], [24, 3, 0], [15, 14.5, 0], [13, -11, -15], [14, 4, -16], [8, 13, -11])),
  ([, y, z]) => (y > 11 && z > 4 ? 2 : 0),
);
const MUZZLE = hull(twins([12, 4, 12], [9, 13.5, 11], [4, -1, 16], [8.5, 4, 20], [7.5, 10, 20.5], [4, 14.5, 17], [2.4, 1.5, 23.5], [0, 5, 25.5], [0, 10, 24.8], [0, 14.5, 19]));
const NOSE = hull(twins([3.4, 0.6, 23.4], [2.6, 0.2, 20], [0, 4.8, 27], [0, 1, 25.8], [0, 5, 23]));
const RUFF = [hull([[21, -2, 2], [22, 5, 3], [19, 4, -7], [17, 1, 3], [31.5, 8, -4]]), hull([[20, 4, 3], [16, 11, 4], [17, 9, -6], [13, 6, 2], [27, 17, -2]])] as const;
/** An ear has its own zero in the middle of its foot. Its front is one plane, and the inside is painted on that. */
const EAR_AT: V = [12, -14.5, 0];
const [E1, E2, E3]: readonly [V, V, V] = [[-7, -3.4, 4.4], [7, 3.6, 4], [4.5, -22.5, -1]];
const EAR = hull([E1, E2, E3, [6, 3, -5], [-6, -4, -5]]);
const heartOf = lerp(lerp(E1, E2, 0.5), E3, 0.36);
const INSIDE = [E1, E3, E2].map((p) => add(lerp(heartOf, p, 0.62), [0, 0, 0.05])) as unknown as readonly [V, V, V];

interface Mood {
  /** 0 wide open, 1 closed. */
  lid: number;
  /** How much it is pleased: the cheeks push the lower lids up. */
  smile: number;
  /** Where it looks, -1..1 each way. */
  gaze: readonly [number, number];
  /** How large the pupils are, 0..1. */
  wide: number;
  /** Left and right ear: 1 pricked, -1 laid back. */
  ears: readonly [number, number];
  /** The mouth, 0 closed. */
  meow: number;
}

/** One eye, drawn on the plane of the face. `out` is the way to the temple. */
function eye(g: Pen, e: Eye, m: M, out: 1 | -1, { lid, smile, gaze, wide }: Mood): void {
  const right = unit([LOOK[2], 0, -LOOK[0] * out]);
  onSide(g, e, m, add(onFace(10.6 * out, -2.6), [0, 0, 0.1]), right, unit(cross([LOOK[0] * out, LOOK[1], LOOK[2]], right)), () => {
    const [rx, ry] = [6.1, 5.7];
    // It rises a little towards the temple.
    g.rotate(-0.14 * out);
    const almond = (q: number): void => {
      g.beginPath();
      g.moveTo(-rx * q, 1.2 * out * q);
      g.bezierCurveTo(-rx * q, -ry * 1.25 * q, rx * q, -ry * 1.25 * q, rx * q, -1.2 * out * q);
      g.bezierCurveTo(rx * q, ry * 1.2 * q, -rx * q, ry * 1.2 * q, -rx * q, 1.2 * out * q);
      g.closePath();
    };
    g.lineCap = 'round';
    if (lid > 0.86) {
      g.beginPath();
      g.moveTo(-rx * 0.95, -0.4);
      g.quadraticCurveTo(0, 4.6, rx * 0.95, -0.4);
      g.strokeStyle = INK;
      g.lineWidth = 1.7;
      g.stroke();
      return;
    }
    almond(1.17);
    g.fillStyle = INK;
    g.fill();
    almond(1);
    g.save();
    g.clip();
    g.fillStyle = '#a9cf3f';
    g.fillRect(-9, -9, 18, 18);
    g.fillStyle = '#dcee7c';
    g.beginPath();
    g.ellipse(0, 3.4, 6, 4, 0, 0, Math.PI * 2);
    g.fill();
    const [x, y] = [gaze[0] * 2.4, gaze[1] * 1.7];
    g.fillStyle = '#1b0f1c';
    g.beginPath();
    g.ellipse(x, y, 1.3 + wide * 2.1, 3.7 + wide * 0.5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(x - 1.5, y - 1.9, 1.15, 1.25, 0, 0, Math.PI * 2);
    g.fill();
    // The upper lid is straight: this cat has seen many blanks.
    const top = mix(-ry * 1.05, 2.2, lid);
    g.beginPath();
    g.rect(-9, -12, 18, 12 + top);
    g.fillStyle = FUR(0.62, 0);
    g.fill();
    g.fillStyle = INK;
    g.fillRect(-9, top - 0.6, 18, 1.35);
    if (smile > 0) {
      g.beginPath();
      g.ellipse(0, ry * 1.9 - smile * 3.4, 8.4, 5, 0, 0, Math.PI * 2);
      g.fillStyle = FUR(0.5, 0);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 0.9;
      g.stroke();
    }
    g.restore();
  });
}

function head(g: Pen, e: Eye, m: M, mood: Mood, glow: Glow): void {
  const facing = m[10]!;
  const put = (body: Solid, of: Matter | readonly Matter[], at: M = m): void => paint(g, e, [{ body, m: at, of }], { glow });
  const ears = ([-1, 1] as const).map((s) => ({ s, at: mul(m, place(EAR_AT[0] * s, EAR_AT[1], EAR_AT[2]), turn('z', s * (mood.ears[s < 0 ? 0 : 1] < 0 ? -mood.ears[s < 0 ? 0 : 1] * 0.7 : 0) + s * 0.04), turn('x', mood.ears[s < 0 ? 0 : 1] < 0 ? mood.ears[s < 0 ? 0 : 1] * 0.5 : mood.ears[s < 0 ? 0 : 1] * 0.12)) }));
  const ruffs = ([-1, 1] as const).flatMap((s) => RUFF.map((b): Part => ({ body: s < 0 ? mirror(b) : b, m, of: FUR })));
  paint(g, e, ruffs, { glow, sort: true });
  put(SKULL, COAT);
  // Three dark wedges on the forehead, two on each cheek.
  const brow = (x: number, k: number): V => [x, mix(-19.5, -12, k), mix(4, onFace(6.5, -12)[2], k) + 0.05];
  for (const [x, w, l] of [[0, 1.9, 1], [-4.6, 1.5, 0.75], [4.6, 1.5, 0.75]] as const) mark(g, e, m, DARK, [brow(x - w, 0), brow(x + w, 0), brow(x * 0.86, l)]);
  for (const s of [-1, 1] as const)
    for (const y of [-3.4, 1.6]) {
      const at: V[] = [onFace(20.6 * s, y + 1.6), onFace(20 * s, y - 1.2), onFace(15.4 * s, y + 0.4 + (y > 0 ? 1.4 : 0.6))];
      mark(g, e, m, DARK, s > 0 ? at.reverse() : at);
    }
  if (facing > -0.2) for (const s of [-1, 1] as const) if (m[8]! * LOOK[0] * s + m[10]! * LOOK[2] > 0.02) eye(g, e, m, s, mood);
  // Far whisker, muzzle, nose, mouth.
  g.lineCap = g.lineJoin = 'round';
  put(MUZZLE, CREAM);
  put(NOSE, PINK);
  if (facing > 0) {
    const o = mood.meow;
    line(g, e, m, [[0, 5.2, 25.9], [0, 8.4, 25.4]], 0.9, INK);
    line(g, e, m, [[-6, 6.8, 21.6], [-4, 9, 23], [-1.6, 9.6, 24.5], [0, 8.4, 25.4], [1.6, 9.6, 24.5], [4, 9, 23], [6, 6.8, 21.6]], 0.95, INK);
    if (o > 0.02) mark(g, e, m, () => '#6d1626', [[-2.4, 9.8, 24.7], [2.4, 9.8, 24.7], [1.6, 9.8 + 3.6 * o, 24], [-1.6, 9.8 + 3.6 * o, 24]]);
  }
  for (const s of [-1, 1] as const) for (const [y, dy] of [[4.6, -2.6], [6.4, 0.6], [8, 3.6]] as const) line(g, e, m, [[7.8 * s, y, 20.4], [16 * s, y + dy * 0.6, 19], [25 * s, y + dy + 1.4, 14]], 0.55, '#fff6e6');
  for (const { s, at } of ears.sort((a, b) => a.at[11]! - b.at[11]!)) {
    put(s > 0 ? EAR : MIRRORED, FUR, at);
    mark(g, e, at, PINK, s > 0 ? [INSIDE[0], INSIDE[1], INSIDE[2]] : [INSIDE[2], INSIDE[1], INSIDE[0]].map(([x, y, z]): V => [-x, y, z]), 0);
  }
}
const MIRRORED = mirror(EAR);


/* The body: a pear when it sits, long when it walks. Each ring is [y, z, half its width, half its depth]; the back is where a ring begins. */
type Ring = readonly [y: number, z: number, rx: number, rz: number];
const SITS: readonly Ring[] = [[-1, -9, 14, 12], [-8, -9, 21, 18], [-21, -6.5, 20.5, 17.5], [-35, -2, 17, 15], [-48, 2.5, 15, 12.5], [-59, 5, 11, 10], [-67, 6, 8.5, 8.5]];
const WALKS: readonly Ring[] = [[-38, -29, 6.5, 6.5], [-37.5, -22, 11.5, 11.5], [-35, -9, 12.5, 12], [-34.5, 3, 12.5, 12.5], [-37, 14, 12.5, 13], [-43, 22, 10.5, 11], [-50, 27, 8.5, 9]];
const SIDES = 10;
interface Pose extends Mood {
  /** Where it is on the table and where it looks. */
  x: number;
  z: number;
  yaw: number;
  /** How deep it is still in the table. */
  sunk: number;
  /** 0 it sits, 1 it stands on four legs. */
  up: number;
  /** How far it leans forward, in radians. */
  lean: number;
  /** The head: where it looks in the world, how far the nose is down, and how it is put to the side. */
  look: number;
  nod: number;
  tilt: number;
  /** How far the head is stretched forward. */
  neck: number;
  /** Where its hands are in the world: the one on its right side and the one on its left. */
  hands: readonly [V, V];
  /** How far its left hand has gone over to the plate. */
  reach: number;
  /** How far it has walked. */
  way: number;
  hammer: M;
  /** How far the hammer has moved from its hand into its mouth. */
  bite: number;
  /** It holds the hammer before its chest and no longer over the anvil. */
  held: boolean;
  sway: (t: number) => number;
}
const rings = ({ up, lean }: Pose): { at: V; n: V; rx: number; rz: number }[] => {
  const line2 = SITS.map((a, i): Ring => a.map((v, j) => mix(v, WALKS[i]![j]!, up)) as unknown as Ring);
  const [hy, hz] = [line2[1]![0], line2[1]![1]];
  const bent = line2.map(([y, z, rx, rz], i): Ring => {
    const a = lean * Math.min(1, i / 4);
    const [dy, dz] = [y - hy, z - hz];
    return [hy + dy * Math.cos(a) + dz * Math.sin(a), hz - dy * Math.sin(a) + dz * Math.cos(a), rx, rz];
  });
  return bent.map(([y, z, rx, rz], i) => {
    const [a, b] = [bent[Math.max(0, i - 1)]!, bent[Math.min(bent.length - 1, i + 1)]!];
    const w = unit([0, b[0] - a[0], b[1] - a[1]]);
    return { at: [0, y, z], n: [0, -w[2], w[1]], rx, rz };
  });
};
const PAW = coat(hull([[-4.6, -3, -6], [4.6, -3, -6], [-5.6, 3.4, -5], [5.6, 3.4, -5], [-6, -1, 3], [6, -1, 3], [-6.2, 4, 4], [6.2, 4, 4], [-3.6, -4.2, 2], [3.6, -4.2, 2], [-3.8, -0.6, 8], [3.8, -0.6, 8], [-4, 4, 8.4], [4, 4, 8.4]]), () => 0);
/** A paw with its toes. */
function paw(g: Pen, e: Eye, m: M, glow: Glow, k = 1): void {
  const at = k === 1 ? m : mul(m, [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0]);
  paint(g, e, [{ body: PAW, m: at, of: CREAM }], { glow });
  if (at[10]! * Math.cos(e.tilt) - at[6]! * Math.sin(e.tilt) < 0.1) return;
  for (const x of [-1.7, 1.7]) line(g, e, at, [[x, -0.6, 7.6], [x * 1.1, 2.6, 8.6]], 0.75, INK);
}
/** An egg that lies along z: the haunch of a cat. */
const EGG: Solid = ((b: Solid): Solid => ({ ...b, points: b.points.map(([x, y, z]): V => [x, z, y]), faces: b.faces.map((f) => ({ ...f, at: [...f.at].reverse() })) }))(lathe([[0, -1], [0.78, -0.62], [1, 0.05], [0.72, 0.72], [0, 1]], 7));
/** The white ruffle on its chest. */
const TUFT = hull([[-9, -9, 9], [9, -9, 9], [-12, 0, 7], [12, 0, 7], [0, -8, 14.5], [-5, 0, 16.5], [5, 0, 16.5], [-6.5, 9, 12], [6.5, 9, 12], [0, 15, 14.5]]);
/* The hammer: zero is where the hand holds it, the handle goes to the right, and it strikes downwards. */
const REACH = 34;
const HANDLE = loft([-10, 4, 30, 42].map((x, i) => Array.from({ length: 6 }, (_, j): V => [x, Math.sin((j / 6) * Math.PI * 2) * [2.3, 2.1, 1.7, 1.7][i]!, Math.cos((j / 6) * Math.PI * 2) * [2.1, 1.9, 1.5, 1.5][i]!])));
const oct = (y: number, r: number, c: number): V[] => ([[-r + c, -r], [r - c, -r], [r, -r + c], [r, r - c], [r - c, r], [-r + c, r], [-r, r - c], [-r, -r + c]] as const).map(([x, z]) => [REACH + x, y, z]);
const MALLET = loft([oct(12, 5.6, 2), oct(10.6, 7, 2.4), oct(5.6, 7, 2.4), oct(-6.2, 7, 2.4), oct(-9.6, 7, 2.4), oct(-11, 5.6, 2)], { mats: [1, 1, 1, 0, 1, 1, 1] });
const smallHammer = (g: Pen, e: Eye, m: M, glow: Glow): void => paint(g, e, [{ body: HANDLE, m, of: WOOD }, { body: MALLET, m, of: [RED, STEEL] }], { glow });

const ARM = [0, 0.16, 1] as const;
const FOREARM = [0, 0.22, 0.38, 0.55, 0.71, 1] as const;
const striped = (band: number): number => (band === 1 || band === 3 ? 1 : 0);
const TAIL = [0, 0.24, 0.4, 0.52, 0.72, 0.96, 1] as const;
const TAILMATS = [0, 1, 0, 1, 0, 1, 1] as const;
const STEP = 27;

function draw(g: Pen, e: Eye, q: Pose, glow: Glow): void {
  const root = mul(place(q.x, q.sunk, q.z), turn('y', q.yaw));
  const spine = rings(q);
  const local = (v: V): V => toWorld(root, v);
  /** A place on the skin: how far along the body, and how far around it from the back. */
  const on = (t: number, a: number): V => {
    const [i, k] = [Math.min(spine.length - 2, Math.floor(t)), t - Math.min(spine.length - 2, Math.floor(t))];
    const at = (r: (typeof spine)[number]): V => add(add(r.at, [Math.sin(a) * r.rx, 0, 0]), r.n, Math.cos(a) * r.rz);
    return lerp(at(spine[i]!), at(spine[i + 1]!), k);
  };
  const body = skin(
    spine.map((r) => Array.from({ length: SIDES }, (_, i): V => add(add(r.at, [Math.sin(((i + 0.5) / SIDES) * Math.PI * 2) * r.rx, 0, 0]), r.n, Math.cos(((i + 0.5) / SIDES) * Math.PI * 2) * r.rz))),
    (band, side) => (band > 0 && (side === 4 || (band > 2 && (side === 3 || side === 5))) ? 2 : 0),
  );
  const chest = spine[4]!;
  const near = Math.sin(q.yaw) > 0 ? -1 : 1;
  const [here, ahead] = [local([0, 0, 0]), local([0, 0, 1])];
  const facing = sub(ahead, here);
  /** On the table a foot goes back as fast as the body goes on; in the air it swings forward. */
  const stride = (late: number): { step: number; air: number } => {
    const f = (((q.way / STEP / 2 + late) % 1) + 1) % 1;
    return f < 0.56 ? { step: mix(1, -1, f / 0.56), air: 0 } : { step: mix(-1, 1, glide((f - 0.56) / 0.44)), air: Math.sin(((f - 0.56) / 0.44) * Math.PI) * 8 };
  };
  const foreleg = (side: number, only?: 'arm' | 'paw'): void => {
    const from = local(add(chest.at, [side * mix(12.5, 8, q.up), 2, 1]));
    const { step, air } = stride(side < 0 ? 0 : 0.5);
    const hand = lerp(q.hands[side < 0 ? 0 : 1], local([side * 8, -4 - air, 16 + step * STEP * 0.28]), q.up);
    const bone = mix(21, 17, q.up);
    const elbow = joint(from, hand, bone, bone, sub(local([side * mix(0.7, 0.15, q.up), mix(0.8, 0.3, q.up), -1]), here));
    const thick = mix(7.4, 6.4, q.up);
    const past = add(elbow, unit(sub(elbow, hand)), 3.4);
    if (only !== 'paw') paint(g, e, [
      { body: limb([from, elbow], ARM, (t) => (t ? mix(thick, 5.6, t) : thick * 0.6), 6), of: FUR },
      { body: limb([past, hand], FOREARM, (t) => (t ? mix(6, 4.5, t) : 3.4), 6, striped), of: COAT },
    ], { glow });
    if (only !== 'arm') paw(g, e, aim(hand, lerp(unit(sub(hand, elbow)), facing, q.up)), glow, mix(1.06, 0.94, q.up));
  };
  const hindleg = (side: number): void => {
    const { step, air } = stride(side < 0 ? 0.5 : 0);
    const toe = local(lerp([side * 17, -4, 23], [side * 8.5, -4 - air, -19 + step * STEP * 0.28], q.up));
    const heel = local(lerp([side * 17, -5, 6], [side * 8.5, -13 - air, -26 + step * STEP * 0.3], q.up));
    const knee = local(lerp([side * 16, -8, 2], [side * 9, -24, -12 + step * 3], q.up));
    if (q.up > 0.2) paint(g, e, [{ body: limb([knee, heel], [0, 1], (t) => mix(6, 4.2, t), 6), of: FUR }], { glow });
    paint(g, e, [{ body: limb([add(heel, unit(sub(heel, toe)), 2), toe], [0, 0.14, 1], (t) => (t ? mix(5.4, 4.3, q.up) : 3), 6), of: FUR }], { glow });
    paw(g, e, aim(toe, facing), glow);
    const at = local(lerp([side * 15, -15, 1], [side * 8, -31, -17 + step], q.up));
    const way = sub(local(lerp([side * 0.12, -0.12, 1], [side * 0.1, 1, 0.55], q.up)), here);
    paint(g, e, [{ body: EGG, m: mul(aim(at, way, [0, -1, 0.001]), [mix(10, 6.5, q.up), 0, 0, 0, 0, mix(14.5, 9, q.up), 0, 0, 0, 0, mix(18, 13.5, q.up), 0]), of: FUR }], { glow });
  };

  // The tail follows what the rest does, its tip last of all.
  const tail = ([[[0, -7, -22], [0, -34, -32]], [[-9, -4.5, -36], [0, -48, -38]], [[-26, -5, -40], [0, -66, -37]], [[-38, -14, -32], [0, -84, -38]], [[-41, -30, -27], [0, -97, -33]]] as const).map(([a, b], i): V => add(local(lerp(a, b, q.up)), sub(local([1, 0, 0]), local([0, 0, 0])), q.sway(i / 4) * i * 3.2));
  const [low, high] = [lerp([0, -14, -2], [0, -26, -4], q.up), add(spine[6]!.at, [0, -9, 5])];
  shadow(g, e, [
    { body: EGG, m: mul(root, place(...low), [mix(23, 12, q.up), 0, 0, 0, 0, mix(14, 20, q.up), 0, 0, 0, 0, mix(24, 30, q.up), 0]), of: FUR },
    { body: EGG, m: mul(root, place(...high), [20, 0, 0, 0, 0, 17, 0, 0, 0, 0, 18, 0]), of: FUR },
  ], { level: q.sunk, alpha: 0.38 });
  paint(g, e, [{ body: limb(tail, TAIL, (t) => (t > 0.95 ? 2.6 : mix(5.6, 4.7, t)), 6, (b) => TAILMATS[b] ?? 0), of: COAT }], { glow });

  hindleg(-near);
  const mouth = (m: M): M => mul(m, place(15, 8.8, 22), turn('y', 0.12), turn('z', Math.PI));
  const neck = spine[6]!;
  const at = local(add(neck.at, [0, mix(-9, -7, q.up), mix(4, 7, q.up) + q.neck]));
  const skull = mul(place(...at), turn('y', q.look), turn('x', q.nod), turn('z', q.tilt));
  const tool = mul(place(0, Math.sin(q.bite * Math.PI) * 5), blend(q.hammer, mouth(skull), q.bite));
  paint(g, e, [{ body, m: root, of: COAT }], { glow });
  // Stripes hang from the ridge of its back.
  for (const [t, w, l] of [[1.5, 0.16, 1.7], [2.25, 0.15, 1.75], [3, 0.14, 1.7], [3.75, 0.13, 1.5]] as const)
    for (const side of [-1, 1] as const) {
      const cut = (from: number, to: number): V[] => {
        const [a, b] = [1 - from / l, 1 - to / l];
        const all = [on(t - w * a, side * from), on(t - w * b, side * to), on(t + w * b, side * to), on(t + w * a, side * from)];
        return side < 0 ? all.reverse() : all;
      };
      for (const [from, to] of [[0, 0.314], [0.314, 0.942], [0.942, l]] as const) mark(g, e, root, DARK, cut(from, to));
    }
  paint(g, e, [{ body: TUFT, m: mul(root, aim(add(chest.at, [0, -1, 0]), [0, chest.n[1] * -1, -chest.n[2]], [0, -0.7 * (1 - q.up) - 0.72, 0.7 * q.up])), of: CREAM }], { glow });
  if (!q.held) smallHammer(g, e, tool, glow);
  // The hand that holds the hammer closes around it.
  const grips = q.held && q.reach < 0.02 && q.up < 0.02;
  foreleg(-near, grips ? 'arm' : undefined);
  hindleg(near);
  if (q.held && q.up > 0.5) foreleg(near);
  head(g, e, skull, q, glow);
  if (q.held) smallHammer(g, e, tool, glow);
  if (grips) foreleg(-near, 'paw');
  if (!q.held || q.up <= 0.5) foreleg(near);
}

/* ------------------------------------------------------------ the little anvil */

const foot = (y: number, w: number, d: number, c = 3, x = 0): V[] => ([[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]] as const).map(([a, b]) => [x + a, y, b]);
const TOP = -42;
const STUMP = lathe([[27, 0], [25.6, -5.5], [25.2, -10.5], [23.4, -16.5]], 9, { mats: [1, 0, 2, 0, 1] });
const WAIST = loft([foot(-16.5, 21, 15), foot(-20, 21, 15), foot(-24, 11, 8), foot(-28, 11, 8), foot(-34, 26, 18)]);
const FACE = loft([foot(-34, 27, 19, 2.5), foot(TOP + 0.8, 27, 19, 2.5), foot(TOP, 26.2, 18.2, 2.5)]);
const horn = (x: number, r: number, y: number): V[] => Array.from({ length: 8 }, (_, i) => (i < 6 ? [x, y + Math.sin((i / 5) * Math.PI) * r * 0.62, Math.cos((i / 5) * Math.PI) * r] : [x, y - r * 0.1, (i === 6 ? -0.6 : 0.6) * r]));
const HORN = loft([horn(26, 14, -38), horn(35, 11, -38.6), horn(45, 5.6, -40), [[51, -41.4, 0]]]);

const TAPS = [
  { at: 0.17, u: -0.14, big: 1 },
  { at: 0.305, u: 0.14, big: 1 },
  { at: 0.45, u: 0, big: 1.5 },
] as const;
const deg = Math.PI / 180;
/** Where the anvil stands, and the cat. */
const A: V = [46, 0, -6];
const SEAT: V = [-40, 0, -14];
const PHI = -18 * deg;
/** The openings they come through, and how far down the anvil is out of sight. */
const RIM = rectOn(place(...A), 30, 30, [0, 0], 11);
const DEEP = 82;
const SEATRIM = rectOn(mul(place(...SEAT), turn('y', 46 * deg)), 31, 34, [0, 0], 12);

export const cat: Forge = {
  ms: 4900,
  still: 0.424,
  cues: [
    [TAPS[0].at, 'hammer'],
    [TAPS[1].at, 'hammer'],
    [TAPS[2].at, 'bighammer'],
    [0.53, 'meow'],
    [0.685, 'swish'],
    [0.91, 'ding'],
  ],
  draw(s) {
    const { g, p, calm, w } = s;
    const st = standOf(s, { side: 108, up: 150, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(0.56, 48 / W, 38 / H);
    if (p >= 0.955) return finish(s, 0.4, glide(span(p, 0.76, 0.965)));

    const [t1, t2, t3] = TAPS.map((t) => t.at) as [number, number, number];
    const give: Ease = (q) => easeOut(q) + 0.3 * ringing(q, 1);
    const grown = track(p, [0, 0.76], [t1, 0.76], [t1 + 0.04, 0.85, give], [t2, 0.85], [t2 + 0.04, 0.93, give], [t3, 0.93], [t3 + 0.05, 1, give]);
    const thick = track(p, [0, 7.5], [t1, 7.5], [t1 + 0.012, 6, easeOut], [t2, 6], [t2 + 0.012, 4.6, easeOut], [t3, 4.6], [t3 + 0.012, 3.2, easeOut], [0.88, 2]);
    const hotter = calm ? 0 : Math.max(...TAPS.map((t) => (p < t.at ? 0 : 1 - span(p, t.at, t.at + 0.09)))) * 0.14;
    const hot = track(p, [0, 1], [t1, 0.97], [t1 + 0.02, 0.84], [t2, 0.8], [t2 + 0.02, 0.7], [t3, 0.67], [t3 + 0.02, 0.6], [0.8, 0.52]) + hotter;
    const cold = glide(span(p, 0.76, 0.965));

    // The plate: a small push, a look, and then over the edge with it. On its way down it turns its face to us by itself.
    const nudge = track(p, [0.605, 0], [0.63, 4, easeOut], [0.65, 4], [0.7, 27, (q) => q ** 1.7]);
    const go = glide(span(p, 0.672, 0.875));
    const jolt = calm ? 0 : TAPS.reduce((v, t) => v + ringing(span(p, t.at, t.at + 0.07)) * t.big, 0);
    // Both come up through the table. The anvil goes back down the same way, the cat walks.
    const { sunk, open } = trapdoor(p, 0.08, 0.745, 0.855);
    const cat = trapdoor(p, 0.1, 2, 3);
    const rising = p < 0.5 ? sunk * DEEP : 0;
    const below = cat.sunk * 134;
    const from = { at: [A[0] - nudge * 0.3, TOP - thick + jolt + rising, A[2] + nudge] as V, lean: 1, k, turn: nudge * 0.008 };
    const sheet = go < 1 ? mul(homeward(st, from, go, 6), [mix(grown, 1, go), 0, 0, 0, 0, mix(grown, 1, go), 0, 0, 0, 0, 1, 0]) : st.home;
    const lit: V = [sheet[3]!, sheet[7]! - 10, sheet[11]! + 4];
    const glow: Glow = { at: lit, reach: 105, k: hot * 0.95 * (1 - cold) * (1 - cat.sunk) };

    // The anvil.
    const root = mul(place(A[0], jolt + sunk * DEEP, A[2]));
    const parts: Part[] = [{ body: STUMP, m: root, of: [WOOD, PALEWOOD, IRON] }, { body: WAIST, m: root, of: IRON }, { body: HORN, m: root, of: STEEL }, { body: FACE, m: root, of: STEEL }];
    shadow(g, e, [parts[0]!, parts[2]!, parts[3]!], { alpha: 0.4 * (1 - Math.min(1, sunk * 3)) });
    halo(g, e, [A[0], TOP, A[2]], 90, 62, 0.3 * hot * (1 - go) * (1 - sunk));
    pit(g, e, RIM, open, sunk, () => {
      paint(g, e, parts, { glow });
      if (go < 0.15) shadow(g, e, [{ body: BLANK, of: IRON, m: mul(pose({ ...from, k: 1 }), [W * k * grown, 0, 0, 0, 0, H * k * grown, 0, 0, 0, 0, thick, 0]) }], { level: TOP + jolt, alpha: 0.42 * (1 - go / 0.15) });
    });

    // The hammer: slow up, a moment of stillness, down with all it has.
    const fall: Ease = (q) => q ** 2.2;
    const hit = (u: number, y: number): V => [A[0] + u * W * k - REACH * Math.cos(PHI), TOP - thick - 12 - y, A[2] + REACH * Math.sin(PHI)];
    const up = track(p, [0, 0.35], [0.06, 0.3], [0.13, 1], [0.15, 1.04], [t1, 0, fall], [t1 + 0.03, 0.34, rise], [t1 + 0.045, 0.34], [t2 - 0.045, 1], [t2 - 0.022, 1.05], [t2, 0, fall], [t2 + 0.03, 0.3, rise], [t2 + 0.075, 0.34], [t3 - 0.04, 1.16], [t3 - 0.018, 1.22], [t3, 0, fall], [t3 + 0.035, 0.42, rise], [t3 + 0.06, 0.5]);
    // The wrist is a little later than the arm.
    const wrist = track(p, [0, -38], [0.06, -40], [0.145, -104], [0.155, -106], [t1, 0, fall], [t1 + 0.025, -24, rise], [t1 + 0.045, -26], [t2 - 0.03, -104], [t2 - 0.018, -106], [t2, 0, fall], [t2 + 0.025, -22, rise], [t2 + 0.075, -30], [t3 - 0.028, -112], [t3 - 0.014, -114], [t3, 0, fall], [t3 + 0.03, -30, rise], [t3 + 0.06, -60]);
    const u = track(p, [t1 + 0.04, TAPS[0].u], [t2 - 0.03, TAPS[1].u], [t2 + 0.09, TAPS[1].u], [t3 - 0.03, TAPS[2].u]);
    const strike = hit(u, 0);
    const grip: V = [mix(strike[0], 1, up) + Math.sin(clamp01(up) * Math.PI) * 5, mix(strike[1] + jolt, -84, up) + below, mix(strike[2], -12, up)];

    // The cat: what it thinks comes first in the eyes, then in the ears, then the head goes, and the rest follows.
    const yaw = track(p, [0, 46], [0.48, 46], [0.55, 36], [0.6, 48], [0.665, 50], [0.76, -62]) * deg;
    const standing = glide(span(p, 0.68, 0.765));
    const walk = span(p, 0.715, 0.905);
    const way = ((w / 2 / e.u + 42 + SEAT[0]) / 0.88) * (0.45 * walk + 0.55 * walk * walk) * Math.min(1, walk * 4);
    const lean = track(p, [0, 0.08], [0.06, 0.08], [0.145, -0.1], [t1, 0.24, fall], [t1 + 0.04, 0.12], [t2 - 0.02, -0.08], [t2, 0.24, fall], [t2 + 0.075, 0.26], [t3 - 0.016, -0.2], [t3, 0.32, fall], [t3 + 0.05, 0.12], [0.53, -0.06], [0.575, -0.04], [0.61, 0.4], [0.65, 0.36], [0.695, 0.5], [0.75, 0]);
    const [x, z] = [SEAT[0] + Math.sin(yaw) * way * span(yaw, 0, -40 * deg), SEAT[2] + Math.cos(yaw) * way * span(yaw, 0, -40 * deg)];
    const body = mul(place(x, below, z), turn('y', yaw));
    const swing = mul(place(...grip), turn('y', PHI), turn('z', wrist * deg));
    // Before its chest it holds the hammer with both hands, the head at its cheek.
    const proud = mul(body, place(0, -8, -9), turn('x', lean * 0.9), place(0, 8, 9), aim([9, -24, 20], [0.1, 0.05, 1], [-0.72, -0.7, 0]), turn('z', -Math.PI / 2 - 0.02));
    const take = glide(span(p, t3 + 0.045, t3 + 0.105));
    const tool = blend(swing, proud, take);
    const plate = toWorld(sheet, [-W * 0.24, 0, 0]);
    const reach = glide(span(p, 0.565, 0.608)) * (1 - glide(span(p, 0.692, 0.72)));
    const touch: V = [plate[0], TOP - thick - 5 - 13 * Math.sin(Math.PI * span(p, 0.565, 0.608)), plate[2]];
    const knee = toWorld(body, [-14, -27, 15]);
    const blinks = Math.max(...TAPS.map((t) => track(p, [t.at - 0.02, 0], [t.at - 0.004, 1], [t.at + 0.022, 1], [t.at + 0.04, 0])));
    const twitch = TAPS.reduce((v, t) => v + (p > t.at ? (1 - span(p, t.at, t.at + 0.07)) ** 2 : 0), 0);
    const flick = Math.sin(span(p, 0.35, 0.385) * Math.PI) + Math.sin(span(p, 0.62, 0.65) * Math.PI);
    const q: Pose = {
      x, z, yaw, up: standing, lean, sunk: below,
      look: track(p, [0, 30], [0.06, 40], [0.33, 40], [0.36, 50], [0.4, 40], [t3, 42], [0.48, 40], [0.535, -6], [0.585, -8], [0.62, 6], [0.645, 4], [0.69, 34], [0.755, -42], [0.82, -47]) * deg,
      nod: track(p, [0, -0.1], [0.06, 0], [0.14, -0.16], [t1, 0.16, fall], [t1 + 0.05, 0.02], [t2 - 0.02, -0.14], [t2, 0.16, fall], [0.36, 0.22], [0.39, 0.16], [t3 - 0.02, -0.2], [t3, 0.22, fall], [0.49, 0], [0.54, -0.46], [0.58, -0.42], [0.62, -0.2], [0.65, -0.2], [0.69, 0.12], [0.75, -0.18]),
      tilt: track(p, [0.33, 0], [0.36, 0.2], [0.39, 0.18], [0.42, 0], [0.49, 0], [0.54, -0.1], [0.6, -0.04], [0.63, 0.13], [0.66, 0.1], [0.7, 0]),
      neck: track(p, [0.32, 0], [0.36, 7], [0.39, 6], [0.43, 0], [0.6, 0], [0.63, 2], [0.7, 0]),
      hands: [lerp(knee, toWorld(tool, [15, 0, 0]), glide(span(p, 0.485, 0.545))), lerp(toWorld(tool, [0, 0, 0]), touch, reach)],
      reach, way, hammer: tool, held: p > t3 + 0.03,
      bite: glide(span(p, 0.665, 0.72)),
      sway: (t) => {
        const q2 = p - t * 0.03;
        return Math.sin((q2 * 3.4 - t * 0.16) * Math.PI * 2) * (0.5 - standing * 0.15) + TAPS.reduce((v, b) => v + ringing(span(q2, b.at, b.at + 0.16), 1.5) * 0.9, 0);
      },
      lid: Math.max(blinks, track(p, [0, 0.3], [0.33, 0.28], [0.35, 0], [0.39, 0], [0.42, 0.3], [0.5, 0.35], [0.53, 1], [0.578, 1], [0.595, 0.36], [0.655, 0.36], [0.68, 0.2], [0.72, 0.3], [0.78, 0.4])),
      smile: track(p, [0.48, 0], [0.54, 1], [0.66, 0.9], [0.7, 0.2], [0.76, 0.4]),
      gaze: [track(p, [0, 0.6], [0.06, 0.75], [t3, 0.75], [0.5, 0.2], [0.58, 0], [0.655, -0.05], [0.675, 0.8], [0.71, 0.6], [0.74, -0.4]), track(p, [0, 0.2], [0.06, 0.55], [t3, 0.55], [0.5, 0], [0.655, -0.1], [0.675, 0.6], [0.74, 0])],
      wide: track(p, [0.1, 0.35], [0.33, 0.35], [0.355, 0.95], [0.39, 0.9], [0.43, 0.35], [0.6, 0.4], [0.63, 0.85], [0.7, 0.5]),
      ears: [mix(0.5, -0.8, twitch) - flick * 0.7, mix(0.5, -0.8, twitch)],
      meow: Math.sin(span(p, 0.52, 0.565) * Math.PI),
    };

    g.save();
    if (rising > 0) brink(g, e, RIM);
    if (go < 1) landing(s, e, sheet, W, H, { thick: thick / (k ** (1 - go) * grown), hot, cold, glow }, go);
    else finish(s, hot, cold);
    g.restore();
    if (walk < 1) pit(g, e, SEATRIM, cat.open, cat.sunk, () => draw(g, e, q, glow));
    TAPS.forEach((t, i) => {
      const at: V = [A[0] + t.u * W * k, TOP - thick, A[2]];
      burst(s, e, at, 21 * t.big, span(p, t.at - 0.002, t.at + 0.022), i + 3);
      spray(s, e, at, span(p, t.at, t.at + 0.17), { n: 24 * t.big, reach: 42 * t.big, seed: 31 + i * 20 });
    });
  },
};
const BLANK = block(1, 1, 1);
