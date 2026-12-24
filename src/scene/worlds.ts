import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OctahedronGeometry,
  OneFactor,
  PlaneGeometry,
  ShaderMaterial,
  type Object3D,
  type Texture,
} from 'three';
import { light } from './light';
import { OUTLINE } from './outline';
import type { Theme } from './palette';
import { scrap } from './scrap';
import { rock, toys, TOY_KINDS } from './shapes';
import { MIRROR_LAYER } from './surface';

/**
 * What moves in the air of a table: petals, voxels, embers, stones among stars, or a few motes of light (rain has a file of
 * its own). Everything is one instanced draw call whose motion lives in the vertex shader, so it costs the processor nothing. A world exists only while its table is
 * shown and the preset has room for it.
 */
type Air = NonNullable<Theme['air']>;

/** A petal with a fold along its middle. */
function petal(): BufferGeometry {
  const rim = [[0, -0.5, 0], [0.3, -0.12, 0.1], [0.34, 0.24, 0.13], [0.12, 0.5, 0.06], [0, 0.4, 0], [-0.12, 0.5, 0.06], [-0.34, 0.24, 0.13], [-0.3, -0.12, 0.1]];
  const pos: number[] = [];
  rim.forEach((p, i) => pos.push(0, 0.05, -0.02, ...p, ...rim[(i + 1) % rim.length]!));
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A sheet for the picture of a petal, cupped along and across. */
function cupped(): BufferGeometry {
  const g = new PlaneGeometry(1.15, 1.15, 5, 5);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getX(i) ** 2 * 0.95 + (p.getY(i) - 0.1) ** 2 * 0.5);
  g.computeVertexNormals();
  return g;
}

/** Where a piece is at a moment. `s` holds four random numbers, `t` the slow clock of the world; sets `at`, `turn` and `size`. */
interface Kind {
  shape: () => BufferGeometry;
  /** Pieces per splinter the preset allows. */
  many: number;
  move: string;
  /** Colour from `n` (normal), `vT` (0..1 along its life), `vS` (seed) and `q` (place on the piece). */
  paint: string;
  colors: [string, string];
  blend?: 'light';
  /** The same piece where the preset has pictures. `uMap` is the picture. */
  rich?: { shape?: () => BufferGeometry; paint: string };
  /** The same piece for good computers: a shape with colours of its own, `vC`. */
  fine?: { shape: () => BufferGeometry; move?: string; paint: string };
}

/** They go round the table together, with the game. */
const AROUND = 'float a = s.x * 6.2832 + uTurn * 0.04; float r = 6.0 + s.y * 7.5; vec3 home = vec3(cos(a) * r * 1.2, 0.0, sin(a) * r * 0.75 - 2.0);';

