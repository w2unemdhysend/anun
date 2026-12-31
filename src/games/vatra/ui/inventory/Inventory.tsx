import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { fits, isBase, placesOf } from '../../equipment/bases';
import { better, places, type PlaceView } from '../../equipment/page';
import { ashOf, isKept, PLACES, salvageOf, sorted, type Order } from '../../equipment/stash';
import { EMBERS, RARITIES, type Gear, type GearSlot, type Worn } from '../../equipment/types';
import { Cross, Relics } from '../../hud/Bag';
import { Portrait } from '../../hud/bits';
import { Engraved } from '../../hud/emblems/Emblem';
import type { Play } from '../../hud/play';
import { capName, keyName } from '../../player/keys';
import { ledger, sortGear } from '../../progression/live';
import { bags, gear, gearName, hall, screen } from '../../words/now';
import { again, hands, Hollow, Holes, Pic } from './bits';
import { DEEDS, type Desk, type Said } from './desk';
import { Numbers } from './Numbers';
import { Ask, Tip } from './Tip';

/** Six at the one side of the hero, five at the other: what one wears, and what one holds. */
const LEFT: readonly GearSlot[] = ['head', 'shoulders', 'chest', 'cloak', 'hands'];
const RIGHT: readonly GearSlot[] = ['main', 'off', 'belt', 'feet', 'ring1', 'ring2'];

/* ------------------------------------------------------------ around the hero */

const Place = ({ g, p, look }: { g: Play; p: PlaceView; look: boolean }) => {
  const w = gear.value;
  const d = g.desk;
  const it = p.gear;
  const name = w.slots[p.slot === 'ring2' ? 'ring1' : p.slot];
  const [moved, held] = [d.at(d.drag.value), d.held.value];
  const drags = d.drag.value;
  const lit = moved ? placesOf(moved.base).includes(p.slot) && fits(g.cls.value, moved.base) : (held || (drags && 'ember' in drags)) && !!it?.sockets.length;
  const text = [name, it ? `${gearName(it)}. ${w.rarities[it.rarity]}` : bags.value.free, p.shut === 'hands' ? bags.value.tucked : p.shut === 'never' && w.never].filter(Boolean).join('. ');
  return (
    <li data-slot={p.slot}>
      <button
        type="button"
        class="bi-place ir-slot quiet"
        aria-label={text}
        disabled={look}
        aria-disabled={p.shut === 'never' || undefined}
        title={look && it ? gearName(it) : undefined}
        data-rarity={it?.rarity}
        data-shut={p.shut ?? undefined}
        data-lit={lit || undefined}
        {...(look ? {} : hands(g, { worn: p.slot }))}
      >
        {it ? <Pic id={it.base} /> : <Hollow slot={p.slot} />}
        {it && <Holes g={it} />}
        {p.shut && <i class="bi-strike" aria-hidden="true" />}
      </button>
      <span aria-hidden="true">{name}</span>
    </li>
  );
};

