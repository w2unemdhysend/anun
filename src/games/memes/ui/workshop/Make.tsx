import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { shown } from '../../../../app/profile';
import { calm } from '../../../../app/settings';
import { Btn } from '../../../../ui/bits';
import { Icon } from '../../../../ui/icons';
import { ALL_TEMPLATES, PACK_IDS, PACKS, TEMPLATES, type PackId } from '../../catalog';
import { restOf, runForge } from '../../forge';
import { sheetOf, type OwnTemplate } from '../../meme';
import { ownPacks } from '../../own';
import { tx } from '../../state';
import { Editor } from '../Editor';
import { MemeCanvas, printMeme } from '../MemeCanvas';
import { SaveButtons } from '../SaveButtons';
import { Credit, Source } from '../Source';
import { changeWork, drafts, finish, forged, forgetDraft, recent, startWork, stepBack, work } from './room';
import { Sign, SignBtn } from './signs';
import { Thumb, useLive } from './Thumb';

/* ------------------------------------------------------------ all pictures */

/** Which pack is shown, and whether its pictures move. */
const from = signal<string>('all');
const MOVES = ['all', 'still', 'moving'] as const;
const moves = signal<(typeof MOVES)[number]>('all');
/** Part of a name that somebody is looking for. */
const sought = signal('');
const nameOf = (t: OwnTemplate): string => TEMPLATES[t.id]?.name ?? '';
const plain = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The last pictures that chance has chosen: the next one is another. */
let lately: string[] = [];

interface Group {
  id: string;
  name: string;
  list: readonly OwnTemplate[];
}
const groups = (): Group[] => {
  const { packs, own } = tx.value.setup;
  return [
    ...PACK_IDS.map((id: PackId) => ({ id, name: packs.options[id], list: PACKS[id] as readonly OwnTemplate[] })),
    ...ownPacks.value.filter((p) => p.items.length).map((p) => ({ id: p.id, name: p.name || own.unnamed, list: p.items })),
  ];
};

const Tile = ({ info, n, pack }: { info: OwnTemplate; n: number; pack: string }) => {
  const tr = tx.value.workshop.make;
  const [live, on] = useLive();
  const begun = drafts.value.get(info.id);
  const name = nameOf(info);
  const own = name || tr.picture(pack, n);
  const label = info.ms ? tr.moves(own) : own;
  return (
    <button type="button" class="ws-tile" style={{ '--r': info.w / info.h }} aria-label={begun ? `${label}. ${tr.begun}` : label} title={name || undefined} {...on} onClick={() => startWork(info, 'make')}>
      <Thumb info={info} moving={live} label="" />
      {name && <span class="ws-called">{name}</span>}
      {begun && (
        <i class="ws-begun" title={tr.begun}>
          <Sign of="pencil" size={15} />
        </i>
      )}
    </button>
  );
};

/** The meme that was left half done, always one press away. */
const Draft = () => {
  const tr = tx.value.workshop.make;
  const last = recent.value === null ? undefined : drafts.value.get(recent.value);
  if (!last) return null;
  return (
    <div class="ws-draft">
      <button type="button" class="quiet" onClick={() => startWork(last.info, 'make')}>
        <Thumb info={last.info} meme={last.meme} label="" />
        <span>
          <small>{tr.draft}</small>
          <b>{tr.go}</b>
        </span>
      </button>
      <Btn tone="ink" cls="square small" icon="close" label={tr.forget} onClick={() => forgetDraft(last.info.id)} />
    </div>
  );
};

