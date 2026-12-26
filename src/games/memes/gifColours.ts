/** Chooses the 256 colours of a film and says how to mix all others from them. A colour is 0xAABBGGRR, the way a picture lies in memory. */

/** Pixels in a pattern. A colour that is missing is mixed from so many others. */
const DOTS = 16;
/** The order in which the dots of a 4 × 4 square light up. It stands still on the screen, so nothing shimmers. */
const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** How much a dot is held back that would stand out from its neighbours. The mixture stays true, and single dark or bright specks are gone. */
const QUIET = 4;
/** Areas of one colour from this share of the film on get exactly their colour. */
const LARGE = 0.002;
const MOST_LARGE = 72;
/** Pixels in a row that make it an area. */
const RUN = 6;

const LINEAR = Float64Array.from({ length: 256 }, (_, v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));

/** OKLab: what is equally far apart in it looks equally different. */
function toLab(c: number, out: Float64Array, at: number): void {
  const [r, g, b] = [LINEAR[c & 255]!, LINEAR[(c >> 8) & 255]!, LINEAR[(c >> 16) & 255]!];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  out[at] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  out[at + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  out[at + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
}

function fromLab(L: number, A: number, B: number): number {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const byte = (v: number): number => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
  return (
    ((255 << 24) |
      (byte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s) << 16) |
      (byte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) << 8) |
      byte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)) >>>
    0
  );
}

/** Colours that differ by the last bit only are one: nobody can tell them apart, and there are far fewer. */
const cellOf = (c: number): number => ((c >> 1) & 127) | ((c >> 2) & 0x3f80) | ((c >> 3) & 0x1fc000);

/** Splits the cloud of colours where it is widest, again and again, then lets every part settle around its middle. */
function settle(at: Float64Array, weight: Float64Array, pins: Float64Array, room: number): Float64Array {
  const n = weight.length;
  const order = Uint32Array.from({ length: n }, (_, i) => i);
  interface Box {
    from: number;
    to: number;
    mid: number[];
    axis: number;
    /** How much is lost by one colour for all of it. */
    loss: number;
  }
  const boxOf = (from: number, to: number): Box => {
    const [sum, sq] = [[0, 0, 0], [0, 0, 0]];
    let w = 0;
    for (let i = from; i < to; i++) {
      const p = order[i]!;
      const k = weight[p]!;
      w += k;
      for (let c = 0; c < 3; c++) {
        const v = at[p * 3 + c]!;
        sum[c]! += v * k;
        sq[c]! += v * v * k;
      }
    }
    const mid = sum.map((v) => v / w);
    const wide = sq.map((v, c) => v - sum[c]! * mid[c]!);
    return { from, to, mid, axis: wide.indexOf(Math.max(...wide)), loss: to - from < 2 ? 0 : wide[0]! + wide[1]! + wide[2]! };
  };
  const boxes = n && room ? [boxOf(0, n)] : [];
  while (boxes.length && boxes.length < room) {
    const worst = boxes.reduce((a, b) => (b.loss > a.loss ? b : a));
    if (worst.loss < 1e-9) break;
    let [i, j] = [worst.from, worst.to];
    while (i < j) {
      if (at[order[i]! * 3 + worst.axis]! < worst.mid[worst.axis]!) i++;
      else [order[i], order[j]] = [order[--j]!, order[i]!];
    }
    if (i === worst.from || i === worst.to) {
      worst.loss = 0;
      continue;
    }
    boxes.splice(boxes.indexOf(worst), 1, boxOf(worst.from, i), boxOf(i, worst.to));
  }
  const fixed = pins.length / 3;
  const mids = new Float64Array(pins.length + boxes.length * 3);
  mids.set(pins);
  boxes.forEach((b, i) => mids.set(b.mid, pins.length + i * 3));
  for (let round = 0; round < 4; round++) {
    const sums = new Float64Array((mids.length / 3) * 4);
    for (let p = 0; p < n; p++) {
      const [x, y, z, k] = [at[p * 3]!, at[p * 3 + 1]!, at[p * 3 + 2]!, weight[p]!];
      const near = nearest(mids, x, y, z) * 4;
      sums[near]! += x * k;
      sums[near + 1]! += y * k;
      sums[near + 2]! += z * k;
      sums[near + 3]! += k;
    }
    for (let i = fixed; i < mids.length / 3; i++) if (sums[i * 4 + 3]) for (let c = 0; c < 3; c++) mids[i * 3 + c] = sums[i * 4 + c]! / sums[i * 4 + 3]!;
  }
  return mids;
}