/** The hero on the slab, who is drawn behind this by ./studio.ts, and the eleven places around them. */
const Stand = ({ g }: { g: Play }) => {
  const d = g.desk;
  const w = bags.value;
  const mate = d.mate.value;
  const them = mate === null ? null : g.heroes.value.find((h) => h.id === mate);
  const cls = them?.cls ?? g.cls.value;
  const worn: Worn = them ? (g.party.realm?.hero(them.id)?.worn ?? {}) : d.who.value.worn;
  const all = places(worn, cls);
  const win = useRef<HTMLDivElement>(null);
  const [alone, level] = [g.state.value.role === 'solo', g.booth.level.value];
  useLayoutEffect(() => {
    g.booth.window = win.current;
    return () => void (g.booth.window = null);
  }, []);
  const column = (list: readonly GearSlot[], side: string) => (
    <ul class={`bi-places ${side}`} aria-label={w.places}>
      {list.map((slot) => (
        <Place key={slot} g={g} p={all.find((p) => p.slot === slot)!} look={!!them} />
      ))}
    </ul>
  );
  const heft = them ? g.party.realm?.hero(them.id)?.dress.weight : g.heft.value;
  return (
    <section class="bi-stand" aria-label={w.places}>
      {column(LEFT, 'left')}
      <div
        ref={win}
        class="bi-hero"
        data-drop="hero"
        data-lit={(!!d.at(d.drag.value) && 'bag' in d.drag.value!) || undefined}
        role="img"
        aria-label={w.hero}
        onPointerDown={(e) => {
          if (e.button) return;
          d.open.value = false;
          d.by.value = e.pointerType === 'mouse' ? 'mouse' : 'touch';
          e.currentTarget.setPointerCapture(e.pointerId);
          g.booth.grab(e.clientX);
        }}
        onPointerMove={(e) => g.booth.pull(e.clientX, e.currentTarget.clientWidth)}
        onPointerUp={() => g.booth.let()}
        onPointerCancel={() => g.booth.let()}
        // A row that is wider than the screen would otherwise go along with the thumb.
        style={{ touchAction: 'none' }}
      />
      {column(RIGHT, 'right')}
      <footer class="bi-name">
        <b class="ir-head">{them ? them.name : hall.value.classes[cls].name}</b>
        <span>
          {them ? hall.value.classes[cls].name : w.level(level)}
          {them && heft && ` · ${w.weight.title}: ${gear.value.weights[heft][0].toLowerCase()}`}
        </span>
        {!alone && (
          <span class="bi-mates" role="group" aria-label={w.mates}>
            {g.heroes.value.map((h) => {
              const own = h.id === g.party.seat;
              const on = own ? mate === null : mate === h.id;
              return (
                <button key={h.id} type="button" class="bi-mate quiet" aria-pressed={on} aria-label={own ? w.own : `${w.mates}: ${h.name}`} title={own ? w.own : h.name} onClick={() => ((d.mate.value = own ? null : h.id), g.sound.ui('move'))}>
                  <Portrait cls={h.cls} />
                </button>
              );
            })}
          </span>
        )}
      </footer>
      {!alone && <Life g={g} />}
    </section>
  );
};
/** The fight goes on: how much health is left stands here in one thin line. */
const Life = ({ g }: { g: Play }) => (
  <p class="bi-life" data-low={g.booth.life.value < 0.35 || undefined}>
    <span class="ir-bar" style={{ '--v': g.booth.life.value }} />
    {bags.value.runs}
  </p>
);

/* ------------------------------------------------------------ the bag */

const Cell = ({ g, it, fit, finer, start }: { g: Play; it: Gear; fit: boolean; finer: boolean; start: boolean }) => {
  const d = g.desk;
  const w = gear.value;
  const s = ledger.value.gear;
  const [fresh, kept] = [d.fresh.value.has(it.id), isKept(s, it.id)];
  const drags = d.drag.value;
  const holding = !!d.held.value || (!!drags && 'ember' in drags);
  return (
    <button
      type="button"
      class="bi-cell quiet"
      aria-label={[gearName(it), w.rarities[it.rarity], fresh && bags.value.fresh, kept && w.kept, finer && screen.value.fight.better].filter(Boolean).join('. ')}
      data-rarity={it.rarity}
      data-start={start || undefined}
      data-other={!fit || undefined}
      data-lit={(holding && it.sockets.length > 0) || undefined}
      data-dim={(holding && !it.sockets.length) || undefined}
      data-gone={(drags && 'bag' in drags && drags.bag === it.id) || undefined}
      {...hands(g, { bag: it.id })}
    >
      <Pic id={it.base} />
      <Holes g={it} />
      {fresh && <i class="bi-new" aria-hidden="true" />}
      {kept && <i class="bi-kept" aria-hidden="true" />}
      {finer && <i class="bi-up" aria-hidden="true" />}
    </button>
  );
};