const KINDS: Record<Air, Kind> = {
  petals: {
    shape: petal,
    many: 2,
    move: `
      float life = fract(t * (0.035 + s.w * 0.03) + s.z);
      vec3 at = vec3((s.x - 0.5) * 26.0 + life * 5.0 + sin(t * 0.7 + s.w * 40.0) * 0.7, 7.0 * (1.0 - life) - 0.1, (s.y - 0.62) * 17.0 + cos(t * 0.5 + s.z * 30.0) * 0.5);
      // They fall around the cards, not on them.
      at.xz += normalize(at.xz + 0.001) * smoothstep(5.0, 0.0, length(at.xz)) * 4.5;
      vec3 turn = vec3(t * (0.6 + s.w) + s.x * 9.0, t * 0.5 + s.y * 9.0, sin(t * 0.9 + s.z * 20.0));
      float size = (0.17 + s.w * 0.17) * smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.94, life);`,
    paint: 'vec3 c = mix(uA, uB, clamp(q.y + 0.5, 0.0, 1.0)); c *= 0.58 + 0.34 * abs(n.y) + 0.2 * uGlowK; float alpha = 1.0;',
    colors: ['#ff8fb0', '#ffd9e2'],
    rich: {
      shape: cupped,
      paint: `vec4 tx = texture2D(uMap, vUv);
        // Cut out where the picture says so, softened over exactly one pixel.
        float alpha = clamp((tx.a - 0.5) / max(fwidth(tx.a), 0.001) + 0.5, 0.0, 1.0);
        if (alpha < 0.05) discard;
        // Lit from above, and the lanterns shine through what is turned away.
        vec3 c = tx.rgb * vec3(1.0, 0.74, 0.84) * (0.4 + 0.5 * max(n.y, 0.0) + 0.3 * max(-n.y, 0.0) * vec3(1.0, 0.7, 0.55) + 0.16 * abs(n.x) + 0.12 * uGlowK);`,
    },
  },
  voxels: {
    shape: () => new BoxGeometry(1, 1, 1),
    many: 0.8,
    move: `${AROUND}
      vec3 at = home + vec3(0.0, 0.5 + s.z * 4.6 + sin(t * 0.5 + s.w * 20.0) * 0.4, 0.0);
      vec3 turn = vec3(t * 0.24 * (s.w - 0.3), t * 0.3 * (s.z - 0.4), 0.0) + s.x * 6.0;
      float size = 0.14 + s.w * s.w * 0.62;`,
    paint: `
      vec3 e = abs(q) * 2.0;
      float wire = smoothstep(0.84, 0.9, min(min(max(e.x, e.y), max(e.y, e.z)), max(e.x, e.z)));
      vec3 neon = mix(uTint, uA, step(0.5, fract(vS.w * 7.0)));
      vec3 c = mix(uB * (0.5 + 0.7 * max(n.y, 0.0) + 0.3 * abs(n.x)), neon * (0.7 + 0.5 * uGlowK), wire); float alpha = 1.0;`,
    colors: ['#ff4fb4', '#241a52'],
    fine: {
      shape: toys,
      // Every piece carries all toys and shows one of them. It never turns its back for long.
      move: `turn = vec3(sin(t * 0.5 + s.x * 9.0) * 0.3, sin(t * 0.42 + s.w * 20.0) * 1.1, sin(t * 0.33 + s.z * 12.0) * 0.18);
      size = 0.34 + s.w * s.w * 0.5;
      if (abs(aToy - floor(fract(s.x * 13.0) * ${TOY_KINDS}.0)) > 0.5) size = 0.0;`,
      paint: 'vec3 c = vC * (0.42 + 0.5 * max(n.z, 0.0) + 0.45 * max(n.y, 0.0) + 0.12 * abs(n.x)) * (0.75 + 0.35 * uGlowK); c += uTint * pow(1.0 - abs(n.z), 2.0) * 0.16 * uGlowK; float alpha = 1.0;',
    },
  },
  motes: {
    shape: () => new PlaneGeometry(1, 1),
    many: 1.3,
    blend: 'light',
    // Around the rim, never over the piles: low above the rail and a little beyond it.
    move: `float a = s.x * 6.2832 + uTurn * 0.06; float ring = 1.12 + s.y * s.y * 0.9;
      vec3 at = vec3(cos(a) * uExtent.x * ring, 0.1 + s.z * 1.9 + sin(t * 0.4 + s.w * 20.0) * 0.35, sin(a) * uExtent.y * ring);
      at.xz += vec2(sin(t * 0.16 + s.z * 30.0), cos(t * 0.13 + s.x * 30.0)) * 0.45;
      vec3 turn = vec3(0.0);
      float size = 0.09 + s.w * s.w * 0.3;`,
    paint: 'float d = max(1.0 - length(q.xy) * 2.0, 0.0); d *= d; vec3 c = mix(uTint, uA, 0.35 + 0.4 * d); float alpha = d * (0.2 + 0.1 * sin(uT * 1.3 + vS.x * 60.0));',
    colors: ['#ffe2b0', '#ffffff'],
    rich: { paint: 'float d = texture2D(uMap, vUv).r; vec3 c = mix(uTint, uA, 0.35 + 0.4 * d); float alpha = d * (0.26 + 0.12 * sin(uT * 1.3 + vS.x * 60.0));' },
  },
  fireflies: {
    shape: () => new PlaneGeometry(1, 1),
    many: 1.5,
    blend: 'light',
    // Low over the grass around the table. Every one blinks in its own time.
    move: `float a = s.x * 6.2832 + uTurn * 0.03; float ring = 1.14 + s.y * 0.85;
      vec3 at = vec3(cos(a) * uExtent.x * ring, -0.75 + s.z * 1.5 + sin(t * 0.5 + s.w * 20.0) * 0.3, sin(a) * uExtent.y * ring);
      at.xz += vec2(sin(t * 0.43 + s.z * 30.0) + 0.5 * sin(t * 0.9 + s.x * 40.0), cos(t * 0.37 + s.x * 30.0)) * 0.55;
      vec3 turn = vec3(0.0);
      float size = 0.2 + s.w * 0.16;`,
    paint: 'float d = max(1.0 - length(q.xy) * 2.0, 0.0), on = smoothstep(0.1, 0.75, sin(uT * (0.7 + vS.w * 0.7) + vS.x * 60.0)); vec3 c = mix(uA, uB, pow(d, 3.0)); float alpha = (pow(d, 8.0) * 1.6 + d * d * 0.22) * on;',
    colors: ['#a8e83c', '#fbffd0'],
  },
  embers: {
    shape: () => new PlaneGeometry(1, 1),
    many: 2.4,
    blend: 'light',
    move: `${AROUND}
      float life = fract(t * (0.05 + s.w * 0.06) + s.z);
      vec3 at = home * (0.72 + 0.3 * s.w) + vec3(sin(t * 1.1 + s.w * 40.0) * 0.5 * life, life * 5.5, cos(t * 0.9 + s.x * 40.0) * 0.4 * life);
      vec3 turn = vec3(0.0);
      float size = (0.05 + s.w * 0.09) * smoothstep(0.0, 0.1, life) * (1.0 - life);`,
    paint: 'float d = length(q.xy) * 2.0; vec3 c = mix(uA, uB, smoothstep(0.5, 0.0, d)); float alpha = pow(max(1.0 - d, 0.0), 1.6) * (0.7 + 0.3 * sin(uT * 7.0 * (1.0 - uCalm) + vS.x * 60.0));',
    colors: ['#ff7a24', '#ffe2a0'],
    rich: { paint: 'float d = texture2D(uMap, vUv).r; vec3 c = mix(uA, uB, d * d); float alpha = d * (0.7 + 0.3 * sin(uT * 7.0 * (1.0 - uCalm) + vS.x * 60.0)) * (1.0 + 0.7 * (uHdr - 1.0));' },
  },
  stars: {
    shape: () => new OctahedronGeometry(0.6),
    many: 0.8,
    move: `${AROUND}
      vec3 at = home * 1.05 + vec3(sin(t * 0.1 + s.w * 9.0) * 0.8, 0.3 + s.z * 5.0 + sin(t * 0.3 + s.x * 20.0) * 0.3, 0.0);
      vec3 turn = vec3(t * 0.2 * s.w, t * 0.26, s.z * 6.0);
      float size = 0.1 + s.w * s.w * 0.46;`,
    paint: 'float rim = pow(1.0 - abs(n.z), 1.6); vec3 c = mix(uB, uTint, 0.25) * (0.35 + 0.7 * max(n.y, 0.0)) + mix(uA, uTint, 0.5) * rim * (0.3 + 0.6 * uGlowK); float alpha = 1.0;',
    colors: ['#a7e8ff', '#5b5f8a'],
    fine: {
      shape: rock,
      move: 'size = 0.16 + s.w * s.w * 0.62;',
      paint: `float grain = 0.86 + 0.14 * sin(q.x * 37.0) * sin(q.y * 41.0) * sin(q.z * 35.0);
        float sun = max(dot(n, normalize(vec3(-0.62, 0.6, 0.5))), 0.0);
        vec3 c = mix(vec3(0.21, 0.19, 0.24), vec3(0.42, 0.37, 0.36), fract(vS.y * 9.0)) * vC * grain * (0.1 + 1.25 * sun);
        c += uTint * pow(1.0 - abs(n.z), 2.6) * (0.1 + 0.35 * uGlowK); float alpha = 1.0;`,
    },
  },
};

