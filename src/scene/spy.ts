import type { Ctx } from './cardInk';

/** One thing that was painted: its colour and the points it is made of, in the space of the card. */
export interface Mark {
  kind: 'fill' | 'stroke' | 'rect' | 'text';
  paint: string;
  /** x and y in turn. A circle leaves its middle and the point at its right. */
  points: number[];
}

type Matrix = [number, number, number, number, number, number];

/** For tests: a canvas that paints nothing and remembers where everything would have gone. */
export function spyCanvas(): { c: Ctx; marks: Mark[] } {
  const marks: Mark[] = [];
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  let path: number[] = [];
  let moved = 0;
  let paints = { fillStyle: '#000000', strokeStyle: '#000000' };
  const stack: [Matrix, typeof paints][] = [];
  const at = (x: number, y: number): void => void path.push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
  const mul = (a: number, b: number, c: number, d: number, e: number, f: number): void => {
    m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d, m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5]];
  };
  const box = (x: number, y: number, w: number, h: number): void => {
    at(x, y);
    at(x + w, y);
    at(x + w, y + h);
    at(x, y + h);
  };
  const paint = (v: unknown): string => (typeof v === 'string' ? v : 'gradient');
  const tools: Record<string, (...a: never[]) => unknown> = {
    save: () => stack.push([m, { ...paints }]),
    restore: () => {
      const last = stack.pop();
      if (last) [m, paints] = last;
    },
    translate: (x: number, y: number) => mul(1, 0, 0, 1, x, y),
    scale: (x: number, y: number) => mul(x, 0, 0, y, 0, 0),
    rotate: (a: number) => mul(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0),
    beginPath: () => {
      path = [];
      moved = 0;
    },
    moveTo: (x: number, y: number) => {
      at(x, y);
      moved = path.length;
    },
    lineTo: at,
    quadraticCurveTo: (a: number, b: number, x: number, y: number) => (at(a, b), at(x, y)),
    bezierCurveTo: (a: number, b: number, d: number, e: number, x: number, y: number) => (at(a, b), at(d, e), at(x, y)),
    arc: (x: number, y: number, r: number, from: number, to: number) => {
      // The jump to where a circle begins is no part of the picture.
      if (moved && moved === path.length) path.length -= 2;
      at(x, y);
      if (to - from < Math.PI * 2 - 0.4) [from, to].forEach((a) => at(x + Math.cos(a) * r, y + Math.sin(a) * r));
    },
    ellipse: (x: number, y: number, a: number, b: number, _turn: number, from: number, to: number) => {
      at(x, y);
      if (to - from < Math.PI * 2 - 0.4) [from, to].forEach((q) => at(x + Math.cos(q) * a, y + Math.sin(q) * b));
    },
    rect: box,
    roundRect: box,
    fill: () => marks.push({ kind: 'fill', paint: paint(paints.fillStyle), points: path.slice() }),
    stroke: () => marks.push({ kind: 'stroke', paint: paint(paints.strokeStyle), points: path.slice() }),
    fillRect: (x: number, y: number, w: number, h: number) => {
      const keep = path;
      path = [];
      box(x, y, w, h);
      marks.push({ kind: 'rect', paint: paint(paints.fillStyle), points: path });
      path = keep;
    },
    fillText: () => marks.push({ kind: 'text', paint: paint(paints.fillStyle), points: [] }),
    measureText: () => ({ width: 40, actualBoundingBoxAscent: 30, actualBoundingBoxDescent: 0 }),
  };
  const gradient = { addColorStop: () => undefined };
  const c = new Proxy(tools, {
    get: (own, key) => own[String(key)] ?? (String(key).startsWith('create') ? () => gradient : key in paints ? paints[key as 'fillStyle'] : () => undefined),
    set: (_, key, value) => {
      if (key in paints) paints[key as 'fillStyle'] = value as string;
      return true;
    },
  });
  return { c: c as unknown as Ctx, marks };
}
