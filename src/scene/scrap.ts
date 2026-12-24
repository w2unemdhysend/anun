/**
 * What has been replaced, until its successor is ready. three.js throws a shader away together with the last material that
 * uses it, so whatever is dropped too early has to be compiled again a moment later, and the picture stands still for that.
 */
const heap: (() => void)[] = [];

/** `drop` gives something back to the graphics card, at the next sweep. */
export const scrap = (drop: () => void): void => void heap.push(drop);

/** To be called once everything new has its shaders. */
export function sweep(): void {
  for (const drop of heap.splice(0)) drop();
}
