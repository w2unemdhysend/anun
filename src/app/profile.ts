import { computed, signal } from '@preact/signals';
import { packProfile, unpackProfile, type Bundle } from '../profile/bundle';
import { ALL_GATES, FRAMES, isOpen, TITLES, type Gate, type Wallet } from '../profile/cosmetics';
import { missing, wearable, type Design } from '../profile/design';
import { cleanIdentity } from '../profile/identity';
import { rankOf } from '../profile/level';
import { due, type Award } from '../profile/medals';
import { cleanProgress, earn, type Haul, type Progress } from '../profile/progress';
import type { Deeds } from '../profile/stats';
import { RECORDS } from '../profile/storage';
import type { Wear } from '../scene/arena';
import { CUSTOM_LIMIT, isCustomId, stickerId, type CustomSticker } from '../stickers/custom';
import { shrinkSticker } from '../stickers/shrink';
import { design, oldPicture, patch, settings } from './settings';
import { lobby, myId, trial } from './state';
import { storage } from './storage';

/** The player's own profile while the game is open. Everything here saves itself through ProfileStorage. */
export const progress = signal<Progress>(cleanProgress(storage.cached('progress')));
export const owned = signal<readonly string[]>([]);
/** The uploaded avatar as a data URL. */
export const picture = signal<string | null>(oldPicture);
/** The card back this player has made, as a data URL. Whether it is worn is up to each saved design. */
export const cover = signal<string | null>(null);
export const mine = signal<readonly CustomSticker[]>([]);
/** false until the pictures and purchases have been read from disk. */
const ready = signal(false);

export const rank = computed(() => rankOf(progress.value.xp));
export const wallet = computed<Wallet>(() => ({ level: rank.value.level, owned: owned.value, medals: progress.value.medals, sandbox: settings.value.sandbox }));

/** What is really worn. A choice that is no longer unlocked stays saved but does not show. */
export const outfit = computed(() => {
  const s = settings.value;
  const worn = <T>(gate: Gate | undefined, id: T, plain: T): T => (!ready.value || isOpen(gate, wallet.value) ? id : plain);
  const tier = s.medal && progress.value.medals[s.medal];
  return {
    frame: worn(FRAMES.find((f) => f.id === s.frame), s.frame, 'none'),
    title: worn(TITLES.find((x) => x.id === s.title), s.title, 'rookie'),
    ...(ready.value ? wearable(design.value, wallet.value) : design.value),
    medal: s.medal && tier ? { id: s.medal, tier } : null,
  };
});

/** What this screen shows: the outfit, with anything that is only being tried on in the studio put over it. */
export const shown = computed(() => ({ ...outfit.value, ...trial.value }));

/** The own back, while the design that is on wears it and no other is being tried on. */
export const ownBack = computed(() => (settings.value.covers[settings.value.slot] && !trial.value?.back ? cover.value : null));
/** The cards on this player's table as everybody sees them. */
export const wear = computed<Wear>(() => {
  const { back, skin } = shown.value;
  return { back, skin, cover: ownBack.value ? { id: stickerId(ownBack.value), data: ownBack.value } : null };
});

/* ------------------------------------------------------------ saving */

let pending: ReturnType<typeof setTimeout> | undefined;
let dirty = false;
function flush(): void {
  clearTimeout(pending);
  if (!dirty) return;
  dirty = false;
  storage.save('progress', progress.peek()).catch(() => undefined);
}

/** Stickers can come twenty a second, so writes are gathered. */
function setProgress(p: Progress): void {
  progress.value = p;
  dirty = true;
  clearTimeout(pending);
  pending = setTimeout(flush, 400);
}

export async function startProfile(): Promise<void> {
  addEventListener('pagehide', flush);
  // Another tab of the same browser earned something: both show the same profile.
  addEventListener('storage', (e) => {
    if (e.key === RECORDS.progress && !dirty) progress.value = cleanProgress(storage.cached('progress'));
  });
  try {
    const [saved, media] = await Promise.all([storage.load('progress'), storage.loadMedia()]);
    if (!dirty) progress.value = cleanProgress(saved);
    owned.value = media.owned;
    mine.value = media.stickers;
    cover.value = media.cover;
    if (media.picture) picture.value = media.picture;
    // Avatars used to be kept as text among the settings.
    else if (oldPicture) await storage.putPicture(oldPicture);
  } catch {
    // Storage blocked: the profile lasts for this visit.
  }
  ready.value = true;
}

/* ------------------------------------------------------------ earning */

export type News = { at: number } & ({ kind: 'medal'; award: Award } | { kind: 'level'; level: number; opened: string[] } | { kind: 'host'; /** null: this very player. */ name: string | null });
/** Announcements waiting for their turn on screen. */
export const news = signal<readonly News[]>([]);
/** What the round or match that just ended has paid. */
export const reward = signal<(Haul & { from: number }) | null>(null);

let stamp = 0;

/** Somebody else leads the room from now on. */
export const tellHost = (name: string | null): void => void (news.value = [...news.value, { kind: 'host', name, at: ++stamp }]);

/**
 * Counts what the player has just done. `hold` keeps the announcement back until the table has shown
 * the same events, so a medal never gives away how a round ends.
 */
