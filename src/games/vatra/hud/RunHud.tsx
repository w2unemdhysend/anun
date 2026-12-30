import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { CARDS } from '../items/cards';
import { CHESTS } from '../items/economy';
import { GRADES, ITEMS, type Grade } from '../items/items';
import { sealGain } from '../modes/seals';
import { cardText, itemName, itemText } from '../words/items';
import { hall, modes, screen, things } from '../words/now';
import { gradeOf, type Choice } from './choice';
import { Portrait } from './bits';
import { Emblem, Token } from './emblems/Emblem';
import type { EmblemId } from './emblems/art';
import type { Mark } from './marks';
import { biomeName } from './names';
import type { Play } from './play';
import { fold, gradeOfThing } from './satchel';
import type { Note, Stall, Status } from './watch';

export const Key = ({ children }: { children: string }) => <kbd aria-hidden="true">{children}</kbd>;
export const Souls = ({ n, poor }: { n: number; poor?: boolean }) => (
  <span class="vr-souls" data-poor={poor || undefined}>
    <Emblem id="mark:souls" label={things.value.souls} />
    {n}
  </span>
);
const CHEST = ['chest', 'casket', 'coffer'] as const;
export const standEmblem = (kind: Extract<Stall, { of: 'stand' }>['kind'], size = 0): EmblemId => `fixture:${kind === 'chest' ? CHEST[size as 0 | 1 | 2] : kind}`;

/* ------------------------------------------------------------ the module */

/** What one does right now, as short as it goes. */
const goalLine = (s: Status): string => (s.goal === 'seek' ? hall.value.hud.find(hall.value.foes[s.master]) : modes.value.goals[s.goal]);
/** The state of the module: name, task, and whatever of it can be counted. */
export const Board = ({ g }: { g: Play }) => {
  const s = g.watch.status.value;
  const { ref } = g;
  if (!s) return <Laid g={g} />;
  const w = modes.value;
  const x = screen.value.run;
  const { module, goal } = s;
  const counts = s.all > 0;
  const place = module === 'drift' ? w.segment(s.segment + 1) : module === 'gauntlet' ? (s.wave > 0 ? w.wave(s.wave) : '') : counts ? x.of(((s.wave - 1) % s.all) + 1, s.all) : s.step > 0 ? x.step(s.step + 1) : '';
  return (
    <section class="vr-board" aria-label={w.modules[module][0]}>
      <header>
        <Emblem id={`module:${module}`} />
        <b>{w.modules[module][0]}</b>
        {place && <span>{place}</span>}
        {s.loop > 0 && (
          <span class="loop">
            <Emblem id="way:loop" />
            {x.loop(s.loop)}
          </span>
        )}
      </header>
      <p>{goalLine(s)}</p>
      {(s.charging || goal === 'hold') && (
        <div class="vr-charge" data-out={!s.safe || undefined}>
          <i ref={ref('w-charge')} role="img" aria-label={w.charge} />
          <b ref={ref('w-charged')} />
          {s.living > 1 && <span>{w.inside(s.inside, s.living)}</span>}
        </div>
      )}
      {goal === 'wave' && s.foes > 0 && (
        <p class="vr-count">
          <Emblem id="mark:foes" label={w.left} />
          {s.foes}
        </p>
      )}
      {s.left > 0 && goal !== 'hold' && (
        <p class="vr-count">
          <Emblem id="mark:time" />
          {goal === 'cross' ? `${s.left}` : x.starts(s.left)}
        </p>
      )}
      {module === 'drift' && (
        <p class="vr-count">
          <Emblem id="module:masters" />
          {w.gate(s.gate)}
        </p>
      )}
      {module === 'drift' && s.next && (goal === 'reach' || goal === 'cross') && (
        <p class="vr-count">
          <Emblem id="mark:land" label={w.next} />
          {biomeName(s.next)}
        </p>
      )}
      {s.hazard && (
        <p class="vr-count">
          <Emblem id={`mark:${s.hazard}`} label={x.trap} />
          {w.hazards[s.hazard][0]}
        </p>
      )}
      <footer>
        <span class="vr-time" ref={ref('w-time')} />
        <span class="vr-heat" ref={ref('w-heats')} title={x.heat}>
          <span class="va-sr">{x.heat}</span>
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} />
          ))}
          <b ref={ref('w-heat')} />
        </span>
        {s.seals.map((q) => (
          <Emblem key={q} id={`seal:${q}`} label={w.seals[q][0]} />
        ))}
      </footer>
    </section>
  );
};
/** In the sanctuary: what lies in the altar, so that friends see it from wherever they stand. */
const Laid = ({ g }: { g: Play }) => {
  const { desk } = g.state.value;
  const w = modes.value;
  const x = screen.value.run;
  const night = desk.module === 'night';
  return (
    <section class="vr-board laid" data-lit={desk.lit || undefined} aria-label={x.laid}>
      <header>
        <Emblem id={`module:${desk.module}`} />
        <b>{w.modules[desk.module][0]}</b>
      </header>
      {!night && (
        <p>
          {biomeName(desk.stone.biome)} <b>{desk.stone.tier}</b>
        </p>
      )}
      <footer>
        <span class="vr-lit">{desk.lit ? x.lit : x.unlit}</span>
        {!night && desk.seals.map((q) => <Emblem key={q} id={`seal:${q}`} label={w.seals[q][0]} />)}
        {!night && sealGain(desk.seals) > 0 && <b class="gain">+{Math.round(sealGain(desk.seals) * 100)}%</b>}
      </footer>
    </section>
  );
};

