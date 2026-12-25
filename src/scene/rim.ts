import { BufferAttribute, BufferGeometry, Color, CustomBlending, DynamicDrawUsage, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import { light } from './light';

/** The lane of the spark lies just outside the turn ring, where the cards of others never stand in front of it. */
const LANE = 0.2;
/** It leaves and arrives a little in front of the hands, and never leaves the cloth: the rail would cut it in two. */
export const BEFORE = 0.86;
const SHY = 0.55;
const TURN = Math.PI * 2;

/**
 * The way a turn takes over the cloth, `u` from 0 to 1: out of one hand, along the ring, into the next. `dir` is the
 * direction of play: 1 is clockwise as the viewer sees the table. `cloth` is half the size of the table inside its rail.
 */
export function rimPath(from: Vector3, to: Vector3, dir: 1 | -1, ring: number, u: number, out: Vector3, cloth?: { x: number; z: number }): Vector3 {
  const lane = ring + LANE;
  const start = Math.atan2(from.z, from.x);
  const way = ((((Math.atan2(to.z, to.x) - start) * dir) % TURN) + TURN) % TURN;
  const a = start + way * dir * u;
  const hand = u < 0.5 ? from : to;
  const near = Math.abs(2 * u - 1) ** 2.5;
  let far = Math.hypot(hand.x, hand.z) * BEFORE;
  if (cloth) {
    const at = Math.atan2(hand.z, hand.x);
    for (const b of [at, a]) far = Math.min(far, 1 / Math.hypot(Math.cos(b) / (cloth.x - SHY), Math.sin(b) / (cloth.z - SHY)));
  }
  const r = lane + Math.max(0, far - lane) * near;
  return out.set(Math.cos(a) * r, 0.03, Math.sin(a) * r);
}

const STEPS = 96;
/** Half the width of its light, and how far its tail reaches back, in card widths. */
const HALF = 0.46;
const TAIL = 4.2;
/** The strip goes on this far beyond both ends of the way: there the light around the spark fades out by itself. */
export const CAP = 0.7;

/** The spark itself: one strip along the whole way, on which a light runs with its tail behind it. */
export class Comet {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly pos = new BufferAttribute(new Float32Array((STEPS + 1) * 6), 3).setUsage(DynamicDrawUsage);
  /** How far along the way, in card widths, and which side of it. */
  private readonly uv = new BufferAttribute(new Float32Array((STEPS + 1) * 4), 2).setUsage(DynamicDrawUsage);

  constructor() {
    const g = new BufferGeometry();
    const index: number[] = [];
    for (let i = 0; i < STEPS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', this.uv);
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
        uniforms: { uHead: { value: 0 }, uTail: { value: 1 }, uLife: { value: 1 }, uColor: { value: new Color() }, uPale: { value: 0 }, ...light },
        // It is a light in the air: the deck beside its way does not cut a piece out of it. So it stays where it is seen,
        // but counts as this much nearer to the eye.
        vertexShader: `varying vec2 vUv;
          void main(){
            vUv = uv;
            vec4 at = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * at;
            vec4 up = projectionMatrix * vec4(at.xyz * (1.0 - 1.7 / length(at.xyz)), 1.0);
            gl_Position.z = up.z / up.w * gl_Position.w;
          }`,
        fragmentShader: `
          varying vec2 vUv; uniform float uHead, uTail, uLife, uPale, uGlowK, uHdr; uniform vec3 uColor;
          void main() {
            // How far behind the head, in card widths. The tail is born where the way begins, and softly.
            float back = uHead - vUv.x;
            float side = vUv.y * ${HALF};
            float tail = clamp(1.0 - max(back, 0.0) / (${TAIL} * uTail), 0.0, 1.0) * smoothstep(-0.12, 0.1, back) * smoothstep(-0.3, 0.6, vUv.x);
            // It comes to a point behind and is rounded in front.
            float wide = 0.035 + 0.13 * tail;
            float core = tail * tail * exp(-side * side / (wide * wide * 0.3)) * 1.5;
            float halo = tail * exp(-side * side / (wide * wide * 1.6)) * 0.62;
            float r = length(vec2(back, side));
            float head = exp(-r * r / 0.006) * 2.6 + exp(-r * r / 0.034) * 0.75;
            // Nothing is left at any side of the strip.
            float edge = (1.0 - smoothstep(0.72, 1.0, abs(vUv.y))) * uLife;
            vec3 white = vec3(1.0, 0.97, 0.88);
            float hdr = 1.0 + 0.6 * (uHdr - 1.0) * uGlowK;
            vec3 c = (mix(uColor, white, tail * tail * 0.8) * core + uColor * halo + mix(uColor, white, 0.75) * head) * edge * hdr;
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
  start(from: Vector3, to: Vector3, dir: 1 | -1, ring: number, cloth: { x: number; z: number }, color: string): void {
    const n = STEPS - 8;
    const p = Array.from({ length: n + 1 }, (_, i) => rimPath(from, to, dir, ring, i / n, new Vector3(), cloth));
    const far = [0];
    for (let i = 1; i <= n; i++) far.push(far[i - 1]! + p[i]!.distanceTo(p[i - 1]!));
    const way = far[n]!;
    // Straight on beyond both ends.
    for (let k = 1; k <= 4; k++) {
      const by = (CAP * k) / 4;
      const first = p[0]!;
      p.unshift(first.clone().addScaledVector(first.clone().sub(p[1]!).normalize(), CAP / 4));
      far.unshift(-by);
      const last = p[p.length - 1]!;
      p.push(last.clone().addScaledVector(last.clone().sub(p[p.length - 2]!).normalize(), CAP / 4));
      far.push(way + by);
    }
    p.forEach((at, i) => {
      const [a, b] = [p[Math.max(0, i - 1)]!, p[Math.min(STEPS, i + 1)]!];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const [x, z] = [(-(b.z - a.z) / len) * HALF, ((b.x - a.x) / len) * HALF];
      this.pos.setXYZ(i * 2, at.x - x, at.y, at.z - z);
      this.pos.setXYZ(i * 2 + 1, at.x + x, at.y, at.z + z);
      this.uv.setXY(i * 2, far[i]!, -1);
      this.uv.setXY(i * 2 + 1, far[i]!, 1);
    });
    this.pos.needsUpdate = this.uv.needsUpdate = true;
    this.mesh.userData.way = way;
    (this.mesh.material.uniforms.uColor!.value as Color).set(color);
    this.at(0);
  }

  /** `u` runs from 0 to 1. The head arrives at `HEAD`, after that the tail runs into it. */
  at(u: number): void {
    const { uHead, uTail, uLife } = this.mesh.material.uniforms;
    // Slow out of one hand, fast along the rim.
    const run = Math.min(1, u / HEAD);
    const rest = Math.max(0, u - HEAD) / (1 - HEAD);
    uHead!.value = run * run * (3 - 2 * run) * (this.mesh.userData.way as number);
    uTail!.value = Math.max(0.02, (1 - rest) ** 1.6);
    uLife!.value = Math.min(1, u / 0.1) * (1 - rest * rest);
    this.mesh.visible = u < 1;
  }
}
export const HEAD = 0.7;