function instanced(shape: BufferGeometry, seeds: Float32Array): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.index = shape.index;
  g.setAttribute('position', shape.getAttribute('position'));
  g.setAttribute('normal', shape.getAttribute('normal'));
  for (const own of ['uv', 'color', 'aToy']) if (shape.hasAttribute(own)) g.setAttribute(own, shape.getAttribute(own));
  g.setAttribute('iSeed', new InstancedBufferAttribute(seeds, 4));
  g.instanceCount = seeds.length / 4;
  return g;
}

const SPIN = `
  mat3 spin(vec3 r) {
    vec3 s = sin(r), c = cos(r);
    return mat3(c.y * c.z, c.y * s.z, -s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y, c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y);
  }`;

export class World {
  readonly group = new Group();
  private air: Air | undefined;
  private room = 0;
  private map: Texture | null = null;
  private fine = false;
  private readonly tint = new Color('#ffffff');
  private readonly clock = { value: 0 };

  /** `extent` is the shared uniform with the size of the playing field. */
  constructor(
    scene: Object3D,
    private readonly extent: { value: unknown },
  ) {
    scene.add(this.group);
  }

  /**
   * Builds the air of a table, or clears it. `room` is how many splinters the preset would allow: 0 means none at all.
   * `map` is the picture of one piece, where there is one and the preset has pictures; `fine` asks for shapes with detail.
   */
  set(air: Air | undefined, room: number, map: Texture | null, fine = false): void {
    if (air === this.air && room === this.room && map === this.map && fine === this.fine) return;
    this.dispose();
    this.air = air;
    this.room = room;
    this.map = map;
    this.fine = fine;
    if (!air || !room) return;
    const kind = KINDS[air];
    const n = Math.round(room * kind.many);
    this.group.add(this.pieces(kind, Float32Array.from({ length: n * 4 }, () => Math.random())));
    for (const m of this.group.children) {
      m.frustumCulled = false;
      m.layers.enable(MIRROR_LAYER);
    }
  }

