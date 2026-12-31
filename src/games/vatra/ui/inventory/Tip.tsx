import { useLayoutEffect, useRef } from 'preact/hooks';
import { places, sheet, tip, type Compared, type RowId } from '../../equipment/page';
import { FREEING, ashOf, thingOf } from '../../equipment/stash';
import { EMBERS, type EmberId, type Gear } from '../../equipment/types';
import type { Play } from '../../hud/play';
import { capName } from '../../player/keys';
import { ledger } from '../../progression/live';
import { changeText, emberText, tipKind, tipLines } from '../../words/gear';
import { bags, gear, gearName, hall } from '../../words/now';
import { By } from './Numbers';
import { Pic } from './bits';
import { markOf } from './desk';

/** Everything one thing is and gives. */
const About = ({ g, it, small, open }: { g: Play; it: Gear; small?: string; open?: boolean }) => {
  const w = gear.value;
  const t = tip(it, g.cls.value, ledger.value.gear);
  return (
    <div class="bi-about" data-rarity={it.rarity}>
      <header>
        <Pic id={it.base} />
        <div>
          {small && <small>{small}</small>}
          <h4 class="ir-head ir-rarity">{gearName(it)}</h4>
          <p class="bi-kind">{tipKind(w, t)}</p>
        </div>
      </header>
      <ul>
        {/* Lies it open with embers to choose from, they say already that a socket is free. */}
        {tipLines(w, t, (c) => hall.value.classes[c].name).filter((l) => !open || l.k !== 'hole').map((l, i) => (
          <li key={i} data-k={l.k} data-ember={l.ember} style={l.at === undefined ? undefined : { '--at': l.at }}>
            {l.text}
          </li>
        ))}
        {t.kept && <li data-k="kept">{w.kept}</li>}
      </ul>
    </div>
  );
};

/** In a list of their own they are only names: "Void". Here they need the word. */
const RESIST = new Set<RowId>(sheet({ cls: 'warrior', worn: {} }).filter((r) => r.group === 'resistances').map((r) => r.id));
/** What gets better and what worse, the most telling lines first. */
const Changes = ({ c }: { c: Compared }) => {
  const w = gear.value;
  const lines = c.lines.slice(0, 6);
  return (
    <div class="bi-changes">
      <h5 class="ir-sub">{w.against}</h5>
      <ul>
        {lines.map((l) => {
          const t = changeText(w, l);
          return (
            <li key={l.id}>
              <By better={t.better}>{t.value}</By>
              {RESIST.has(l.id) ? bags.value.resist(t.name) : t.name}
            </li>
          );
        })}
        {c.weight && <li>{w.heavier(w.weights[c.weight.now][0], w.weights[c.weight.then][0])}</li>}
        {c.powers.won.map((p) => (
          <li key={p}>
            <By better>{w.powers[p][0]}</By>
          </li>
        ))}
        {c.powers.lost.map((p) => (
          <li key={p}>
            <By better={false}>{w.powers[p][0]}</By>
          </li>
        ))}
        {c.off && <li>{w[c.off]}</li>}
        {!lines.length && !c.weight && !c.off && !c.powers.won.length && !c.powers.lost.length && <li>{w.same}</li>}
      </ul>
    </div>
  );
};

