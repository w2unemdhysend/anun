import { heat, lay, mix, span, type Forge, type Scene } from '../kit';
import { glide, halo, homeward, IRON, matter, PALEWOOD, pit, rectOn, RED, standOf, STEEL, trapdoor, type Pose } from '../props';
import { block, gear, INK, lathe, loft, mul, paint, picture, place, prism, see, shadow, size, toWorld, turn, type Eye, type Glow, type M, type Part, type Solid, type V } from '../solid';

/** A printer builds the picture up as a thick plate, layer on layer. Then it turns to us, the layers melt together, and it steps home. */

type Flat = readonly [number, number];
const ASKEW = 0.44;
const YARD = mul(place(0, 0, -10), turn('y', ASKEW));
/** The opening in the table for it. */
const RIM = rectOn(YARD, 90, 44, [16, 0], 8);

/* ------------------------------------------------------------ the printer */

const cut = (y: number, w: number, d: number, c: number): V[] => ([[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]] as const).map(([x, z]) => [x, y, z]);
const COLUMN = 57;
/** The columns and the beam stand behind the plate, the head reaches forward to it. */
const BACK = -21;
const HIGH = -138;
const BASE = loft([cut(0, 66, 36, 7), cut(-2, 68, 38, 7), cut(-9, 68, 38, 7), cut(-11, 66, 36, 6)]);
const BED = -16;
const TABLE = block(106, 3.4, 46, 0.8);
const FEET = block(6, 3, 6);
const SOCKET = lathe([[10, -11], [10, -16], [7.5, -19]], 8);
const ROD = lathe([[4.4, -18], [4.4, HIGH + 4]], 8);
const TOP = block(2 * COLUMN + 22, 8, 15, 1.6);
const BEAM = block(2 * COLUMN - 10, 7, 8, 1);
const CARRIAGE = block(17, 20, 17, 2.4);
const DIAL = lathe([[6.4, 0], [6.4, -3], [5, -5]], 9);

/** Zero is the tip of the nozzle. */
const NOZZLE = lathe([[1.6, 0], [4.6, -5], [4.6, -8]], 8);
const BLOCK = block(13, 6, 13, 1);
const HEAD = block(23, 21, 21, 2.2);
const HOLDER = block(17, 12, 18, 1.2);
const FAN_RIM = prism(Array.from({ length: 12 }, (_, i): Flat => [Math.cos((i / 6) * Math.PI) * 9, Math.sin((i / 6) * Math.PI) * 9]), 2.4, 0.7);
const FAN = gear(5, 7, 1.4, { depth: 4.6, bevel: 0.3 });

const SPOOL: V = [90, -27, -6];
const [FAR, NEAR] = [0, 0.6].map((bevel) => gear(8, 19, 2.6, { depth: 2.4, bevel })) as [Solid, Solid];
const COIL = prism(Array.from({ length: 12 }, (_, i): Flat => [Math.cos((i / 6) * Math.PI) * 13, Math.sin((i / 6) * Math.PI) * 13]), 11);
const STAND = loft([[[-13, 0, -2], [13, 0, -2], [13, 0, 2], [-13, 0, 2]], [[-12, -3, -2], [12, -3, -2], [12, -3, 2], [-12, -3, 2]], [[-3.4, -30, -2], [3.4, -30, -2], [3.4, -30, 2], [-3.4, -30, 2]]]);
const AXLE = lathe([[3.4, -11], [3.4, 11]], 8);

/* ------------------------------------------------------------ the plate */

/** So many layers on each other, each one high, wide and deep: its sides bulge a little like a line of paste. */
const pile = (n: number): Solid => {
  const ring = (y: number, x: number, z: number): V[] => [[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]];
  return loft([ring(0, 0.49, 0.42), ...Array.from({ length: n }, (_, i) => [ring(-i - 0.24, 0.5, 0.5), ring(-i - 0.76, 0.5, 0.5), ring(-i - 1, 0.49, 0.42)]).flat()]);
};
const PILES = Array.from({ length: 9 }, (_, n) => (n ? pile(n) : null));
const PASTE = matter([134, 74, 44], [184, 116, 66], [226, 164, 100], [246, 202, 138], [255, 234, 186]);

