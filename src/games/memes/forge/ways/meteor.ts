import { chance, clamp01, easeOut, mix, span, type Forge } from '../kit';
import { between, burst, cloud, finish, FIRE, flame, glide, halo, homeward, landing, matter, puff, rgb, ringing, spray, standOf, track, type Puff, type Rgb, type Stream } from '../props';
import { add, dot, loft, mul, paint, place, see, shadow, size, toWorld, turn, unit, type Eye, type Face, type Glow, type M, type Matter, type Part, type Solid, type V } from '../solid';
import { hull, line } from '../living';

/* ------------------------------------------------------------ the stone from the sky */

/** Points spread evenly over a ball that is one unit large, and dented. */
const ROCK = hull(
  Array.from({ length: 27 }, (_, i): V => {
    const y = 1 - ((i + 0.5) / 27) * 2;
    const [r, a] = [Math.sqrt(1 - y * y), i * 2.399963];
    const q = 0.86 + chance(i, 5) * 0.24;
    return [Math.cos(a) * r * q * 1.06, y * q * 0.94, Math.sin(a) * r * q];
  }),
);
/** The way each piece of the shell goes when it breaks: five around, and a bowl that stays. */
const WAYS: readonly V[] = [...[28, 100, 172, 244, 316].map((a): V => unit([Math.cos((a * Math.PI) / 180), -0.3, Math.sin((a * Math.PI) / 180)])), [0, 1, 0]];
const heartOf = ({ at }: Face): V => at.reduce((s, i) => add(s, ROCK.points[i]!, 1 / at.length), [0, 0, 0] as V);
const nearest = (f: Face): number => {
  const c = heartOf(f);
  return WAYS.reduce((best, w, i) => (dot(w, c) > dot(WAYS[best]!, c) ? i : best), 0);
};
/** Every face cools at its own time: one of four. */
const BALL: Solid = { ...ROCK, faces: ROCK.faces.map((f, i) => ({ ...f, mat: Math.floor(chance(i, 9) * 4) })) };
const SEAMS: (readonly [V, V])[] = [];
/** A thick piece of the shell: its faces outside, the same smaller inside, and walls where it broke. */
const SHELLS: readonly Solid[] = WAYS.map((_, k) => {
  const mine = BALL.faces.filter((f) => nearest(f) === k);
  const edges = new Set(mine.flatMap(({ at }) => at.map((a, i) => `${a} ${at[(i + 1) % at.length]!}`)));
  const used = [...new Set(mine.flatMap((f) => f.at))];
  const n = used.length;
  const to = (i: number): number => used.indexOf(i);
  const walls: Face[] = [];
  for (const edge of edges) {
    const [a, b] = edge.split(' ').map(Number) as [number, number];
    if (edges.has(`${b} ${a}`)) continue;
    walls.push({ at: [to(b), to(a), to(a) + n, to(b) + n], mat: 5 });
    if (a < b) SEAMS.push([ROCK.points[a]!, ROCK.points[b]!]);
  }
  return {
    points: [...used.map((i) => ROCK.points[i]!), ...used.map((i): V => add([0, 0, 0], ROCK.points[i]!, 0.7))],
    faces: [...mine.map((f) => ({ ...f, at: f.at.map(to) })), ...mine.map((f) => ({ at: [...f.at].reverse().map((i) => to(i) + n), mat: 4 })), ...walls],
  };
});

type Stops = readonly Rgb[];
const tone = (stops: Stops, v: number): Rgb => {
  const q = clamp01(v) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(q));
  return between(stops[i]!, stops[i + 1]!, q - i);
};
const BASALT: Stops = [[30, 18, 36], [54, 38, 58], [88, 68, 86], [132, 108, 116], [206, 182, 172]];
const HEAT: Stops = [[86, 22, 30], [150, 30, 22], [232, 74, 18], [255, 166, 40], [255, 242, 200]];
const STONE = matter(...BASALT);
/** Stone that is `k` as hot as in heat(): below a dull red there is a crust on it. */
const molten = (k: number): Matter => (shade, warm) => {
  if (k < 0.1) return STONE(shade, warm);
  const [a, b] = [tone(BASALT, shade), tone(HEAT, k + (shade - 0.6) * 0.62)];
  return rgb(between([a[0] + warm * 120, a[1] + warm * 44, a[2]], b, glide(span(k, 0.1, 0.42))));
};