function nearest(mids: Float64Array, x: number, y: number, z: number): number {
  let [best, least] = [0, Infinity];
  for (let i = 0; i < mids.length; i += 3) {
    const [dx, dy, dz] = [mids[i]! - x, mids[i + 1]! - y, mids[i + 2]! - z];
    const d = dx * dx + dy * dy + dz * dz;
    if (d < least) [best, least] = [i, d];
  }
  return best / 3;
}

/** How a film is painted with few colours. */
export interface Inks {
  colours: number[];
  /** The number that stands for a hole. -1 when all 256 are taken. */
  hole: number;
  /** Puts numbers in place of colours. Pixels that are the same as in the picture before stay as they were there. */
  paint: (now: Uint32Array, was: Uint32Array | null, before: Uint8Array | null, w: number) => Uint8Array;
}

/** Looks at all pictures of a film first, and then decides. */
export class Palette {
  /** Some picture has holes in it. */
  holes = false;
  private readonly cells = new Uint32Array(1 << 21);
  private readonly areas = new Map<number, number>();
  /** The film's own colours, as long as there are no more than 256. */
  private readonly exact = new Map<number, number>();
  private seen = 0;

  /** Only what has changed since the picture before counts. */
  look(now: Uint32Array, was: Uint32Array | null): void {
    let [colour, run] = [0, 0];
    const note = (): void => {
      if (!run) return;
      this.seen += run;
      this.cells[cellOf(colour)]! += run;
      if (run >= RUN) this.areas.set(colour, (this.areas.get(colour) ?? 0) + run);
      if (this.exact.size <= 256 && !this.exact.has(colour)) this.exact.set(colour, this.exact.size);
    };
    for (let i = 0; i < now.length; i++) {
      const c = now[i]!;
      if (was && was[i] === c) continue;
      if (c >>> 24 < 128) {
        this.holes = true;
        continue;
      }
      const full = (c | 0xff000000) >>> 0;
      if (full === colour) run++;
      else {
        note();
        [colour, run] = [full, 1];
      }
    }
    note();
  }

  choose(): Inks {
    return this.exact.size <= 256 - Number(this.holes) ? this.keepAll() : this.mix();
  }

  private keepAll(): Inks {
    const { exact } = this;
    const hole = exact.size < 256 ? exact.size : -1;
    const paint: Inks['paint'] = (now, was, before) => {
      const out = before ? before.slice() : new Uint8Array(now.length);
      let [colour, number] = [-1, 0];
      for (let i = 0; i < now.length; i++) {
        const c = now[i]!;
        if (was && was[i] === c) continue;
        if (c !== colour) [colour, number] = [c, c >>> 24 < 128 ? hole : exact.get((c | 0xff000000) >>> 0)!];
        out[i] = number;
      }
      return out;
    };
    return { colours: [...exact.keys()], hole, paint };
  }

