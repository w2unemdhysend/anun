import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh, PlaneGeometry, ShaderMaterial, TorusGeometry, Vector3, type Camera, type Scene, type Texture } from 'three';
import { beam, LAMP, light } from './light';
import { scrap } from './scrap';
import { MIRROR_LAYER } from './surface';

/**
 * The shapes special cards leave in the air, the same with every effect style: a shockwave and a pillar of light for a new
 * colour, two ribbons that turn against each other for a reversal, a barrier over whoever is skipped, and a ring that
 * charges while a penalty grows. Every shape is built once and used again.
 */
type Shape = 'wave' | 'wall' | 'pillar' | 'arcs' | 'barrier';
const SPAN: Record<Shape, number> = { wave: 0.95, wall: 0.7, pillar: 0.75, arcs: 1.15, barrier: 1.25 };

const PLACE = 'uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);';
const HEAD = `uniform vec3 uTone; uniform float uT, uPower, uGlowK, uHdr, uCalm; ${LAMP}`;
const END = '\n#include <colorspace_fragment>\n}';

const PAINT: Record<Shape | 'charge', { vert: string; frag: string }> = {
  wave: {
    vert: `varying vec2 v; void main() { v = ${PLACE} }`,
    frag: `varying vec2 v; uniform sampler2D uMap; void main() {
      float r = length(v - 0.5) * 2.0;
      #ifdef MAP
      float a = texture2D(uMap, v).r;
      #else
      float a = exp(-abs(r - 0.78) * 22.0);
      #endif
      gl_FragColor = lamp(mix(uTone, vec3(1.0), a * a * 0.35), a * pow(1.0 - uT, 1.4) * uPower * (1.0 - smoothstep(0.94, 1.0, r)));`,
  },
  wall: {
    vert: `varying vec2 v; void main() { v = ${PLACE} }`,
    frag: `varying vec2 v; void main() {
      float streak = 0.55 + 0.45 * sin(v.x * 190.0 + sin(v.x * 70.0) * 3.0);
      gl_FragColor = lamp(uTone, pow(max(1.0 - v.y, 0.0), 2.6) * streak * pow(1.0 - uT, 1.6) * 0.7 * uPower);`,
  },
  pillar: {
    vert: `varying vec2 v; varying float f; void main() { vec3 n = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); f = abs(dot(n, normalize(mv.xyz))); v = ${PLACE} }`,
    frag: `varying vec2 v; varying float f; void main() {
      float rise = 1.0 - smoothstep(uT * 3.2 - 0.5, uT * 3.2, v.y);
      float ray = 0.7 + 0.3 * sin(v.x * 75.4 + uT * 5.0) * sin(v.x * 31.4 - uT * 3.0);
      // The card it stands on has to stay readable, so the light starts above it.
      float a = pow(max(f, 0.0), 1.5) * rise * ray * smoothstep(0.0, 0.2, v.y) * pow(max(1.0 - v.y, 0.0), 1.3) * pow(1.0 - uT, 1.2);
      gl_FragColor = lamp(mix(uTone, vec3(1.0), 0.25 * f), a * 0.55 * uPower);`,
  },
  arcs: {
    // x: along the ribbon, y: across it, z: which of the two.
    vert: `varying vec2 v; varying float w; uniform float uT, uRing, uDir; void main() {
      float s = position.z > 0.5 ? 1.0 : -1.0, go = 1.0 - pow(1.0 - uT, 2.4);
      float a = position.z * 3.14159 + s * uDir * (go * 7.5 - position.x * 2.3);
      float r = uRing + 0.35 + s * 0.22 + 0.35 * go, tilt = position.x * 3.0 + go * 6.0;
      vec3 p = vec3(cos(a) * r, 0.42 + s * 0.2 + sin(a * 2.0) * 0.14, sin(a) * r);
      p += (vec3(0.0, 1.0, 0.0) * cos(tilt * 0.35) + vec3(cos(a), 0.0, sin(a)) * sin(tilt * 0.35)) * position.y * 0.24 * (1.0 - position.x * 0.75);
      w = position.z; v = vec2(position.x, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    frag: `varying vec2 v; varying float w; void main() {
      // One ribbon in the colour of the card, the other in the blue of cold steel, so that two directions can be told apart.
      vec3 tone = mix(uTone, vec3(0.16, 0.5, 1.0), step(0.5, w));
      float tail = pow(max(1.0 - v.x, 0.0), 1.6), tip = 1.0 - smoothstep(0.0, 0.09, v.x - 0.09 + abs(v.y) * 0.09);
      float hem = smoothstep(0.55, 0.9, abs(v.y)) * (1.0 - smoothstep(0.94, 1.0, abs(v.y)));
      float a = (tail * (0.4 + 0.6 * hem) + tip * 0.6) * smoothstep(0.0, 0.08, uT) * (1.0 - smoothstep(0.6, 1.0, uT));
      gl_FragColor = lamp(mix(tone, vec3(1.0), 0.5 * tip), a * 1.35 * uPower);`,
  },
  barrier: {
    vert: `varying vec2 v; varying float f; void main() { f = max(normalize(normalMatrix * normal).z, 0.0); v = ${PLACE} }`,
    frag: `varying vec2 v; varying float f; void main() {
      float show = smoothstep(0.0, 0.06, uT) * (1.0 - smoothstep(0.78, 1.0, uT));
      // A tube of light: white-hot where it faces the player, deep colour along its edges.
      vec3 c = mix(uTone * uTone * 0.8, mix(uTone, vec3(1.0, 0.93, 0.86), 0.72), smoothstep(0.35, 0.98, f));
      gl_FragColor = vec4(c * (0.7 + uGlowK * (0.45 + 0.42 * (uHdr - 1.0)) * (0.75 + 0.25 * sin(uT * 25.0) * (1.0 - uCalm))) * (1.0 - 0.25 * uCalm) * show, show);`,
  },
  charge: {
    vert: `varying vec2 v; void main() { v = ${PLACE} }`,
    frag: `varying vec2 v; void main() {
      float lick = 0.6 + 0.4 * sin(v.x * 62.8 + uT * 2.0) * sin(v.x * 25.1 - uT * 3.1);
      vec3 c = mix(uTone, vec3(1.0, 0.62, 0.2), pow(max(1.0 - v.y, 0.0), 3.0) * 0.7);
      gl_FragColor = lamp(c, pow(max(1.0 - v.y, 0.0), 2.2) * mix(lick, 0.7, uCalm) * uPower);`,
  },
};

/** Two ribbons in one mesh: along, across, which one. */
function pair(): BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const long = 40;
  for (const which of [0, 1]) {
    const from = pos.length / 3;
    for (let i = 0; i <= long; i++) pos.push(i / long, -1, which, i / long, 1, which);
    for (let i = 0; i < long; i++) index.push(from + i * 2, from + i * 2 + 1, from + i * 2 + 3, from + i * 2, from + i * 2 + 3, from + i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

const pop = (u: number): number => 1 + 3.2 * (Math.min(1, u) - 1) ** 3 + 2.2 * (Math.min(1, u) - 1) ** 2;

interface Sign {
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  t: number;
  reach: number;
}

export class Signature {
  private readonly group = new Group();
  private signs: Partial<Record<Shape, Sign>> = {};
  private charge: Mesh<BufferGeometry, ShaderMaterial> | null = null;
  private power = 0;
  private kick = 0;
  private map: Texture | null = null;
  private on = false;

  constructor(scene: Scene) {
    scene.add(this.group);
  }

  /** `map` is the picture of the shockwave; without one it is drawn. The cheapest preset does without all of this. */
  set(on: boolean, map: Texture | null): void {
    if (on === this.on && map === this.map) return;
    this.dispose();
    this.on = on;
    this.map = map;
    if (!on) return;
    const flat = new PlaneGeometry(2, 2);
    flat.rotateX(-Math.PI / 2);
    const tube = (h: number, top = 1): BufferGeometry => new CylinderGeometry(top, 1, h, 72, 1, true).translate(0, h / 2, 0);
    this.signs = { wave: this.sign('wave', flat), wall: this.sign('wall', tube(1, 1.06)), pillar: this.sign('pillar', tube(1)), arcs: this.sign('arcs', pair()), barrier: this.sign('barrier', new TorusGeometry(0.62, 0.1, 14, 48)) };
    // The bar across the ring is part of the same sign.
    const { mesh } = this.signs.barrier!;
    const bar = new Mesh(new BoxGeometry(1.14, 0.17, 0.15, 1, 1, 1), mesh.material);
    bar.rotation.z = -Math.PI / 4;
    bar.renderOrder = mesh.renderOrder;
    mesh.add(bar);
    this.charge = this.sign('charge', tube(1)).mesh;
  }

  private sign(id: Shape | 'charge', g: BufferGeometry): Sign {
    const mesh = new Mesh(
      g,
      new ShaderMaterial({
        ...beam,
        defines: id === 'wave' && this.map ? { MAP: '' } : {},
        uniforms: { uTone: { value: new Color() }, uT: { value: 0 }, uPower: { value: 1 }, uRing: { value: 2 }, uDir: { value: 1 }, uMap: { value: this.map }, ...light },
        vertexShader: PAINT[id].vert,
        fragmentShader: HEAD + PAINT[id].frag + END,
      }),
    );
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = id === 'wave' ? 2 : 18;
    // Flat on the table there is nothing to mirror.
    if (id !== 'wave') mesh.layers.enable(MIRROR_LAYER);
    this.group.add(mesh);
    return { mesh, t: 9, reach: 1 };
  }

  private start(id: Shape, at: Vector3, tone: string, power: number, reach: number): Mesh<BufferGeometry, ShaderMaterial> | null {
    const s = this.signs[id];
    if (!s) return null;
    s.t = 0;
    s.reach = reach;
    s.mesh.position.copy(at);
    s.mesh.visible = true;
    s.mesh.material.uniforms.uTone!.value.set(tone);
    s.mesh.material.uniforms.uPower!.value = power;
    return s.mesh;
  }

  /** `power` below 1 leaves the stage to an effect style of the player's own. */
  recolour(at: Vector3, tone: string, power: number): void {
    this.start('wave', at, tone, power, 5.4)?.position.setY(0.016);
    this.start('wall', at, tone, power, 5)?.position.setY(0.01);
    this.start('pillar', at, tone, power, 1)?.position.setY(0.02);
  }

  /** A smaller ring for anything that lands hard. */
  thud(at: Vector3, tone: string, power: number): void {
    if ((this.signs.wave?.t ?? 9) < 0.5) return;
    this.start('wave', at, tone, power, 1.2 + 1.6 * power)?.position.setY(0.016);
  }

  reverse(at: Vector3, tone: string, dir: 1 | -1, ring: number, power: number): void {
    const u = this.start('arcs', at, tone, power, 1)?.material.uniforms;
    if (!u) return;
    u.uRing!.value = ring;
    u.uDir!.value = dir;
  }

  skip(at: Vector3, tone: string, size: number): void {
    this.start('barrier', at, tone, 1, size);
  }

  /** The penalty grew. */
  stack(): void {
    this.kick = 1;
  }

  /** `danger` is how large the penalty is, 0..1. */
  update(dt: number, cam: Camera, danger: number, ring: number, calm: number): void {
    if (!this.on) return;
    const slow = 1 - 0.3 * calm;
    for (const id of Object.keys(SPAN) as Shape[]) {
      const s = this.signs[id];
      if (!s?.mesh.visible) continue;
      s.t += dt * slow;
      const t = Math.min(1, s.t / SPAN[id]);
      s.mesh.material.uniforms.uT!.value = t;
      if (t >= 1) {
        s.mesh.visible = false;
        continue;
      }
      const out = 1 - (1 - t) ** 3;
      if (id === 'wave') s.mesh.scale.setScalar(Math.max(0.01, (s.reach * out) / 0.78));
      else if (id === 'wall') s.mesh.scale.set(s.reach * out + 0.01, 0.1 + 1.1 * (1 - t), s.reach * out + 0.01);
      else if (id === 'pillar') s.mesh.scale.set(0.62 + 0.5 * out, 7, 0.62 + 0.5 * out);
      else if (id === 'barrier') {
        s.mesh.quaternion.copy(cam.quaternion);
        s.mesh.scale.setScalar(Math.max(0.01, s.reach * pop(s.t / 0.3) * (1 + 0.035 * Math.sin(s.t * 16) * (1 - calm))));
      }
    }
    const c = this.charge!;
    this.power += (danger - this.power) * (1 - Math.exp(-dt * 5));
    this.kick *= Math.exp(-dt * 4);
    c.visible = this.power > 0.02;
    if (!c.visible) return;
    const kick = this.kick * (1 - calm);
    const u = c.material.uniforms;
    u.uTone!.value.set('#ff2a1a');
    u.uT!.value += dt * (1 - 0.8 * calm);
    u.uPower!.value = Math.min(1.8, this.power * 1.4 + kick * 0.6);
    c.position.y = 0.01;
    c.scale.set(ring + kick * 0.12, 0.16 + this.power * 0.5 + kick * 0.4, ring + kick * 0.12);
  }

  dispose(): void {
    this.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      scrap(() => {
        o.geometry.dispose();
        (o.material as ShaderMaterial).dispose();
      });
    });
    this.group.clear();
    this.signs = {};
    this.charge = null;
    this.power = this.kick = 0;
  }
}
