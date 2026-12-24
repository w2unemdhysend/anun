import { BackSide, Color, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, SphereGeometry, type DataTexture, type Texture, type WebGLRenderer } from 'three';
import type { Board, Panel } from './boards';

/** The rooms that metal, glass and lacquer reflect: a small panorama with lamps of the table's own hung into it. */

const skies = new Map<string, Promise<DataTexture | null>>();
const here = new Map<string, DataTexture | null>();
/** The panorama if it has arrived, null if it never will, undefined while nobody knows. */
export const skyNow = (name: Board['room']['sky']): DataTexture | null | undefined => here.get(name);

/** A panorama once it has arrived; null when it did not, and the lamps have to do. */
export function skyOf(name: Board['room']['sky']): Promise<DataTexture | null> {
  let ready = skies.get(name);
  if (!ready) {
    ready = import('three/examples/jsm/loaders/HDRLoader.js').then(({ HDRLoader }) => new HDRLoader().loadAsync(`${import.meta.env.BASE_URL}textures/env/${name}.hdr`)).catch(() => null);
    void ready.then((t) => here.set(name, t));
    skies.set(name, ready);
  }
  return ready;
}

/** The machine that blurs a room for every roughness, and the last room it was given: with them the shaders stay, too. */
interface Darkroom {
  gen: PMREMGenerator;
  last: Scene | null;
}
const darkrooms = new WeakMap<WebGLRenderer, Darkroom>();
/** The graphics card has forgotten everything, the machine included. */
export const leaveDarkroom = (renderer: WebGLRenderer): void => void darkrooms.delete(renderer);

function empty(room: Scene): void {
  room.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    (o.material as MeshBasicMaterial).dispose();
  });
}

/** Whoever drops the texture drops the target it was drawn into. */
export function buildRoom(renderer: WebGLRenderer, walls: { color: string; power: number; sky: Texture | null }, panels: readonly Panel[]): Texture {
  const room = new Scene();
  const dome = new Mesh(new SphereGeometry(50, 32, 16), new MeshBasicMaterial({ side: BackSide, map: walls.sky, color: new Color(walls.color).multiplyScalar(walls.power) }));
  room.add(dome);
  for (const [color, power, w, h, at] of panels) {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: 2 }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    room.add(m);
  }
  const dark = darkrooms.get(renderer) ?? { gen: new PMREMGenerator(renderer), last: null };
  darkrooms.set(renderer, dark);
  const target = dark.gen.fromScene(room, 0.02);
  // Only the blurred copy is needed from here on.
  walls.sky?.dispose();
  if (dark.last) empty(dark.last);
  dark.last = room;
  target.texture.addEventListener('dispose', () => target.dispose());
  return target.texture;
}

/** The neutral studio cards are printed for. It is the same at every table, so a red card is the same red everywhere. */
export const cardRoom = (renderer: WebGLRenderer): Texture =>
  buildRoom(renderer, { color: '#5a4038', power: 1, sky: null }, [
    ['#fff4e0', 9, 7, 3, [-5, 8, 3]],
    ['#ffd9b0', 5, 3, 8, [9, 4, 1]],
    ['#bcd4ff', 3, 9, 2, [0, 5, -9]],
    ['#ffffff', 5, 6, 1.4, [2, 6, 9]],
  ]);
