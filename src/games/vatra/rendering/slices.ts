/** Long work in short pieces: it may stop at every `yield`, and nobody notices when it goes on in the next frame. */
export type Slices<T = void> = Generator<void, T>;

/** All of it at once. */
export function drain<T>(work: Slices<T>): T {
  for (;;) {
    const s = work.next();
    if (s.done) return s.value;
  }
}

/** A few milliseconds at a time. `rest` waits for the next moment in which there is time. */
export async function sliced<T>(work: Slices<T>, rest: () => Promise<unknown>, most = 4): Promise<T> {
  for (let from = performance.now(); ; ) {
    const s = work.next();
    if (s.done) return s.value;
    if (performance.now() - from < most) continue;
    await rest();
    from = performance.now();
  }
}
