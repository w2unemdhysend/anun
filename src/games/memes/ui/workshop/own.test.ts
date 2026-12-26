import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The shelf of this browser, shared by all of its tabs. */
const store = vi.hoisted(() => ({ map: new Map<string, unknown>(), shut: false }));
vi.mock('../../../../app/idb', () => {
  const slow = async <T>(run: () => T): Promise<T> => {
    await new Promise((r) => setTimeout(r, 1));
    if (store.shut) throw new Error('shut');
    return run();
  };
  return {
    idbShelf: () => ({
      get: (key: string) => slow(() => store.map.get(key)),
      put: (key: string, v: unknown) => slow(() => void store.map.set(key, v)),
      delete: (key: string) => slow(() => void store.map.delete(key)),
      keys: () => slow(() => [...store.map.keys()]),
    }),
  };
});

type Own = typeof import('../../own');
/** Another tab with the same shelf. */
const tab = async (): Promise<Own> => {
  vi.resetModules();
  const own = await import('../../own');
  await own.loadOwn();
  return own;
};
const picture = (n: number): string => `data:image/png;base64,${btoa(`picture ${n}`)}`;
const item = (id: string) => ({ id, w: 640, h: 480, slots: [] });
const pictures = (): string[] => [...store.map.keys()].filter((k) => k.startsWith('pic:')).map((k) => k.slice(4));
const meme = (tpl: string) => ({ tpl, sheet: 'over' as const, boxes: [] });

beforeEach(() => {
  store.map.clear();
  store.shut = false;
});

describe('packs on the shelf', () => {
  it('are there again after the page was opened anew', async () => {
    const a = await tab();
    const id = await a.keepPicture(picture(1));
    await a.savePack({ id: 'pack0001', name: 'Перший', items: [item(id)] });
    const b = await tab();
    expect(b.ownPacks.value).toEqual([{ id: 'pack0001', name: 'Перший', items: [item(id)] }]);
    expect(await b.pictureOf(id)).toBe(picture(1));
  });
  it('do not lose a picture that arrives while another change is swept up', async () => {
    const a = await tab();
    await a.savePack({ id: 'pack0001', name: 'A', items: [] });
    const [id] = await Promise.all([a.keepPicture(picture(2)), a.savePack({ id: 'pack0001', name: 'B', items: [] }), a.dropPack('nothing1')]);
    expect(pictures()).toEqual([id]);
    await a.savePack({ id: 'pack0001', name: 'B', items: [item(id)] });
    expect(pictures()).toEqual([id]);
  });
  it('know which pictures of a room are gone with their pack', async () => {
    const a = await tab();
    const [one, two] = [await a.keepPicture(picture(1)), await a.keepPicture(picture(2))];
    await a.savePack({ id: 'pack0001', name: 'A', items: [item(one)] });
    await a.savePack({ id: 'pack0002', name: 'B', items: [item(two)] });
    expect(await a.stillHere([item(one), item(two)])).toEqual([item(one), item(two)]);
    await a.dropPack('pack0001');
    expect(await a.stillHere([item(one), item(two)])).toEqual([item(two)]);
  });
  it('call no picture gone while the browser lets nobody look', async () => {
    const a = await tab();
    store.shut = true;
    expect(await a.stillHere([item('~aaaaaaaaaaa')])).toEqual([item('~aaaaaaaaaaa')]);
  });
  it('give the room of a picture back when nothing uses it', async () => {
    const a = await tab();
    const [one, two] = [await a.keepPicture(picture(1)), await a.keepPicture(picture(2))];
    await a.savePack({ id: 'pack0001', name: 'A', items: [item(one), item(two)] });
    await a.keepMeme(meme(two), item(two));
    await a.dropPack('pack0001');
    expect(pictures()).toEqual([two]);
    await a.dropMeme(a.kept.value[0]!.id);
    expect(pictures()).toEqual([]);
  });
  it('of two tabs do not push each other out', async () => {
    const [a, b] = [await tab(), await tab()];
    const one = await a.keepPicture(picture(1));
    await a.savePack({ id: 'packaaaa', name: 'A', items: [item(one)] });
    const two = await b.keepPicture(picture(2));
    await b.savePack({ id: 'packbbbb', name: 'B', items: [item(two)] });
    expect((await tab()).ownPacks.value.map((p) => p.name)).toEqual(['A', 'B']);
    expect(pictures().sort()).toEqual([one, two].sort());
  });
  it('are saved one after another, in the order they were asked for', async () => {
    const a = await tab();
    await Promise.all(['A', 'B', 'C'].map((name) => a.savePack({ id: 'pack0001', name, items: [] })));
    expect(a.ownPacks.value.map((p) => p.name)).toEqual(['C']);
  });
});

describe('small changes of a pack', () => {
  it('do not take each other back', async () => {
    const a = await tab();
    await a.savePack({ id: 'pack0001', name: 'A', items: [] });
    const [one, two] = [await a.keepPicture(picture(1)), await a.keepPicture(picture(2))];
    await Promise.all([
      a.editPack('pack0001', (p) => ({ ...p, items: [...p.items, item(one)] })),
      a.editPack('pack0001', (p) => ({ ...p, name: 'B' })),
      a.editPack('pack0001', (p) => ({ ...p, items: [...p.items, item(two)] })),
      a.editPack('missing1', (p) => ({ ...p, name: 'C' })),
    ]);
    expect(a.ownPacks.value).toEqual([{ id: 'pack0001', name: 'B', items: [item(one), item(two)] }]);
    expect(pictures()).toEqual([one, two]);
  });
  it('cannot give a pack another id', async () => {
    const a = await tab();
    await a.savePack({ id: 'pack0001', name: 'A', items: [] });
    await a.editPack('pack0001', () => ({ id: 'pack0002', name: 'x', items: [] }));
    expect(a.ownPacks.value.map((p) => p.id)).toEqual(['pack0001']);
  });
});

describe('a shelf in trouble', () => {
  it('says so, and nothing that lay there is written over', async () => {
    const a = await tab();
    const id = await a.keepPicture(picture(1));
    await a.savePack({ id: 'pack0001', name: 'A', items: [item(id)] });
    store.shut = true;
    await expect(a.savePack({ id: 'pack0002', name: 'B', items: [] })).rejects.toThrow('shut');
    expect(a.ownPacks.value).toHaveLength(1);
    store.shut = false;
    // One refusal does not block what comes after it.
    await a.savePack({ id: 'pack0002', name: 'B', items: [] });
    expect((await tab()).ownPacks.value.map((p) => p.name)).toEqual(['A', 'B']);
    expect(pictures()).toEqual([id]);
  });
  it('keeps all pictures while one of its lists is damaged', async () => {
    const a = await tab();
    const id = await a.keepPicture(picture(1));
    await a.keepMeme(meme(id), item(id));
    store.map.set('kept', '[{"id":');
    const b = await tab();
    await b.savePack({ id: 'pack0001', name: 'A', items: [] });
    expect(pictures()).toEqual([id]);
  });
});
