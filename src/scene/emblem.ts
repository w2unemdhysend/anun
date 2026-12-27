import { BufferGeometry, Color, Euler, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Quaternion, Shape, Vector3, type Camera } from 'three';
import { light } from './light';
import { SUITS } from './palette';
import { MIRROR_LAYER } from './surface';

/**
 * The sign of a special card as a solid thing. It rises out of the card that was played, and what is meant for somebody
 * flies over to them: a glance is enough to see what happened and to whom. Every shape is cut here, built when it is first
 * needed and used again. Nothing ever waits for a sign; it only fills the time the cards take anyway. Where there are
 * signs, nothing flat says the same thing over them.
 */
export type Token = 'skip' | 'reverse' | `+${number}`;

/** Seconds until it stands over the card, until it leaves by itself, and what leaving takes. */
const RISE = 0.34;
/** Nobody would read a sign that leaves before it is up: this much of its rise comes first. */
const READ = 0.24;
const STAY = 1.15;
const LEAVE = 0.22;
/** A sum that is still due steps aside after a moment: how long that takes, where to, and how much smaller it is there. */
const ASIDE = { after: 0.85, dur: 0.5, size: 0.66 };
/** To the right of the pile, or in front of it where the rivals' cards leave no room there. */
const BESIDE = new Vector3(1.12, -0.4, -0.5);
const BEFORE = new Vector3(-0.35, -0.95, 1.95);
/** How long a sign stands with the player it has reached. */
const LINGER = 0.6;
/** Height over the card and the widest it may get, in card widths: inside the turn ring. */
const LIFT = 1.2;
const WIDEST = 1.95;
const SIZE = 1.2;

/* ------------------------------------------------------------ shapes */

type Points = readonly (readonly [number, number])[];
/** Digits on a grid ten wide and fourteen high, with the cut corners of the cards. The outline first, then its holes. */
const CELL = 14;
const DIGITS: Record<string, readonly Points[]> = {
  '0': [[[2, 0], [8, 0], [10, 2], [10, 12], [8, 14], [2, 14], [0, 12], [0, 2]], [[4, 3.4], [3.4, 4], [3.4, 10], [4, 10.6], [6, 10.6], [6.6, 10], [6.6, 4], [6, 3.4]]],
  '1': [[[2.8, 0], [6.4, 0], [6.4, 14], [3.6, 14], [0, 11.4], [0, 8], [2.8, 9.8]]],
  '2': [[[0, 0], [10, 0], [10, 3.4], [5.2, 3.4], [10, 8], [10, 12], [8, 14], [2, 14], [0, 12], [0, 9.4], [3.4, 9.4], [3.4, 10.6], [6.6, 10.6], [6.6, 9.2], [0, 3]]],
  '3': [[[2, 0], [8, 0], [10, 2], [10, 5.8], [8.8, 7], [10, 8.2], [10, 12], [8, 14], [2, 14], [0, 12], [0, 9.9], [3.4, 9.9], [3.4, 10.6], [6.6, 10.6], [6.6, 8.6], [3.6, 8.6], [3.6, 5.4], [6.6, 5.4], [6.6, 3.4], [3.4, 3.4], [3.4, 4.1], [0, 4.1], [0, 2]]],
  '4': [[[5.8, 0], [9.2, 0], [9.2, 2.6], [10.4, 2.6], [10.4, 5.8], [9.2, 5.8], [9.2, 14], [5.4, 14], [0, 6.2], [0, 2.6], [5.8, 2.6]], [[5.8, 5.8], [3.6, 5.8], [5.8, 9.2]]],
  '5': [[[2, 0], [8, 0], [10, 2], [10, 7], [8, 9], [3.6, 9], [3.6, 10.6], [9.4, 10.6], [9.4, 14], [0.2, 14], [0.2, 5.6], [6.6, 5.6], [6.6, 3.4], [3.4, 3.4], [3.4, 4.2], [0, 4.2], [0, 2]]],
  '6': [[[2, 0], [8, 0], [10, 2], [10, 6.8], [8, 8.8], [3.4, 8.8], [3.4, 10.6], [9, 10.6], [9, 14], [2, 14], [0, 12], [0, 2]], [[3.4, 3.2], [3.4, 5.6], [6.6, 5.6], [6.6, 3.2]]],
  '7': [[[1.8, 0], [5.7, 0], [10, 10], [10, 14], [0, 14], [0, 10.6], [6.1, 10.6]]],
  '8': [[[2, 0], [8, 0], [10, 2], [10, 5.8], [8.8, 7], [10, 8.2], [10, 12], [8, 14], [2, 14], [0, 12], [0, 8.2], [1.2, 7], [0, 5.8], [0, 2]], [[3.4, 3.2], [3.4, 5.4], [6.6, 5.4], [6.6, 3.2]], [[3.4, 8.6], [3.4, 10.8], [6.6, 10.8], [6.6, 8.6]]],
  '9': [[[8, 14], [2, 14], [0, 12], [0, 7.2], [2, 5.2], [6.6, 5.2], [6.6, 3.4], [1, 3.4], [1, 0], [8, 0], [10, 2], [10, 12]], [[6.6, 10.8], [6.6, 8.4], [3.4, 8.4], [3.4, 10.8]]],
  '+': [[[3.1, 2.2], [6.5, 2.2], [6.5, 5.3], [9.6, 5.3], [9.6, 8.7], [6.5, 8.7], [6.5, 11.8], [3.1, 11.8], [3.1, 8.7], [0, 8.7], [0, 5.3], [3.1, 5.3]]],
};

