import { effect, signal } from '@preact/signals';
import * as perf from '../../../app/perf';
import { picture } from '../../../app/profile';
import { here } from '../../../app/session';
import { calm, settings, t } from '../../../app/settings';
import { vatraCodeIn, vatraUrl, type NetworkAdapter } from '../../../net/adapter';
import { FrameGate } from '../../../perf/pace';
import { pixelRatio, type Tier } from '../../../perf/tiers';
import { nextFocus, type Dir } from '../../../ui/spatial';
import { Sound } from '../audio/sound';
import { Session, type Status } from '../net/session';
import { NIGHT, type ClassId, type FoeId, type GiftId, type Input, type Limits, type Offer, type Outcome, type Sight } from '../types';
import { words } from '../words/now';
import { Hud } from './hud';
import { Controls, isWalk, NONE, PadKeys, pluggedIn } from './input';
import { better, load, save, type Kept } from './keep';
import { makeView, type Picture } from './parts';
import { seatToken } from './seat';

export { words };

export type Page = 'menu' | 'heroes' | 'how' | 'settings' | 'friends' | 'room' | 'fight';
export interface Mate {
  id: number;
  cls: ClassId;
  name: string;
}
export type Taken = readonly (readonly [GiftId, number])[];
export interface Choosing {
  why: 'level' | 'brazier';
  level: number;
  offers: readonly Offer[];
  /** The one that has been taken already. */
  mine: number | null;
  /** Everybody else, and whether they have chosen. */
  others: readonly (Mate & { done: boolean })[];
  /** Whole seconds, null alone. */
  left: number | null;
}
export interface Ending extends Outcome {
  record: boolean;
  best: Outcome | null;
  heroes: readonly (Mate & { kills: number; dealt: number; gifts: Taken })[];
}

const LIMITS: Record<Tier, Limits> = {
  lite: { foes: 130, souls: 90 },
  low: { foes: 190, souls: 130 },
  balanced: { foes: 280, souls: 180 },
  high: { foes: 360, souls: 240 },
  ultra: { foes: 420, souls: 260 },
};
const IDLE: Status = { stage: 'idle', code: null, members: [], mine: '', host: false, paused: false, away: false, trouble: null };
/** The cards come up in the middle of a fight, and nobody should take one by a key that was meant for something else. */
const GUARD = 450;
/** Between the last blow and the page that sums it all up. */
const FALL = 1800;
const COPIED = 1800;
/** A page that slept does not come back with one long step. */
const LONGEST = 0.1;

async function adapter(): Promise<NetworkAdapter> {
  if (new URLSearchParams(location.search).get('net') === 'local') return (await import('../../../net/broadcast')).broadcastAdapter;
  const [{ peerJsAdapter }, { relayAdapter }, { withFallback }] = await Promise.all([import('../../../net/peerjs'), import('../../../net/relay'), import('../../../net/fallback')]);
  return withFallback(peerJsAdapter, relayAdapter);
}

const takenOf = (gifts: Partial<Record<GiftId, number>>): Taken => Object.entries(gifts) as [GiftId, number][];
const ARROWS: Partial<Record<string, Dir>> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

/** Holds VATRA together while it is on the screen: the pages, the room, the picture, the sound and the loop. */
export class Game {
  private kept: Kept = load();
  readonly page = signal<Page>('menu');
  /** 0 to 1 while pictures are on the way, null when everything is there. */
  readonly progress = signal<number | null>(0);
  readonly broken = signal(false);
  readonly status = signal<Status>(IDLE);
  readonly cls = signal<ClassId>(this.kept.cls);
  readonly shake = signal(this.kept.shake);
  /** The page of the pause is open. */
  readonly menu = signal(false);
  readonly copied = signal(false);
  /** What stands in the field for a code. */
  readonly code = signal('');

  readonly party = signal<readonly Mate[]>([]);
  readonly gifts = signal<Taken>([]);
  readonly choice = signal<Choosing | null>(null);
  readonly foe = signal<FoeId | null>(null);
  readonly dawn = signal(false);
  readonly fallen = signal('');
  readonly end = signal<Ending | null>(null);
  /** Somebody plays with fingers here. */
  readonly touch = signal(globalThis.matchMedia?.('(pointer: coarse)').matches ?? false);
  readonly stick = signal<{ x: number; y: number; dx: number; dy: number } | null>(null);

