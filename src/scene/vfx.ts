import { Color, CustomBlending, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ConeGeometry, PlaneGeometry, ShaderMaterial, Vector3, type Scene } from 'three';
import type { VfxId } from '../profile/design';
import type { Burst, Particles } from './effects';
import { beam, LAMP, light, UNFILM } from './light';
import { MIRROR_LAYER } from './surface';

/** What happened at the table. Every style has its own answer to each of them. */
export type Moment = 'play' | 'color' | 'stack' | 'skip' | 'reverse' | 'call';

/** How long the picture on the table lasts and how far it reaches, by moment. */
const SPAN: Record<Moment, { dur: number; reach: number; power: number } | null> = {
  play: null,
  color: { dur: 1.25, reach: 5.6, power: 1 },
  stack: { dur: 0.85, reach: 3.6, power: 0.75 },
  skip: { dur: 0.7, reach: 1.9, power: 0.85 },
  reverse: { dur: 1, reach: 4.4, power: 0.85 },
  call: { dur: 1.4, reach: 5, power: 0.95 },
};

/**
 * Pictures painted flat on the table around the pile. `q` runs from -1 to 1 across the quad, `r` and `a` are the same in
 * polar form, `t` is progress. Each returns light in `c` and paint cover in `k`; paint is what stays at 0% glow.
 */
