import { BufferAttribute, BufferGeometry, Color, CustomBlending, DynamicDrawUsage, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import { light } from './light';

/** The lane of the spark lies just outside the turn ring, where the cards of others never stand in front of it. */
const LANE = 0.2;
/** It leaves and arrives a little in front of the hands. */
export const BEFORE = 0.86;
const TURN = Math.PI * 2;

/**
 * The way a turn takes over the cloth, `u` from 0 to 1: out of one hand, along the ring, into the next. `dir` is the
 * direction of play: 1 is clockwise as the viewer sees the table.
 */
export function rimPath(from: Vector3, to: Vector3, dir: 1 | -1, ring: number, u: number, out: Vector3): Vector3 {
  const lane = ring + LANE;
  const start = Math.atan2(from.z, from.x);
  const way = ((((Math.atan2(to.z, to.x) - start) * dir) % TURN) + TURN) % TURN;
  const a = start + way * dir * u;
  const hand = u < 0.5 ? from : to;
  const near = Math.abs(2 * u - 1) ** 2.5;
  const r = lane + Math.max(0, Math.hypot(hand.x, hand.z) * BEFORE - lane) * near;
  return out.set(Math.cos(a) * r, 0.03, Math.sin(a) * r);
}

const STEPS = 72;
/** Half the width of its light, and how far its tail reaches back, in card widths. */
const HALF = 0.42;
const TAIL = 4.2;

/** The spark itself: one strip along the whole way, on which a light runs with its tail behind it. */
export class Comet {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly pos = new BufferAttribute(new Float32Array((STEPS + 1) * 6), 3).setUsage(DynamicDrawUsage);

  constructor() {
    const g = new BufferGeometry();
    const uv = new Float32Array((STEPS + 1) * 4);
    const index: number[] = [];
    for (let i = 0; i <= STEPS; i++) {
      uv.set([i / STEPS, -1, i / STEPS, 1], i * 4);
      if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.setIndex(index);
    this.mesh = new Mesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: 2,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: { uHead: { value: 0 }, uWay: { value: 1 }, uColor: { value: new Color() }, uPale: { value: 0 }, ...light },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          varying vec2 vUv; uniform float uHead, uWay, uPale, uGlowK, uHdr; uniform vec3 uColor;
          void main() {
            // How far behind the head, in card widths.
            float back = (uHead - vUv.x) * uWay;
            float side = vUv.y * ${HALF};
            float tail = clamp(1.0 - back / ${TAIL}, 0.0, 1.0) * smoothstep(-0.02, 0.05, back);
            float wide = ${HALF} * (0.14 + 0.46 * tail);
            float core = tail * tail * exp(-side * side / (wide * wide * 0.14)) * 1.8;
            float halo = tail * exp(-side * side / (wide * wide)) * 0.9;
            float head = exp(-(back * back + side * side) / 0.03) * 2.4;
            // The strip ends in nothing on both sides.
            float edge = 1.0 - smoothstep(0.75, 1.0, abs(vUv.y));
            vec3 white = vec3(1.0, 0.97, 0.88);
            float hdr = 1.0 + 0.6 * (uHdr - 1.0) * uGlowK;
            vec3 c = (mix(uColor, white, tail * tail) * core + uColor * halo + white * head) * edge * hdr;
            float cover = clamp((core + halo + head) * edge, 0.0, 1.0);
            // Added light on a dark table, plain paint where the light is turned down, ink on a pale one.
            vec4 lit = vec4(c * (0.35 + 0.65 * uGlowK), cover * 0.7 * (1.0 - uGlowK));
            gl_FragColor = mix(lit, vec4(uColor * uColor * 0.2, 1.0) * cover, uPale);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -4;
    this.mesh.visible = false;
  }

  /** Tables too bright for light effects. */
  set pale(on: boolean) {
    this.mesh.material.uniforms.uPale!.value = on ? 1 : 0;
  }

  /** Lays the strip along the way of a turn. */
  start(from: Vector3, to: Vector3, dir: 1 | -1, ring: number, color: string): void {
    const p = Array.from({ length: STEPS + 1 }, (_, i) => rimPath(from, to, dir, ring, i / STEPS, new Vector3()));
    let way = 0;
    p.forEach((at, i) => {
      const [a, b] = [p[Math.max(0, i - 1)]!, p[Math.min(STEPS, i + 1)]!];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const [x, z] = [(-(b.z - a.z) / len) * HALF, ((b.x - a.x) / len) * HALF];
      this.pos.setXYZ(i * 2, at.x - x, at.y, at.z - z);
      this.pos.setXYZ(i * 2 + 1, at.x + x, at.y, at.z + z);
      if (i) way += at.distanceTo(p[i - 1]!);
    });
    this.pos.needsUpdate = true;
    const { uWay, uColor } = this.mesh.material.uniforms;
    uWay!.value = way;
    (uColor!.value as Color).set(color);
    this.at(0);
  }

  /** `u` runs from 0 to 1. The head arrives at `HEAD`, after that the tail runs in. */
  at(u: number): void {
    const { uHead, uWay } = this.mesh.material.uniforms;
    // Slow out of one hand, fast along the rim.
    const run = Math.min(1, u / HEAD);
    const rest = Math.max(0, u - HEAD) / (1 - HEAD);
    uHead!.value = run * run * (3 - 2 * run) + (rest * TAIL) / (uWay!.value as number);
    this.mesh.visible = u < 1;
  }
}
export const HEAD = 0.7;