/* ------------------------------------------------------------ souls and the satchel */

export const Wallet = ({ g }: { g: Play }) => {
  const w = things.value;
  const { ref } = g;
  return (
    <span class="vr-wallet">
      <Emblem id="mark:souls" label={w.souls} />
      <b ref={ref('w-souls')} />
      {g.watch.keys.value > 0 && (
        <>
          <Emblem id="mark:keys" label={w.keys} />
          <b ref={ref('w-keys')} />
        </>
      )}
    </span>
  );
};
/** The satchel in a few rows. What does not fit is a number, and the page behind it shows everything. */
export const Strip = ({ g, room }: { g: Play; room: number }) => {
  const all = g.watch.items.value;
  const w = things.value;
  if (!all.length) return null;
  const { shown, rest } = fold(all, room);
  return (
    <ul class="vr-strip" aria-label={screen.value.bag.items}>
      {shown.map(([id, n]) => (
        <li key={id} title={`${itemName(w, id)}. ${itemText(w, id, n)}`}>
          <Token id={id} grade={ITEMS[id].grade} label={itemName(w, id)} n={n} />
        </li>
      ))}
      <li>
        <button type="button" class="vr-more quiet" tabIndex={-1} aria-label={screen.value.run.whole} onClick={() => g.open('bag')}>
          {rest > 0 ? screen.value.run.fold(rest) : <Emblem id="mark:satchel" />}
          <Key>B</Key>
        </button>
      </li>
    </ul>
  );
};

/* ------------------------------------------------------------ in front of something */

const Bid = ({ g, children, poor }: { g: Play; children: ComponentChildren; poor?: boolean }) => (
  <button type="button" class="vh-near quiet" data-poor={poor || undefined} tabIndex={-1} onClick={() => g.controls.tap('use')}>
    <Key>E</Key>
    {children}
  </button>
);
/** The two likeliest grades of a chest and what else may be in it, in words. */
function oddsOf(size: 0 | 1 | 2): string {
  const w = things.value.grades;
  const sorted = GRADES.filter((g) => CHESTS[size]![g] > 0).sort((a, b) => CHESTS[size]![b] - CHESTS[size]![a]);
  return screen.value.stand.odds(w[sorted[0]!].toLowerCase(), sorted.slice(1).map((g) => w[g].toLowerCase()).join(', '));
}
/** What stands in front of the hero, what it holds and what it costs. */
export const Before = ({ g }: { g: Play }) => {
  const s = g.watch.stall.value;
  const w = things.value;
  const x = screen.value.stand;
  if (!s) return null;
  if (s.of === 'device')
    return (
      <div class="vr-before">
        <Bid g={g}>
          <Emblem id="mark:device" />
          {g.watch.status.value?.module === 'gauntlet' ? modes.value.begin : modes.value.call}
        </Bid>
      </div>
    );
  const { kind, item, cost, can } = s;
  const grade = item && ITEMS[item].grade;
  const does = kind === 'chest' ? (s.key ? w.unlock : x.open) : kind === 'scrapper' ? w.scrap : kind === 'printer' ? w.print(itemName(w, item!)) : w.take(itemName(w, item!));
  return (
    <div class="vr-before" data-of={kind}>
      <div class="vr-ware">
        {item ? <Token id={item} grade={grade!} /> : <Emblem id={standEmblem(kind, s.size)} />}
        <div>
          <h3>{item ? itemName(w, item) : kind === 'chest' ? w.chests[s.size] : w[kind]}</h3>
          {item && <small data-grade={grade!}>{w.grades[grade!]}</small>}
          <p>{item ? itemText(w, item, 1) : kind === 'chest' ? (s.list ? x.choice : oddsOf(s.size)) : w.gives}</p>
          {item && s.have > 0 && <p class="dim">{x.have(s.have)}</p>}
          {kind === 'printer' && <p class={can ? 'dim' : 'poor'}>{w.needs}</p>}
          {s.many && <p class="dim">{cost ? x.shop : x.one}</p>}
        </div>
      </div>
      <Bid g={g} poor={!can}>
        {does}
        {(kind === 'chest' || kind === 'stall') && cost > 0 && <Souls n={cost} poor={!can} />}
        {s.key && <Emblem id="mark:keys" />}
      </Bid>
    </div>
  );
};