const PICTURES: Partial<Record<VfxId, string>> = {
  spotlight: `
    // Four pools of light sweep in from the sides and meet on the pile. Where they meet the brightest one wins, they do not add up.
    vec3 lamp = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      float f = float(i);
      float w = f * 1.5708 + 0.78 + (1.0 - ease) * 2.2 * uSpin;
      vec2 o = vec2(cos(w), sin(w)) * (1.0 - ease) * 0.7;
      float d = length(q - o);
      float pool = smoothstep(0.34, 0.26, d);
      vec3 tone = mod(f, 2.0) < 0.5 ? uA : uB;
      lamp = max(lamp, tone * pool * (0.2 + 0.24 * smoothstep(0.3, 0.0, d)));
      k += ring(d, 0.3, 0.012);
      p += tone * ring(d, 0.3, 0.012);
    }
    float hit = smoothstep(0.55, 0.75, t);
    c += lamp + mix(uA, vec3(1.0), 0.3) * hit * exp(-r * 7.0) * 0.3;`,
  fireworks: `
    // Shells burst one after another, each a wheel of falling sparks.
    for (int i = 0; i < SHELLS; i++) {
      float f = float(i);
      float w = f * 2.4 + uSeed;
      vec2 o = i == 0 ? vec2(0.0) : vec2(cos(w), sin(w)) * (0.34 + 0.12 * fract(f * 0.7));
      float u = clamp((t - f * 0.1) / 0.62, 0.0, 1.0);
      vec2 e = q - o;
      float d = length(e), b = atan(e.y, e.x) + f;
      float far = (i == 0 ? 0.62 : 0.4) * (1.0 - pow(1.0 - u, 3.0));
      float n = i == 0 ? 18.0 : 12.0;
      float spoke = abs(fract(b / 6.2832 * n) - 0.5) / n * 6.2832 * d;
      float fall = (1.0 - u) * step(0.001, u);
      float trail = smoothstep(far * 0.35, far, d) * (1.0 - smoothstep(far, far + 0.015, d)) * (1.0 - smoothstep(0.006, 0.016, spoke));
      float head = 1.0 - smoothstep(0.012, 0.03, length(vec2(spoke, d - far)));
      vec3 tone = mod(f, 2.0) < 0.5 ? uA : uB;
      float s = (trail * 0.7 + head * 1.3) * fall;
      c += tone * s + tone * exp(-abs(d - far) * 26.0) * fall * 0.24;
      k += min(1.0, trail + head) * fall * 0.7;
      p += tone * min(1.0, trail + head) * fall * 0.7;
    }`,
  sparks: `
    // A spell circle: two rings, a star of six and marks around it, turning into place.
    float grow = ease * 0.86;
    float d = r / max(grow, 0.01);
    float w = a + (1.0 - ease) * 3.0 * uSpin;
    float line = ring(d, 0.96, 0.012) + ring(d, 0.8, 0.007) + ring(d, 0.34, 0.008);
    vec2 e = vec2(cos(w), sin(w)) * d;
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? 1.0 : -1.0;
      float tri = max(max(dot(e, vec2(0.0, s)), dot(e, vec2(0.866, -0.5 * s))), dot(e, vec2(-0.866, -0.5 * s)));
      line += ring(tri, 0.4, 0.008);
    }
    float cell = w / 6.2832 * 24.0;
    float mark = step(0.3, fract(sin(floor(cell) * 12.9 + uSeed) * 437.5)) * smoothstep(0.36, 0.3, abs(fract(cell) - 0.5)) * step(abs(d - 0.88), 0.035 * (0.4 + fract(floor(cell) * 0.37)));
    line = min(line + mark, 1.0) * out1;
    vec3 gold = mix(uA, vec3(1.0, 0.82, 0.4), 0.45);
    c += gold * line * 1.1 + gold * exp(-abs(d - 0.96) * 16.0) * 0.34 * out1;
    k += line * 0.8; p += gold * line * 0.8;`,
  ribbons: `
    // Bands of the four colours unroll from the pile in a spiral.
    for (int i = 0; i < 4; i++) {
      float f = float(i);
      float w = a * uSpin - f * 1.5708 - r * 3.4 + t * 2.6;
      float dist = abs(mod(w + 3.14159, 6.2832) - 3.14159) * r;
      float wide = 0.075 * sin(clamp(r / max(ease, 0.01), 0.0, 1.0) * 3.14159) + 0.004;
      float band = smoothstep(wide, wide * 0.72, dist) * step(r, ease) * smoothstep(0.02, 0.1, r);
      float fold = 0.72 + 0.28 * sin(r * 26.0 - t * 9.0 + f);
      vec3 tone = i == 0 ? vec3(0.9, 0.14, 0.17) : i == 1 ? vec3(0.1, 0.4, 0.94) : i == 2 ? vec3(0.99, 0.8, 0.07) : vec3(0.12, 0.66, 0.24);
      tone = mix(tone, uA, 0.25) * fold;
      c += tone * band * out1 * 0.35;
      k += band * out1 * 0.92; p += tone * band * out1 * 0.92;
    }`,
  vortex: `
    // Blocks of light on a turning polar grid, pulled inwards and thrown out again.
    float w = a + (1.0 - r) * 2.6 * uSpin + t * 3.4 * uSpin;
    vec2 g = vec2(w / 6.2832 * 28.0, r * 13.0 - t * 5.0);
    vec2 id = floor(g);
    float h = fract(sin(dot(vec2(mod(id.x, 28.0), id.y), vec2(127.1, 311.7)) + uSeed) * 43758.5);
    vec2 e = abs(fract(g) - 0.5);
    float block = step(max(e.x, e.y), 0.4) * step(0.66, h);
    float front = exp(-abs(r - ease * 0.94) * 7.0) + 0.35 * exp(-r * 3.0);
    vec3 tone = h > 0.88 ? vec3(0.2, 0.95, 1.0) : h > 0.77 ? vec3(1.0, 0.25, 0.75) : uA;
    float s = block * front * out1;
    c += tone * s * 1.15;
    float rim = ring(r, ease * 0.94, 0.008) * out1;
    c += uB * rim + uA * exp(-abs(r - ease * 0.94) * 24.0) * 0.4 * out1;
    k += min(1.0, s * 0.8 + rim * 0.8); p += tone * s * 0.8 + uB * rim * 0.8;`,
};

/**
 * The part of a style that stands in the air: strips of light or paper along a path. `path` gives the point at `u` (0 is the
 * head, 1 the tail) for the piece with the random numbers `s` and the number `i` (0..1), and `side` its half-width. The
 * second block paints it: `v` runs across, `c` is colour, `a` light, `k` paint that covers.
 */
