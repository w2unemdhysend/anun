import { describe, expect, it } from 'vitest';
import { BACKS, SKINS, THEMES } from '../scene/palette';
import { gateOf, type Wallet } from './cosmetics';
import { CALLS, changes, cleanDesigns, LAYERS, missing, packOf, PACK_IDS, PACKS, SLOT_COUNT, STARTERS, TUNES, VFX_STYLES, wearable, type Design } from './design';

const newcomer: Wallet = { level: 1, owned: [], medals: {}, sandbox: false };
const lists: Record<string, readonly string[]> = { theme: THEMES, skin: SKINS, back: BACKS, vfx: VFX_STYLES, music: TUNES, call: CALLS };

describe('design slots', () => {
  it('turns the look saved before there were slots into slot 1 and keeps the other three ready to use', () => {
    const slots = cleanDesigns(undefined, { theme: 'club', skin: 'noir', back: 'tide' });
    expect(slots).toHaveLength(SLOT_COUNT);
    expect(slots[0]).toEqual({ ...STARTERS[0], theme: 'club', skin: 'noir', back: 'tide' });
    expect(slots.slice(1)).toEqual(STARTERS.slice(1));
  });

  it('repairs a damaged slot layer by layer and leaves its neighbours alone', () => {
    const slots = cleanDesigns([{ ...PACKS.tavern, call: 'airhorn', vfx: 7 }, PACKS.rain, null]);
    expect(slots[0]).toEqual({ ...PACKS.tavern, call: STARTERS[0]!.call, vfx: STARTERS[0]!.vfx });
    expect(slots[1]).toEqual(PACKS.rain);
    expect(slots.slice(2)).toEqual(STARTERS.slice(2));
  });

  it('starts a newcomer with four different looks that are all free', () => {
    expect(new Set(STARTERS.map((d) => JSON.stringify(d))).size).toBe(SLOT_COUNT);
    for (const d of STARTERS) expect(missing(d, newcomer)).toEqual([]);
  });
});

describe('packs', () => {
  it('has six, each a complete mix of things that exist', () => {
    expect(PACK_IDS).toHaveLength(6);
    for (const id of PACK_IDS) for (const layer of LAYERS) expect(lists[layer]).toContain(PACKS[id][layer]);
  });

  it('tells exactly which layers a pack would change', () => {
    const mine: Design = { ...PACKS.solar, music: 'rain', call: 'horn' };
    expect(changes(mine, PACKS.solar)).toEqual(['music', 'call']);
    expect(changes(PACKS.solar, PACKS.solar)).toEqual([]);
    expect(packOf(mine)).toBeNull();
    expect(packOf({ ...PACKS.sakura })).toBe('sakura');
  });
});

describe('locked layers', () => {
  it('lists what a pack still needs, without what is already open', () => {
    const all = missing(PACKS.sakura, newcomer);
    expect(all.length).toBeGreaterThan(3);
    const owned = [gateOf('theme', 'sakura')!.key];
    expect(missing(PACKS.sakura, { ...newcomer, owned })).toHaveLength(all.length - 1);
    expect(missing(PACKS.sakura, { ...newcomer, level: 99 })).toEqual([]);
    expect(missing(PACKS.sakura, { ...newcomer, sandbox: true })).toEqual([]);
  });

  it('shows a free look in place of whatever is locked, layer by layer', () => {
    const owned = [gateOf('skin', 'manga')!.key];
    const worn = wearable(PACKS.sakura, { ...newcomer, owned });
    expect(worn).toEqual({ ...PACKS.solar, skin: 'manga' });
    expect(wearable(PACKS.sakura, { ...newcomer, sandbox: true })).toEqual(PACKS.sakura);
  });

  it('keeps everything free that was free before', () => {
    for (const id of ['prism', 'bloc', 'noir'] as const) expect(gateOf('skin', id)).toBeUndefined();
    for (const id of ['arena', 'neon', 'club', 'frost'] as const) expect(gateOf('theme', id)).toBeUndefined();
    expect(gateOf('theme', 'reef')).toMatchObject({ key: 'theme:reef', level: 8, price: 200 });
    expect(gateOf('back', 'petals')).toMatchObject({ key: 'back:petals', level: 6, price: 150 });
  });
});