/* ------------------------------------------------------------ choosing */

const One = ({ g, c, i, first }: { g: Play; c: Choice; i: number; first: boolean }) => {
  const id = c.list[i]!;
  const w = things.value;
  const card = c.of === 'card';
  const grade: Grade = gradeOf(c.of, id);
  const have = c.have[i]!;
  const name = card ? w.cards[id as keyof typeof w.cards][0] : w.relics[id as keyof typeof w.relics][0];
  const text = card ? cardText(w, id as keyof typeof w.cards, have + 1) : itemText(w, id as keyof typeof w.relics, c.of === 'item' ? have + 1 : 1);
  const most = card ? CARDS[id as keyof typeof w.cards].most : 0;
  return (
    <button type="button" class="vr-card quiet" data-grade={grade} data-first={first || undefined} data-on={g.watch.at.value === i || undefined} tabIndex={0} onFocus={() => (g.watch.at.value = i)} onClick={() => g.take(i)}>
      <Token id={id} grade={grade} />
      <small data-grade={grade}>{w.grades[grade]}</small>
      <b>{name}</b>
      <span>{text}</span>
      <em>
        {card && most < 9 ? (
          <i class="vr-pips" role="img" aria-label={screen.value.run.of(have, most)}>
            {Array.from({ length: most }, (_, k) => (
              <i key={k} data-is={k < have ? 'on' : k === have ? 'next' : undefined} />
            ))}
          </i>
        ) : have > 0 ? (
          w.offer.have(have)
        ) : (
          ''
        )}
      </em>
      {i < 9 && <Key>{String(i + 1)}</Key>}
    </button>
  );
};
/** One of three, or one of many. Alone it is a page over a world that waits; with friends it stands in the middle of the fight and has a clock. */
export const Choose = ({ g, over }: { g: Play; over?: boolean }) => {
  const c = g.watch.choice.value;
  const box = useRef<HTMLDivElement>(null);
  // A page of its own begins at the best card, for the gamepad and for whoever listens to the page.
  useEffect(() => {
    if (over) box.current?.querySelector<HTMLElement>('.vr-card[data-on], .vr-card')?.focus({ preventScroll: true });
  }, [c?.id, over]);
  if (!c) return null;
  const w = things.value.offer;
  const x = screen.value.choice;
  return (
    <div ref={box} class="vr-choose" data-over={over || undefined} data-many={c.list.length > 4 || undefined} role={over ? 'dialog' : 'group'} aria-label={w[c.of]}>
      <h2>{w[c.of]}</h2>
      {!over && c.of !== 'scrap' && <i class="vr-clock" ref={g.ref('w-left')} aria-hidden="true" />}
      <div>
        {c.list.map((id, i) => (
          <One key={`${c.id} ${id}`} g={g} c={c} i={i} first={!i} />
        ))}
      </div>
      <p>
        {c.of === 'scrap' && (
          <button type="button" class="va-btn quiet" onClick={() => g.take(-1)}>
            <Key>0</Key>
            {w.none}
          </button>
        )}
        <span>{g.touch.value ? x.thumbs : x.hint}</span>
        {c.more > 0 && <span>{x.more(c.more)}</span>}
      </p>
    </div>
  );
};

/* ------------------------------------------------------------ what has just come */