export function credit(deeds: Deeds, hold = 0): void {
  if (!deeds.round && !deeds.match && !Object.keys(deeds.add ?? {}).length && !Object.keys(deeds.peak ?? {}).length) return;
  const room = lobby.peek();
  const before = progress.peek();
  const { next, haul } = earn(before, deeds, {
    game: room?.game ?? 'anun',
    players: room?.seats.length ?? 1,
    humans: room?.seats.filter((s) => !s.bot).length ?? 1,
    hosting: room?.seats.find((s) => s.id === myId.peek())?.host ?? false,
  });
  setProgress(next);
  if (deeds.round || deeds.match) reward.value = { ...haul, from: before.xp };
  const fresh: News[] = haul.medals.map((award) => ({ kind: 'medal', award, at: ++stamp }));
  const [was, now] = [rankOf(before.xp).level, rankOf(next.xp).level];
  if (now > was) {
    const opened = settings.peek().sandbox ? [] : ALL_GATES.filter((g) => !g.medal && g.level > was && g.level <= now && !owned.peek().includes(g.key));
    fresh.push({ kind: 'level', level: now, opened: opened.map((g) => g.key), at: ++stamp });
  }
  if (fresh.length) setTimeout(() => (news.value = [...news.value, ...fresh]), hold);
}

/* ------------------------------------------------------------ choosing and buying */

export const buy = (gate: Gate): boolean => buyAll([gate]);

/** Everything in the list or nothing. What is already open costs nothing. */
export function buyAll(gates: readonly Gate[]): boolean {
  const p = progress.peek();
  const locked = gates.filter((g) => !isOpen(g, wallet.peek()));
  const price = locked.reduce((sum, g) => sum + g.price, 0);
  if (!locked.length || locked.some((g) => !g.price) || p.coins < price) return false;
  setProgress({ ...p, coins: p.coins - price });
  flush();
  owned.value = [...owned.value, ...locked.map((g) => g.key)];
  void storage.putOwned(owned.value);
  return true;
}

/** Puts so many Table Sparks into the fire. false, and nothing is gone, when there are not enough. */
export function burnSparks(n: number): boolean {
  const p = progress.peek();
  if (p.sparks < n) return false;
  setProgress({ ...p, sparks: p.sparks - n });
  flush();
  return true;
}

/** What a whole mix would still cost this player. */
export const locksOf = (d: Partial<Design>): Gate[] => missing(d, wallet.value);

export function setPicture(data: string): void {
  picture.value = data;
  patch({ avatar: 'img' });
  void storage.putPicture(data);
}

/** Puts the own card back on, or takes it off the design that is on now. */
export function wearCover(on: boolean): void {
  const { covers, slot } = settings.peek();
  patch({ covers: covers.map((was, i) => (i === slot ? on : was)) });
}
export function setCover(data: string | null): void {
  cover.value = data;
  if (data) wearCover(true);
  else patch({ covers: settings.peek().covers.map(() => false) });
  void storage.putCover(data);
}

/* ------------------------------------------------------------ own stickers */

export interface Upload {
  added: number;
  twice: number;
  /** Names of files that are not usable pictures. */
  bad: string[];
  full: boolean;
}

export async function addStickers(files: File[]): Promise<Upload> {
  const out: Upload = { added: 0, twice: 0, bad: [], full: false };
  for (const file of files) {
    if (mine.peek().length >= CUSTOM_LIMIT) {
      out.full = true;
      break;
    }
    const s = await shrinkSticker(file);
    if (!s) out.bad.push(file.name);
    else if (mine.peek().some((x) => x.id === s.id)) out.twice++;
    else {
      mine.value = [...mine.value, s];
      out.added++;
      await storage.putSticker(s).catch(() => undefined);
    }
  }
  if (out.added) credit({ peak: { ownStickers: mine.peek().length } });
  return out;
}

export function removeSticker(id: string): void {
  mine.value = mine.value.filter((s) => s.id !== id);
  patch({ pins: settings.value.pins.map((p) => (p === id ? null : p)) });
  void storage.dropSticker(id).catch(() => undefined);
}

export const pin = (key: number, id: string | null): void => patch({ pins: settings.value.pins.map((p, i) => (i === key ? id : p)) });

/* ------------------------------------------------------------ backup */

export const exportProfile = (): string =>
  packProfile({ identity: cleanIdentity(settings.value), progress: progress.value, owned: [...owned.value], picture: picture.value, cover: cover.value, stickers: [...mine.value] });

/** Throws BundleError when the file is not usable. Nothing changes until restoreProfile. */
export const readProfile = (text: string): Bundle => unpackProfile(text);

export async function restoreProfile(b: Bundle): Promise<void> {
  // Medals the file has earned but not received, for example after new medals were added, are due now.
  const medals = { ...b.progress.medals };
  for (const { id, tier } of due(b.progress.stats, medals)) medals[id] = tier;
  setProgress({ ...b.progress, medals });
  flush();
  for (const s of mine.peek()) await storage.dropSticker(s.id).catch(() => undefined);
  owned.value = b.owned;
  mine.value = b.stickers;
  picture.value = b.picture;
  cover.value = b.cover;
  patch(b.identity);
  await storage.putOwned(b.owned);
  await storage.putPicture(b.picture);
  await storage.putCover(b.cover);
  for (const s of b.stickers) if (isCustomId(s.id)) await storage.putSticker(s).catch(() => undefined);
}
