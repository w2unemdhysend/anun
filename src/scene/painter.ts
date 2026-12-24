import type { ThemeId } from './palette';
import { paintPlace } from './place';

/** Paints in its own thread: a place takes up to half a second, and nobody should wait for it at the table. */
const here = globalThis as unknown as { onmessage: (e: MessageEvent<ThemeId>) => void; postMessage(data: unknown, pass: Transferable[]): void };
here.onmessage = ({ data }) => {
  const place = paintPlace(data);
  const maps = [place.folk.px, place.folk.body, ...place.walls.flatMap((w) => (w ? [w.px, w.body, w.lives] : []))];
  here.postMessage(place, maps.map((m) => m.buffer));
};
