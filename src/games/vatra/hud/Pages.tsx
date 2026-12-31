import { useState } from 'preact/hooks';
import { calm, lang, patch, settings } from '../../../app/settings';
import { ITEMS } from '../items/items';
import type { ModuleId } from '../modes/modules';
import { Button, Panel } from '../ui/bits';
import { Sign } from '../ui/icons';
import { clockOf } from '../ui/pen';
import { forgeWords } from '../words/forge';
import { freshLine } from '../words/fresh';
import { itemName } from '../words/items';
import { bags, hall, modes, screen, things } from '../words/now';
import { keysOf } from '../player/keys';
import type { ActionId } from '../player/binds';
import { options } from '../words/options';
import { Portrait } from './bits';
import { Flip, Range } from '../ui/settings/rows';
import { Emblem, Token } from './emblems/Emblem';
import { Trouble } from './Menu';
import type { Play } from './play';
import { Prize } from './Prize';
import { carried } from './satchel';

/** So many lines of news can be read at a glance. */
const NEWS = 7;

/** What a hand has to know at once. Everything else is on the page of the keys. */
const KEYS: readonly (readonly [readonly ActionId[], ActionId])[] = [[['ahead', 'left', 'back', 'right'], 'ahead'], [['jump'], 'jump'], [['roll'], 'roll'], [['sprint'], 'sprint'], [['primary'], 'primary'], [['heavy'], 'heavy'], [['special'], 'special'], [['gift'], 'gift'], [['heal'], 'heal'], [['swift'], 'swift'], [['use'], 'use'], [['bag'], 'bag'], [['camera'], 'camera'], [['shoulder'], 'shoulder'], [['auto'], 'auto']];

const Volume = ({ of, name }: { of: 'music' | 'sfx'; name: string }) => {
  const s = settings.value;
  const v = (of === 'music' ? s.musicOff : s.sfxOff) ? 0 : s[of];
  return <Range name={name} value={v} low={0} high={1} step={0.05} set={(now) => patch(of === 'music' ? { music: now, musicOff: now === 0 } : { sfx: now, sfxOff: now === 0 })} />;
};

/** The pause: what one can do, and what one changes most often. The two large pages of settings are one step farther. */
export const Pause = ({ g }: { g: Play }) => {
  const w = hall.value;
  const x = options.value;
  const [sure, ask] = useState(false);
  const deep = g.phase.value !== 'haven';
  const bag = g.bag.value;
  const item = (name: string, go: () => void, cls = '') => (
    <button type="button" class={`ir-row ir-head quiet ${cls}`} onClick={go}>
      {name}
    </button>
  );
  return (
    <Panel over class="vh-pause vo-pause ir-grow" label={w.pause.title}>
      <nav>
        <h2 class="ir-title">{w.pause.title}</h2>
        {g.state.value.role !== 'solo' && <p class="ir-dim">{w.pause.runs}</p>}
        <button type="button" class="ir-row ir-head quiet" data-first onClick={() => g.close()}>
          {w.pause.on}
        </button>
        {item(bags.value.pages.bag, () => g.open('bag'))}
        {item(screen.value.book.title, () => g.open('book'))}
        {item(x.graphics, () => g.open('graphics'))}
        {item(x.controls, () => g.open('controls'))}
        {item(w.pause.friends, () => g.open('friends'))}
        {deep && g.leads && item(sure ? w.pause.sure : w.pause.home, () => (sure ? g.home() : ask(true)), sure ? 'vo-sure' : '')}
        {item(w.pause.leave, () => g.leave())}
      </nav>
      <section>
        <h3 class="ir-sub">{w.pause.options}</h3>
        <Volume of="music" name={w.settings.music} />
        <Volume of="sfx" name={w.settings.sfx} />
        <Flip name={w.settings.auto} on={bag.auto} set={(on) => g.auto(on)} />
        <Flip name={w.settings.numbers} on={bag.numbers} set={(numbers) => g.set({ numbers })} />
        <Flip name={w.settings.comfort} on={calm.value} set={(comfort) => patch({ comfort })} />
        <div class="vo-row" role="group" aria-label={w.settings.language}>
          <span>{w.settings.language}</span>
          <span class="ir-few">
            {(['uk', 'en'] as const).map((one) => (
              <button key={one} type="button" class="ir-btn quiet" lang={one} aria-pressed={lang.value === one} onClick={() => patch({ lang: one })}>
                {one === 'uk' ? 'Українська' : 'English'}
              </button>
            ))}
          </span>
        </div>
      </section>
      <section>
        <h3 class="ir-sub">{w.pause.keys}</h3>
        <dl class="vo-list-keys">
          {g.touch.value
            ? w.thumbs.map(([key, does]) => (
                <div key={key} class="wide">
                  <dt>{key}</dt>
                  <dd>{does}</dd>
                </div>
              ))
            : KEYS.map(([of, name]) => {
                // The four ways to walk stand in one line.
                const caps = of.length > 1 ? of.flatMap((a) => keysOf(a).slice(0, 1)) : [...new Set(keysOf(of[0]!))];
                return (
                  caps.length > 0 && (
                    <div key={name}>
                      <dt>
                        {caps.map((cap, i) => (
                          <kbd key={i} class="ir-key">
                            {cap}
                          </kbd>
                        ))}
                      </dt>
                      <dd>{of.length > 1 ? x.keys.walk : x.keys.actions[name]}</dd>
                    </div>
                  )
                );
              })}
        </dl>
      </section>
    </Panel>
  );
};