const trace = <P extends Path>(p: P, pts: Points, scale: number, x = 0, y = 0): P => {
  pts.forEach(([a, b], i) => (i ? p.lineTo((a - x) * scale, (b - y) * scale) : p.moveTo((a - x) * scale, (b - y) * scale)));
  p.closePath();
  return p;
};

function digit(key: string): Shape {
  const [outline, ...holes] = DIGITS[key]!;
  const s = trace(new Shape(), outline!, 1 / CELL, 0, CELL / 2);
  for (const h of holes) s.holes.push(trace(new Path(), h, 1 / CELL, 0, CELL / 2));
  return s;
}

/** A ring with a bar across it: what is left between two half moons. */
function skipSign(): Shape {
  const [R, r, half] = [0.52, 0.335, 0.085];
  const s = new Shape();
  s.absarc(0, 0, R, 0, Math.PI * 2, false);
  const side = Math.asin(half / r);
  for (const from of [Math.PI / 4, Math.PI * 1.25]) {
    const hole = new Path();
    hole.absarc(0, 0, r, from + side, from + Math.PI - side, false);
    hole.closePath();
    s.holes.push(hole);
  }
  return s;
}

/** One of the two arrows that pass each other. */
function arrow(): Shape {
  return trace(new Shape(), [[-0.5, 0.09], [0.1, 0.09], [0.1, -0.03], [0.56, 0.24], [0.1, 0.51], [0.1, 0.39], [-0.32, 0.39]], 1);
}

/** A quarter of the wheel, a little apart from the others. */
function sector(angle: number): Shape {
  const [ox, oy] = [Math.cos(angle) * 0.026, Math.sin(angle) * 0.026];
  const s = new Shape();
  s.moveTo(ox, oy);
  s.lineTo(ox + Math.cos(angle - Math.PI / 4) * 0.5, oy + Math.sin(angle - Math.PI / 4) * 0.5);
  s.absarc(ox, oy, 0.5, angle - Math.PI / 4, angle + Math.PI / 4, false);
  s.closePath();
  return s;
}
const disc = (r: number): Shape => {
  const s = new Shape();
  s.absarc(0, 0, r, 0, Math.PI * 2, false);
  return s;
};
/** Where the four colours stand on a wild card: red top left, blue top right, green bottom left, yellow bottom right. */
const QUARTERS = [0.75, 0.25, -0.75, -0.25].map((k) => k * Math.PI);

/* ------------------------------------------------------------ movement */

const clamp = (x: number): number => Math.max(0, Math.min(1, x));
const out = (u: number): number => 1 - (1 - clamp(u)) ** 3;
/** Shoots over its size and comes back. */
const pop = (u: number): number => 1 + 2.9 * (clamp(u) - 1) ** 3 + 1.9 * (clamp(u) - 1) ** 2;
const FLAT = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, 0));
const TILT = new Quaternion();
const E = new Euler();

