import { AmbientLight, Color, DirectionalLight, HemisphereLight, PointLight, Vector3, type Scene } from 'three';
import type { Board } from './boards';
import type { Lamp } from './diorama';
import type { Show } from './show';
import { MIRROR_LAYER, WINGS } from './surface';

/** Brightness of the light over the pile at rest. */
const PILE = 4.2;
/** A light nobody needs is switched off, not removed: the shaders are written for a fixed number of them. */
const NOWHERE = new Vector3(0, -50, 0);

/**
 * All real light at the table: a key light with shadows, a fill, a front light, the sky of the board, and lamps. The first
 * lamp hangs over the pile. It takes the colour in play, leans towards whoever is on turn and jumps when a card lands.
 */
export class Rig {
  readonly key = new DirectionalLight(0xffffff, 1.35);
  private readonly fill = new AmbientLight(0xffffff, 0.5);
  private readonly front = new DirectionalLight(0xffffff, 0.6);
  private readonly sky = new HemisphereLight(0xffffff, 0x000000, 0.5);
  private readonly lamps: PointLight[] = [];
  private plan: readonly Lamp[] = [];
  private pulse = 0;
  private readonly tone = new Color('#ffffff');

  constructor(private readonly scene: Scene) {
    this.key.position.set(-4.5, 11, 3.5);
    this.key.shadow.radius = 3;
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.012;
    this.front.position.set(1.5, 5, 9);
    for (const l of [this.key, this.fill, this.front, this.sky]) for (const layer of [MIRROR_LAYER, WINGS]) l.layers.enable(layer);
    scene.add(this.key, this.key.target, this.fill, this.front, this.sky);
  }

  /** Without a caster the shaders are rebuilt with no shadow code in them. */
  setShadow(size: number): void {
    const { shadow } = this.key;
    this.key.castShadow = size > 0;
    shadow.map?.depthTexture?.dispose();
    shadow.map?.dispose();
    shadow.map = null;
    if (size) shadow.mapSize.set(size, size);
  }

  /** The field the shadows have to cover. */
  setReach(x: number, z: number): void {
    const cam = this.key.shadow.camera;
    cam.left = -x - 1.5;
    cam.right = x + 1.5;
    cam.top = z + 3;
    cam.bottom = -z - 2;
    cam.near = 1;
    cam.far = 30;
    cam.updateProjectionMatrix();
  }

  setLamps(n: number): void {
    while (this.lamps.length > n) {
      const l = this.lamps.pop()!;
      l.removeFromParent();
      l.dispose();
    }
    while (this.lamps.length < n) {
      const l = new PointLight(0xffffff, 0, 16, 2);
      for (const layer of [MIRROR_LAYER, WINGS]) l.layers.enable(layer);
      this.lamps.push(l);
      this.scene.add(l);
    }
    this.place();
  }

  setBoard(board: Board, key: string, lamps: readonly Lamp[]): void {
    const [above, below, power] = board.sky;
    this.key.color.set(key);
    this.sky.color.set(above);
    this.sky.groundColor.set(below);
    this.sky.intensity = power;
    this.plan = lamps;
    this.place();
  }

  private place(): void {
    this.lamps.slice(1).forEach((l, i) => {
      const lamp = this.plan[i];
      l.position.copy(lamp?.at ?? NOWHERE);
      if (lamp?.color) l.color.set(lamp.color);
    });
  }

  /** Something hit the table: the lamp over it jumps, 0..1. */
  strike(power: number): void {
    this.pulse = Math.max(this.pulse, power);
  }

  /** `line` is the colour in play, `spot` where the attention is and how much of it. */
  update(dt: number, time: number, show: Show, calm: number, line: Color, spot: { x: number; y: number; w: number }): void {
    this.key.intensity = 1.35 - 0.27 * calm;
    this.pulse *= Math.exp(-dt * 5.5);
    this.tone.lerp(line, 1 - Math.exp(-dt * 4));
    const pile = this.lamps[0];
    if (pile) {
      const lean = Math.min(1, spot.w * 1.4);
      pile.position.set(spot.x * 0.72 * lean, 1.7 + 0.5 * this.pulse, spot.y * 0.72 * lean);
      pile.color.copy(this.tone);
      pile.intensity = PILE * show.lamps * (1 + 2.6 * this.pulse * show.flash);
    }
    for (let i = 1; i < this.lamps.length; i++) {
      const lamp = this.plan[i - 1];
      const l = this.lamps[i]!;
      if (!lamp) {
        l.intensity = 0;
        continue;
      }
      // A lamp without a colour of its own shines in the colour in play.
      if (!lamp.color) l.color.copy(this.tone);
      const t = time * show.drift;
      const draught = Math.sin(t * 9.1 + i * 2.3) * 0.5 + Math.sin(t * 14.7 + i * 5.1) * 0.3 + Math.sin(t * 3.7 + i) * 0.4;
      l.intensity = lamp.power * show.lamps * (1 - lamp.flicker * 0.16 * (1 + draught));
    }
  }
}
