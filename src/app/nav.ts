import { calm } from './settings';
import { behind, Navigator, type Screen } from './route';
import { askPack, bench, firstTab, modal, screen, showcase, studio, trial, workshop } from './state';

/** The old television between the hub and a game. src/ui/tube.ts and src/ui/journey.ts plug themselves in here. */
export const tube = {
  /** The picture goes out, `swap` changes the screen in the dark, and the new picture comes up. */
  play: (swap: () => void, _calm: boolean, _to?: Screen): void => swap(),
  /** Only the second half, for someone who came straight from an invite link. */
  on: (_calm: boolean): void => {},
};

/** MyDesign was asked for on the shelf of cartridges, where there is no table to show it on. */
let wanted = false;

const nav = new Navigator(
  {
    get: () => screen.peek(),
    set: (s) => {
      closeStudio();
      workshop.value = null;
      // Nor does an open panel stay in the way when the match begins.
      modal.value = null;
      screen.value = s;
      if (wanted) studio.value = firstTab.peek();
      wanted = false;
    },
  },
  (swap, to) => tube.play(swap, calm.peek(), to),
);

export const go = (to: Screen): void => nav.go(to);

export function openStudio(): void {
  modal.value = null;
  if (screen.peek() !== 'hub') return void (studio.value = firstTab.peek());
  wanted = true;
  go('menu');
}

export function closeStudio(): void {
  askPack.value = null;
  studio.value = null;
  showcase.value = false;
  trial.value = null;
}

/** One step back, the same for Esc and every back button. Returns false when there is nowhere to go. */
export function back(leave: () => void): boolean {
  if (modal.peek()) modal.value = null;
  else if (askPack.peek()) askPack.value = trial.value = null;
  else if (showcase.peek()) showcase.value = false;
  else if (studio.peek()) closeStudio();
  else if (workshop.peek()) {
    if (!bench.back()) workshop.value = null;
  }
  else if (screen.peek() === 'lobby') leave();
  else {
    const to = behind[screen.peek()];
    if (!to) return false;
    go(to);
  }
  return true;
}
