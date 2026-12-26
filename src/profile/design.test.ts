import { describe, expect, it } from 'vitest';
import { BACKS, SKINS, THEMES } from '../scene/palette';
import { SPREADS } from '../scene/piles';
import { gateOf, type Wallet } from './cosmetics';
import { CALLS, changes, cleanDesigns, LAYERS, missing, packOf, PACK_IDS, PACKS, FORGES, SHOUTS, SLOT_COUNT, STARTERS, TUNES, VFX_STYLES, wearable, WORLDS, type Design } from './design';

const newcomer: Wallet = { level: 1, owned: [], medals: {}, sandbox: false };
const lists: Record<string, readonly string[]> = { world: WORLDS, piles: SPREADS, theme: THEMES, skin: SKINS, back: BACKS, vfx: VFX_STYLES, music: TUNES, call: CALLS, shout: SHOUTS, forge: FORGES };

describe('design slots', () => {
  it('turns the look saved before there were slots into slot 1 and keeps the other three ready to use', () => {
    const slots = cleanDesigns(undefined, { theme: 'club', skin: 'noir', back: 'tide' });
    expect(slots).toHaveLength(SLOT_COUNT);
    expect(slots[0]).toEqual({ ...STARTERS[0], theme: 'club', skin: 'noir', back: 'tide' });
    expect(slots.slice(1)).toEqual(STARTERS.slice(1));
  });

  it('repairs a damaged slot layer by layer and leaves its neighbours alone', () => {
    const slots = cleanDesigns([{ ...PACKS.tavern, call: 'airhorn', vfx: 7 }, PACKS.rain, null]);
    expect(slots[0]).toEqual({ ...PACKS.tavern, world: 'plain', piles: 'pair', shout: 'mix', call: STARTERS[0]!.call, vfx: STARTERS[0]!.vfx });
    expect(slots[1]).toEqual({ ...PACKS.rain, world: 'plain', piles: 'pair', shout: 'mix' });
    expect(slots.slice(2)).toEqual(STARTERS.slice(2));
  });

  it('starts a newcomer with four different looks that are all free', () => {
    expect(new Set(STARTERS.map((d) => JSON.stringify(d))).size).toBe(SLOT_COUNT);
    for (const d of STARTERS) expect(missing(d, newcomer)).toEqual([]);
  });
});

describe('packs', () => {
  it('has one for every arena, each a complete mix of things that exist', () => {
    expect(new Set(PACK_IDS.map((id) => PACKS[id].theme)).size).toBe(THEMES.length);
    for (const id of PACK_IDS) for (const layer of LAYERS) if (layer !== 'world' && layer !== 'piles' && layer !== 'shout') expect(lists[layer]).toContain(PACKS[id][layer]);
  });

  it('shows every deck and every effect that belongs to an arena in at least one of them', () => {
    const inPacks = new Set(PACK_IDS.flatMap((id) => [PACKS[id].skin, PACKS[id].vfx] as string[]));
    for (const id of ['ice', 'bolt', 'glow', 'ink', 'blaze', 'frost', 'splash', 'storm']) expect(inPacks).toContain(id);
  });

  it('tells exactly which layers a pack would change', () => {
    const mine: Design = { ...STARTERS[0]!, music: 'rain', call: 'horn' };
    expect(changes(mine, PACKS.solar)).toEqual(['music', 'call']);
    expect(changes(STARTERS[0]!, PACKS.solar)).toEqual([]);
    expect(packOf(mine)).toBeNull();
    expect(packOf({ ...PACKS.sakura, world: 'plain', piles: 'left', shout: 'deal' })).toBe('sakura');
  });
});

describe('the pixel world', () => {
  it('is an extra: nobody has it until they pick it, and picking it costs nothing', () => {
    for (const d of [...STARTERS, ...cleanDesigns([PACKS.tavern, { theme: 'rain' }])]) expect(d.world).toBe('plain');
    expect(cleanDesigns([{ ...STARTERS[0], world: 'pixel' }])[0]!.world).toBe('pixel');
    expect(cleanDesigns([{ ...STARTERS[0], world: 'voxel' }])[0]!.world).toBe('plain');
    expect(gateOf('world', 'pixel')).toBeUndefined();
    expect(wearable({ ...STARTERS[0]!, world: 'pixel' }, newcomer).world).toBe('pixel');
  });
  it('stays as it was when a pack is put on, and does not change what a mix is called', () => {
    const mine: Design = { ...PACKS.sakura, world: 'pixel', piles: 'pair', shout: 'neon' };
    expect(changes(mine, PACKS.sakura)).toEqual([]);
    expect(changes(mine, PACKS.rain)).not.toContain('world');
    expect(packOf(mine)).toBe('sakura');
    expect(changes(mine, { ...mine, world: 'plain' })).toEqual(['world']);
  });
});

describe('where the cards lie', () => {
  it('is as it always was until somebody picks another place, and every place is free', () => {
    for (const d of [...STARTERS, ...cleanDesigns([{ ...PACKS.tavern, piles: 'ceiling' }])]) expect(d.piles).toBe('pair');
    for (const id of SPREADS) {
      expect(cleanDesigns([{ ...STARTERS[0], piles: id }])[0]!.piles).toBe(id);
      expect(gateOf('piles', id)).toBeUndefined();
    }
  });
  it('stays when a pack is put on: it is a habit of the player, not a costume', () => {
    expect(changes({ ...STARTERS[0]!, piles: 'farRight' }, PACKS.rain)).not.toContain('piles');
  });
});

describe('how the shout looks', () => {
  it('is a new one each time until somebody picks one, and every one is free', () => {
    for (const d of [...STARTERS, ...cleanDesigns([{ ...PACKS.tavern, shout: 'hologram' }])]) expect(d.shout).toBe('mix');
    for (const id of SHOUTS) {
      expect(cleanDesigns([{ ...STARTERS[0], shout: id }])[0]!.shout).toBe(id);
      expect(gateOf('shout', id)).toBeUndefined();
    }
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
    const sakura: Design = { ...PACKS.sakura, world: 'plain', piles: 'pair', shout: 'mix' };
    const worn = wearable(sakura, { ...newcomer, owned });
    expect(worn).toEqual({ ...STARTERS[0], skin: 'manga' });
    expect(wearable(sakura, { ...newcomer, sandbox: true })).toEqual(sakura);
  });

  it('keeps everything free that was free before', () => {
    for (const id of ['prism', 'bloc', 'noir'] as const) expect(gateOf('skin', id)).toBeUndefined();
    for (const id of ['arena', 'neon', 'club', 'frost'] as const) expect(gateOf('theme', id)).toBeUndefined();
    expect(gateOf('theme', 'reef')).toMatchObject({ key: 'theme:reef', level: 8, price: 200 });
    expect(gateOf('back', 'petals')).toMatchObject({ key: 'back:petals', level: 6, price: 150 });
  });
});