interface Flight {
  to: Vector3;
  size: number;
  dur: number;
  /** Below 0 it is still rising. */
  t: number;
  /** Where it took off, and how large it was then. */
  from: Vector3 | null;
  start: number;
}

/** One sign on its way. Its parts come and go, the group and the colours stay. */
interface Piece {
  group: Group;
  token: Token | 'wheel' | null;
  t: number;
  at: Vector3;
  size: number;
  flight: Flight | null;
  /** It stands there until somebody takes it away. */
  stays: boolean;
  /** From 0 over the card to 1 beside it. */
  aside: number;
  away: Vector3;
  wheel: { color: number; dur: number } | null;
  face: MeshStandardMaterial;
  side: MeshStandardMaterial;
  quarters: MeshStandardMaterial[];
}

/** How deep a sign is drawn: 0 is right at the eye. While the word ANUN! is up it goes behind that, but not behind any card. */
const squeeze = { value: 0.08 };
const paint = (power: number): MeshStandardMaterial => {
  // It faces the viewer straight on. Any more shine, and the room would mirror in it as plain white.
  const m = new MeshStandardMaterial({ roughness: 0.62, envMapIntensity: 0.35, emissiveIntensity: power });
  m.fog = false;
  m.userData.power = power;
  // A sign flies right into somebody's cards. Its depth is squeezed towards the eye: they never cut it, and its own parts keep their order.
  m.onBeforeCompile = (s) => {
    s.uniforms.uSqueeze = squeeze;
    s.vertexShader = `uniform float uSqueeze;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = mix(-gl_Position.w, gl_Position.z, uSqueeze);')}`;
  };
  return m;
};
/** Under the lamps over the table the full colour would bleach: most of it has to come from the thing itself. */
const tint = (m: MeshStandardMaterial, c: Color | string, share = 0.4): void => {
  m.emissive.set(c);
  m.color.copy(m.emissive).multiplyScalar(share);
};

export class Emblem {
  readonly group = new Group();
  private pieces: Piece[] = [];
  private readonly cut = new Map<string, BufferGeometry>();
  private paper: MeshStandardMaterial | null = null;
  private readonly hue = new Color();

  /** The signs of nearly every match. */
  readonly usual: readonly Token[] = ['skip', 'reverse', '+2', '+4'];
  /** Cutting a sign takes a moment, so it is done before anybody plays one. Gives back what its first drawing may be tried with. */
  prepare(token: Token): Mesh[] {
    if (!this.pieces.length || this.pieces.some((p) => p.token)) return [];
    this.show(token, BESIDE, 0);
    const [one] = this.pieces[0]!.group.children as Mesh[];
    this.clear();
    return one ? [one] : [];
  }

  /** This sum stands by the pile and will not leave by itself. */
  holds(token: Token): boolean {
    return this.pieces.some((p) => p.token === token && p.stays && !p.flight);
  }

  /** Nothing is due any more: the sum leaves, unless it is sent to somebody right now. */
  release(): void {
    for (const p of this.pieces) {
      if (!p.stays || p.flight) continue;
      p.stays = false;
      p.t = STAY;
    }
  }

  /** The cheapest preset does without. */
  set(on: boolean): void {
    if (on === this.pieces.length > 0) return;
    this.dispose();
    if (!on) return;
    this.paper = paint(0.16);
    tint(this.paper, '#fffaf0', 1);
    this.pieces = Array.from({ length: 3 }, () => {
      const p: Piece = { group: new Group(), token: null, t: 0, at: new Vector3(), size: 1, flight: null, stays: false, aside: 0, away: BESIDE, wheel: null, face: paint(0.32), side: paint(0.25), quarters: SUITS.map(() => paint(0.32)) };
      p.group.visible = false;
      this.group.add(p.group);
      return p;
    });
  }

  private solid(key: string, shape: () => Shape, depth: number, bevelSize: number, bevelThickness: number): BufferGeometry {
    const name = `${key}/${depth}/${bevelSize}`;
    let g = this.cut.get(name);
    if (!g) this.cut.set(name, (g = new ExtrudeGeometry(shape(), { depth, bevelEnabled: true, bevelThickness, bevelSize, bevelSegments: 2, curveSegments: 14 })));
    return g;
  }