interface Body {
  many: number;
  path: string;
  paint: string;
}
const BODIES: Partial<Record<VfxId, Body>> = {
  fireworks: {
    many: 84,
    path: `
      // Shells burst one after another above the table. Every strip is the trace of one falling spark.
      float shell = floor(i * 4.0), w = shell * 2.4 + uSeed;
      vec3 o = shell < 0.5 ? vec3(0.0, 1.9, -0.4) : vec3(cos(w) * 2.5, 1.7 + 0.8 * fract(shell * 0.37 + uSeed), sin(w) * 1.5 - 0.6);
      float z = s.x * 2.0 - 1.0, b = s.y * 6.2832, live = clamp((uT - shell * 0.11) / 0.62, 0.0, 1.0);
      vec3 dir = vec3(sqrt(1.0 - z * z) * vec2(cos(b), sin(b)), z).xzy;
      float x = max(live - u * 0.17, 0.0);
      p = o + dir * (shell < 0.5 ? 2.3 : 1.6) * (0.75 + 0.25 * s.z) * (1.0 - exp(-3.6 * x)) - vec3(0.0, 1.5 * x * x, 0.0);
      side = 0.024 * (1.0 - u) + 0.004;
      vF = step(0.002, live) * (1.0 - live) * (1.0 - u); vG = mod(shell, 2.0);`,
    paint: 'c = mix(vG < 0.5 ? uA : uB, vec3(1.0), vF * 0.4); a = vF * (1.0 - v * v) * 1.5;',
  },
  sparks: {
    many: 5,
    path: `
      // Threads of a spell wind up out of the circle.
      float b = i * 6.2832 + uSpin * (u * 3.6 - uT * 6.5), h = (1.0 - u) * smoothstep(0.0, 0.7, uT);
      p = vec3(cos(b) * mix(2.4, 0.7, h), 0.1 + h * 3.1, sin(b) * mix(2.4, 0.7, h));
      side = 0.045 * sin(3.14159 * u) + 0.003;
      vF = sin(3.14159 * u) * (1.0 - smoothstep(0.6, 1.0, uT)); vG = i;`,
    paint: 'c = mix(uA, vec3(1.0, 0.82, 0.4), 0.5); a = vF * (1.0 - v * v) * (0.6 + 0.4 * sin(vU * 60.0 + uT * 30.0 * (1.0 - uCalm)));',
  },
  ribbons: {
    many: 8,
    path: `
      // Silk of the four suits leaps out of the pile and curls.
      float b = i * 6.2832 + uSeed + u * 0.9 * uSpin, far = (1.0 - u) * (1.0 - pow(1.0 - uT, 2.2));
      p = vec3(cos(b) * far * 4.2, 0.15 + sin(far * 3.14159) * (1.2 + 0.5 * s.x) * (1.0 - 0.5 * uT), sin(b) * far * 3.4);
      turn = u * 9.0 + uT * 7.0 + s.y * 6.0;
      side = 0.17 * sin(3.14159 * clamp(u, 0.02, 0.98)) * smoothstep(0.0, 0.12, far);
      vF = 1.0 - smoothstep(0.66, 1.0, uT); vG = floor(mod(i * 8.0 + 0.5, 4.0));`,
    paint: `c = vG < 0.5 ? vec3(0.9, 0.14, 0.17) : vG < 1.5 ? vec3(0.1, 0.4, 0.94) : vG < 2.5 ? vec3(0.12, 0.66, 0.24) : vec3(0.99, 0.8, 0.07);
      c *= 0.62 + 0.5 * abs(sin(vW)); c += 0.25 * pow(abs(sin(vW)), 8.0); k = vF * step(abs(v), 0.98);`,
  },
  vortex: {
    many: 14,
    path: `
      // A funnel of broken bands over the grid.
      float h = i, b = u * 4.4 + i * 9.0 + uSpin * uT * (15.0 - 6.0 * h), rise = smoothstep(0.0, 0.5, uT);
      float far = (0.5 + h * h * 2.4) * (0.35 + 0.65 * rise) * (1.0 + smoothstep(0.7, 1.0, uT) * 0.6);
      p = vec3(cos(b) * far, 0.12 + h * 3.0 * rise, sin(b) * far * 0.9);
      flat1 = 1.0; side = 0.05 + 0.05 * h;
      vF = sin(3.14159 * u) * (1.0 - smoothstep(0.62, 1.0, uT)); vG = s.z;`,
    paint: `float cell = floor(vU * 26.0 + vG * 9.0), h1 = fract(sin(cell * 12.9 + vG * 78.0) * 43758.5);
      c = h1 > 0.8 ? vec3(0.2, 0.95, 1.0) : h1 > 0.6 ? vec3(1.0, 0.25, 0.75) : uA;
      a = vF * step(0.36, h1) * step(abs(fract(vU * 26.0 + vG * 9.0) - 0.5), 0.42) * 0.8;`,
  },
};

type Recipe = Omit<Burst, 'at' | 'count' | 'colors'>;

/**
 * The classic answers with soft sparks alone: the wave that repaints the table is its picture. They rise from the ring
 * around the piles and fly outwards, so nothing ever covers the card that was just played.
 */
