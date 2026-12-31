import { BoxGeometry, CanvasTexture, DoubleSide, LinearFilter, Object3D, OneFactor, type BufferGeometry, type ShaderMaterial, type Texture } from 'three';
import { AIR } from '../stage/bends';
import { DIGITS, type Fx, type Rgb } from '../stage/fx';
import { beams, CHIPS, FROST, sprites } from '../stage/glsl-fx';
import { cuts, marks } from '../stage/glsl-marks';
import type { Maps } from '../stage/pictures';
import { NOISE, OVER, TONE, type Code, type Materials } from './pbrMaterials';
import { plain, type Uniforms } from './shared';
import { BASE, type Store } from './store';

/** Everything that is light, sign or smoke: the batches of stage/fx.ts and what they are painted with. */
export class Shining {
  readonly root = new Object3D();
  private readonly pictures: Uniforms;
  private readonly frost: ShaderMaterial;
  private readonly digits: Texture;

  constructor(
    private readonly fx: Fx,
    paint: Materials,
    private readonly store: Store,
  ) {
    const over = { ...OVER, side: DoubleSide } as const;
    this.digits = digitSheet();
    this.pictures = { uBlaze: { value: null }, uLick: { value: null }, uDigits: { value: this.digits } };
    const put = (geometry: BufferGeometry, code: Code, order: number, more: Partial<ShaderMaterial> = {}, uniforms: Uniforms = {}) => void this.root.add(plain(geometry, paint.bare(code, uniforms, { ...over, ...more }), order));
    // With a last pass the signs look for the ground themselves, stone by stone.
    const { post, lamps } = paint.grade;
    const signs = paint.bare(marks(NOISE, TONE), {}, { ...over, depthTest: !post });
    for (const b of [fx.marks, fx.wide]) this.root.add(plain(b.geometry, signs, 4));
    put(fx.slashes.geometry, cuts(NOISE, TONE), 7);
    put(fx.beams.geometry, beams(NOISE, TONE), 6);
    // Numbers do not care for lamps, but so they share the shader of everything else that flies about.
    for (const [b, order, depthTest] of [[fx.sprites, 5, true], [fx.numbers, 9, false]] as const) this.root.add(plain(b.geometry, paint.bare(sprites(NOISE, TONE), this.pictures, { ...over, depthTest }, { LAMPS: lamps }), order));
    // Splinters: one small box for all of them.
    const box = new BoxGeometry(1, 1, 1);
    for (const name of ['position', 'normal']) fx.chips.geometry.setAttribute(name, box.getAttribute(name));
    fx.chips.geometry.setIndex(box.getIndex());
    this.root.add(plain(fx.chips.geometry, paint.lit(CHIPS), 2));
    this.frost = paint.lit(FROST, { uC: { value: null }, uN: { value: null } }, [], { ...over });
    this.root.add(plain(fx.frost.geometry, this.frost, 3));
    if (post) fx.bends.add(plain(fx.air.batch.geometry, paint.bare(AIR, {}, { ...over, blendDst: OneFactor, blendSrcAlpha: null, blendDstAlpha: null, depthTest: false }), 0));
    for (const l of fx.layers) l.lit ? this.root.add(plain(l.batch.geometry, paint.lit(l.code, l.uniforms, [], { ...over, depthTest: !post || !l.lies }), l.order)) : put(l.batch.geometry, l.code, l.order, {}, l.uniforms);
  }

  /** The pictures of flames. */
  async load(small: boolean): Promise<void> {
    const { store } = this;
    const [blaze, lick] = await store.once('fire', async () => {
      const s = small ? '-s' : '';
      const both = await Promise.all([store.picture(`${BASE}vatra/blaze${s}.webp`, false), store.picture(`${BASE}vatra/lick${s}.webp`, false)]);
      for (const m of both) m.minFilter = LinearFilter;
      return both;
    });
    this.pictures.uBlaze!.value = blaze;
    this.pictures.uLick!.value = lick;
  }
  /** Another place: its ice, its soot, and nothing of the last one is in the air. */
  enter(ice: Maps | null, stain: Texture | null, hue: Rgb): void {
    const { frost } = this;
    frost.uniforms.uC!.value = ice?.uC ?? null;
    frost.uniforms.uN!.value = ice?.uN ?? ice?.uC ?? null;
    if (ice) frost.defines.MAPS = 1;
    this.fx.ground(stain, hue);
  }
  dispose(): void {
    this.digits.dispose();
    this.fx.dispose();
  }
}

/** Red is the digit, green the dark edge around it. */
function digitSheet(): CanvasTexture {
  const [w, h] = [64, 96];
  const canvas = document.createElement('canvas');
  canvas.width = w * DIGITS.length;
  canvas.height = h;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, canvas.width, h);
  g.font = `700 78px Georgia, 'Times New Roman', serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 11;
  g.strokeStyle = '#0f0';
  [...DIGITS].forEach((d, i) => g.strokeText(d, w * (i + 0.5), h * 0.53, w * 0.8));
  g.fillStyle = '#f00';
  [...DIGITS].forEach((d, i) => g.fillText(d, w * (i + 0.5), h * 0.53, w * 0.8));
  const map = new CanvasTexture(canvas);
  map.flipY = false;
  map.generateMipmaps = false;
  map.minFilter = map.magFilter = LinearFilter;
  return map;
}
