/** Where an arrow of the illustrations is after each part of its way. Curves are written as `M` and any number of `C`, all absolute. */
export interface Step {
  x: number;
  y: number;
  /** Degrees. Never jumps by a whole turn between two neighbours. */
  turn: number;
}

/** Points per piece of curve that lengths are measured with. */
const FINE = 160;

function points(d: string): [number, number][] {
  const v = d.match(/-?[\d.]+/g)!.map(Number);
  const out: [number, number][] = [[v[0]!, v[1]!]];
  for (let i = 0; i + 7 < v.length; i += 6) {
    const p = v.slice(i, i + 8);
    for (let k = 1; k <= FINE; k++) {
      const t = k / FINE;
      const u = 1 - t;
      const at = (o: 0 | 1): number => u * u * u * p[o]! + 3 * u * u * t * p[o + 2]! + 3 * u * t * t * p[o + 4]! + t * t * t * p[o + 6]!;
      out.push([at(0), at(1)]);
    }
  }
  return out;
}

/** The way in `n` steps of the same length, with its first point. */
export function walk(d: string, n: number): Step[] {
  const all = points(d);
  const far = [0];
  for (let i = 1; i < all.length; i++) far.push(far[i - 1]! + Math.hypot(all[i]![0] - all[i - 1]![0], all[i]![1] - all[i - 1]![1]));
  const total = far[far.length - 1]!;
  const place = (s: number): [number, number] => {
    const next = far.findIndex((f) => f > s);
    const i = next < 0 ? all.length - 2 : next - 1;
    const f = (s - far[i]!) / (far[i + 1]! - far[i]! || 1);
    return [all[i]![0] + (all[i + 1]![0] - all[i]![0]) * f, all[i]![1] + (all[i + 1]![1] - all[i]![1]) * f];
  };
  let last = 0;
  return Array.from({ length: n + 1 }, (_, k) => {
    const s = (total * k) / n;
    const [x, y] = place(s);
    const [a, b] = [place(Math.max(0, s - total * 0.004)), place(Math.min(total, s + total * 0.004))];
    let turn = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    if (k) while (Math.abs(turn - last) > 180) turn += turn > last ? -360 : 360;
    last = turn;
    return { x, y, turn };
  });
}

/** The shaft as an outline: a thin tail that is full width by the middle of the way. */
export function blade(d: string, w: number): string {
  const steps = walk(d, 24);
  const side = (sign: 1 | -1): string[] =>
    steps.map(({ x, y, turn }, i) => {
      const t = Math.min(1, i / steps.length / 0.6);
      const half = (w / 2) * (0.3 + 0.7 * t * (2 - t)) * sign;
      const a = (turn * Math.PI) / 180;
      return `${(x - Math.sin(a) * half).toFixed(1)} ${(y + Math.cos(a) * half).toFixed(1)}`;
    });
  return `M${side(1).join('L')}L${side(-1).reverse().join('L')}z`;
}