const CLASSIC: Record<Moment, readonly Recipe[]> = {
  play: [{ sprite: 'dot', speed: 2.4, up: 0.8, gravity: 2.4, size: 0.13, life: 0.8, faint: 0.5, rim: true }],
  color: [{ sprite: 'streak', speed: 13, up: 0.12, gravity: 2, size: 0.26, life: 0.75, drag: 2.2, rim: true }, { sprite: 'dot', speed: 4.5, up: 0.9, gravity: 3, size: 0.17, life: 1.1, faint: 0.55, rim: true }],
  stack: [{ sprite: 'streak', speed: 7, up: 0.8, size: 0.2, life: 0.6, rim: true }],
  skip: [{ sprite: 'dot', speed: 3, up: 0.8, gravity: 2.4, size: 0.15, life: 0.8, faint: 0.6, radius: 0.6 }],
  reverse: [{ sprite: 'streak', speed: 3.5, up: 0.4, size: 0.2, life: 0.55, rim: true }],
  call: [{ sprite: 'star', speed: 8, up: 0.8, size: 0.2, life: 1, rim: true }],
};

/** Loose pieces of every other style: a main burst and what follows it. */
const PIECES: Record<Exclude<VfxId, 'shockwave'>, readonly [Recipe, Recipe]> = {
  spotlight: [{ sprite: 'dot', speed: 2.2, up: 0.9, gravity: -0.6, size: 0.2, life: 1.3, drag: 1.2, radius: 1.6 }, { sprite: 'star', speed: 3, up: 1.2, gravity: 1, size: 0.12, life: 1.1, radius: 0.8 }],
  fireworks: [{ sprite: 'streak', speed: 9, up: 0.9, gravity: 6.5, size: 0.24, life: 1, drag: 1.1 }, { sprite: 'dot', speed: 6, up: 1.5, gravity: 5, size: 0.13, life: 1.4, drag: 0.9 }],
  sparks: [{ sprite: 'star', speed: 2.6, up: 1, gravity: -1.6, size: 0.15, life: 1.4, drag: 1, radius: 1.9 }, { sprite: 'dot', speed: 1.6, up: 1.6, gravity: -2.2, size: 0.1, life: 1.6, drag: 0.8, radius: 1.4 }],
  ribbons: [{ sprite: 'paper', speed: 7, up: 1.2, gravity: 4.4, size: 0.15, life: 1.5, drag: 1.3, light: 0 }, { sprite: 'paper', speed: 4, up: 1.7, gravity: 3.6, size: 0.11, life: 1.7, drag: 1.2, light: 0 }],
  vortex: [{ sprite: 'shard', speed: 10, up: 0.25, gravity: 1, size: 0.16, life: 0.85, drag: 2.4 }, { sprite: 'ring', speed: 5, up: 0.8, gravity: 1.5, size: 0.2, life: 0.9, drag: 1.6 }],
};

/** The player's own special effects. Only the chosen style lives on the GPU. */
export class Vfx {
  private readonly group = new Group();
  private style: VfxId = 'shockwave';
  private detail = 2;
  private t = 9;
  private dur = 1;
  private power = 0;

  constructor(
    scene: Scene,
    private readonly particles: Particles,
  ) {
    this.group.visible = false;
    scene.add(this.group);
  }

  set(style: VfxId, detail: number): void {
    if (style === this.style && detail === this.detail) return;
    this.dispose();
    this.style = style;
    this.detail = detail;
    // Built now, so that its shaders are ready before the first card lands.
    if (style !== 'shockwave') this.build();
  }

  /** True when the coloured wave across the table is this style's own effect rather than an echo of another one. */
  get wave(): boolean {
    return this.style === 'shockwave';
  }

