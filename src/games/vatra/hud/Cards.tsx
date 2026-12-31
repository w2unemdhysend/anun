import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { pathsOf, type PathId } from '../classes/paths';
import { CARDS } from '../items/cards';
import type { Grade } from '../items/items';
import { keyName } from '../player/keys';
import { cardText, itemText } from '../words/items';
import { hall, screen, things } from '../words/now';
import { gradeOf, linesOf, type Choice } from './choice';
import { Engraved, Token } from './emblems/Emblem';
import type { EmblemId } from './emblems/art';
import type { Play } from './play';

/** Tall cards of dull obsidian: what a level gives, what lies in a chest under the seal of choice, and the two ways of a class. */

const Key = ({ children }: { children: string }) => (
  <kbd class="ir-key" aria-hidden="true">
    {children}
  </kbd>
);
interface Face {
  key: string;
  art: EmblemId;
  grade?: Grade;
  name: string;
  kind: string;
  lines: readonly string[];
  foot?: ComponentChildren;
  /** This one is on already. */
  own?: boolean;
}

const Card = ({ f, i, on, take, look, verb }: { f: Face; i: number; on: boolean; take(): void; look(): void; verb: string }) => (
  <button type="button" class="ic-card ir-plate ir-tips" data-on={on || undefined} data-grade={f.grade} data-own={f.own || undefined} data-first={on || undefined} onFocus={look} onClick={take}>
    <span class="ic-seal">
      <Engraved id={f.art} />
    </span>
    <b class="ir-head">{f.name}</b>
    <small>{f.kind}</small>
    <span class="ic-lines">
      {f.lines.map((l) => (
        <span key={l}>{l}</span>
      ))}
    </span>
    {f.foot && <em>{f.foot}</em>}
    <span class="ic-take" aria-hidden="true">
      <Key>{keyName('use') || 'Enter'}</Key>
      {verb}
    </span>
    {i < 9 && <i class="ic-n">{i + 1}</i>}
  </button>
);

/** A page of cards over a world that waits. */
const Table = ({ g, title, sub, faces, at, look, take, verb, more, quick, children }: { g: Play; title: string; sub?: string; faces: readonly Face[]; at: number; look(i: number): void; take(i: number): void; verb: string; more?: string; quick?: string; children?: ComponentChildren }) => {
  const box = useRef<HTMLElement>(null);
  const x = screen.value.choice;
  // Keys, the pointer and a gamepad all mean the same one: it has the focus. Where the page itself puts it says nothing of what somebody wants:
  // heard as a wish, a late one would call the card before back, that one this one again, and the page would never come to an end.
  const own = useRef(false);
  useLayoutEffect(() => {
    own.current = true;
    box.current?.querySelector<HTMLElement>('.ic-card[data-on]')?.focus({ preventScroll: true });
    own.current = false;
  }, [at, faces.map((f) => f.key).join()]);
  return (
    <section ref={box} class="ic-table" data-over data-many={faces.length > 4 || undefined} data-two={faces.length === 2 || undefined} role="dialog" aria-label={title}>
      <header class="ir-grow">
        <h2 class="ir-title">{title}</h2>
        <hr class="ir-rule" />
        {sub && <p>{sub}</p>}
      </header>
      <div class="ic-row ir-grow">
        {faces.map((f, i) => (
          <Card key={f.key} f={f} i={i} on={at === i} verb={verb} look={() => own.current || look(i)} take={() => take(i)} />
        ))}
      </div>
      <footer class="ir-grow">
        {g.touch.value ? (
          <span>{x.thumbs}</span>
        ) : (
          <>
            <span>
              <Key>{keyName('left') || '←'}</Key>
              <Key>{keyName('right') || '→'}</Key>
              {x.move}
            </span>
            <span>
              <Key>{keyName('use') || 'Enter'}</Key>
              {verb}
            </span>
            {quick && (
              <span>
                {faces.slice(0, 3).map((f, i) => (
                  <Key key={f.key}>{String(i + 1)}</Key>
                ))}
                {quick}
              </span>
            )}
          </>
        )}
        {more && <span>{more}</span>}
        {children}
      </footer>
    </section>
  );
};

/* ------------------------------------------------------------ what is offered in a run */