/* ------------------------------------------------------------ what lies around it */

/** Broken plates that the blow has pushed up, thick and each a little different. */
const RIM: readonly Solid[] = Array.from({ length: 4 }, (_, k) => {
  const ring = (y: number, q: number, dz: number): V[] => ([[-0.5, -0.42], [0.42, -0.5], [0.56, 0.12], [0.2, 0.52], [-0.46, 0.4]] as const).map(([x, z], i): V => [x * q * 25 * (0.9 + chance(i, k + 20) * 0.25), y - chance(i, k + 30) * 2.4 * (y < 0 ? 1 : 0), z * q * 17 + dz]);
  return loft([ring(0, 1, 0), ring(-7.5, 0.92, -1), ring(-9.4, 0.72, -1.6)], { mats: [0] });
});
const PEBBLE = [2, 3].map((seed) => hull(Array.from({ length: 9 }, (_, i): V => {
  const y = 1 - ((i + 0.5) / 9) * 2;
  const a = i * 2.399963;
  const [r, q] = [Math.sqrt(1 - y * y), 0.75 + chance(i, seed) * 0.4];
  return [Math.cos(a) * r * q, y * q * 0.8, Math.sin(a) * r * q];
})));
const HIT = 0.335;
const OPEN = 0.662;
const CRACKS = [0.5, 0.555, 0.61] as const;

/** A place that is seen at x and y (in units of the stand) and is `near` that far in front of it, or behind it when that is less than zero. */
const seenAt = (x: number, y: number, near: number): V => {
  const [k, c, s] = [420 / (420 - near), Math.cos(0.5), Math.sin(0.5)];
  return [x / k, (y / k) * c - near * s, (y / k) * s + near * c];
};
/** Where it is on its way: a point far behind the table at 0, high over the far edge halfway, on the table at 1. */
const [FAR, OVER, DOWN] = [seenAt(90, -106, -250), seenAt(62, -138, -110), [0, -23, 0] as V];
const fall = (k: number): V => {
  const [a, b, c] = [(1 - k) ** 2, 2 * k * (1 - k), k * k];
  return [0, 1, 2].map((i) => a * FAR[i]! + b * OVER[i]! + c * DOWN[i]!) as unknown as V;
};
/** The fire behind it, on the way it came. `long` is how much of that way it fills. */
function fireTail(g: CanvasRenderingContext2D, e: Eye, k: number, r: number, long: number, time: number): void {
  const [c, z] = [Math.cos(e.tilt), Math.sin(e.tilt)];
  const stream = (part: number, deep: number): Stream => (q, off) => {
    const v = Math.max(-0.4, k - q * long * part);
    const [a, b] = [fall(v), fall(v + 0.01)];
    const way: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    // To the side as we see it, so that the flat tongues are never seen from their edge.
    const side = unit([way[1] * c + way[2] * z, -way[0] * c, -way[0] * z]);
    const at = add(add(add(a, side, off + Math.sin(q * 5 - time) * r * 0.18 * q), [0, -z, c], deep), unit(way), r * 0.3 * (1 - q));
    const p = see(e, at);
    return [p[0], p[1]];
  };
  const layers = [[1, 1.34, 5, 0.42], [0.82, 1.24, 4, 0.42], [0.62, 1.14, 4, 0.36], [0.42, 1.04, 3, 0.26]] as const;
  layers.forEach(([part, wide, tongues, out], i) =>
    flame(g, stream(part, i * 2 - 6), { wide: (x) => r * wide * (1 - x) ** 0.72, tongues, time: time + i * 0.3, out, lean: 0.13 }, FIRE[i]!),
  );
}
/** A line on the table around the middle, for dust and shock waves. */
const round = (e: Eye, r: number, wild: number, seed: number): (readonly [number, number])[] =>
  Array.from({ length: 26 }, (_, i) => {
    const q = r * (1 + (chance(i, seed) - 0.5) * wild);
    const p = see(e, [Math.cos((i / 26) * Math.PI * 2) * q, 0, Math.sin((i / 26) * Math.PI * 2) * q]);
    return [p[0], p[1]] as const;
  });