  play(moment: Moment, at: Vector3, colors: readonly string[], count: number, dir: 1 | -1, ring: number): void {
    const from = at.clone().setY(moment === 'call' ? 0.9 : 0.15);
    const small = moment === 'play' || moment === 'skip';
    if (this.style === 'shockwave') {
      CLASSIC[moment].forEach((b, i) => this.particles.emit({ at: from, count: i ? Math.round(count * 0.45) : count, colors, ...b, ...(b.rim && { at: new Vector3(0, from.y, 0), radius: ring }) }));
      return;
    }
    const [main, rest] = PIECES[this.style];
    this.particles.emit({ at: from, count, colors, ...main, speed: (main.speed ?? 4) * (small ? 0.5 : 1), size: (main.size ?? 0.12) * (small ? 0.75 : 1), radius: (main.radius ?? 0) * (small ? 0.35 : 1) });
    if (!small) this.particles.emit({ at: from, count: Math.round(count * 0.45), colors, ...rest });
    const span = SPAN[moment];
    if (!span) return;
    if (!this.group.children.length) this.build();
    const [quad, tall] = this.group.children as Mesh<PlaneGeometry, ShaderMaterial>[];
    const u = quad!.material.uniforms;
    this.t = 0;
    this.dur = span.dur;
    this.power = span.power;
    (u.uA!.value as Color).set(colors[0]!);
    (u.uB!.value as Color).set(colors[1] ?? colors[0]!);
    u.uSeed!.value = Math.random() * 50;
    u.uSpin!.value = dir;
    this.group.position.set(at.x, 0, at.z);
    const reach = span.reach * (this.detail ? 1 : 0.72);
    quad!.scale.set(reach, 1, reach);
    if (tall) {
      tall.scale.setScalar(reach / 5.6);
      tall.visible = !small;
    }
    this.group.visible = true;
  }

