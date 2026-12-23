/**
 * The interface cuts its corners with clip-path, and a drawing program may not know what that is.
 * These turn such a plate into polygons: its face and the thick edge below it.
 */
export type Point = [number, number];
export interface Shape {
  fill: string;
  points: Point[];
}

/** One coordinate as the browser reports it: px, %, or a percentage with pixels added or taken away. */
function length(text: string, whole: number): number | null {
  const m = /^(?:calc\()?(-?[\d.]+)(px|%)?(?: ([+-]) ([\d.]+)px)?\)?$/.exec(text.trim());
  if (!m) return null;
  const base = m[2] === '%' ? (Number(m[1]) / 100) * whole : Number(m[1]);
  return base + (m[3] ? Number(m[4]) * (m[3] === '-' ? -1 : 1) : 0);
}

/** The corners of a computed clip-path, or null when it is not a plain polygon. */
export function corners(clip: string, w: number, h: number): Point[] | null {
  const list = /^polygon\((?:nonzero, |evenodd, )?(.*)\)$/.exec(clip)?.[1];
  if (!list || /min|max|clamp/.test(list)) return null;
  const points = list.split(', ').map((pair) => {
    const [x = '', y = ''] = pair.match(/calc\([^)]*\)|\S+/g) ?? [];
    return [length(x, w), length(y, h)];
  });
  return points.every(([x, y]) => x !== null && y !== null) ? (points as Point[]) : null;
}

/** The part of a polygon above a horizontal line. */
function above(points: readonly Point[], y: number): Point[] {
  return points.flatMap((p, i) => {
    const q = points[(i + 1) % points.length]!;
    const cross = p[1] > y !== q[1] > y ? [[p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]), y] as Point] : [];
    return p[1] <= y ? [p, ...cross] : cross;
  });
}

const CLEAR = /^(transparent|rgba\(\d+, \d+, \d+, 0\))$/;
const COLOR = '((?:rgba?|color)\\([^)]*\\)|transparent)';
const FACE = new RegExp(`^linear-gradient\\(${COLOR} 0px, ${COLOR} (calc\\([^)]*\\)|[\\d.]+px|[\\d.]+%), ${COLOR} 0px\\)$`);

/** What to draw instead of the background, bottom first. Null: this background is something else, leave it alone. */
export function plates(points: Point[], image: string, color: string, h: number): Shape[] | null {
  if (image === 'none') return CLEAR.test(color) ? [] : [{ fill: color, points }];
  const [, from, to, stop, edge] = FACE.exec(image) ?? [];
  const y = stop ? length(stop, h) : null;
  if (!from || from !== to || y === null) return null;
  return [
    { fill: edge!, points },
    { fill: from, points: above(points, y) },
  ];
}

/** color-mix() comes back as color(srgb …), which few programs outside a browser understand. */
export const plain = (css: string): string =>
  css.replace(/color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)/g, (_, r: string, g: string, b: string, a?: string) => {
    const rgb = [r, g, b].map((v) => Math.round(Number(v) * 255)).join(', ');
    return a === undefined ? `rgb(${rgb})` : `rgba(${rgb}, ${+Number(a).toFixed(3)})`;
  });
