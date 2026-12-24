import { CustomBlending, Group, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial } from 'three';
import { cardUniforms } from './cardMesh';
import type { TableLayout } from './layout';

/** How far the light reaches past the cards, in card widths, and the outline of a card without its round corners. */
const REACH = 0.42;
const [HALF_W, HALF_H, ROUND] = [0.405, 0.655, 0.095];
/** Seconds it takes to come or go, and the length of one breath. */
const EASE = 0.28;
const BREATH = 2.1;

/**
 * "Take a card": light that wells up from under the deck. It has the shape of the cards themselves and lies where they lie, so
 * it follows the deck to every place the player may put it. One sheet on the cloth and a faint one right under the top card.
 */
export class DeckGlow {
  readonly group = new Group();
  /** Somebody has nothing to play and should take a card. */
  want = false;
  /** How strong it is right now, 0..1. */
  power = 0;
  private on = 0;
  private t = 0;
  private readonly under: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly lip: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor() {
    const g = new PlaneGeometry((HALF_W + ROUND + REACH) * 2, (HALF_H + ROUND + REACH) * 2);
    this.under = new Mesh(g, sheet(5.5, 1));
    this.lip = new Mesh(g, sheet(16, 0.55));
    for (const m of [this.under, this.lip]) {
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 1;
      this.group.add(m);
    }
    this.group.visible = false;
  }

  /** `high` is how high the deck stands. Zero: there is none. */
  update(dt: number, l: Pick<TableLayout, 'drawPos' | 'drawTwist'>, high: number, calm: number): void {
    const to = this.want && high > 0 ? 1 : 0;
    this.on += Math.sign(to - this.on) * Math.min(Math.abs(to - this.on), dt / EASE);
    this.group.visible = this.on > 0 && high > 0;
    if (!this.group.visible) {
      // The next time it starts with breathing in.
      this.t = this.power = 0;
      if (high <= 0) this.on = 0;
      return;
    }
    this.t += dt;
    const breath = 0.7 - 0.3 * Math.cos((this.t / BREATH) * Math.PI * 2) * (1 - calm);
    this.power = this.on * this.on * (3 - 2 * this.on) * breath;
    this.group.position.set(l.drawPos.x, 0, l.drawPos.z);
    this.group.rotation.y = l.drawTwist;
    this.under.position.y = 0.014;
    this.lip.position.y = Math.max(0.016, high - 0.012);
    for (const m of [this.under, this.lip]) m.material.uniforms.uPower!.value = this.power;
  }
}

/** `soft`: how fast it fades outwards. Light and a little paint, so that it shows on dark felt as well as on a white cloth. */
const sheet = (fall: number, share: number): ShaderMaterial =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: { uPower: { value: 0 }, uGlow: cardUniforms.uGlow },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uPower; uniform vec3 uGlow;
      void main(){
        vec2 d = abs(vP) - vec2(${HALF_W}, ${HALF_H});
        float s = max(length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - ${ROUND}, 0.0);
        float g = exp(-s * ${fall.toFixed(1)}) * (1.0 - smoothstep(${(REACH * 0.55).toFixed(3)}, ${REACH}, s)) * uPower * ${share.toFixed(2)};
        gl_FragColor = vec4(uGlow * g, g * 0.62);
        #include <colorspace_fragment>
      }`,
  });
