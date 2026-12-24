import { BufferGeometry, Color, CustomBlending, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, ShaderMaterial, Vector3, type Object3D, type Texture, type Vector2, type WebGLRenderer } from 'three';
import type { Plan } from '../perf/tiers';
import type { Lamp } from './diorama';
import type { Oval } from './furniture';
import { light } from './light';
import { scrap } from './scrap';
import { MIRROR_LAYER } from './surface';
import { Water } from './water';
import { dropsOf, weather, type Weather } from './weather';
import { FALL, LAMPS, ROD, wet } from './wet';

/** Where it rains: around which table, on what ground, by which lamps. */
export interface Yard {
  oval: Oval;
  drop: number;
  rail: { wide: number; high: number };
  lamps: readonly Lamp[];
  /** Where the player's eye rests. */
  eye: Vector3;
  /** Picture of one ring, for presets that do not compute waves. */
  ring: Texture | null;
}

/** Windows and street lamps across the yard. Only their reflections are ever seen: place in the picture, colour, power. */
const FAR: readonly (readonly [x: number, z: number, color: string, power: number])[] = [
  [-0.42, -1.62, '#ffb066', 1],
  [0.3, -1.78, '#ffcf96', 0.9],
  [1.32, -0.9, '#6fb4ff', 0.8],
];

const V = new Vector3();

/** One quad per piece: x across, y along, z tells the pieces of one drop apart. */
function pieces(n: number): BufferGeometry {
  const [pos, idx]: number[][] = [[], []];
  for (let i = 0; i < n; i++) {
    pos!.push(-0.5, 0, i, 0.5, 0, i, 0.5, 1, i, -0.5, 1, i);
    idx!.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos!, 3));
  g.setIndex(idx!);
  return g;
}

/**
 * Rain around a table under an awning. Falling drops, the crowns they throw up and the rings they leave are three instanced
 * draw calls over one list of random numbers, and all their motion lives in the vertex shader.
 */
export class Rain {
  private readonly group = new Group();
  private water: Water | null = null;
  private drops: BufferGeometry | null = null;
  private key = '';
  private yard: Yard | null = null;
  private spent = 0;
  now: Weather = weather(0);

  constructor(
    scene: Object3D,
    private readonly extent: { value: unknown },
    private readonly res: { value: Vector2 },
    private readonly tint: { value: Color },
  ) {
    scene.add(this.group);
  }

