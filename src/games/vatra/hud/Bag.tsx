import type { ComponentChildren } from 'preact';
import { CARDS } from '../items/cards';
import { GRADES, ITEMS, SHARDS } from '../items/items';
import { Button, Panel } from '../ui/bits';
import { cardText, itemName, itemText } from '../words/items';
import { sealText } from '../words/modes';
import { hall, modes, screen, things } from '../words/now';
import type { EmblemId } from './emblems/art';
import { Emblem, Token } from './emblems/Emblem';
import type { Play } from './play';
import { gradeOfThing, type Carried } from './satchel';

export const Cross = () => (
  <svg class="va-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M4.500 2L12 9.500 19.500 2 22 4.500 14.500 12 22 19.500 19.500 22 12 14.500 4.500 22 2 19.500 9.500 12 2 4.500z" />
  </svg>
);
export const Shut = ({ g }: { g: Play }) => (
  <Button class="va-back" label={hall.value.room.close} onClick={() => g.back()}>
    <Cross />
  </Button>
);

const Row = ({ id, grade, name, n, children }: { id: EmblemId; grade: (typeof GRADES)[number]; name: string; n: number; children: ComponentChildren }) => (
  <li>
    <Token id={id} grade={grade} n={n} />
    <span>
      <b>{name}</b>
      <small data-grade={grade}>{things.value.grades[grade]}</small>
      {children}
    </span>
  </li>
);
const Items = ({ list }: { list: Carried }) => {
  const w = things.value;
  return (
    <ul class="vb-list">
      {list.map(([id, n]) => (
        <Row key={id} id={id} grade={ITEMS[id].grade} name={itemName(w, id)} n={n}>
          {itemText(w, id, n)}
        </Row>
      ))}
    </ul>
  );
};

/** Everything a run has brought so far, with what it does. */
export const Bag = ({ g }: { g: Play }) => {
  const x = screen.value.bag;
  const w = things.value;
  const { items, foeItems, shards, cards, status } = g.watch;
  const seals = status.value?.seals ?? [];
  const own = [...cards.value].sort((a, b) => GRADES.indexOf(CARDS[b[0]].grade) - GRADES.indexOf(CARDS[a[0]].grade));
  const total = items.value.reduce((n, [, k]) => n + k, 0);
  return (
    <Panel over class="vb-page vb-bag" label={x.title}>
      <header>
        <h2>{x.title}</h2>
        <Shut g={g} />
      </header>
      <div class="vb-cols" tabIndex={-1}>
        <section>
          <h3>
            <Emblem id="mark:satchel" />
            {x.items}
            {total > 0 && <span>{x.many(total)}</span>}
          </h3>
          {items.value.length ? <Items list={items.value} /> : <p>{x.none}</p>}
          {shards.value.some(Boolean) && (
            <ul class="vb-shards" aria-label={x.shards}>
              {SHARDS.map((id, i) =>
                shards.value[i] ? (
                  <li key={id}>
                    <Token id={id} grade={gradeOfThing(id)} label={itemName(w, id)} n={shards.value[i]} />
                    {itemName(w, id)}
                  </li>
                ) : null,
              )}
            </ul>
          )}
        </section>
        <section>
          <h3>
            <Emblem id="mark:cards" />
            {x.cards}
          </h3>
          {own.length ? (
            <ul class="vb-list">
              {own.map(([id, n]) => (
                <Row key={id} id={id} grade={CARDS[id].grade} name={w.cards[id][0]} n={n}>
                  {cardText(w, id, n)}
                </Row>
              ))}
            </ul>
          ) : (
            <p>{x.noCards}</p>
          )}
          {seals.length > 0 && (
            <>
              <h3>{x.seals}</h3>
              <ul class="vb-list">
                {seals.map((s) => (
                  <li key={s}>
                    <Emblem id={`seal:${s}`} />
                    <span>
                      <b>{modes.value.seals[s][0]}</b>
                      {sealText(modes.value, s)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {foeItems.value.length > 0 && (
            <>
              <h3>
                <Emblem id="mark:foes" />
                {x.foes}
              </h3>
              <Items list={foeItems.value} />
            </>
          )}
        </section>
      </div>
    </Panel>
  );
};
