/** Seconds one arena takes to dissolve into the next. */
const FADE = 0.45;
/** The last picture moves for half a second and fades: more pixels than this would not be seen. */
const WIDEST = 1920;

/**
 * Hangs the last picture of the old arena over the first ones of the new and lets it dissolve. It must be called right after
 * the stage has been drawn: a moment later the browser has wiped the canvas.
 */
export function dissolve(stage: HTMLCanvasElement): void {
  const sheet = document.createElement('canvas');
  const k = Math.min(1, WIDEST / stage.width);
  [sheet.width, sheet.height] = [Math.round(stage.width * k), Math.round(stage.height * k)];
  const g = sheet.getContext('2d', { alpha: false });
  if (!g || !sheet.animate) return;
  g.drawImage(stage, 0, 0, sheet.width, sheet.height);
  sheet.className = 'afterimage';
  sheet.setAttribute('aria-hidden', 'true');
  stage.after(sheet);
  const fade = sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE * 1000, easing: 'ease-in-out', fill: 'forwards' });
  fade.onfinish = fade.oncancel = () => {
    sheet.remove();
    sheet.width = sheet.height = 0;
  };
}
