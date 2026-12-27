/** Once the game is open: the way through the television comes first. */
const QUIET = 1500;

/** On a paid or slow connection only what is really used gets stored. */
function cheap(): boolean {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; type?: string } };
  return !connection || (!connection.saveData && connection.type !== 'cellular' && (connection.effectiveType ?? '4g') === '4g');
}

/** Keeps the game in the browser, so that the next visit hardly waits for the network. */
export async function keepGame(open: Promise<unknown>): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
    const { active } = await navigator.serviceWorker.ready;
    await open;
    setTimeout(() => cheap() && active?.postMessage('fill'), QUIET);
  } catch {
    // Without it everything works as it always did.
  }
}