  private put(p: Piece, g: BufferGeometry, m: MeshStandardMaterial, x: number, z: number, turn = 0): Mesh {
    const mesh = new Mesh(g, m);
    mesh.position.set(x, 0, z);
    mesh.rotation.z = turn;
    mesh.layers.enable(MIRROR_LAYER);
    p.group.add(mesh);
    return mesh;
  }

  /** A dark body, a paper edge around it, and the colour on top: like a card cut into a shape. */
  private stamp(p: Piece, key: string, shape: () => Shape, x: number, turn = 0): void {
    this.put(p, this.solid(key, shape, 0.13, 0.062, 0.03), p.side, x + 0.012, -0.17, turn);
    this.put(p, this.solid(key, shape, 0.07, 0.048, 0.03), this.paper!, x, -0.03, turn);
    this.put(p, this.solid(key, shape, 0.05, 0.006, 0.03), p.face, x, 0.06, turn);
  }

  /** The place over the card, freed for a new sign. What is already flying to somebody flies on. */
  private take(token: Token | 'wheel', at: Vector3): Piece | null {
    const { pieces } = this;
    if (!pieces.length) return null;
    const p = pieces.find((x) => x.token && !x.flight) ?? pieces.find((x) => !x.token) ?? pieces[0]!;
    p.group.clear();
    Object.assign(p, { token, t: 0, size: SIZE, flight: null, stays: false, aside: 0, wheel: null });
    p.at.copy(at);
    p.group.visible = false;
    return p;
  }

  /** It rises out of the card at `at`, in the colour of a suit. */
  show(token: Token, at: Vector3, suit: number, stays = false, narrow = false): boolean {
    const p = this.take(token, at);
    if (!p) return false;
    p.stays = stays;
    p.away = narrow ? BEFORE : BESIDE;
    const tone = SUITS[suit] ?? SUITS[0]!;
    tint(p.face, tone.base);
    tint(p.side, tone.deep);
    if (token === 'skip') this.stamp(p, 'skip', skipSign, 0);
    else if (token === 'reverse') for (const turn of [0, Math.PI]) this.stamp(p, 'arrow', arrow, 0, turn);
    else {
      const wide = [...token].map((k) => Math.max(...DIGITS[k]![0]!.map(([x]) => x)) / CELL);
      const gap = 0.13;
      const all = wide.reduce((sum, w) => sum + w + gap, -gap);
      let x = -all / 2;
      [...token].forEach((k, i) => {
        this.stamp(p, k, () => digit(k), x);
        x += wide[i]! + gap;
      });
      p.size = Math.min(SIZE, WIDEST / all);
    }
    return true;
  }

  /** The sign over the pile leaves for `to` and gets there after `seconds`. False if there is no such sign. */
  send(token: Token, to: Vector3, size: number, seconds: number): boolean {
    const p = this.pieces.find((x) => x.token === token && !x.flight);
    if (!p) return false;
    const wait = Math.min(seconds * 0.6, Math.max(0, READ - p.t));
    p.flight = { to: to.clone(), size: p.size * size, dur: seconds - wait, t: -wait, from: null, start: 0 };
    return true;
  }

  /** The four colours rise and spin, one after another they take the chosen colour, and the wheel falls back onto its card. */
  wheel(at: Vector3, color: number, seconds: number): boolean {
    const p = this.take('wheel', at);
    if (!p) return false;
    p.wheel = { color, dur: seconds };
    tint(p.side, '#21090e');
    this.put(p, this.solid('disc', () => disc(0.55), 0.13, 0.06, 0.03), p.side, 0, -0.17);
    this.put(p, this.solid('disc', () => disc(0.55), 0.07, 0.045, 0.03), this.paper!, 0, -0.03);
    QUARTERS.forEach((angle, i) => {
      tint(p.quarters[i]!, SUITS[i]!.base);
      this.put(p, this.solid(`quarter${i}`, () => sector(angle), 0.05, 0.004, 0.03), p.quarters[i]!, 0, 0.06).userData.sector = i;
    });
    this.put(p, this.solid('hub', () => disc(0.12), 0.06, 0.01, 0.03), this.paper!, 0, 0.1);
    return true;
  }

