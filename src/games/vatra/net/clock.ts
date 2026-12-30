/** Calls `beat` every `ms`, in a hidden tab as well. Returns the way to stop it. */
export function clock(ms: number, beat: () => void): () => void {
  let timer: ReturnType<typeof setInterval> | undefined;
  let worker: Worker | null = null;
  // Good enough for a page that can be seen.
  const byHand = (): void => {
    worker?.terminate();
    worker = null;
    timer ??= setInterval(beat, ms);
  };
  try {
    worker = new Worker(new URL('./ticker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = beat;
    worker.onerror = byHand;
    worker.postMessage(ms);
  } catch {
    byHand();
  }
  return () => {
    worker?.terminate();
    clearInterval(timer);
  };
}