const [START, END] = [0.1, 0.735];
/** Which layer the nozzle lays at that moment, how far along it is, how high it stands above it, and how far the paste has cooled when it is through. */
function tipAt(p: number, n: number): { layer: number; done: number; x: number; up: number; cool: number } {
  const v = span(p, START, END) * n;
  const layer = Math.min(n - 1, Math.floor(v));
  const f = v >= n ? 1 : v - layer;
  const done = glide(span(f, 0, 0.86));
  return { layer, done, x: layer % 2 ? 0.5 - done : done - 0.5, up: layer + 1 + (layer < n - 1 ? glide(span(f, 0.84, 1)) : 0), cool: span(f, 0.78, 1) };
}

export const layers: Forge = {
  ms: 4800,
  still: 0.5,
  cues: [
    [0, 'motor'],
    [START, 'print'],
    [0.31, 'print'],
    [0.52, 'print'],
    [END, 'latch'],
    [0.8, 'swish'],
    [0.9, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    if (p >= 0.955) return lay(s);
    const st = standOf(s, { side: 107, up: 170, down: 26 });
    const { e, W, H } = st;
    const k = Math.min(1, 88 / W, 74 / H);
    const [w, h] = [W * k, H * k];
    const n = h > 50 ? 8 : 7;
    const deep = 15;
    const { sunk, open } = trapdoor(p, 0.09, 0.79, 0.905);
    const yard = mul(place(0, sunk * 205), YARD);

    const at = tipAt(p, n);
    // Before it begins the head waits above the bed, and when the last layer is laid it moves up and aside.
    const off = glide(span(p, END + 0.005, END + 0.065));
    const wait = 1 - glide(span(p, 0.05, START));
    const tip: V = [mix(mix(at.x, 0.1, wait) * w, w * 0.5 + 2, off), BED - (h / n) * at.up - wait * 26 - off * 7, 3 * Math.cos(at.layer * Math.PI) * (1 - off)];
    const hot = (1 - off) * (1 - wait);

    const from: Pose = { at: toWorld(YARD, [0, BED - h / 2, 0]), lean: 0, k };
    const go = glide(span(p, 0.785, 0.93));
    const plate = mul(homeward(st, from, go, 10), turn('y', ASKEW * (1 - go)));
    const glow: Glow = { at: toWorld(yard, tip), reach: 42, k: 0.75 * hot };

    /* what has been printed so far */
    const print = (): void => {
      const full = p >= END;
      const grown = full ? n : at.layer;
      const unitM = mul(plate, place(0, H / 2), size(W, H / n, (deep / k) * (1 - go) + 0.1));
      const part = full || at.done < 0.01 ? null : mul(unitM, place(at.layer % 2 ? 0.5 - at.done / 2 : at.done / 2 - 0.5, -at.layer), size(at.done, 1, 1));
      shadow(g, e, grown > 0 ? [{ body: PILES[grown]!, m: unitM, of: PASTE }] : [], { level: BED, alpha: 0.42 * (1 - go) * (1 - sunk) });
      const ink = 1.1 * (1 - glide(span(go, 0.4, 1)));
      if (grown > 0) paint(g, e, [{ body: PILES[grown]!, m: unitM, of: PASTE }], { glow, ink });
      if (part) paint(g, e, [{ body: PILES[1]!, m: part, of: PASTE, lit: 0.1 * (1 - at.cool) }], { glow: { ...glow, k: hot }, ink });

      // The picture is on the front of it, as high and as wide as it has come.
      const front = 0.5 * ((deep / k) * (1 - go) + 0.1);
      const path = (corners: readonly Flat[]): void => {
        corners.forEach(([x, y], i) => {
          const [a, b] = see(e, toWorld(plate, [x * W, H / 2 - (y * H) / n, front]));
          g[i ? 'lineTo' : 'moveTo'](a, b);
        });
      };
      const [a, b] = at.layer % 2 ? [0.5 - at.done, 0.5] : [-0.5, at.done - 0.5];
      g.save();
      g.beginPath();
      if (grown > 0) (path([[-0.5, 0], [0.5, 0], [0.5, grown], [-0.5, grown]]), g.closePath());
      if (part) (path([[a, at.layer], [b, at.layer], [b, at.layer + 1], [a, at.layer + 1]]), g.closePath());
      g.clip();
      picture(g, e, plate, s.meme, W, H, [0, 0, front]);
      if (part) {
        // Fresh paste shines where it has just come out.
        const [tx, ty] = see(e, toWorld(plate, [at.x * W, H / 2 - ((at.layer + 0.5) * H) / n, front]));
        const [ux, uy] = see(e, toWorld(plate, [(at.x + (at.layer % 2 ? 0.6 : -0.6)) * W, H / 2 - ((at.layer + 0.5) * H) / n, front]));
        const f = g.createLinearGradient(tx, ty, ux, uy);
        f.addColorStop(0, 'rgb(255 190 92 / .9)');
        f.addColorStop(0.3, 'rgb(236 104 34 / .5)');
        f.addColorStop(1, 'rgb(180 48 16 / 0)');
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha *= (calm ? 0.6 : 0.85) * (1 - at.cool);
        g.fillStyle = f;
        g.beginPath();
        path([[a, at.layer], [b, at.layer], [b, at.layer + 1], [a, at.layer + 1]]);
        g.fill();
      }
      g.restore();

      // Between two layers there is a groove. They close on the way home.
      const rough = 1 - glide(span(p, 0.79, 0.9));
      if (rough > 0) {
        g.save();
        const lines = (dy: number, color: string, wide: number, alpha: number): void => {
          g.beginPath();
          for (let i = 1; i <= grown; i++) if (i < n) path([[i === grown && part ? a : -0.5, i + dy], [i === grown && part ? b : 0.5, i + dy]]);
          g.strokeStyle = color;
          g.globalAlpha = alpha * rough;
          g.lineWidth = wide * e.u;
          g.stroke();
        };
        lines(0.1, INK, 1.9, 0.24);
        lines(0, INK, 0.9, 0.62);
        lines(-0.13, '#fff1d2', 0.9, 0.42);
        g.restore();
      }
    };

    if (sunk < 1) {
      const base: Part = { body: BASE, m: yard, of: IRON };
      const top: Part = { body: TOP, m: mul(yard, place(0, HIGH, BACK)), of: IRON };
      const stand = [-9, 9].map((z): Part => ({ body: STAND, m: mul(yard, place(SPOOL[0], 0, SPOOL[2] + z)), of: STEEL }));
      const roll = mul(yard, place(...SPOOL), turn('z', -p * 9));
      const flange = (z: number): Part => ({ body: z > 0 ? NEAR : FAR, m: mul(roll, place(0, 0, z)), of: RED });
      shadow(g, e, [base, top, ...stand, flange(0), { body: BEAM, m: mul(yard, place(0, tip[1] - 23, BACK)), of: IRON }], { alpha: 0.38 });
      pit(g, e, RIM, open, sunk, () => {
        paint(g, e, [
          stand[0]!,
          { body: AXLE, m: mul(yard, place(...SPOOL), turn('x', Math.PI / 2)), of: STEEL },
          flange(-6),
          { body: COIL, m: roll, of: PASTE },
          flange(6),
        ], { glow });
        windows(s, e, roll);
        paint(g, e, [
          stand[1]!,
          base,
          { body: DIAL, m: mul(yard, place(46, -5.5, 37.5), turn('x', -Math.PI / 2), turn('y', at.layer * 0.5)), of: RED },
          ...[-1, 1].flatMap((x) => [-1, 1].map((z): Part => ({ body: FEET, m: mul(yard, place(x * 44, BED + 3.6, z * 17)), of: STEEL }))),
          { body: TABLE, m: mul(yard, place(0, BED + 1.7)), of: STEEL },
        ], { glow });
        paint(g, e, [-COLUMN, COLUMN].flatMap((x): Part[] => [{ body: SOCKET, m: mul(yard, place(x, 0, BACK)), of: IRON }, { body: ROD, m: mul(yard, place(x, 0, BACK)), of: STEEL }]), { glow });
        thread(s, e, yard, tip[1] / 7);
        paint(g, e, [
          { body: BEAM, m: mul(yard, place(0, tip[1] - 23, BACK)), of: STEEL },
          ...[-COLUMN, COLUMN].map((x): Part => ({ body: CARRIAGE, m: mul(yard, place(x, tip[1] - 23, BACK)), of: RED })),
          top,
        ], { glow });
        if (go === 0 && p > START) print();

        const head = mul(yard, place(...tip));
        paint(g, e, [{ body: HOLDER, m: mul(head, place(0, -24, BACK / 2 - 2)), of: STEEL }], { glow });
        filament(s, e, yard, tip);
        halo(g, e, toWorld(head, [0, 0, 0]), 20, 20, 0.62 * hot);
        paint(g, e, [
          { body: NOZZLE, m: head, of: [() => heat(0.42 + 0.3 * hot), matter([112, 40, 16], [168, 84, 24], [214, 138, 44], [246, 190, 88], [255, 236, 176])] },
          { body: BLOCK, m: mul(head, place(0, -10.5)), of: STEEL },
          { body: HEAD, m: mul(head, place(0, -24)), of: IRON },
          { body: FAN_RIM, m: mul(head, place(0, -24, 11)), of: STEEL },
          { body: FAN, m: mul(head, place(0, -24, 12.6), turn('z', p * (calm ? 24 : 44))), of: IRON },
        ], { glow });
      });
    }
    if (go > 0) print();
    else if (p > START && sunk >= 1) print();
  },
};

/** The thread of both columns. It turns while the beam climbs. */
function thread({ g }: Scene, e: Eye, yard: M, turned: number): void {
  g.beginPath();
  for (const x of [-COLUMN, COLUMN])
    for (let i = 0; i < 21; i++) {
      const y = -22 - ((i + (((turned % 1) + 1) % 1)) * 5.7);
      const [a, b] = [see(e, toWorld(yard, [x - 3.9, y + 1.3, BACK + 2.4])), see(e, toWorld(yard, [x + 3.9, y - 1.3, BACK + 2.4]))];
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
    }
  g.strokeStyle = '#3a2935';
  g.lineWidth = 1.25 * e.u;
  g.stroke();
}
/** Three openings in the spool, with what is wound on it behind them. */
function windows({ g }: Scene, e: Eye, roll: M): void {
  g.beginPath();
  for (let i = 0; i < 3; i++)
    [[-0.62, 7], [0.62, 7], [0.72, 12.5], [0.24, 14], [-0.24, 14], [-0.72, 12.5]].forEach(([a, r], j) => {
      const q = (i / 3) * Math.PI * 2 + a! * (j < 2 ? 1 : 0.9);
      const [x, y] = see(e, toWorld(roll, [Math.cos(q) * r!, Math.sin(q) * r!, 7.4]));
      g[j ? 'lineTo' : 'moveTo'](x, y);
      if (j === 5) g.closePath();
    });
  g.fillStyle = PASTE(0.5, 0);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 0.9 * e.u;
  g.stroke();
}
/** It comes off the spool, rises in a wide arc and goes down into the head. */
function filament({ g }: Scene, e: Eye, yard: M, [x, y, z]: V): void {
  const [ax, ay, az] = [SPOOL[0] - 12, SPOOL[1] - 5, SPOOL[2]];
  const [bx, by] = [x, y - 34];
  g.beginPath();
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const [c0, c1, c2, c3] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
    const at = see(e, toWorld(yard, [c0 * ax + c1 * (ax - 4) + c2 * (bx + 5) + c3 * bx, c0 * ay + c1 * (ay - 100) + c2 * (by - mix(48, 16, span(-y, 20, 95))) + c3 * by, mix(az, z, t)]));
    g[i ? 'lineTo' : 'moveTo'](at[0], at[1]);
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 4 * e.u;
  g.stroke();
  g.strokeStyle = PALEWOOD(0.66, 0);
  g.lineWidth = 2 * e.u;
  g.stroke();
}