  private pieces(kind: Kind, seeds: Float32Array): Mesh {
    const flat = kind.blend === 'light';
    const rich = this.map ? kind.rich : undefined;
    const fine = this.fine ? kind.fine : undefined;
    return new Mesh(
      instanced((fine?.shape ?? rich?.shape ?? kind.shape)(), seeds),
      new ShaderMaterial({
        side: DoubleSide,
        transparent: flat,
        depthWrite: !flat,
        alphaToCoverage: !!rich && !flat,
        // Light only: colour goes in already multiplied, and nothing behind it is covered.
        ...(flat && { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor }),
        uniforms: { uT: this.clock, uExtent: this.extent, uTint: { value: this.tint }, uMap: { value: this.map }, uA: { value: new Color(kind.colors[0]) }, uB: { value: new Color(kind.colors[1]) }, ...light },
        vertexShader: `attribute vec4 iSeed; uniform float uT, uTurn; uniform vec2 uExtent; ${OUTLINE} varying vec3 n; varying vec3 q; varying vec4 vS; ${rich ? 'varying vec2 vUv;' : ''} ${fine ? 'attribute vec3 color; varying vec3 vC;' : ''} ${fine?.shape === toys ? 'attribute float aToy;' : ''} ${SPIN}
          void main() {
            vec4 s = iSeed; float t = uT; vS = s; q = position; ${rich ? 'vUv = uv;' : ''} ${fine ? 'vC = color;' : ''}
            ${kind.move} ${fine?.move ?? ''}
            // Everything makes room for the cards: what would be seen in front of the field or a rival's hand shrinks away.
            // Hands stand up behind the rail, so the higher a solid piece floats, the farther out it has to keep. Light may come nearer.
            vec2 seen = cameraPosition.xz + (at.xz - cameraPosition.xz) * cameraPosition.y / (abs(cameraPosition.y - at.y) < 0.5 ? 0.5 : cameraPosition.y - at.y);
            float keep = ${flat ? '0.86' : 'clamp(0.8 + at.y * 0.5, 1.24, 2.2)'};
            size *= smoothstep(keep, keep + 0.26, rimOf(seen / uExtent));
            ${flat ? 'vec4 mv = viewMatrix * vec4(at, 1.0); mv.xy += position.xy * size; n = vec3(0.0, 0.0, 1.0);' : 'mat3 m = spin(turn); n = normalize(m * normal); vec4 mv = viewMatrix * vec4(at + m * position * size, 1.0);'}
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `varying vec3 n; varying vec3 q; varying vec4 vS; uniform vec3 uA, uB, uTint; uniform float uT, uGlowK, uCalm, uHdr;
          ${rich ? 'varying vec2 vUv; uniform sampler2D uMap;' : ''} ${fine ? 'varying vec3 vC;' : ''}
          void main() {
            ${fine?.paint ?? rich?.paint ?? kind.paint}
            c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), 0.2 * uCalm) * (1.0 - 0.22 * uCalm);
            gl_FragColor = vec4(c${flat ? ' * alpha * (0.35 + 0.65 * uGlowK)' : ''}, ${flat ? '0.0' : 'alpha'});
            #include <colorspace_fragment>
          }`,
      }),
    );
  }

  update(dt: number, tint: Color): void {
    if (!this.group.children.length) return;
    this.clock.value += dt * (1 - 0.72 * light.uCalm.value);
    this.tint.lerp(tint, 1 - Math.exp(-dt * 4));
  }

  dispose(): void {
    for (const m of [...this.group.children] as Mesh[]) {
      this.group.remove(m);
      scrap(() => {
        m.geometry.dispose();
        (m.material as ShaderMaterial).dispose();
      });
    }
    this.air = undefined;
    this.room = 0;
    this.map = null;
  }
}