/** Four seats, the code, and the way to send it. */
export const Friends = ({ g }: { g: Play }) => {
  const w = hall.value.room;
  const { role, joining, code, mates, seat: own } = g.state.value;
  return (
    <Panel over class="vh-friends" label={hall.value.pause.friends}>
      <h2>{hall.value.pause.friends}</h2>
      <Trouble g={g} />
      {joining ? (
        <>
          <p role="status">{w.opening}</p>
          <i class="va-wait" />
        </>
      ) : role === 'solo' ? (
        <Button first class="va-big" onClick={() => g.unlock()}>
          {w.open}
        </Button>
      ) : (
        <header>
          <span class="va-sr">{w.code}</span>
          <strong class="va-code">{code}</strong>
          <Button first class="va-plate" onClick={() => void g.invite()}>
            <Sign id={g.copied.value ? 'check' : 'copy'} />
            {g.copied.value ? w.copied : w.copy}
          </Button>
        </header>
      )}
      <ol class="va-seats">
        {[0, 1, 2, 3].map((seat) => {
          const m = mates.find((q) => q.seat === seat);
          if (!m) return <li key={seat} class="va-seat empty">{w.free}</li>;
          const way = m.here ? (m.way === 'self' ? null : m.way) : 'lost';
          return (
            <li key={seat} class={`va-seat ${seat === own ? 'mine' : ''}`}>
              <Portrait cls={m.cls} />
              <b>{m.name}</b>
              <span>{hall.value.classes[m.cls].name}</span>
              <em>{seat === 0 && role !== 'solo' && <Sign id="crown" label={w.host} />}</em>
              {way && (
                <i class={`va-way ${way}`} title={w.way[way]}>
                  <Sign id={way} label={w.way[way]} />
                </i>
              )}
            </li>
          );
        })}
      </ol>
      <Button onClick={() => g.close()}>{hall.value.pause.on}</Button>
    </Panel>
  );
};