const NoteLine = ({ g, n }: { g: Play; n: Note }) => {
  const w = things.value;
  const x = screen.value.note;
  const who = (id: number): string => g.heroes.value.find((h) => h.id === id)?.name ?? '';
  const mine = 'by' in n && n.by === g.state.value.seat;
  if (n.of === 'turn')
    return (
      <li>
        <Token id={n.to} grade={gradeOfThing(n.to)} />
        <span>
          <b>{itemName(w, n.to)}</b>
          {w.printed(itemName(w, n.from), itemName(w, n.to))}
        </span>
      </li>
    );
  if (n.of === 'card')
    return (
      <li>
        <Token id={n.id} grade={CARDS[n.id].grade} />
        <span>
          <b>{w.cards[n.id][0]}</b>
          {x.card(who(n.by))}
        </span>
      </li>
    );
  const { grade } = ITEMS[n.id];
  return (
    <li data-of={n.of}>
      <Token id={n.id} grade={grade} n={n.of === 'item' ? n.have : undefined} />
      <span>
        <small>{n.of === 'foes' ? x.foes : mine || g.heroes.value.length < 2 ? w.grades[grade] : x.by(who(n.by))}</small>
        <b>{itemName(w, n.id)}</b>
        {itemText(w, n.id, n.of === 'item' ? n.have : 1)}
      </span>
    </li>
  );
};
export const Notes = ({ g }: { g: Play }) => (
  <ul class="vr-notes" role="log" aria-live="polite">
    {g.watch.notes.value.map((n) => (
      <NoteLine key={n.n} g={g} n={n} />
    ))}
  </ul>
);

/* ------------------------------------------------------------ who has fallen */

export const Down = ({ g }: { g: Play }) => {
  const f = g.watch.fallen.value;
  if (!f) return null;
  const x = screen.value.down;
  return (
    <section class="vr-down" role="status" data-how={f.how}>
      <span class="vr-ring" ref={g.ref('w-raise')}>
        <Emblem id={f.how === 'raised' ? 'mark:raise' : f.how === 'back' ? 'way:home' : 'mark:fallen'} />
      </span>
      <h2>{x.title}</h2>
      <p>{f.how === 'raised' ? x.raised : f.how === 'back' ? (f.left ? x.alone(f.left) : x.begs) : f.how === 'nobody' ? (g.heroes.value.length > 1 ? x.nobody : '') : x.waits}</p>
      {f.how === 'waits' && <p class="dim">{x.alone(f.left)}</p>}
      {f.can && (
        <button type="button" class="vh-near quiet" tabIndex={-1} onClick={() => g.controls.tap('use')}>
          <Key>E</Key>
          {x.press}
        </button>
      )}
    </section>
  );
};

/* ------------------------------------------------------------ signs in the world */

const Sign = ({ g, m }: { g: Play; m: Mark }) => {
  const x = screen.value.marks;
  const w = modes.value.ways;
  switch (m.of) {
    case 'price':
      if (m.kind === 'printer' || m.kind === 'scrapper') return <Emblem id={standEmblem(m.kind)} label={things.value[m.kind]} />;
      return (
        <>
          {m.item && <Token id={m.item} grade={gradeOfThing(m.item)} label={itemName(things.value, m.item)} />}
          {m.cost ? <Souls n={m.cost} poor={m.poor} /> : !m.item && <b>{screen.value.stand.free}</b>}
        </>
      );
    case 'way':
      return (
        <>
          <Emblem id={`way:${m.kind}`} />
          <span>
            <b>{w[m.kind][0]}</b>
            {m.near && <small>{w[m.kind][1]}</small>}
          </span>
          {m.all > 1 && <em data-full={m.in === m.all || undefined}>{x.waits(m.in, m.all)}</em>}
        </>
      );
    case 'goal':
      return <Emblem id={m.what === 'device' ? 'mark:device' : 'way:on'} label={m.what === 'device' ? x.device : x.way} />;
    default:
      return (
        <>
          <span class="vr-ring" ref={g.ref(`w-raise${m.id.slice(1)}`)}>
            <Portrait cls={m.cls} />
          </span>
          <span>
            <b>{m.name}</b>
            <small>{screen.value.down.stand}</small>
          </span>
          <em ref={g.ref(`w-wait${m.id.slice(1)}`)} />
        </>
      );
  }
};
/** Signs over things in the world. ./watch.ts moves them. */
export const Marks = ({ g }: { g: Play }) => (
  <>
    {g.watch.marks.value.map((m) => (
      <div key={m.id} class={`vr-mark ${m.of}`} data-way={m.of === 'way' ? m.kind : undefined} ref={g.ref(`m-${m.id}`)}>
        <div>
          <Sign g={g} m={m} />
        </div>
        <i class="vr-arrow" hidden ref={g.ref(`a-${m.id}`)} />
      </div>
    ))}
  </>
);