const ORDERS: readonly Order[] = ['rarity', 'slot', 'fresh'];
const Tools = ({ g }: { g: Play }) => {
  const d = g.desk;
  const w = gear.value;
  const s = ledger.value.gear;
  const [next, turn] = useState(0);
  return (
    <div class="bi-tools">
      <button
        type="button"
        class="ir-btn bi-sort quiet"
        aria-label={`${w.sort}. ${w.orders[ORDERS[next]!]}`}
        onClick={() => {
          // An order it is in already would do nothing.
          let i = next;
          while (i < next + 2 && sorted(ledger.peek().gear, ORDERS[i % 3]!).bag.every((q, k) => q === ledger.peek().gear.bag[k])) i++;
          sortGear(ORDERS[i % 3]!);
          turn((i + 1) % 3);
          g.sound.ui('move');
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 6H20M4 12H15M4 18H10M18 11V20M14.500 16.500L18 20 21.500 16.500" />
        </svg>
        <span>{w.sort}</span>
        <small>{w.orders[ORDERS[next]!]}</small>
      </button>
      <span class="bi-burn" role="group" aria-label={bags.value.break}>
        <span aria-hidden="true">{bags.value.break}</span>
        {RARITIES.map((r) => {
          const n = salvageOf(s, r).length;
          return (
            <button key={r} type="button" class="ir-btn quiet" data-rarity={r} aria-label={`${w.salvageAll[r]}. ${n}`} title={w.salvageAll[r]} disabled={!n} onClick={() => d.breakAll(r)}>
              <i aria-hidden="true" />
              {n}
            </button>
          );
        })}
      </span>
    </div>
  );
};

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
const Things = ({ g }: { g: Play }) => {
  const d = g.desk;
  const l = ledger.value;
  const { bag, embers } = l.gear;
  const w = gear.value;
  const who = d.who.value;
  const shards = sum(g.watch.shards.value);
  const cls = g.cls.value;
  return (
    <div class="bi-things">
      <Tools g={g} />
      <div class="bi-grid" data-drop="bag" role="group" aria-label={bags.value.bag}>
        {Array.from({ length: Math.max(PLACES, bag.length) }, (_, i) => {
          const it = bag[i];
          return it && isBase(it.base) ? <Cell key={i} start={!i} g={g} it={it} fit={fits(cls, it.base)} finer={fits(cls, it.base) && better(it, who)} /> : <i key={i} class="bi-cell" />;
        })}
      </div>
      <Foot g={g} said={d.said.value} />
      <div class="bi-embers" role="group" aria-label={w.stones}>
        {EMBERS.map((e) => {
          const n = embers[e] ?? 0;
          return (
            <button key={e} type="button" class="bi-ember ir-slot quiet" aria-label={`${w.embers[e].name}: ${n}`} aria-pressed={d.held.value === e} data-none={!n || undefined} {...hands(g, { ember: e })}>
              <Pic id={e} />
              <b class="ir-num" aria-hidden="true">
                {n}
              </b>
            </button>
          );
        })}
      </div>
      <dl class="bi-purse">
        <div title={bags.value.ash}>
          <dt>
            <Engraved id="mark:ash" label={bags.value.ash} />
          </dt>
          <dd class="ir-num">{l.bag.ash}</dd>
        </div>
        {shards > 0 && (
          <div title={bags.value.shards}>
            <dt>
              <Engraved id="ironshard" label={bags.value.shards} />
            </dt>
            <dd class="ir-num">{shards}</dd>
          </div>
        )}
        <div data-full={bag.length >= PLACES || undefined} title={bags.value.bag}>
          <dt>
            <Engraved id="mark:satchel" label={bags.value.bag} />
          </dt>
          <dd class="ir-num">{w.room(bag.length, PLACES)}</dd>
        </div>
      </dl>
    </div>
  );
};

/** One line that says what one holds, what has just happened or why nothing did. */
const Foot = ({ g, said }: { g: Play; said: (Said & { n: number }) | null }) => {
  const d = g.desk;
  const w = gear.value;
  const b = bags.value;
  const held = d.held.value;
  const text = held
    ? b.held(w.embers[held].name)
    : !said
      ? ledger.value.gear.bag.length
        ? ''
        : b.bare
      : said.what === 'gone'
        ? w.gone(said.things, said.ash)
        : said.what === 'only'
          ? w.only(classesOf(d, said.id).map((c) => hall.value.classes[c].name).join(', '))
          : b.said[said.what];
  return (
    <p class="bi-said" role="status" data-held={held ?? undefined}>
      {text}
      {held && (
        <button type="button" class="quiet" onClick={() => d.hold(held)}>
          {b.let}
        </button>
      )}
    </p>
  );
};
function classesOf(d: Desk, id: number) {
  const g = d.at({ bag: id });
  return g ? (Object.keys(hall.peek().classes) as (keyof typeof hall.value.classes)[]).filter((c) => fits(c, g.base)) : [];
}

/* ------------------------------------------------------------ which keys do what */

const Hints = ({ g }: { g: Play }) => {
  const d = g.desk;
  const w = gear.value;
  const b = bags.value;
  const by = d.by.value;
  if (by === 'touch') return null;
  const pad = by === 'pad';
  const spot = d.spot.value;
  const worn = !!spot && 'worn' in spot;
  const at = (what: string): string => (pad ? { act: 'A', break: 'X', keep: 'Y', more: 'RT', left: 'RS' }[what]! : capName(Object.entries(DEEDS).find(([, v]) => v === what)![0]));
  const hint = (keys: string[], text: string) => (
    <li>
      {keys.map((k) => (
        <kbd key={k} class="ir-key">
          {k}
        </kbd>
      ))}
      {text}
    </li>
  );
  return (
    <ul class="bi-hints" aria-hidden="true">
      {d.thing.value && (
        <>
          {hint([at('act')], worn ? w.strip : w.wear)}
          {!worn && hint([at('break')], b.break)}
          {!worn && hint([at('keep')], b.mark)}
          {hint([at('more')], b.more)}
        </>
      )}
      {hint(pad ? [at('left')] : [at('left'), at('right')], b.turn)}
      {hint([pad ? 'B' : 'Esc'], b.shut)}
    </ul>
  );
};

/* ------------------------------------------------------------ the page */

/** Everything one has: numbers at the left, the hero in the middle, the bag at the right. On a narrow screen the hero stands above, and the rest is a page each. */
export const Inventory = ({ g }: { g: Play }) => {
  const d = g.desk;
  const page = useRef<HTMLElement>(null);
  const w = bags.value;
  const tab = d.tab.value;
  const worn = ledger.value.gear;
  const things = tab === 'run' ? screen.value.bag.title : tab === 'numbers' ? w.numbers : w.bag;
  useEffect(() => {
    // Keys begin at the bag. A mouse finds its own way.
    if (d.by.peek() !== 'mouse' && d.by.peek() !== 'touch') page.current?.querySelector<HTMLElement>('.bi-grid [data-spot]')?.focus({ preventScroll: true });
    return () => {
      d.leave();
      g.booth.shut();
    };
  }, []);
  // Whatever has just changed places: the pointer is over something else now.
  useLayoutEffect(() => again(d, page.current), [worn]);
  return (
    <section
      ref={page}
      class="bi-page"
      data-over
      role="dialog"
      aria-label={w.pages.bag}
      data-by={d.by.value}
      data-tab={tab}
      data-mate={d.mate.value !== null || undefined}
      data-hurt={(g.state.value.role !== 'solo' && g.booth.hurt.value) || undefined}
      onPointerDown={(e) => {
        // A press beside everything puts away what lies open.
        if ((e.target as Element).closest('[data-spot], .bi-tip, .bi-veil')) return;
        d.open.value = false;
        // A mouse says itself when it leaves a thing, a thumb does not.
        if (e.pointerType !== 'mouse') d.look(null);
      }}
    >
      <div class="bi-frame ir-grow">
        <div class="bi-side left ir-plate">
          <Numbers g={g} />
        </div>
        <Stand g={g} />
        <div class="bi-side right ir-plate">
          <header>
            <h2 class="va-sr">{things}</h2>
            <nav role="tablist" aria-label={w.bag}>
              {(['gear', 'numbers', 'run'] as const).map((t) => (
                <button key={t} type="button" role="tab" class={`bi-tab quiet ${t}`} aria-selected={tab === t} onClick={() => ((d.tab.value = t), d.look(null), g.sound.ui('move'))}>
                  {t === 'numbers' ? w.short : t === 'gear' ? w.tabs.gear : <span data-short={w.lot}>{w.tabs.run}</span>}
                </button>
              ))}
            </nav>
            <button type="button" class="bi-shut quiet" aria-label={w.shut} title={`${w.shut} (${keyName('bag')})`} onClick={() => g.close()}>
              <Cross />
            </button>
          </header>
          {tab === 'run' ? (
            <div class="bi-run">
              <Relics g={g} />
            </div>
          ) : tab === 'numbers' ? (
            <Numbers g={g} />
          ) : (
            <Things g={g} />
          )}
        </div>
        <Hints g={g} />
      </div>
      <Tip g={g} />
      <Ask
        g={g}
        all={(rarity) => {
          const ids = salvageOf(worn, rarity);
          return { n: ids.length, ash: sum(worn.bag.filter((q) => ids.includes(q.id)).map(ashOf)) };
        }}
      />
    </section>
  );
};
