/** How the frames of a moving picture lie on one sheet, and which of them go there. */

export const columnsOf = (frames: number): number => Math.ceil(Math.sqrt(frames));

/** The longest loop a template may have. A longer film runs faster. */
const LONGEST = 12_000;

/**
 * Which pictures of a film go on the sheet. A template shows all of its frames for the same time, so a picture that stays
 * longer than the others is taken more than once.
 */
export function pickFrames(delays: readonly number[], most: number): { at: number[]; ms: number } {
  // What every browser does with a GIF that names no time.
  const real = delays.map((d) => (d >= 20 ? d : 100));
  const all = real.reduce((sum, d) => sum + d, 0);
  if (!all) return { at: [], ms: 0 };
  const n = Math.max(1, Math.min(most, Math.round(all / Math.min(...real))));
  const at: number[] = [];
  let [i, end] = [0, real[0]!];
  for (let k = 0; k < n; k++) {
    const moment = ((k + 0.5) * all) / n;
    while (end <= moment && i < real.length - 1) end += real[++i]!;
    at.push(i);
  }
  return { at, ms: Math.max(100, Math.min(LONGEST, Math.round(all))) };
}