const Gallery = () => {
  const tr = tx.value.workshop.make;
  const { moving, packs } = tx.value.setup;
  const all = groups();
  const own = all.slice(PACK_IDS.length);
  const word = plain(sought.value);
  // Whoever looks for a name does not know in which pack it is.
  const chosen = !word && all.some((g) => g.id === from.value) ? from.value : 'all';
  const fits = (t: OwnTemplate): boolean => (!word || plain(nameOf(t)).includes(word)) && (moves.value === 'all' || (moves.value === 'moving') === !!t.ms);
  const seen = all.filter((g) => chosen === 'all' || g.id === chosen).map((g) => ({ ...g, list: g.list.map((t, i) => [t, i + 1] as const).filter(([t]) => fits(t)) }));
  const list = seen.flatMap((g) => g.list.map(([t]) => t));
  const wall = useRef<HTMLDivElement>(null);
  useEffect(() => wall.current?.scrollTo(0, 0), [chosen, moves.value, word]);

  const surprise = (): void => {
    const fresh = list.filter((t) => !lately.includes(t.id));
    const pool = fresh.length ? fresh : list;
    const it = pool[Math.floor(Math.random() * pool.length)];
    if (!it) return;
    lately = [it.id, ...lately].slice(0, Math.floor(list.length / 2));
    startWork(it, 'make');
  };
  const choice = (id: string, name: string, n: number) => (
    <button key={id} type="button" role="radio" class="quiet" aria-checked={chosen === id} onClick={() => ((from.value = id), (sought.value = ''))}>
      <span>{name}</span>
      <small>{n}</small>
    </button>
  );
  return (
    <div class="ws-make">
      <aside class="ws-rail">
        <SignBtn of="dice" tone="yellow" cls="ws-dice" disabled={!list.length} onClick={surprise}>
          {tr.surprise}
        </SignBtn>
        <div class="ws-seek">
          <input type="text" value={sought.value} placeholder={tr.search} aria-label={tr.search} maxLength={40} spellcheck={false} autocomplete="off" enterkeyhint="search" onInput={(e) => (sought.value = e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          {sought.value && (
            <button type="button" class="quiet" aria-label={tr.clear} title={tr.clear} onClick={() => (sought.value = '')}>
              <Icon name="close" size={16} />
            </button>
          )}
        </div>
        <div class="pips" role="radiogroup" aria-label={moving.name}>
          {MOVES.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={moves.value === m} class={moves.value === m ? 'on' : ''} onClick={() => (moves.value = m)}>
              {moving.options[m]}
            </button>
          ))}
        </div>
        <div class="ws-names" role="radiogroup" aria-label={packs.name}>
          {choice('all', tr.all, ALL_TEMPLATES.length + own.reduce((n, g) => n + g.list.length, 0))}
          {own.length > 0 && <b>{tr.own}</b>}
          {own.map((g) => choice(g.id, g.name, g.list.length))}
          {own.length > 0 && <b>{tr.packs}</b>}
          {all.slice(0, PACK_IDS.length).map((g) => choice(g.id, g.name, g.list.length))}
        </div>
      </aside>
      <div class="ws-scroll" ref={wall}>
        <Draft />
        {/* Own packs come first: whoever has made one looks for it. */}
        {[...seen.filter((g) => own.some((o) => o.id === g.id)), ...seen.filter((g) => !own.some((o) => o.id === g.id))].map(
          (g) =>
            g.list.length > 0 && (
              <section key={g.id}>
                <h3>{g.name}</h3>
                <div class="ws-wall">
                  {g.list.map(([t, n]) => (
                    <Tile key={t.id} info={t} n={n} pack={g.name} />
                  ))}
                </div>
              </section>
            ),
        )}
        {!list.length && <p class="ws-none">{word ? tr.lost : tr.none}</p>}
        <Credit />
      </div>
    </div>
  );
};

/* ------------------------------------------------------------ the fire */

/** The finished meme comes out of the player's own forge, and can be taken away. */
const Forged = () => {
  const tr = tx.value.workshop.make;
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [round, again] = useState(0);
  const [cool, setCool] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const meme = forged.value!;
  const { info } = work.value!;
  const sheet = sheetOf(meme.sheet, info);
  useLayoutEffect(() => {
    const el = stage.current!;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    let mine = true;
    let stop = (): void => {};
    setCool(false);
    void printMeme(meme, info, 1000)
      .then((print) => {
        if (mine && canvas.current) stop = runForge(canvas.current, shown.peek().forge, print, { calm: calm.peek(), done: () => mine && setCool(true) });
      })
      .catch(() => mine && setCool(true));
    return () => {
      mine = false;
      stop();
    };
  }, [round]);
  const rest = restOf(size.w, size.h, sheet.w / sheet.h);
  return (
    <div class="ws-forged">
      <div class="ws-fire" ref={stage} aria-busy={!cool} aria-label={cool ? undefined : tr.forging} onClick={() => cool && again((n) => n + 1)}>
        <canvas ref={canvas} aria-hidden="true" class={cool ? 'out' : ''} />
        {/* The picture that moves takes the place of the print. */}
        {cool && size.w > 0 && (
          <span style={{ left: `${rest.x}px`, top: `${rest.y}px`, width: `${rest.w}px` }}>
            <MemeCanvas meme={meme} info={info} />
            <Source id={info.id} />
          </span>
        )}
      </div>
      <div class="ws-acts">
        <SignBtn of="pencil" tone="paper" onClick={stepBack}>
          {tr.edit}
        </SignBtn>
        <Btn tone="paper" icon="anvil" disabled={!cool} onClick={() => again((n) => n + 1)}>
          {tr.again}
        </Btn>
        <SaveButtons meme={meme} info={info} />
      </div>
    </div>
  );
};

/** The bench: the editor that everybody has in a match, without a clock. */
const Bench = () => {
  const tr = tx.value.workshop.make;
  const { info, meme } = work.value!;
  return (
    <div class="ws-bench" key={info.id}>
      <Editor info={info} meme={meme} onChange={changeWork}>
        <Btn tone="red" icon="anvil" onClick={finish}>
          {tr.forge}
        </Btn>
        <SaveButtons meme={meme} info={info} small />
      </Editor>
    </div>
  );
};

export const Make = () => (forged.value && work.value ? <Forged /> : work.value ? <Bench /> : <Gallery />);