  /** Makes it rain around this table, or stops it. */
  set(yard: Yard | null, plan: Plan): void {
    const n = yard ? dropsOf(plan.shards) : 0;
    this.yard = yard;
    if (yard) this.place(yard);
    const key = yard ? [n, plan.detail, plan.waves, yard.ring?.uuid].join() : '';
    if (key === this.key) return void this.water?.fit();
    this.dispose();
    this.key = key;
    if (!n) return;
    const seeds = Float32Array.from({ length: n * 4 }, () => Math.random());
    this.drops = new BufferGeometry();
    this.drops.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 3), 3));
    this.drops.setAttribute('iSeed', new Float32BufferAttribute(seeds, 4));
    if (plan.waves) this.water = new Water(plan.waves, this.drops, this.extent);
    this.group.add(this.threads(seeds));
    if (plan.detail > 0) this.group.add(this.crowns(seeds, plan.detail > 1 ? 7 : 4));
    if (yard!.ring && !plan.waves) this.group.add(this.rings(seeds, yard!.ring));
  }

  /** The ground and its lamps are known by one name everywhere: whoever comes on stage says where they are here. */
  enter(): void {
    if (this.yard) this.place(this.yard);
  }

  /** Orders the shaders of the water, which is worked out in a room of its own. */
  async warm(renderer: WebGLRenderer): Promise<void> {
    await this.water?.warm(renderer);
  }

  /** Puts the ground, the lamps and what they are mirrored in where this table needs them. */
  private place({ oval, drop, rail, lamps, eye }: Yard): void {
    wet.uDeck.value.set(-drop, rail.wide, rail.high);
    const [back, front] = [-oval.z * 1.15 - 7.5, oval.z * 1.3];
    wet.uPool.value.set(0, (back + front) / 2, oval.x * 1.25 + 6.5, (front - back) / 2);
    const { uLampAt, uLampHue } = wet;
    const near = LAMPS - FAR.length;
    for (let i = 0; i < near; i++) {
      const lamp = lamps[i];
      uLampAt.value[i]!.copy(lamp?.at ?? V.set(i === 1 ? oval.x : -oval.x, 0.4, -oval.z * (1.1 + 0.2 * i)));
      uLampHue.value[i]!.set(lamp?.color ?? '#ffb873').multiplyScalar(i ? 1.5 : 1.1);
    }
    FAR.forEach(([x, z, color, power], i) => {
      // From the eye to the spot on the ground, and from there up into the dark: that is where the lamp has to hang.
      const at = V.set(x * oval.x, -drop, z * oval.z);
      const way = at.clone().sub(eye).normalize();
      way.y *= -1;
      uLampAt.value[near + i]!.copy(at).addScaledVector(way, 22);
      uLampHue.value[near + i]!.set(color).multiplyScalar(power * 60);
    });
  }

  private mesh(shape: BufferGeometry, seeds: Float32Array, vertexShader: string, fragmentShader: string, own: Record<string, { value: unknown }> = {}): Mesh {
    const g = new InstancedBufferGeometry();
    g.index = shape.index;
    g.setAttribute('position', shape.getAttribute('position'));
    g.setAttribute('iSeed', new InstancedBufferAttribute(seeds, 4));
    g.instanceCount = seeds.length / 4;
    const m = new Mesh(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        // Light only: nothing behind it is covered.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        uniforms: { ...wet, ...light, uExtent: this.extent, uRes: this.res, uTint: this.tint, ...own },
        vertexShader,
        fragmentShader,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 4;
    return m;
  }

  private threads(seeds: Float32Array): Mesh {
    const m = this.mesh(
      pieces(1),
      seeds,
      `${FALL} ${ROD} uniform vec3 uTint; varying vec2 q; varying vec3 vC;
      void main() {
        const float SHUT = 0.024;
        q = vec2(position.x * 2.0, position.y);
        float g = gap(), b = beat(), n = floor(b), gone = (b - n) * g, left = g - gone;
        // For a moment after the landing the tail is still in the air.
        bool late = gone < SHUT; if (late) left = -gone; else n += 1.0;
        vec4 d = landing(n);
        float fall = mix(mix(36.0, 54.0, min(d.w, 1.0)), 21.0, drip());
        vec3 v = vec3(uWind.x * mix(1.0, 0.25, drip()), -fall, uWind.y);
        vec3 head = d.xyz - v * max(left, 0.0), tail = d.xyz - v * (left + SHUT);
        float a = d.w > 0.0 && left < 0.24 ? 1.0 : 0.0;
        // Seen from below, in the mirror of the table, only what is above the table counts.
        if (cameraPosition.y < 0.0 && head.y < 0.0) a = 0.0;
        a *= rod(head, tail, 0.012 + 0.02 * d.w) * (0.3 + 0.7 * min(d.w, 1.0));
        if (a <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vC = (shine(mix(head, tail, 0.5)) + uTint * 0.05) * a;
      }`,
      `varying vec2 q; varying vec3 vC; uniform float uGlowK, uCalm;
      void main() {
        // Brightest at the lower end, where the drop is now.
        float a = (1.0 - q.x * q.x) * smoothstep(1.0, 0.25, q.y) * smoothstep(0.0, 0.06, q.y);
        gl_FragColor = vec4(vC * a * 0.95 * (0.4 + 0.6 * uGlowK) * (1.0 - 0.4 * uCalm), 0.0);
        #include <colorspace_fragment>
      }`,
    );
    m.layers.enable(MIRROR_LAYER);
    return m;
  }

  private crowns(seeds: Float32Array, n: number): Mesh {
    return this.mesh(
      pieces(n),
      seeds,
      `${FALL} ${ROD} varying vec2 q; varying vec3 vC;
      void main() {
        const float G = 74.0;
        q = vec2(position.x * 2.0, position.y * 2.0 - 1.0);
        float g = gap(), b = beat(), k = floor(b), t = (b - k) * g; vec4 d = landing(k);
        float a = (position.z + roll(k, 11.0 + position.z)) * ${((Math.PI * 2) / n).toFixed(4)}, r = roll(k, 23.0 + position.z);
        vec3 v = vec3(cos(a), 0.0, sin(a)) * (1.2 + 2.2 * r) * d.w; v.y = (3.4 + 4.4 * roll(k, 37.0 + position.z)) * (0.5 + 0.6 * d.w);
        vec3 p = d.xyz + v * t; p.y -= 0.5 * G * t * t; v.y -= G * t;
        float s = d.w > 0.44 && p.y > d.y - 0.01 ? 1.0 : 0.0;
        s *= rod(p, p - v * 0.007, 0.016 + 0.024 * d.w * (1.0 - r * 0.6));
        if (s <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vC = shine(p) * s;
      }`,
      `varying vec2 q; varying vec3 vC; uniform float uGlowK, uCalm;
      void main() {
        float a = pow(max(1.0 - dot(q, q), 0.0), 1.4);
        gl_FragColor = vec4(vC * a * 1.5 * (0.4 + 0.6 * uGlowK) * (1.0 - 0.45 * uCalm), 0.0);
        #include <colorspace_fragment>
      }`,
    );
  }

  private rings(seeds: Float32Array, map: Texture): Mesh {
    const m = this.mesh(
      pieces(1),
      seeds,
      `${FALL} ${ROD} varying vec2 q; varying vec3 vC;
      void main() {
        float b = beat(), k = floor(b), t = (b - k) * gap() / 0.34; vec4 d = landing(k);
        q = vec2(position.x + 0.5, position.y);
        float r = 0.1 + (0.35 + 0.5 * d.w) * t;
        bool on = d.w > 0.0 && t < 1.0 && d.y < -0.5;
        gl_Position = on ? projectionMatrix * viewMatrix * vec4(d.x + (q.x - 0.5) * 2.0 * r, d.y + 0.01, d.z + (q.y - 0.5) * 2.0 * r, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        // On bare stone a ring hardly shows.
        vC = shine(d.xyz) * (1.0 - t) * (1.0 - t) * (0.12 + 0.88 * smoothstep(0.5, 0.57, hollow(d.xz)));
      }`,
      `varying vec2 q; varying vec3 vC; uniform sampler2D uMap; uniform float uGlowK, uCalm;
      void main() { gl_FragColor = vec4(vC * texture2D(uMap, q).r * 0.5 * (0.4 + 0.6 * uGlowK) * (1.0 - 0.4 * uCalm), 0.0);
        #include <colorspace_fragment>
      }`,
      { uMap: { value: map } },
    );
    m.renderOrder = 3;
    return m;
  }

  /** Eye-Comfort gets less rain and dimmer rain, never slower rain: slow drops look like threads. */
  update(dt: number, calm: number): void {
    if (!this.key) return;
    // The clock starts over before the numbers get too large to tell two frames apart.
    wet.uT.value = (wet.uT.value + dt) % 4096;
    this.spent += dt;
    this.now = weather(wet.uT.value);
    wet.uRain.value = this.now.rain * (1 - 0.5 * calm);
    wet.uWind.value.set(...this.now.wind).multiplyScalar(1 - 0.5 * calm);
  }

  /** Moves the water in the puddles. Only for pictures that are really drawn. */
  flow(renderer: WebGLRenderer): void {
    this.water?.run(renderer, this.spent);
    this.spent = 0;
  }

  /** Something hit the table, 0..1. */
  thump(power: number): void {
    this.water?.thump(power);
  }

  dispose(): void {
    for (const m of [...this.group.children] as Mesh[]) {
      this.group.remove(m);
      scrap(() => {
        m.geometry.dispose();
        (m.material as ShaderMaterial).dispose();
      });
    }
    this.water?.dispose();
    this.water = null;
    const { drops } = this;
    if (drops) scrap(() => drops.dispose());
    this.drops = null;
    this.key = '';
  }
}
