import { Color, MeshStandardMaterial, type BufferGeometry, type Texture } from 'three';

/**
 * Laid rope: three strands that wind around each other, each spun of thin yarns that run along the rope. One piece of shader
 * draws the thick one that lies on a deck, the bead along its edge and the thin cord things are lashed with.
 */

/** Half thicknesses from one strand to the next, along the rope: with three strands they climb at some forty degrees. */
export const LAY = 2.3;

/**
 * `ropeAt(u, v, px)`: `u` is across it from -1 to 1, `v` counts the strands that have gone by along it, `px` is the size of a
 * pixel in half thicknesses. Gives how the surface leans across and along (as if minus the slope of its height), how much
 * light reaches it, and the shade of the yarn there. At a whole number of strands it meets itself without a seam.
 */
export const ROPE = /* glsl */ `
vec4 ropeAt(float u, float v, float px) {
  float side = clamp(u, -0.97, 0.97), up = sqrt(1.0 - side * side);
  // Seen flat, a strand is a wave: steep in the middle, bent over towards both edges.
  float phase = asin(side) * 0.4775 - v, s = fract(phase) - 0.5, near = 1.0 - smoothstep(0.25, 0.9, px);
  float body = sqrt(max(1.0 - 3.4 * s * s, 0.0)), groove = smoothstep(0.5, 0.38 - 0.1 * px, abs(s));
  vec2 way = normalize(vec2(0.4775 / max(up, 0.35), -${(1 / LAY).toFixed(4)}));
  vec2 lean = vec2(side / max(up, 0.5), 0.0) * 0.8 + way * s * 2.3 * near;
  // Yarns bend with their strand and thin out towards its edges; some are fluffier than others.
  float strand = floor(phase), line1 = u * 11.0 + s * 5.0 + strand * 2.1, yarn = sin(line1 * 2.0) * (0.75 + 0.25 * sin(line1 * 0.7 + v * 2.0)) * (1.0 - smoothstep(0.08, 0.3, px));
  lean.x -= yarn * 0.16;
  // Every strand is round: bright on the shoulder that looks up, dark where the next one lies on it.
  float round1 = mix(1.12, 0.62, smoothstep(-0.25, 0.42, s)) * (0.72 + 0.28 * body);
  float lit = mix(0.62, mix(0.16, 1.0, groove) * round1, near) * mix(0.34, 1.0, smoothstep(0.0, 0.7, up));
  return vec4(lean, lit, 1.0 + 0.15 * yarn + 0.08 * sin(strand * 4.7));
}`;

/** Its shape was swept around the table with one picture per table unit. Now `uv.x` counts strands, `n` in every unit, and `uv.y` runs across it from -1 to 1. */
export function laid(g: BufferGeometry, n: number): BufferGeometry {
  const uv = g.getAttribute('uv');
  let wide = 0;
  for (let i = 0; i < uv.count; i++) wide = Math.max(wide, uv.getY(i));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * n, (uv.getY(i) / wide) * 2 - 1);
  return g;
}

/** Bands across a rail become `turns` of cord side by side: `uv.x` is across all of them, `uv.y` counts strands along each. */
export function wound(g: BufferGeometry, wide: number, turns: number): BufferGeometry {
  const uv = g.getAttribute('uv');
  const thick = wide / turns / 2;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) / (thick * LAY), (uv.getX(i) / wide) * turns * 2);
  return g;
}

/** The material for both: `wound` ones repeat across. */
export function cordage(color: string, room: Texture | null): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(color).multiply(new Color('#e0bc90')), roughness: 0.95, metalness: 0, envMap: room, envMapIntensity: 0.3 });
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${ROPE}`)
      .replace(
        '#include <map_fragment>',
        `// Which turn of the cord this is, and how far across it.
        float turn1 = floor(vUv.y * 0.5 + 0.5), u1 = vUv.y - turn1 * 2.0;
        vec4 cord1 = ropeAt(u1, vUv.x + turn1 * 0.37, fwidth(vUv.y));
        diffuseColor.rgb *= cord1.z * cord1.w;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv);
          vec3 a1 = cross(q1, normal), b1 = cross(normal, q0), along = a1 * s0.x + b1 * s1.x, across = a1 * s0.y + b1 * s1.y;
          normal = normalize(normal + (across * inversesqrt(max(dot(across, across), 1e-12)) * cord1.x + along * inversesqrt(max(dot(along, along), 1e-12)) * cord1.y) * 0.9);
        }`,
      );
  };
  m.customProgramCacheKey = () => 'cordage';
  return m;
}
