/**
 * What stands on the page before the game itself has arrived: a console that takes in its cartridge. How deep the cartridge
 * sits is how much is here. vite.config.ts writes this file into index.html, so it can be seen at once; that is why it must
 * not import anything, and why it may only use what every browser that can run the game has.
 */

export interface First {
  /** So much is here for sure. Until the next word the cartridge creeps on, but never past `limit`. */
  to(share: number, limit: number): void;
  say(text: string): void;
  /** A way in for somebody who would rather not wait for the rest. */
  offer(label: string, hint: string, press: () => void): void;
  /** The cartridge clicks into place. */
  seat(calm: boolean): Promise<void>;
  gone(): void;
}

/** The part of the way that the code of the game takes up. The game counts on from here. */
export const CODE = 0.4;

/** Which of the seven strokes a digit is made of: top, two upper ones, middle, two lower ones, bottom. */
export const STROKES = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'] as const;
export const strokesOf = (percent: number): string[] =>
  String(percent)
    .padStart(3, ' ')
    .split('')
    .map((c) => STROKES[c === ' ' ? -1 : Number(c)] ?? '0000000');

/** Where the cartridge stands, in hundredths of its own height: first above the slot with its contacts in the air, at last half in. */
const [OUT, IN] = [-19, 48];
export const placeOf = (share: number): number => OUT + (IN - OUT) * share;
export const shareOf = (place: number): number => (place - OUT) / (IN - OUT);

/** The language from the saved settings. The same rule as in src/app/settings.ts. */
export function tongue(saved: string | null): 'uk' | 'en' {
  try {
    return JSON.parse(saved ?? '{}').lang === 'uk' ? 'uk' : 'en';
  } catch {
    return 'en';
  }
}