  readonly hud = new Hud();
  readonly sound = new Sound();
  readonly controls = new Controls((x, y) => this.view?.aim(x, y) ?? null);
  readonly session: Session;
  private readonly me = { token: seatToken(), name: '', avatar: 'p0' };
  private view: Picture | null = null;
  private readonly pads = new PadKeys();
  private readonly gate = new FrameGate();
  private readonly limits = LIMITS[perf.tier.peek()];
  private readonly stops: (() => void)[] = [];
  private box: HTMLElement | null = null;
  /** The hero that stands at the fire behind the menu. */
  private standing: ClassId | null = null;
  private loaded = new Set<ClassId>();
  private wanted = 0;
  private last = 0;
  private frame = 0;
  private opened = 0;
  private over = 0;
  private boss = -1;
  private keys: Record<string, string> = {};

  constructor(private readonly o: { code: string; leave(): void }) {
    this.session = new Session({ adapter, me: this.me, limits: this.limits, changed: (s) => this.changed(s) });
  }

  /* ------------------------------------------------------------ coming and going */

  attend(box: HTMLElement, canvas: HTMLCanvasElement, ground: HTMLElement): () => void {
    this.box = box;
    this.controls.touched = (on) => void (this.touch.value = on);
    this.controls.shown = (at) => void (this.stick.value = at && { ...at });
    this.stops.push(this.controls.attend(ground));
    const stop = new AbortController();
    const { signal: until } = stop;
    window.addEventListener('keydown', (e) => this.press(e), { capture: true, signal: until });
    window.addEventListener('keyup', (e) => this.release(e), { capture: true, signal: until });
    box.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && this.hover(e.target as HTMLElement), { signal: until });
    const fit = new ResizeObserver(() => this.fit());
    fit.observe(box);
    this.stops.push(
      () => stop.abort(),
      () => fit.disconnect(),
      effect(() => this.view?.comfort(calm.value, this.shake.value)),
      effect(() => {
        perf.plan.value;
        perf.share.value;
        this.fit();
      }),
      // Friends load the heroes of all while they wait, so nobody waits when it begins.
      effect(() => {
        const { stage, members } = this.status.value;
        if (stage === 'lobby') void this.view?.load([...new Set(members.map((m) => m.cls))]).catch(() => {});
      }),
    );
    if (import.meta.env.DEV) Object.assign(window, { vatra: this });
    void this.begin(canvas);
    this.frame = requestAnimationFrame(this.run);
    return () => this.dispose();
  }

  private async begin(canvas: HTMLCanvasElement): Promise<void> {
    try {
      const view = await makeView(canvas, perf.tier.peek());
      if (!this.box) return view.dispose();
      this.view = view;
      this.fit();
      view.comfort(calm.peek(), this.shake.peek());
      this.sound.mood('menu');
      if (!(await this.fetch([this.cls.peek()]))) return;
      this.standing = this.cls.peek();
      const { code } = this.o;
      if (!code) return;
      this.code.value = code;
      this.page.value = 'friends';
      // Whoever has no name yet is asked for one first.
      if (settings.peek().name.trim()) this.join();
    } catch {
      this.broken.value = true;
    }
  }

  private dispose(): void {
    cancelAnimationFrame(this.frame);
    this.box = null;
    this.session.leave();
    this.address(null);
    for (const stop of this.stops) stop();
    this.sound.dispose();
    this.view?.dispose();
    this.view = null;
  }

  /** Brings the pictures of these heroes. Returns false when something newer has been asked for meanwhile. */
  private async fetch(classes: readonly ClassId[]): Promise<boolean> {
    const mine = ++this.wanted;
    if (this.loaded.size && classes.every((c) => this.loaded.has(c))) {
      this.progress.value = null;
      return true;
    }
    this.progress.value = 0;
    try {
      await this.view?.load(classes, (share) => mine === this.wanted && (this.progress.value = share));
    } catch {
      this.broken.value = true;
      return false;
    }
    for (const c of classes) this.loaded.add(c);
    if (mine !== this.wanted || !this.box) return false;
    this.progress.value = null;
    return true;
  }

  private fit(): void {
    const { box, view } = this;
    if (!box || !view) return;
    const { scale, smooth } = perf.plan.peek();
    const [w, h] = [box.clientWidth, box.clientHeight];
    if (w && h) view.resize(w, h, pixelRatio(scale, smooth, w * h) * perf.share.peek());
  }

  private keep(more: Partial<Kept>): void {
    this.kept = { ...this.kept, ...more };
    save(this.kept);
  }

  /** The code of the room stands in the address, so a page that is loaded again finds the way back. */
  private address(code: string | null): void {
    const url = new URL(here.url);
    if (code) url.searchParams.set('vatra', code);
    else url.searchParams.delete('vatra');
    here.url = url.href;
    history.replaceState(history.state, '', url);
  }

  /* ------------------------------------------------------------ what the player does */

  open(page: Page): void {
    this.sound.ui('pick');
    if (page === 'friends' && this.status.peek().trouble) this.status.value = IDLE;
    this.page.value = page;
  }

  pick(cls: ClassId): void {
    this.sound.ui('pick');
    if (cls === this.cls.peek()) return;
    this.cls.value = cls;
    this.keep({ cls });
    this.session.pick(cls);
    // The one before stays at the fire until the new one is there.
    void this.view?.load([cls]).then(
      () => {
        this.loaded.add(cls);
        if (this.cls.peek() === cls) this.standing = cls;
      },
      () => {},
    );
  }

  setShake(on: boolean): void {
    this.shake.value = on;
    this.keep({ shake: on });
  }

  async solo(): Promise<void> {
    this.sound.ui('start');
    this.introduce();
    if (await this.fetch([this.cls.peek()])) this.session.solo(this.cls.peek());
  }

  private introduce(): void {
    const s = settings.peek();
    this.me.name = s.name.trim() || t.peek().menu.defaultName;
    this.me.avatar = s.avatar === 'img' ? (picture.peek() ?? 'p0') : s.avatar;
  }
  host(): void {
    this.sound.ui('pick');
    this.introduce();
    void this.session.open(this.cls.peek());
  }
  join(): void {
    this.sound.ui('pick');
    this.introduce();
    void this.session.join(vatraCodeIn(this.code.peek()), this.cls.peek());
  }
  async invite(): Promise<void> {
    const { code } = this.status.peek();
    if (!code) return;
    this.sound.ui('pick');
    try {
      await navigator.clipboard.writeText(vatraUrl(code));
    } catch {
      return void prompt(words.peek().room.copy, vatraUrl(code));
    }
    this.copied.value = true;
    setTimeout(() => (this.copied.value = false), COPIED);
  }
  ready(on: boolean): void {
    this.sound.ui(on ? 'ready' : 'back');
    this.session.ready(on);
  }
  start(): void {
    this.sound.ui('start');
    this.session.start();
  }

  choose(index: number): void {
    const c = this.choice.peek();
    if (!c || c.mine !== null || !c.offers[index] || performance.now() - this.opened < GUARD) return;
    this.sound.ui('gift');
    this.session.choose(index);
  }

  pause(on: boolean): void {
    if (this.menu.peek() === on || this.end.peek() || this.choice.peek()) return;
    this.sound.ui(on ? 'pick' : 'back');
    this.menu.value = on;
    this.controls.clear();
    if (this.status.peek().host) this.session.pause(on);
  }

  again(): void {
    this.sound.ui('start');
    this.end.value = null;
    this.session.again();
  }

  leave(): void {
    this.sound.ui('back');
    this.session.leave();
  }

  eject(): void {
    this.sound.ui('back');
    this.sound.mood('off');
    this.session.leave();
    this.o.leave();
  }

  /** One step back, whatever it means here. */
  back(): void {
    const page = this.page.peek();
    if (this.broken.peek()) return this.eject();
    if (page === 'fight') {
      if (this.end.peek()) return this.leave();
      return this.pause(!this.menu.peek());
    }
    if (page === 'room' || this.status.peek().stage === 'joining') return this.leave();
    if (page === 'menu') return this.eject();
    this.sound.ui('back');
    this.page.value = 'menu';
  }

  /* ------------------------------------------------------------ keys and gamepads */

  private press(e: KeyboardEvent): void {
    // On the way through the television there is nothing to press.
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key) || document.documentElement.hasAttribute('data-tube')) return;
    e.stopImmediatePropagation();
    const field = (e.target as HTMLElement).closest?.<HTMLInputElement>('input');
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!e.repeat) this.back();
      return;
    }
    const dir = ARROWS[e.key];
    // Left and right belong to a field, and so do all the letters.
    if (field && !(dir === 'up' || dir === 'down')) return;
    if (this.fighting) {
      if (e.code === 'KeyP' && !e.repeat) return this.back();
      if (!isWalk(e.code) && e.code !== 'Space') return;
      e.preventDefault();
      return this.controls.key(e.code, true);
    }
    if (this.choice.peek()) {
      // Whoever walks into the cards goes on walking behind them.
      if (isWalk(e.code) || e.code === 'Space') this.controls.key(e.code, true);
      if (e.code === 'Space') return e.preventDefault();
      const digit = Number(/^(?:Digit|Numpad)([1-3])$/.exec(e.code)?.[1] ?? 0);
      if (digit) return this.choose(digit - 1);
    } else if (e.code === 'KeyP' && this.menu.peek() && !field) return this.back();
    const way = dir ?? (this.choice.peek() ? ({ KeyA: 'left', KeyD: 'right' } as const)[e.code] : undefined);
    if (!way) return;
    e.preventDefault();
    this.walk(way);
  }

  private release(e: KeyboardEvent): void {
    this.controls.key(e.code, false);
    if (e.code === 'Space' && this.page.peek() === 'fight') e.preventDefault();
  }

  /** The fight itself has the keys: nothing lies over it. */
  private get fighting(): boolean {
    return this.page.peek() === 'fight' && !this.menu.peek() && !this.choice.peek() && !this.end.peek();
  }

  private walk(dir: Dir): void {
    const root = this.box?.querySelector('[data-over]') ?? this.box?.querySelector('[data-page]');
    const all = [...(root?.querySelectorAll<HTMLElement>('button:not(:disabled), input') ?? [])].filter((el) => el.getClientRects().length);
    if (!all.length) return;
    const boxes = all.map((el) => {
      const { x, y, width: w, height: h } = el.getBoundingClientRect();
      return { x, y, w, h };
    });
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = all[at < 0 ? 0 : nextFocus(boxes, at, dir)];
    if (!to || to === document.activeElement) return;
    this.sound.ui('move');
    to.focus({ focusVisible: true } as FocusOptions);
  }

  /** One thing is chosen at a time, whether by keys or by the mouse. */
  private hover(at: HTMLElement): void {
    const to = at.closest<HTMLElement>('button:not(:disabled)');
    const now = document.activeElement;
    if (!to || to === now || now?.matches('input[type=text]') || !to.closest('[data-page], [data-over]')) return;
    this.sound.ui('move');
    to.focus({ preventScroll: true });
  }

  private pad(): void {
    const pads = pluggedIn();
    if (!pads.some(Boolean)) return;
    for (const key of this.pads.look(pads)) {
      if (key === 'pause') {
        if (this.page.peek() === 'fight') this.back();
      } else if (this.fighting) continue;
      else if (key === 'back') this.back();
      else if (key === 'ok') (document.activeElement as HTMLElement | null)?.click();
      else this.walk(key);
    }
  }

  /* ------------------------------------------------------------ the room */

  private changed(s: Status): void {
    const was = this.status.peek();
    this.status.value = s;
    if (s.code !== was.code || s.stage !== was.stage) this.address(s.stage === 'lobby' || s.stage === 'match' ? s.code : null);
    if (s.stage === was.stage) {
      // Alone the night stops by itself when nobody looks, and then it says so.
      if (s.stage === 'match' && !s.code && s.paused && !this.menu.peek() && !this.choice.peek() && !this.end.peek()) this.menu.value = true;
      return;
    }
    this.fresh();
    if (s.stage === 'joining') this.page.value = 'friends';
    else if (s.stage === 'lobby') this.page.value = 'room';
    else if (s.stage === 'match') {
      this.page.value = 'fight';
      void this.fetch([...new Set(s.members.map((m) => m.cls))]);
    } else {
      this.page.value = s.trouble || was.code ? 'friends' : 'menu';
      this.sound.mood('menu');
    }
  }

  /** Nothing of the night before is left. */
  private fresh(): void {
    this.keys = {};
    this.party.value = this.gifts.value = [];
    this.choice.value = this.end.value = this.foe.value = null;
    this.menu.value = this.dawn.value = false;
    this.fallen.value = '';
    this.over = 0;
    this.boss = -1;
    this.controls.clear();
  }

  /* ------------------------------------------------------------ the loop */

  private readonly run = (now: number): void => {
    this.frame = requestAnimationFrame(this.run);
    const { fps } = perf.plan.peek();
    this.gate.limit = fps;
    if (!this.gate.pass(now)) return;
    const ms = now - this.last;
    this.last = now;
    perf.onFrame(ms);
    const dt = Math.min(LONGEST, ms / 1000);
    this.pad();
    const { view } = this;
    const input: Input = this.fighting && this.progress.peek() === null ? this.controls.read() : NONE;
    const sight = this.session.frame(ms / 1000, input);
    if (!view || this.broken.peek()) return;
    if (!sight) return view.rest(this.standing, dt, this.page.peek() === 'heroes');
    const { seat } = this.session;
    const deeds = this.session.deeds();
    this.follow(sight, seat, now);
    if (this.progress.peek() === null) view.draw(sight, seat, dt, deeds);
    this.hud.paint(sight, seat, words.peek().hud.level(sight.level), view.at);
    this.sound.deeds(deeds, sight, seat);
  };

  /** Tells the page what has changed, and only that: the same object comes from the rules in every frame. */
  private follow(s: Sight, seat: number, now: number): void {
    const me = s.heroes.find((h) => h.id === seat);
    this.when('party', s.heroes.map((h) => `${h.id}${h.cls}${h.name}`).join(), () => {
      this.party.value = s.heroes.map(({ id, cls, name }) => ({ id, cls, name }));
    });
    this.when('gifts', me ? takenOf(me.gifts).join() : '', () => (this.gifts.value = me ? takenOf(me.gifts) : []));
    this.when('fallen', s.heroes.filter((h) => h.down && h.id !== seat).map((h) => h.name).join(', '), (names) => (this.fallen.value = names));

    const { choice } = s;
    const left = choice && Number.isFinite(choice.left) ? Math.ceil(choice.left) : null;
    const offers = choice?.offers[seat] ?? [];
    this.when('choice', choice ? `${choice.why}${s.level}|${offers.map((o) => o.gift + o.level).join()}|${Object.entries(choice.taken).join()}|${left}` : '', () => {
      if (!choice) return void (this.choice.value = null);
      if (!this.choice.peek()) {
        this.opened = now;
        this.menu.value = false;
      }
      this.choice.value = {
        why: choice.why,
        level: s.level,
        offers: [...offers],
        mine: choice.taken[seat] ?? null,
        others: s.heroes.filter((h) => h.id !== seat && !h.gone && choice.offers[h.id]?.length).map(({ id, cls, name }) => ({ id, cls, name, done: choice.taken[id] !== undefined })),
        left,
      };
    });

    // One champion at a time: the bar stays with the one it began with.
    const morok = s.foes.find((f) => f.kind === 'morok');
    const boss = morok ?? s.foes.find((f) => f.id === this.boss) ?? s.foes.find((f) => f.elite);
    this.boss = boss?.id ?? -1;
    this.when('foe', boss?.kind ?? '', () => (this.foe.value = boss?.kind ?? null));
    if (boss) this.hud.foe(boss.hp / boss.maxHp);
    this.when('dawn', String(!!morok), () => (this.dawn.value = !!morok));

    const { outcome } = s;
    this.sound.mood(outcome ? (outcome.won ? 'won' : 'lost') : morok ? 'morok' : boss ? 'champion' : 'night');
    this.sound.press(Math.min(1, 0.55 * (s.foes.length / this.limits.foes) + 0.45 * (s.time / NIGHT)));
    if (!outcome) {
      this.over = 0;
      if (this.end.peek()) this.end.value = null;
    } else if (!this.over) {
      this.over = now;
      this.menu.value = false;
    } else if (!this.end.peek() && now - this.over > FALL) this.sum(s, outcome);
  }

  private when(key: string, value: string, tell: (value: string) => void): void {
    if ((this.keys[key] ?? '') === value) return;
    this.keys[key] = value;
    tell(value);
  }

  private sum(s: Sight, outcome: Outcome): void {
    const { best } = this.kept;
    const record = better(outcome, best);
    if (record) this.keep({ best: { won: outcome.won, time: outcome.time, level: outcome.level, kills: outcome.kills } });
    this.end.value = {
      ...outcome,
      record,
      best,
      heroes: s.heroes.map(({ id, cls, name, kills, dealt, gifts }) => ({ id, cls, name, kills, dealt, gifts: takenOf(gifts) })),
    };
  }
}

