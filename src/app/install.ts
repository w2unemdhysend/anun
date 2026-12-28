import { signal } from '@preact/signals';

/** The game as an icon on the home screen. Most browsers offer that by an event of their own; an iPhone only from its menu. */

/** Fired where the page can be installed. Not in the standard library: iPhones and Firefox do not have it. */
interface Offer extends Event {
  prompt(): Promise<unknown>;
}

const offer = signal<Offer | null>(null);
const installed = signal(false);

/** How to get the icon from here: by a button, by steps to follow, or not at all. */
export const wayIn = (at: { installed: boolean; prompt: boolean; apple: boolean }): 'button' | 'steps' | null => (at.installed ? null : at.prompt ? 'button' : at.apple ? 'steps' : null);

/** iPads call themselves Macs, but no Mac has a touch screen. */
const isApple = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const way = (): ReturnType<typeof wayIn> => wayIn({ installed: installed.value, prompt: !!offer.value, apple: isApple() });

/** The browser asks for itself. Its offer can be used once. */
export function install(): void {
  const event = offer.peek();
  offer.value = null;
  void event?.prompt().catch(() => undefined);
}

export function watchInstall(): void {
  installed.value = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  window.addEventListener('beforeinstallprompt', (e) => {
    // Not in the middle of a match: the offer waits in Settings.
    e.preventDefault();
    offer.value = e as Offer;
  });
  window.addEventListener('appinstalled', () => (installed.value = true));
}
