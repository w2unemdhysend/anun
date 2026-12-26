import { MAX_KEYS, SIZES, type Key, type TextBox } from './meme';

/** Captions that move with the picture. Pure data, like ./meme: where a piece of text is at every moment of the loop. */

const round = (v: number): number => Math.round(v * 1000) / 1000;
/** Points that are this close in time are one point: no hand hits the same frame twice. */
export const NEAR = 0.015;

/** From one angle to another the short way round, -180..180. */
const turnTo = (a: number, b: number, k: number): number => {
  const v = a + ((((b - a) % 360) + 540) % 360 - 180) * k;
  return v > 180 ? v - 360 : v <= -180 ? v + 360 : v;
};

function keyAt(m: readonly Key[], t: number): Key {
  const next = m.findIndex((k) => k[0] > t);
  if (next === 0) return m[0]!;
  if (next < 0) return m.at(-1)!;
  const [p, q] = [m[next - 1]!, m[next]!];
  const k = (t - p[0]) / (q[0] - p[0]);
  const mix = (i: 1 | 2 | 4): number => p[i] + (q[i] - p[i]) * k;
  return [t, mix(1), mix(2), turnTo(p[3], q[3], k), mix(4)];
}

export const isSeen = ({ v }: TextBox, t: number): boolean => !v || (t >= v[0] && t <= v[1]);

/** The piece as it stands at a moment, without its movement. */
export function flat<T extends TextBox>(box: T, t: number): T {
  if (!box.m) return box;
  const { m, ...rest } = box;
  if (!m.length) return rest as unknown as T;
  const [, x, y, a, k] = keyAt(m, t);
  return { ...(rest as unknown as T), x, y, a, w: box.w * k, z: Math.max(SIZES.min, Math.min(SIZES.max, box.z * k)) };
}

/** What has to be drawn at a moment. null: nothing. `all`: where only one moment is shown, no words may be missing. */
export const poseAt = <T extends TextBox>(box: T, t: number, all = false): T | null => (all || isSeen(box, t) ? flat(box, t) : null);

/** One point is no movement: the piece itself says where it is. */
function settle<T extends TextBox>(box: T, m: readonly Key[]): T {
  const { m: _m, ...rest } = box;
  const [first] = m;
  if (!first) return rest as unknown as T;
  const [t, x, y, a, k] = first;
  if (m.length > 1) return { ...box, x, y, a, m };
  return { ...box, x, y, a, z: round(box.z * k), w: round(box.w * k), m: [[t, x, y, a, 1]] };
}

/** Remembers that at this moment the piece has to be where `now` is. */
export function placeKey<T extends TextBox>(box: T, now: T, t: number): T {
  const at = round(t);
  const others = (box.m ?? []).filter((k) => Math.abs(k[0] - at) >= NEAR);
  if (!others.length) return settle(now, [[at, now.x, now.y, now.a, 1]]);
  const k = now.z / box.z;
  let m: Key[] = [...others, [at, round(now.x), round(now.y), round(now.a), round(k)] as const].sort((a, b) => a[0] - b[0]);
  if (m.length > MAX_KEYS) {
    // The neighbour makes room.
    const far = (i: Key): number => (i[0] === at ? Number.POSITIVE_INFINITY : Math.abs(i[0] - at));
    const least = Math.min(...m.map(far));
    m = m.filter((i) => far(i) !== least);
  }
  // The size of the letters is remembered for this moment, the width of the lines for all of them.
  return settle({ ...box, w: round(now.w / k) }, m);
}

/** The point at this moment, if there is one. */
export const keyNear = ({ m }: TextBox, t: number): Key | undefined => m?.find((k) => Math.abs(k[0] - t) < NEAR);

export const withoutKey = <T extends TextBox>(box: T, t: number): T =>
  settle(
    box,
    (box.m ?? []).filter((k) => Math.abs(k[0] - t) >= NEAR),
  );

/** Puts the whole movement somewhere else. */
export function moveKeys<T extends TextBox>(box: T, to: (x: number, y: number) => readonly [number, number]): T {
  const [x, y] = to(box.x, box.y);
  return {
    ...box,
    x: round(x),
    y: round(y),
    ...(box.m && {
      m: box.m.map(([t, kx, ky, a, k]): Key => {
        const [nx, ny] = to(kx, ky);
        return [t, round(nx), round(ny), a, k];
      }),
    }),
  };
}

/** The whole movement goes along: at this moment the piece is where `now` is, and it still takes the same way. */
export function shift<T extends TextBox>(box: T, now: T, t: number): T {
  const at = flat(box, t);
  const [dx, dy, da] = [now.x - at.x, now.y - at.y, now.a - at.a];
  const there = moveKeys(box, (x, y) => [x + dx, y + dy]);
  const k = now.z / at.z;
  return {
    ...now,
    z: round(box.z * k),
    w: round((box.w * now.w) / at.w),
    x: there.x,
    y: there.y,
    a: round(turnTo(0, box.a + da, 1)),
    ...(there.m && { m: there.m.map(([i, x, y, a, s]): Key => [i, x, y, round(turnTo(0, a + da, 1)), s]) }),
  };
}

/** The piece appears at this moment, or goes away after it. */
export function setSpan<T extends TextBox>(box: T, end: 'from' | 'to', t: number): T {
  const { v: old = [0, 1], ...rest } = box;
  const at = round(t);
  const v = end === 'from' ? [at, old[1] > at + NEAR ? old[1] : 1] : [old[0] < at - NEAR ? old[0] : 0, at];
  const all = v[0]! <= NEAR && v[1]! >= 1 - NEAR;
  return { ...(rest as unknown as T), ...(!all && { v: v as [number, number] }) };
}

/** No movement and no time of its own any more: it stays where it is at this moment. */
export function stay<T extends TextBox>(box: T, t: number): T {
  const { m: _m, v: _v, ...rest } = flat(box, t);
  return { ...(rest as unknown as T), z: round(rest.z), w: round(rest.w), x: round(rest.x), y: round(rest.y), a: round(rest.a) };
}

export const isMoving = ({ m }: TextBox): boolean => (m?.length ?? 0) > 1;