  clear(): void {
    for (const p of this.pieces) this.drop(p);
  }

  private drop(p: Piece): void {
    p.token = p.flight = p.wheel = null;
    p.group.visible = false;
    p.group.clear();
  }

  update(dt: number, cam: Camera, calm: number, wordUp = false): void {
    squeeze.value = wordUp ? 0.93 : 0.08;
    const glow = light.uGlowK.value;
    const lively = 1 - calm;
    if (this.paper) this.paper.emissiveIntensity = (this.paper.userData.power as number) * glow;
    for (const p of this.pieces) {
      if (!p.token) continue;
      p.t += dt;
      for (const m of [p.face, p.side, ...p.quarters]) m.emissiveIntensity = (m.userData.power as number) * glow;
      const { group: g } = p;
      const up = out(p.t / RISE);
      let yaw = ((1 - up) * -2.4 + Math.sin(p.t * 2.6) * 0.34) * lively;
      let roll = 0;
      let flat = 0;
      let size = p.size * (calm > 0.5 ? up : pop(p.t / RISE));
      g.position.copy(p.at);
      g.position.y += LIFT * up + Math.sin(p.t * 5) * 0.025 * lively;
      if (p.stays && !p.flight) p.aside = clamp((p.t - ASIDE.after) / ASIDE.dur);
      if (p.aside) {
        const k = p.aside * p.aside * (3 - 2 * p.aside);
        g.position.addScaledVector(p.away, k);
        size *= 1 - (1 - ASIDE.size) * k;
      }
      if (p.wheel) {
        const v = p.t / p.wheel.dur;
        if (v >= 1) {
          this.drop(p);
          continue;
        }
        roll = -Math.PI * 2.5 * out(v / 0.74) * lively;
        yaw *= 0.5;
        QUARTERS.forEach((_, i) => {
          const k = clamp((v - 0.36 - 0.065 * i) / 0.07);
          if (k > 0) tint(p.quarters[i]!, this.hue.set(SUITS[i]!.base).lerp(TO.set(SUITS[p.wheel!.color]!.base), k));
        });
        // It comes down on its face, faster and faster.
        const fall = clamp((v - 0.76) / 0.24) ** 1.8;
        g.position.y = p.at.y + LIFT * up * (1 - fall) + 0.12 * fall;
        size *= 1 - 0.3 * fall;
        flat = fall;
      } else if (p.flight && (p.flight.t += dt) >= 0) {
        const f = p.flight;
        f.from ??= g.position.clone();
        f.start ||= size;
        const over = f.t - f.dur;
        if (over >= LINGER + LEAVE) {
          this.drop(p);
          continue;
        }
        const u = Math.min(1, f.t / f.dur);
        g.position.lerpVectors(f.from, f.to, u ** 1.5);
        g.position.y += 2 * u * (1 - u);
        yaw = Math.PI * 2 * out(u) * lively;
        size = f.start + (f.size - f.start) * out(u);
        if (over > 0) {
          // It hits, gives a little, and leaves.
          size *= (1 + 0.24 * Math.sin(Math.min(1, over / 0.26) * Math.PI) * lively) * (1 - clamp((over - LINGER) / LEAVE) ** 2);
          yaw = Math.sin(over * 5) * 0.16 * lively;
        }
      } else {
        const gone = p.stays ? 0 : clamp((p.t - STAY) / LEAVE);
        if (gone >= 1) {
          this.drop(p);
          continue;
        }
        size *= 1 - gone ** 2;
        g.position.y += 0.35 * gone * lively;
      }
      g.quaternion.copy(cam.quaternion).multiply(TILT.setFromEuler(E.set(-0.16, yaw, roll, 'XYZ')));
      if (flat) g.quaternion.slerp(FLAT, flat);
      g.scale.setScalar(Math.max(0.001, size));
      g.visible = true;
    }
  }

  dispose(): void {
    this.clear();
    for (const g of this.cut.values()) g.dispose();
    this.cut.clear();
    for (const p of this.pieces) for (const m of [p.face, p.side, ...p.quarters]) m.dispose();
    this.paper?.dispose();
    this.paper = null;
    this.pieces = [];
    this.group.clear();
  }
}
const TO = new Color();