  private mix(): Inks {
    const hole = 255;
    const large = [...this.areas].filter(([, n]) => n > this.seen * LARGE).sort((a, b) => b[1] - a[1]).slice(0, MOST_LARGE).map(([c]) => c);
    const pinned = new Map(large.map((c) => [cellOf(c), c]));
    const pins = new Float64Array(pinned.size * 3);
    [...pinned.values()].forEach((c, i) => toLab(c, pins, i * 3));

    // Eight neighbouring cells count as one here, so that it stays quick for photographs.
    const sums = new Map<number, [number, number, number, number]>();
    const lab = new Float64Array(3);
    for (let cell = 0; cell < this.cells.length; cell++) {
      const n = this.cells[cell]!;
      if (!n || pinned.has(cell)) continue;
      toLab(((cell & 127) << 1) | ((cell & 0x3f80) << 2) | ((cell & 0x1fc000) << 3) | 0x010101, lab, 0);
      const key = cell & 0x1fbf7e;
      const s = sums.get(key);
      if (s) for (let c = 0; c < 4; c++) s[c]! += c < 3 ? lab[c]! * n : n;
      else sums.set(key, [lab[0]! * n, lab[1]! * n, lab[2]! * n, n]);
    }
    const at = new Float64Array(sums.size * 3);
    const weight = new Float64Array(sums.size);
    let i = 0;
    for (const [L, A, B, n] of sums.values()) {
      at.set([L / n, A / n, B / n], i * 3);
      // A small thing in an odd colour is worth more than its share: it is often what the picture is about.
      weight[i++] = Math.sqrt(n);
    }
    const mids = settle(at, weight, pins, 255 - pinned.size);
    const colours = [...pinned.values()];
    for (let k = pins.length; k < mids.length; k += 3) colours.push(fromLab(mids[k]!, mids[k + 1]!, mids[k + 2]!));
    const table = new Float64Array(colours.length * 3);
    colours.forEach((c, k) => toLab(c, table, k * 3));

    /** Where the pattern of a cell begins, plus one. */
    const known = new Int32Array(1 << 21);
    let patterns = new Uint8Array(4096 * DOTS);
    let count = 0;
    const patternOf = (c: number): number => {
      const cell = cellOf(c);
      if (known[cell]) return known[cell]! - 1;
      if ((count + 1) * DOTS > patterns.length) {
        const more = new Uint8Array(patterns.length * 2);
        more.set(patterns);
        patterns = more;
      }
      const start = count++ * DOTS;
      mixture(table, pinned.get(cell) ?? c, patterns, start);
      known[cell] = start + 1;
      return start;
    };
    const paint: Inks['paint'] = (now, was, before, w) => {
      const out = before ? before.slice() : new Uint8Array(now.length);
      let [colour, start] = [-1, 0];
      for (let p = 0, y = 0; p < now.length; y++) {
        for (let x = 0; x < w; x++, p++) {
          const c = now[p]!;
          if (was && was[p] === c) continue;
          if (c >>> 24 < 128) {
            out[p] = hole;
            continue;
          }
          if (c !== colour) [colour, start] = [c, patternOf(c)];
          out[p] = patterns[start + ORDER[((y & 3) << 2) | (x & 3)]!]!;
        }
      }
      return out;
    };
    return { colours, hole, paint };
  }
}

/** Numbers of the closest colours, and how far away they are. */
const close = new Uint8Array(DOTS);
const far = new Float64Array(DOTS);

/** Finds colours that are the wanted one on average: each next one makes up for what the ones before it have missed. */
function mixture(table: Float64Array, c: number, out: Uint8Array, start: number): void {
  const goal = new Float64Array(3);
  toLab(c, goal, 0);
  const [L, A, B] = goal as unknown as [number, number, number];
  let n = 0;
  for (let i = 0; i < table.length; i += 3) {
    const [x, y, z] = [table[i]! - L, table[i + 1]! - A, table[i + 2]! - B];
    const d = x * x + y * y + z * z;
    if (n === DOTS && d >= far[n - 1]!) continue;
    let k = n < DOTS ? n++ : n - 1;
    for (; k && far[k - 1]! > d; k--) [far[k], close[k]] = [far[k - 1]!, close[k - 1]!];
    [far[k], close[k]] = [d, i / 3];
  }
  let [x, y, z] = [L, A, B];
  const dots: number[] = [];
  for (let i = 0; i < DOTS; i++) {
    let [best, least] = [0, Infinity];
    for (let k = 0; k < n; k++) {
      const t = close[k]! * 3;
      const [dx, dy, dz] = [table[t]! - x, table[t + 1]! - y, table[t + 2]! - z];
      const d = dx * dx + dy * dy + dz * dz + QUIET * far[k]!;
      if (d < least) [best, least] = [close[k]!, d];
    }
    dots.push(best);
    x += L - table[best * 3]!;
    y += A - table[best * 3 + 1]!;
    z += B - table[best * 3 + 2]!;
  }
  // From dark to light, so that neighbours in the square are as different as they can be, and the pattern is fine.
  out.set(dots.sort((p, q) => table[p * 3]! - table[q * 3]! || p - q), start);
}