export const meteor: Forge = {
  ms: 4600,
  still: 0.32,
  cues: [
    [0.04, 'fall'],
    [HIT, 'boom'],
    [CRACKS[0], 'latch'],
    [CRACKS[1], 'latch'],
    [CRACKS[2], 'zap'],
    [OPEN, 'magic'],
    [0.78, 'swish'],
    [0.9, 'ding'],
  ],
  draw(s) {
    const { g, p, calm } = s;
    const st = standOf(s, { side: 104, up: 148, down: 26 });
    const { e, W, H } = st;
    const cold = glide(span(p, 0.79, 0.955));
    const go = glide(span(p, 0.755, 0.905));
    if (go >= 1) return finish(s, 0.62, cold);

    const R = 30;
    /* ---- it falls */
    if (p < HIT) {
      const k = span(p, 0, HIT) ** 1.35;
      const at = fall(k);
      const grown = R * mix(0.62, 0.94, k);
      const seen = span(p, 0, 0.03);
      const time = p * (calm ? 12 : 20);
      g.save();
      g.globalAlpha *= seen;
      // What is coming lights the table before it is there, and its shadow shrinks to the place where it will lie.
      halo(g, e, [0, 0, 0], mix(60, 95, k), mix(27, 42, k), mix(0.22, 0.62, k));
      if (k > 0.45) shadow(g, e, [{ body: ROCK, m: mul(place(...at), size(grown)), of: STONE }], { alpha: 0.4 * span(k, 0.45, 0.95) });
      halo(g, e, at, grown * 3.4, grown * 3.4, 0.5);
      fireTail(g, e, k, grown, 0.12 + 0.26 * Math.min(1, k * 2.6) ** 0.8, time);
      paint(g, e, [{ body: BALL, m: mul(place(...at), turn('y', p * 9), turn('x', p * 21), size(grown)), of: [0.84, 0.7, 0.78, 0.6].map(molten) }]);
      g.restore();
      return;
    }

    /* ---- it has landed */
    const since = p - HIT;
    const leave = glide(span(p, 0.775, 0.885));
    const heat = track(p, [HIT, 0.84], [HIT + 0.012, 0.94], [0.42, 0.7], [0.5, 0.46], [0.6, 0.3], [OPEN, 0.34], [0.8, 0.2]);
    const faces = [0, 0.12, 0.26, 0.4].map((late) => molten(heat - late * span(since, 0, 0.1)));
    const crack = CRACKS.reduce((v, c, i) => v + easeOut(span(p, c, c + 0.03)) * [0.3, 0.3, 0.4][i]!, 0);
    const opened = span(p, OPEN, OPEN + 0.14);
    const inside = clamp01(0.25 + crack * 0.75) * (1 - leave);
    const shake = calm ? 0 : CRACKS.reduce((v, c) => v + (p > c && p < c + 0.045 ? Math.sin(p * 950) * (1 - span(p, c, c + 0.045)) : 0), 0) + (p < OPEN ? Math.sin(p * 1100) * 0.5 * span(p, 0.625, OPEN) : 0);
    const bounce = -7 * Math.sin(Math.PI * span(since, 0.012, 0.07)) * (p < HIT + 0.07 ? 1 : 0);
    const squash = 1 - 0.16 * (1 - span(since, 0, 0.03)) + 0.06 * ringing(span(since, 0.02, 0.12));
    const middle: V = [shake * 1.1, -23 + bounce, 0];
    const ball = mul(place(...middle), turn('y', 0.4), turn('z', 0.1), size(R / Math.sqrt(squash), R * squash, R / Math.sqrt(squash)));
    const glow: Glow = { at: [0, mix(-20, -46, opened), 6], reach: mix(74, 105, opened), k: Math.max(heat * 0.8, inside * 0.9) * (1 - leave) * (1 - go * 0.5) };

    g.save();
    g.globalAlpha *= 1 - leave ** 9;
    // Scorched cloth, and the light on it.
    const open = easeOut(span(since, 0, 0.05));
    g.beginPath();
    for (const [x, y] of round(e, 44 * open, 0.22, 3)) g.lineTo(x, y);
    g.closePath();
    g.fillStyle = 'rgb(28 10 18 / .72)';
    g.fill();
    halo(g, e, [0, 0, 0], 92, 44, 0.55 * glow.k);
    g.restore();
    // The wave runs over the table: a ring that lies on it, thinner and thinner.
    const wave = span(since, 0, 0.12);
    if (wave > 0 && wave < 1) {
      const far = 34 + 58 * easeOut(wave);
      const near = far - 17 * (1 - wave) ** 1.3 - 1;
      g.beginPath();
      round(e, far, 0.05, 8).forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
      g.closePath();
      round(e, near, 0.09, 9).reverse().forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
      g.closePath();
      g.fillStyle = `rgb(255 214 150 / ${0.8 * (1 - wave) ** 1.2})`;
      g.fill();
    }

    /* The plates of the rim, the stones and the pieces of the shell, all sorted by how near they are to the plate in the middle. */
    const back: Part[] = [];
    const front: Part[] = [];
    const sunk = size(1, 1 - leave * 0.9, 1);
    const put = (body: Solid, m: M, of: Part['of'], z: number): void => void (z < 0 ? back : front).push({ body, m: mul(sunk, m), of });
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = ((i + chance(i, 61) * 0.4) / n) * Math.PI * 2;
      const up = easeOut(span(since, 0.002 + chance(i, 62) * 0.012, 0.05)) + 0.3 * ringing(span(since, 0.03, 0.14), 1.5);
      const r = 42 + chance(i, 63) * 5;
      put(RIM[i % 4]!, mul(place(Math.cos(a) * r, 0, Math.sin(a) * r * 0.86 - 2), turn('y', Math.PI / 2 - a), turn('x', 0.34 + chance(i, 64) * 0.2), size(0.3 + 0.7 * open, Math.max(0.05, up), 0.3 + 0.7 * open)), STONE, Math.sin(a) + 0.15);
    }
    for (let i = 0; i < (calm ? 5 : 9); i++) {
      const a = ((i * 4 + chance(i, 81) * 2.4) / 9) * Math.PI * 2;
      const t = since / (0.1 + chance(i, 82) * 0.07);
      const [far, high, r] = [58 + chance(i, 83) * 34, 26 + chance(i, 84) * 44, 2.4 + chance(i, 85) * 3.4];
      // One long jump, a short one, and then it rolls until it lies still.
      const y = t < 1 ? -4 * high * t * (1 - t) : t < 1.5 ? -16 * high * 0.2 * (t - 1) * (1.5 - t) : 0;
      const d = 18 + (far - 18) * (1 - (1 - clamp01(t / 2.4)) ** 1.8);
      put(PEBBLE[i % 2]!, mul(place(Math.cos(a) * d, y - r * 0.7, Math.sin(a) * d * 0.62), turn('y', -a), turn('z', d / r / 1.6), size(r)), molten(0.75 - since * 5), Math.sin(a));
    }

    const rise = glide(span(p, OPEN + 0.004, 0.775));
    const k = Math.min(0.46, 46 / W, 44 / H);
    const from = { at: [0, mix(-24, -62, rise), 0] as V, lean: 0.05, k: k * mix(0.8, 1.1, rise) };
    const home = homeward(st, from, go, 4);
    const spin = mix(-Math.PI * 0.9, 0, glide(span(p, OPEN + 0.02, 0.8)));
    const [cx, cy, cz] = [home[3]!, home[7]!, home[11]!];
    const sheet: M = mul(place(cx, cy, cz), turn('y', spin), place(-cx, -cy, -cz), home);
    if (p >= OPEN) {
      SHELLS.forEach((body, i) => {
        const way = WAYS[i]!;
        const bowl = i === WAYS.length - 1;
        const late = span(p, OPEN + chance(i, 41) * 0.012, OPEN + 0.13 + chance(i, 42) * 0.03);
        const [x, z] = [way[0], way[2]];
        const a = Math.atan2(z, x);
        // It tips over its lower edge and slides a little further.
        const tip = bowl ? 0 : 1.35 * easeOut(late) + 0.16 * ringing(span(late, 0.5, 1), 1.5);
        const d = bowl ? 0 : 27 * easeOut(late);
        const y = bowl ? 2 : -13 * Math.sin(Math.PI * Math.min(1, late * 1.5)) * (late < 0.67 ? 1 : 0) + 11 * easeOut(late);
        put(body, mul(place(x * d * 0.9, middle[1] + y, z * d * 0.55 - 2), turn('y', -a), turn('z', tip), turn('y', a), turn('y', 0.4), turn('z', 0.1), size(R)), [...faces, molten(mix(0.96, 0.4, span(p, OPEN, 0.8)) * (1 - leave)), molten(mix(0.8, 0.3, span(p, OPEN, 0.8)) * (1 - leave))], bowl ? -1 : z);
      });
    }
    g.save();
    g.globalAlpha *= 1 - leave ** 9;
    shadow(g, e, [...back, ...front], { alpha: 0.34 });
    if (p < OPEN) shadow(g, e, [{ body: ROCK, m: ball, of: STONE }], { alpha: 0.34 });
    if (p >= OPEN) halo(g, e, [0, -30, 0], 78, 84, 0.75 * (1 - go) * span(p, OPEN, OPEN + 0.03), [255, 170, 70]);
    paint(g, e, back, { glow, sort: true });
    // As soon as the plate is above them all, it is the nearest.
    const above = p > 0.775;
    if (above) paint(g, e, front, { glow, sort: true });
    g.restore();

    const dust: Puff[] = [];
    for (let i = 0; i < (calm ? 8 : 15); i++) {
      const q = span(since, 0.002 + chance(i, 94) * 0.02, 0.12 + chance(i, 91) * 0.09);
      if (q <= 0 || q >= 1) continue;
      const a = ((i + chance(i, 92) * 1.3) / 15) * Math.PI * 2;
      const d = 50 + (6 + chance(i, 90) * 30) * easeOut(q);
      dust.push(...puff([Math.cos(a) * d, -2 - 7 * q, Math.sin(a) * d * 0.88], 8.5 * Math.sin(Math.PI * Math.min(1, q * 0.8 + 0.2)) * (0.45 + chance(i, 93) * 0.75), i + 3));
    }
    const smoky = { warm: 0.62 * (1 - 0.6 * span(since, 0, 0.16)), alpha: 0.88 };
    // Half of it is behind the stone.
    cloud(g, e, dust.filter(([at]) => at[2] < 0), smoky);
    // What was still on its way behind it comes down after it.
    const late = 1 - span(since, 0, 0.042);
    if (late > 0) {
      g.save();
      g.globalAlpha *= late ** 0.5;
      fireTail(g, e, 1, R * 0.94, 0.38 * late, p * (calm ? 12 : 20));
      g.restore();
    }
    if (p < OPEN) {
      paint(g, e, [{ body: BALL, m: ball, of: faces }], { glow: { ...glow, k: 0 } });
      if (crack > 0) {
        // Fire looks out where the shell is going to break.
        g.lineCap = 'round';
        const eyeAt = (v: V): number => {
          const q = toWorld(ball, v);
          return (q[2] - middle[2]) * Math.cos(e.tilt) - (q[1] - middle[1]) * Math.sin(e.tilt);
        };
        const shown = SEAMS.filter(([a, b], i) => chance(i, 12) < 0.25 + crack && eyeAt(a) > 4 && eyeAt(b) > 4);
        for (const [a, b] of shown) line(g, e, ball, [a, b], 1 + crack * 1.8, '#ff7a1e');
        for (const [a, b] of shown) line(g, e, ball, [a, b], 0.3 + crack * 0.9, '#ffe9a8');
      }
    } else {
      landing(s, e, sheet, W, H, { thick: 3.4 / from.k ** (1 - go), hot: mix(0.95, 0.66, span(p, OPEN + 0.03, 0.8)), cold, glow }, go);
    }
    if (!above) paint(g, e, front, { glow, sort: true });

    burst(s, e, [0, -4, 0], 74, span(since, 0, 0.026), 4);
    spray(s, e, [0, -12, 0], span(since, 0, 0.2), { n: 44, reach: 78, seed: 51 });
    if (p > OPEN) spray(s, e, [0, -26, 0], span(p, OPEN, OPEN + 0.16), { n: 26, reach: 50, seed: 57, up: 0.9 });
    cloud(g, e, dust.filter(([at]) => at[2] >= 0), smoky);
    const steam: Puff[] = [];
    for (let i = 0; i < (calm ? 5 : 10); i++) {
      const q = span(p, 0.385 + i * 0.024, 0.5 + i * 0.024);
      if (q > 0 && q < 1) steam.push(...puff([(chance(i, 95) - 0.5) * 40 + Math.sin(q * 5 + i) * 4, -46 - 46 * easeOut(q), 6], 9.5 * Math.sin(Math.PI * Math.min(1, q * 0.88 + 0.12)) * (0.6 + chance(i, 96) * 0.6), i + 8));
    }
    cloud(g, e, steam, { warm: 0.25, alpha: 0.85 });
  },
};
