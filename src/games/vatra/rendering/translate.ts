import type { Camera, Material, Mesh, Object3D, Scene, WebGLRenderer, WebGLRenderTarget } from 'three';
import type { Slices } from './slices';

/** So many milliseconds, and it was new for the card: nothing else should come in the same picture. */
const LONG = 6;

/** Everything that hangs under `root`, as it will be drawn: into which picture, from where, in which world. */
export interface Due {
  root: Object3D;
  into: WebGLRenderTarget | null;
  eye: Camera;
  scene: Scene;
}
/** Moments in which the browser may draw and hear what is typed. */
const breath = (): Promise<void> => new Promise((go) => setTimeout(go, 0));

/**
 * Has the card translate shaders before they are needed.
 *
 * Most browsers do that beside the page. Firefox, and whatever is built like it, cannot: whoever uses a shader first waits there until all that was asked for
 * so far is translated, and the whole browser waits as well. So there each is asked for by itself and waited for at once, and between two of them there is a picture.
 */
export class Translator {
  readonly beside: boolean;

  constructor(
    private readonly r: WebGLRenderer,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.beside = r.extensions.has('KHR_parallel_shader_compile');
  }

  /** What the shaders of whole scenes wait for. `told`: how much of it is done, only where one waits for each. `long`: this one has taken the time of a picture. */
  *all(what: readonly Due[], o: { gone(): boolean; long(ms: number): void; told?: ((share: number) => void) | undefined }): Slices<Promise<unknown>[]> {
    const { r } = this;
    const jobs: Promise<unknown>[] = [];
    const list = what.flatMap((d) => single(d.root).map((q) => ({ d, q })));
    for (const [n, { d, q }] of list.entries()) {
      if (o.gone()) return jobs;
      // Only this one, without what hangs on it.
      const { children } = q;
      q.children = [];
      r.setRenderTarget(d.into);
      jobs.push(r.compileAsync(q, d.eye, d.scene).catch(() => {}));
      r.setRenderTarget(null);
      q.children = children;
      if (!this.beside) {
        const ms = this.wait([(q as Mesh).material].flat());
        if (ms > LONG) o.long(ms);
        o.told?.((n + 1) / list.length);
      }
      yield;
    }
    return jobs;
  }
  /** The same for a few that belong to no scene. */
  async each(list: readonly { m: Material; ask(): Promise<unknown> }[]): Promise<void> {
    if (this.beside) return void (await Promise.all(list.map((q) => q.ask().catch(() => {}))));
    for (const { m, ask } of list) {
      void ask().catch(() => {});
      if (this.wait([m]) > LONG) await breath();
    }
  }
  /** Until they are translated. In milliseconds. */
  private wait(list: readonly Material[]): number {
    const from = this.now();
    const { properties } = this.r as unknown as { properties: { get(m: Material): { currentProgram?: { getUniforms(): unknown } } } };
    for (const m of list) properties.get(m).currentProgram?.getUniforms();
    return this.now() - from;
  }
}
/** One and the same material is another program when many of a thing are drawn at once, but else it is asked for once. */
function single(root: Object3D): Object3D[] {
  const list = new Map<string, Object3D>();
  root.traverse((q) => {
    const m = (q as Mesh).material as Material | undefined;
    const key = `${m?.uuid}${(q as { isInstancedMesh?: boolean }).isInstancedMesh ? '+' : ''}`;
    if (m && !list.has(key)) list.set(key, q);
  });
  return [...list.values()];
}
