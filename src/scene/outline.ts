/**
 * The shape of the place people play on. Everything that has an edge asks this file where the edge is: the rail, the surface,
 * the shadows on it, the ground around it. The hands of all players stand on an oval, so every shape keeps that oval inside.
 *
 * All of them are measured in shares of the table's half axes: at the edge the number is 1, half way to it 0.5.
 */
export const FORMS = ['oval', 'square', 'octagon', 'stump'] as const;
export type Form = (typeof FORMS)[number];
export const FORM_ID: Record<Form, number> = { oval: 0, square: 1, octagon: 2, stump: 3 };

/** How round the corners of a square are: 2 would be an oval, a very high number a box. */
const CORNER = 6;
/** The flat sides of an octagon run a hair inside the oval, so that its corners do not stand out too far. */
const FLAT = 0.98;
/** A trunk grows unevenly: how often, how much, and from where. */
const LOBES = [[3, 0.02, 1.1], [5, 0.014, 2.6], [11, 0.006, 0.4]] as const;
const GIRTH = 1.02;

export function rimOf(form: Form, x: number, z: number): number {
  const [a, b] = [Math.abs(x), Math.abs(z)];
  if (form === 'square') return (a ** CORNER + b ** CORNER) ** (1 / CORNER);
  if (form === 'octagon') return Math.max(a, b, (a + b) * Math.SQRT1_2) / FLAT;
  const far = Math.hypot(x, z);
  if (form === 'oval' || !far) return far;
  const t = Math.atan2(z, x);
  return far / LOBES.reduce((sum, [n, much, from]) => sum + much * Math.sin(n * t + from), GIRTH);
}

/** How far out the edge is in a direction, next to the oval. */
export const reach = (form: Form, a: number): number => 1 / rimOf(form, Math.cos(a), Math.sin(a));

/** The same for shaders. `uForm` is one of the shared numbers in light.ts. `edgeOf` points straight out of the edge at p. */
export const OUTLINE = /* glsl */ `
uniform float uForm;
float rimOf(vec2 q) {
  if (uForm < 0.5) return length(q);
  vec2 a = abs(q);
  if (uForm < 1.5) return pow(pow(a.x, ${CORNER}.0) + pow(a.y, ${CORNER}.0), ${(1 / CORNER).toFixed(6)});
  if (uForm < 2.5) return max(max(a.x, a.y), (a.x + a.y) * 0.707107) / ${FLAT};
  float t = atan(q.y, q.x + 0.000001);
  return length(q) / (${GIRTH}${LOBES.map(([n, much, from]) => ` + ${much} * sin(${n}.0 * t + ${from})`).join('')});
}
vec2 edgeOf(vec2 p, vec2 size) {
  vec2 e = vec2(0.01, 0.0); float r = rimOf(p / size);
  return normalize(vec2(rimOf((p + e.xy) / size) - r, rimOf((p + e.yx) / size) - r) + 0.0000001);
}
`;