/** `files` are the scripts and styles the page asks for, with their weight; `words` what to say when they do not come. */
export function firstPicture(files: Record<string, number>, words: Record<'uk' | 'en', { failed: string; again: string }>): First {
  const el = document.getElementById('load')!;
  const find = <E extends Element = HTMLElement>(cls: string): E => el.querySelector<E>(`.ld-${cls}`)!;
  const [set, cart, word, enter] = [find('set'), find('cart'), find('word'), find('enter')];
  const digits = [...find('digits').children];
  const lamps = [...find('lamps').children];
  const at = (share: number): string => `translateY(${placeOf(share)}%)`;

  // The slot is seen at an angle. What of the cartridge is below its nearer edges is inside and cannot be seen.
  const well = find('well');
  const whole = well.getBoundingClientRect();
  const [left, near, right] = [...el.querySelectorAll('.ld-lip')].map((lip) => {
    const { x, y } = lip.getBoundingClientRect();
    return [((x - whole.x) / whole.width) * 100, ((y - whole.y) / whole.height) * 100] as const;
  }) as [readonly [number, number], readonly [number, number], readonly [number, number]];
  if (whole.width) well.style.clipPath = `polygon(-20% -20%, 120% -20%, 120% ${right[1]}%, ${[right, near, left].map(([x, y]) => `${x}% ${y}%`).join(', ')}, -20% ${left[1]}%)`;

  let moving: Animation | null = null;
  let seated = false;
  /** The picture itself is asked where it is, so the counter can never say anything else. */
  const now = (): number => {
    const { transform } = getComputedStyle(cart);
    return transform === 'none' ? 0 : shareOf((new DOMMatrixReadOnly(transform).f / cart.offsetHeight) * 100);
  };
  const count = (): void => {
    const share = seated ? 1 : Math.min(0.99, Math.max(0, now()));
    const percent = Math.floor(share * 100);
    strokesOf(percent).forEach((strokes, i) => [...digits[i]!.children].forEach((s, k) => s.classList.toggle('on', strokes[k] === '1')));
    lamps.forEach((lamp, i) => {
      lamp.classList.toggle('on', percent >= (i + 1) * 25);
      lamp.classList.toggle('next', percent < (i + 1) * 25 && percent >= i * 25);
    });
    set.setAttribute('aria-valuenow', String(percent));
  };
  const beat = setInterval(count, 100);

  /** While the page was busy the cartridge went on without it. Where it is now can only be told in a new frame, if there is one. */
  const frame = (): Promise<unknown> => Promise.race([new Promise((done) => requestAnimationFrame(done)), new Promise((done) => setTimeout(done, 80))]);
  let order = 0;
  const to = async (share: number, limit: number, ms: number): Promise<void> => {
    const mine = ++order;
    await frame();
    // Somebody has given a newer order, or the cartridge is on its last way.
    if (mine !== order) return;
    const from = now();
    const sure = Math.max(from, share);
    // One order for the whole way: it goes on smoothly even while the page is busy with the game.
    const next = cart.animate(
      [
        { transform: at(from), easing: 'cubic-bezier(.3,0,.3,1)' },
        { transform: at(sure), offset: 400 / ms, easing: 'cubic-bezier(.1,.55,.35,1)' },
        { transform: at(Math.max(sure, limit)) },
      ],
      { duration: ms, fill: 'forwards' },
    );
    moving?.cancel();
    moving = next;
  };

  const all = Object.values(files).reduce((a, b) => a + b, 0);
  let here = 0;
  const bring = (): void => {
    const share = all ? here / all : 0;
    // Scripts are read before anybody hears that they have come, so this way is a short one.
    void to(CODE * share, CODE * (share + (1 - share) * 0.85), 6000);
  };
  const watch = new PerformanceObserver((list) => {
    for (const { name } of list.getEntries()) {
      const file = Object.keys(files).find((f) => name.endsWith(f));
      if (!file) continue;
      here += files[file]!;
      delete files[file];
      bring();
    }
  });
  watch.observe({ type: 'resource', buffered: true });

  const failed = (e: Event): void => {
    if (!(e.target instanceof HTMLScriptElement)) return;
    const say = words[tongue(localStorage.getItem('adun.settings'))];
    const fail = find('fail');
    fail.firstElementChild!.textContent = say.failed;
    const again = fail.lastElementChild as HTMLButtonElement;
    again.textContent = say.again;
    again.onclick = () => location.reload();
    fail.hidden = false;
    moving?.pause();
  };
  addEventListener('error', failed, true);

  bring();
  count();
  const stop = (): void => {
    watch.disconnect();
    removeEventListener('error', failed, true);
  };
  return {
    to(share, limit) {
      // From here on the game itself knows best.
      stop();
      void to(share, limit, 12_000);
    },
    say(text) {
      word.textContent = text;
      word.classList.add('on');
      set.setAttribute('aria-label', text);
    },
    offer(label, hint, press) {
      if (!enter.hidden) return;
      enter.firstElementChild!.textContent = label;
      enter.lastElementChild!.textContent = hint;
      enter.onclick = press;
      enter.hidden = false;
    },
    async seat(calm) {
      stop();
      order++;
      await frame();
      const from = now();
      const last = cart.animate(
        calm
          ? [{ transform: at(from) }, { transform: at(1) }]
          : [
              { transform: at(from), easing: 'cubic-bezier(.55,0,.9,.6)' },
              { transform: at(1.05), offset: 0.72, easing: 'ease-out' },
              { transform: at(0.985), offset: 0.87, easing: 'ease-in-out' },
              { transform: at(1) },
            ],
        { duration: 260 + 340 * Math.max(0, 1 - from), fill: 'forwards' },
      );
      moving?.cancel();
      moving = last;
      await last.finished.catch(() => undefined);
      seated = true;
      count();
      enter.hidden = true;
      if (!calm) find('unit').animate([{ transform: 'none' }, { transform: 'translateY(3px)', offset: 0.3 }, { transform: 'none' }], 150);
    },
    gone() {
      stop();
      clearInterval(beat);
      el.remove();
    },
  };
}