  private build(): void {
    const uniforms = { uA: { value: new Color() }, uB: { value: new Color() }, uT: { value: 0 }, uPower: { value: 0 }, uSeed: { value: 0 }, uSpin: { value: 1 }, ...light };
    const look = { uniforms, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
    const flat = new PlaneGeometry(2, 2);
    flat.rotateX(-Math.PI / 2);
    const quad = new Mesh(
      flat,
      new ShaderMaterial({
        ...look,
        defines: { SHELLS: this.detail ? 5 : 3 },
        vertexShader: 'varying vec2 q; void main(){ q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 q; uniform vec3 uA, uB; uniform float uT, uPower, uSeed, uSpin, uGlowK, uCalm, uHdr;
          float ring(float d, float at, float w) { return 1.0 - smoothstep(w, w * 2.2, abs(d - at)); }
          void main() {
            float r = length(q);
            if (r > 1.0) discard;
            float a = atan(q.y, q.x), t = uT;
            float ease = 1.0 - pow(1.0 - t, 3.0);
            float out1 = 1.0 - smoothstep(0.62, 1.0, t);
            vec3 c = vec3(0.0), p = vec3(0.0); float k = 0.0;
            ${PICTURES[this.style]}
            // Eye-Comfort: the picture fades in and out at a third of its strength.
            float show = uPower * mix(smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.8, 1.0, t)), 0.4 * sin(t * 3.14159), uCalm) * (1.0 - smoothstep(0.86, 1.0, r));
            float paint = clamp(k, 0.0, 1.0) * (1.0 - 0.72 * uGlowK) * 0.85;
            vec3 solid = p / max(k, 0.001);
            gl_FragColor = vec4((c * uGlowK * (1.0 + 0.1 * (uHdr - 1.0)) + solid * paint) * show, paint * show);
            #include <colorspace_fragment>
          }`,
      }),
    );
    quad.position.y = 0.012;
    quad.renderOrder = 3;
    this.group.add(quad);
    // Beams stand over the table only where there is power to spare for them.
    if (this.style === 'spotlight' && this.detail > 0) {
      const cone = new ConeGeometry(1.35, 7, 20, 1, true);
      cone.translate(0, 3.5, 0);
      const g = new InstancedBufferGeometry();
      g.index = cone.index;
      g.setAttribute('position', cone.getAttribute('position'));
      g.setAttribute('iTurn', new InstancedBufferAttribute(new Float32Array([0, 1, 2, 3]), 1));
      g.instanceCount = 4;
      const beams = new Mesh(
        g,
        new ShaderMaterial({
          ...look,
          side: DoubleSide,
          vertexShader: `attribute float iTurn; uniform float uT, uSpin; varying float vY; varying float vI;
            void main() {
              vY = position.y / 7.0; vI = iTurn;
              float ease = 1.0 - pow(1.0 - uT, 3.0);
              float w = iTurn * 1.5708 + 0.78 + (1.0 - ease) * 2.2 * uSpin;
              vec3 foot = vec3(cos(w), 0.0, sin(w)) * (1.0 - ease) * 3.9;
              vec3 top = vec3(cos(iTurn * 1.5708 + 0.78) * 5.0, 7.0, sin(iTurn * 1.5708 + 0.78) * 3.0 - 2.0);
              vec3 p = vec3(position.x, 0.0, position.z) + mix(foot, top, vY);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
            }`,
          fragmentShader: `varying float vY; varying float vI; uniform vec3 uA, uB; uniform float uT, uPower, uGlowK, uCalm;
            void main() {
              vec3 tone = mod(vI, 2.0) < 0.5 ? uA : uB;
              float show = smoothstep(0.0, 0.12, uT) * (1.0 - smoothstep(0.7, 1.0, uT)) * uPower;
              gl_FragColor = vec4(tone * (0.02 + 0.11 * vY * vY) * show * uGlowK * (1.0 - 0.6 * uCalm), 0.0);
              #include <colorspace_fragment>
            }`,
        }),
      );
      beams.renderOrder = 6;
      this.group.add(beams);
    }
    const body = BODIES[this.style];
    if (body && this.detail > 0) this.group.add(this.strips(body, uniforms));
    for (const m of this.group.children) {
      m.frustumCulled = false;
      m.layers.enable(MIRROR_LAYER);
    }
    // A picture on the table must not be mirrored in the table.
    quad.layers.disable(MIRROR_LAYER);
  }

  private strips(body: Body, uniforms: Record<string, { value: unknown }>): Mesh {
    const long = 22;
    const n = this.detail > 1 ? body.many : Math.ceil(body.many / 2);
    const strip = new PlaneGeometry(1, 2, long, 1);
    const g = new InstancedBufferGeometry();
    g.index = strip.index;
    g.setAttribute('position', strip.getAttribute('position'));
    g.setAttribute('iSeed', new InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, (_, k) => (k % 4 === 3 ? Math.floor(k / 4) / n : Math.random())), 4));
    g.instanceCount = n;
    const mesh = new Mesh(
      g,
      new ShaderMaterial({
        ...beam,
        uniforms,
        vertexShader: `attribute vec4 iSeed; uniform float uT, uSeed, uSpin; varying float vF, vG, v, vU, vW;
          void place(float u, out vec3 p, out float side, out float turn, out float flat1) {
            vec4 s = iSeed; float i = iSeed.w; turn = 0.0; flat1 = 0.0;
            ${body.path}
          }
          void main() {
            float u = position.x + 0.5, side, turn, flat1, e; vec3 p, next;
            place(u + 0.02, next, e, e, e);
            place(u, p, side, turn, flat1);
            v = position.y; vU = u; vW = turn;
            vec4 mv = modelViewMatrix * vec4(p, 1.0), on = modelViewMatrix * vec4(next, 1.0);
            // Threads face the camera, silk turns around its own length, bands stand upright.
            vec3 along = normalize(on.xyz - mv.xyz + 0.00001), across = normalize(cross(along, normalize(mv.xyz)));
            across = turn != 0.0 ? across * cos(turn) + cross(along, across) * sin(turn) : across;
            across = mix(across, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), flat1);
            mv.xyz += across * side * position.y;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `varying float vF, vG, v, vU, vW; uniform vec3 uA, uB; uniform float uT, uPower, uGlowK, uCalm, uHdr, uFilm; ${LAMP} ${UNFILM}
          void main() {
            vec3 c = vec3(0.0); float a = 0.0, k = 0.0;
            ${body.paint}
            float soft = uPower * (1.0 - 0.6 * uCalm);
            k *= soft;
            if (uFilm > 0.5 && k > 0.0) c = unfilm(clamp(c, 0.0, 1.0));
            gl_FragColor = lamp(c, a * soft) * (1.0 - k) + vec4(c * k, k);
            if (gl_FragColor.a + dot(gl_FragColor.rgb, vec3(1.0)) < 0.004) discard;
            #include <colorspace_fragment>
          }`,
      }),
    );
    mesh.renderOrder = 17;
    return mesh;
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.t += dt * (1 - 0.3 * light.uCalm.value);
    const u = (this.group.children[0] as Mesh<PlaneGeometry, ShaderMaterial>).material.uniforms;
    u.uT!.value = Math.min(1, this.t / this.dur);
    u.uPower!.value = this.power;
    if (this.t >= this.dur) this.group.visible = false;
  }

  dispose(): void {
    for (const m of [...this.group.children] as Mesh[]) {
      this.group.remove(m);
      m.geometry.dispose();
      (m.material as ShaderMaterial).dispose();
    }
    this.group.visible = false;
  }
}