const Deed = ({ go, at, first, children }: { go(): void; at?: string; first?: boolean; children: string }) => (
  <button type="button" class="ir-btn quiet" data-first={first || undefined} onClick={go}>
    {at && (
      <kbd class="ir-key" aria-hidden="true">
        {capName(at)}
      </kbd>
    )}
    {children}
  </button>
);
/** What can be done with it. */
const Deeds = ({ g, it, worn }: { g: Play; it: Gear; worn: boolean }) => {
  const d = g.desk;
  const w = gear.value;
  const s = ledger.value.gear;
  const kept = s.kept.includes(it.id);
  const keys = !g.touch.value;
  const have = EMBERS.filter((e) => s.embers[e]);
  const hole = it.sockets.indexOf(null);
  return (
    <div class="bi-deeds">
      <Deed first go={() => d.act()} at={keys ? 'KeyE' : undefined}>
        {worn ? w.strip : w.wear}
      </Deed>
      {!worn && (
        <>
          <Deed go={() => d.keep(it.id)} at={keys ? 'KeyF' : undefined}>
            {kept ? w.unkeep : bags.value.mark}
          </Deed>
          {!kept && (
            <Deed go={() => d.breakUp(it.id)} at={keys ? 'KeyX' : undefined}>
              {w.salvage(ashOf(it))}
            </Deed>
          )}
        </>
      )}
      {it.sockets.map((e, i) =>
        e ? (
          <div key={i} class="bi-set">
            <Pic id={e} />
            <span>{w.embers[e].name}</span>
            <Deed go={() => d.free(it.id, i)}>{w.free(FREEING)}</Deed>
          </div>
        ) : null,
      )}
      {hole >= 0 && have.length > 0 && (
        <div class="bi-set">
          <span>{w.set}</span>
          {have.map((q) => (
            <button key={q} type="button" class="ir-slot quiet" aria-label={`${w.set}: ${w.embers[q].name}`} title={w.embers[q].name} onClick={() => d.set(it.id, hole, q)}>
              <Pic id={q} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const Ember = ({ id }: { id: EmberId }) => {
  const w = gear.value;
  return (
    <div class="bi-about">
      <header>
        <Pic id={id} />
        <div>
          <h4 class="ir-head">{w.embers[id].name}</h4>
          <p class="bi-kind">{w.stone}</p>
        </div>
      </header>
      <ul>
        <li>
          {w.slots.main}, {w.slots.off.toLowerCase()}: {emberText(w, id, true)}
        </li>
        <li>
          {bags.value.places}: {emberText(w, id, false)}
        </li>
      </ul>
    </div>
  );
};

/** Pixels between a thing and what is said about it, and to the edge of the screen. */
const [GAP, EDGE] = [12, 10];
/** Beside its thing and never off the screen. Lies open it has buttons, and under a thumb it comes up from below. */
export const Tip = ({ g }: { g: Play }) => {
  const d = g.desk;
  const box = useRef<HTMLDivElement>(null);
  const spot = d.spot.value;
  const it = d.thing.value;
  const open = d.open.value;
  const touch = d.by.value === 'touch';
  const mark = spot && markOf(spot);
  const w = gear.value;
  const place = spot && 'worn' in spot ? places(d.who.value.worn, g.cls.value).find((p) => p.slot === spot.worn) : null;
  const shown = !!spot && !d.drag.value && !d.ask.value && (open || !touch || (!it && 'worn' in spot)) && !d.mate.value;
  useLayoutEffect(() => {
    const el = box.current;
    const at = el?.closest('[data-over]')?.querySelector(`[data-spot="${mark}"]`);
    // Under a thumb only what has something to choose comes up from below. An empty place is told of beside it.
    if (!el || !at || el.dataset.sheet !== undefined) return;
    // Below the bar with the pages.
    const [a, all] = [at.getBoundingClientRect(), el.parentElement!.querySelector('.bi-frame')!.getBoundingClientRect()];
    // One card under the other hides less of the hero. Side by side only where they would be too high.
    delete el.dataset.row;
    if (el.offsetHeight > all.height - EDGE * 2) el.dataset.row = '';
    const b = el.getBoundingClientRect();
    // The bag itself stays free: from cell to cell one sees what comes next.
    const plate = at.closest('.bi-side.right')?.getBoundingClientRect() ?? a;
    // To the side where there is room. Above or below only where there is none on either side.
    const [right, left] = [all.right - a.right - GAP - EDGE, plate.left - all.left - GAP - EDGE];
    const side = b.width <= left && (b.width > right || a.left + a.width / 2 > (all.left + all.right) / 2);
    let x = side ? plate.left - GAP - b.width : a.right + GAP;
    let y = a.top + a.height / 2 - Math.min(b.height / 2, 110);
    if (b.width > left && b.width > right) [x, y] = [a.left + a.width / 2 - b.width / 2, all.bottom - a.bottom > b.height + GAP ? a.bottom + GAP : a.top - GAP - b.height];
    const keep = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));
    const page = el.parentElement!.getBoundingClientRect();
    el.style.left = `${keep(x, all.left + EDGE, all.right - EDGE - b.width) - page.left}px`;
    el.style.top = `${keep(y, all.top + EDGE, all.bottom - EDGE - b.height) - page.top}px`;
  });
  useLayoutEffect(() => {
    if (!open) return;
    const was = document.activeElement as HTMLElement | null;
    if (d.by.peek() !== 'mouse') box.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
    return () => {
      if (d.by.peek() !== 'mouse' && was?.isConnected) was.focus({ preventScroll: true });
    };
  }, [open, mark]);
  if (!shown) return null;
  if (!it && !('ember' in spot)) {
    if (!place) return null;
    return (
      <div ref={box} class="bi-tip" role="status">
        <div class="bi-card ir-plate ir-grow">
          <p class="bi-kind">{w.slots[place.slot]}</p>
          <p>{place.shut === 'never' ? w.never : place.shut === 'hands' ? w.hands : bags.value.free}</p>
        </div>
      </div>
    );
  }
  const change = d.change.value;
  const old = change?.old;
  return (
    <div ref={box} class="bi-tip" data-open={open || undefined} data-sheet={touch || undefined} data-modal={open || undefined} role={open ? 'dialog' : 'status'} aria-label={it ? gearName(it) : undefined}>
      <div class="bi-card ir-plate ir-grow">
        {it ? <About g={g} it={it} small={'worn' in spot ? bags.value.now : undefined} open={open && EMBERS.some((e) => ledger.value.gear.embers[e])} /> : <Ember id={(spot as { ember: EmberId }).ember} />}
        {place?.shut && <p class="bi-note">{w.hands}</p>}
        {change && <Changes c={change} />}
        {open && it && <Deeds g={g} it={it} worn={'worn' in spot} />}
      </div>
      {old && (
        <div class="bi-card bi-old ir-plate ir-grow">
          <About g={g} it={old} small={bags.value.now} />
        </div>
      )}
    </div>
  );
};

/** What is asked before something dear is gone. */
export const Ask = ({ g, all }: { g: Play; all: (rarity: Gear['rarity']) => { n: number; ash: number } }) => {
  const d = g.desk;
  const a = d.ask.value;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!a) return;
    const was = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
    return () => void (was?.isConnected && was.focus({ preventScroll: true }));
  }, [a]);
  if (!a) return null;
  const b = bags.value.asks;
  const w = gear.value;
  const it = 'id' in a ? thingOf(ledger.value.gear, a.id) : null;
  const sum = a.what === 'all' ? all(a.rarity) : null;
  return (
    <div class="bi-veil" onClick={(e) => e.target === e.currentTarget && d.back()}>
      <div ref={box} class="bi-ask ir-plate ir-tips ir-grow" role="alertdialog" data-modal aria-label={bags.value.break}>
        {a.what === 'set' && it ? (
          <>
            <p class="ir-text">{b.set}</p>
            <div class="bi-which">
              {it.sockets.map((e, i) => (
                <button key={i} type="button" class="ir-btn quiet" onClick={() => d.yes(i)}>
                  {e && <Pic id={e} />}
                  {e && w.embers[e].name}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p class="ir-text">
              {a.what === 'all' && sum ? `${w.salvageAll[a.rarity]}? ${b.all(sum.n, sum.ash)}` : it ? b.one(gearName(it), ashOf(it)) : ''} {a.what === 'all' && b.rest} {it?.sockets.some(Boolean) && b.stones}
            </p>
            <button type="button" class="ir-btn quiet" onClick={() => d.yes()}>
              {b.yes}
            </button>
          </>
        )}
        <button type="button" class="ir-btn quiet" data-first onClick={() => d.back()}>
          {b.no}
        </button>
      </div>
    </div>
  );
};