function faceOf(c: Choice, i: number): Face {
  const id = c.list[i]!;
  const w = things.value;
  const card = c.of === 'card';
  const grade = gradeOf(c.of, id);
  const have = c.have[i]!;
  const most = card ? CARDS[id as keyof typeof w.cards].most : 0;
  return {
    key: `${c.id} ${id}`,
    art: id,
    grade,
    name: card ? w.cards[id as keyof typeof w.cards][0] : w.relics[id as keyof typeof w.relics][0],
    kind: w.grades[grade],
    lines: linesOf(card ? cardText(w, id as keyof typeof w.cards, have + 1) : itemText(w, id as keyof typeof w.relics, c.of === 'item' ? have + 1 : 1)),
    foot:
      card && most > 1 && most < 9 ? (
        <i class="ic-pips" role="img" aria-label={screen.value.run.of(have, most)}>
          {Array.from({ length: most }, (_, k) => (
            <i key={k} data-is={k < have ? 'on' : k === have ? 'next' : undefined} />
          ))}
        </i>
      ) : have > 0 ? (
        w.offer.have(have)
      ) : undefined,
  };
}
const Refuse = ({ g }: { g: Play }) => (
  <button type="button" class="ir-btn" onClick={() => g.take(-1)}>
    {!g.touch.value && <Key>0</Key>}
    {things.value.offer.none}
  </button>
);
/** One of three, or one of many. */
export const Choose = ({ g, over }: { g: Play; over?: boolean }) => {
  const c = g.watch.choice.value;
  if (!c) return null;
  if (!over) return <Aside g={g} c={c} />;
  const x = screen.value.choice;
  return (
    <Table g={g} title={things.value.offer[c.of]} faces={c.list.map((_, i) => faceOf(c, i))} at={g.watch.at.value} look={(i) => (g.watch.at.value = i)} take={(i) => g.take(i)} verb={x.take} quick={x.once} more={c.more > 0 ? x.more(c.more) : undefined}>
      {c.of === 'scrap' && <Refuse g={g} />}
    </Table>
  );
};
/** With friends the fight goes on: small, at the side, with a clock, and never over the middle of the picture. */
const Aside = ({ g, c }: { g: Play; c: Choice }) => {
  const w = things.value.offer;
  const x = screen.value.choice;
  const at = g.watch.at.value;
  return (
    <section class="ic-aside ir-grow" data-many={c.list.length > 4 || undefined} role="group" aria-label={w[c.of]}>
      <h2 class="ir-head ir-over">{w[c.of]}</h2>
      {c.of !== 'scrap' && <i class="ic-clock" ref={g.ref('w-left')} aria-hidden="true" />}
      <div>
        {c.list.map((id, i) => {
          const f = faceOf(c, i);
          return (
            <button key={f.key} type="button" class="ic-small ir-row" data-on={at === i || undefined} data-grade={f.grade} tabIndex={-1} onPointerEnter={() => (g.watch.at.value = i)} onClick={() => g.take(i)}>
              <Token id={id} grade={f.grade!} />
              <span>
                <b class="ir-head">{f.name}</b>
                <span>{f.lines.join(' ')}</span>
              </span>
              {i < 9 && <Key>{String(i + 1)}</Key>}
            </button>
          );
        })}
      </div>
      <p class="ir-over">
        {g.touch.value ? (
          x.thumbs
        ) : (
          <>
            <Key>←</Key>
            <Key>→</Key>
            {x.move}
            <Key>Enter</Key>
            {x.take}
          </>
        )}
      </p>
      {c.more > 0 && <p class="ir-over">{x.more(c.more)}</p>}
      {c.of === 'scrap' && <Refuse g={g} />}
    </section>
  );
};

/* ------------------------------------------------------------ the two ways */

/** What stands for a way is what its own card shows. */
export const WAY_ART = {
  titan: 'aftershock', forgemaster: 'anvilsong', infernalist: 'bellows', plagueweaver: 'contagion', deadeye: 'ricochet', windrunner: 'tailwind', inquisitor: 'vigil', zealot: 'bloodtide',
  archon: 'twinlight', cryoarchitect: 'palisade', swarm: 'drill', striker: 'freefall', singularity: 'anchor', chronoblade: 'stillness', whirl: 'maelstrom', collector: 'reaping',
} as const satisfies Record<PathId, EmblemId>;

/** The stone of the two ways: one of them for the rest of the run. In the sanctuary they can be tried in turn. */
export const Ways = ({ g }: { g: Play }) => {
  const w = hall.value;
  const own = g.path.value;
  const all = pathsOf(g.cls.value);
  return (
    <Table
      g={g}
      title={w.way.title}
      sub={g.phase.value === 'haven' ? w.classes[g.cls.value].name : `${w.classes[g.cls.value].name}. ${w.way.text}`}
      faces={all.map((id) => ({ key: id, art: WAY_ART[id], name: w.paths[id][0], kind: own === id ? w.way.now : '', lines: linesOf(w.paths[id][1]), own: own === id }))}
      at={g.fork.value}
      look={(i) => (g.fork.value = i)}
      take={(i) => g.choose(all[i]!)}
      verb={w.way.take}
    >
      <button type="button" class="ir-btn" onClick={() => g.close()}>
        {!g.touch.value && <Key>Esc</Key>}
        {w.way.later}
      </button>
    </Table>
  );
};