/** What came of a run: how it ended, who did what, and what everybody brings home. */
export const End = ({ g }: { g: Play }) => {
  const w = hall.value.end;
  const s = g.sum.value;
  if (!s) return null;
  const home = g.phase.value === 'haven';
  const m = modes.value.sum;
  const x = screen.value.end;
  const { how, haul } = s;
  const { module } = haul;
  const known = module in modes.value.modules;
  const title = how === 'lost' ? w.lost : how === 'left' ? m.left : how === 'cut' || module !== 'expedition' ? m.home : w.won(hall.value.foes[s.boss]);
  const most = Math.max(...s.heroes.map((h) => h.dealt));
  const prizes = s.fresh.filter((f) => f.k === 'reward');
  // What was found for the first time is marked where it lies, and not read out one by one.
  const first = new Set<string>(s.fresh.flatMap((f) => (f.k === 'item' ? [f.id] : [])));
  const news = s.fresh.filter((f) => f.k !== 'reward' && f.k !== 'item').map((f) => freshLine(f, lang.value)).filter(Boolean);
  const items = carried(haul.items);
  return (
    <Panel over class={`vt-end ${s.won ? 'won' : ''}`} label={title}>
      <header>
        {known && <Emblem id={`module:${module as ModuleId}`} />}
        <div>
          <h2>{title}</h2>
          <p>
            {known && modes.value.modules[module as ModuleId][0]}
            {haul.segments > 0 && `. ${m.segments(haul.segments)}`}
            {haul.loop > 0 && `. ${m.loop(haul.loop)}`}
          </p>
          {(how === 'lost' || how === 'left') && <p class="dim">{m.half}</p>}
        </div>
      </header>
      <div class="vt-cols">
        <section>
          <dl class="vt-sum">
            {([['time', w.time, clockOf(s.time)], ['level', w.level, s.level], ['ash', w.ash, s.ash]] as const).map(([k, name, v]) => (
              <div key={k}>
                <dt>{name}</dt>
                <dd>
                  {k === 'ash' && <Emblem id="mark:ash" />}
                  {v}
                </dd>
              </div>
            ))}
            <div>
              <dt>{w.stones}</dt>
              <dd>
                {s.stones.length
                  ? s.stones.map((tier, i) => (
                      <i key={i} class="vt-slab" title={hall.value.altar.tier(tier)}>
                        <b>{tier}</b>
                      </i>
                    ))
                  : 0}
              </dd>
            </div>
          </dl>
          <table class="vh-sum">
            <thead>
              <tr>
                <th scope="col">{x.heroes}</th>
                <th scope="col">{w.kills}</th>
                <th scope="col">{w.damage}</th>
              </tr>
            </thead>
            <tbody>
              {s.heroes.map((h) => (
                <tr key={h.id} class={h.dealt === most && s.heroes.length > 1 ? 'most' : ''}>
                  <th scope="row">
                    <Portrait cls={h.cls} />
                    <span>
                      {h.name}
                      <i class="vt-share" style={{ '--v': most ? h.dealt / most : 0 }} />
                    </span>
                  </th>
                  <td>{h.kills}</td>
                  <td>{Math.round(h.dealt).toLocaleString(lang.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>{x.carried}</h3>
          {items.length ? (
            <ul class="vt-carried">
              {items.map(([id, n]) => (
                <li key={id} title={itemName(things.value, id)} data-first-time={first.has(id) || undefined}>
                  <Token id={id} grade={ITEMS[id].grade} label={itemName(things.value, id)} n={n} />
                </li>
              ))}
            </ul>
          ) : (
            <p class="dim">{x.none}</p>
          )}
          {first.size > 0 && (
            <p class="vt-first">
              <i aria-hidden="true" />
              {x.found(first.size)}
            </p>
          )}
        </section>
        {(news.length > 0 || prizes.length > 0) && (
          <section>
            <h3>{forgeWords.value.news.title}</h3>
            {prizes.map((f) => (
              <Prize key={f.id} id={f.id} won />
            ))}
            {prizes.length > 0 && <p class="dim">{forgeWords.value.reward.where}</p>}
            <ul class="vt-news">
              {news.slice(0, NEWS).map((line) => (
                <li key={line}>{line}</li>
              ))}
              {news.length > NEWS && <li class="dim">{x.more(news.length - NEWS)}</li>}
            </ul>
          </section>
        )}
      </div>
      <footer>
        {home || g.leads ? (
          <Button first class="ir-btn ir-deed ir-plate" onClick={() => g.done()}>
            {home ? hall.value.pause.on : w.go}
          </Button>
        ) : (
          <p>{w.wait}</p>
        )}
      </footer>
    </Panel>
  );
};
