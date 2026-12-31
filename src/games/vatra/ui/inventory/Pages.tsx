import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { lang } from '../../../../app/settings';
import { kit } from '../../classes/kit';
import { PATH_LEVEL, pathsOf } from '../../classes/paths';
import { Cross } from '../../hud/Bag';
import { WAY_ART } from '../../hud/Cards';
import { Emblem } from '../../hud/emblems/Emblem';
import { Icon, Skill as SkillIcon } from '../../hud/icons';
import { landPicture } from '../../hud/lands';
import type { Play } from '../../hud/play';
import type { Skill } from '../../player/classes';
import { keyName } from '../../player/keys';
import type { ActionId } from '../../player/binds';
import { ELEMENTS, type Element } from '../../player/weave';
import { affixText } from '../../words/hall';
import { bags, hall } from '../../words/now';
import { Panel } from '../bits';
import type { PageId } from './desk';

const digits = (n: number): string => {
  const s = String(Math.round(n * 10) / 10);
  return lang.value === 'uk' ? s.replace('.', ',') : s;
};

/** The frame of a page beside that of the bag: its name, what it is about, and a cross. */
const Leaf = ({ g, id, title, text, children }: { g: Play; id: PageId; title: string; text?: ComponentChildren; children: ComponentChildren }) => (
  <Panel over class={`bi-leaf ${id}`} label={title}>
    <div class="ir-grow">
      <header>
        <div>
          <h2 class="ir-title">{title}</h2>
          {text && <p class="ir-text">{text}</p>}
        </div>
        <button type="button" class="bi-shut quiet" aria-label={bags.value.shut} onClick={() => g.close()}>
          <Cross />
        </button>
      </header>
      {children}
    </div>
  </Panel>
);

/* ------------------------------------------------------------ skills */

const SLOTS = ['primary', 'heavy', 'special', 'gift'] as const;
/** What is worth knowing when it is woven: three elements, or fewer. */
const BREWS: readonly (readonly [keyof typeof bags.value.brews, readonly Element[]])[] = [
  ['oil', ['water', 'water', 'force']], ['steam', ['fire', 'water', 'force']], ['blast', ['fire', 'fire', 'fire']], ['ice', ['frost', 'frost', 'frost']], ['cascade', ['storm', 'water', 'frost']],
];
const strength = (n: number): 'weak' | 'firm' | 'hard' => (n >= 700 ? 'hard' : n >= 300 ? 'firm' : 'weak');

const Facts = ({ g, s }: { g: Play; s: Skill }) => {
  const w = bags.value.skills;
  const metres = (n: number): string => `${digits(n)} ${lang.value === 'uk' ? 'м' : 'm'}`;
  // With all that is worn and was found: what the hero of the realm really has.
  const boon = g.party.realm?.hero(g.party.seat)?.boon;
  const often = s.kind === 'beam' || s.kind === 'pool';
  const facts: [string, string][] = [[w.dmg, `${Math.round(s.dmg * (boon?.dmg ?? 1))}${often ? ` ${w.each}` : ''}`]];
  if (s.cool) facts.push([w.cool, w.second(digits(s.cool * (boon?.cool ?? 1)))]);
  if (s.reach) facts.push([w.reach, metres(s.reach)]);
  if (s.r && (s.kind === 'pool' || s.kind === 'strike' || s.kind === 'mine' || s.kind === 'nova')) facts.push([w.wide, metres(s.r)]);
  if (s.count && s.kind === 'bolt') facts.push([w.count, String(s.count)]);
  if (s.push >= 100) facts.push([w.push, w.pushes[strength(s.push)]]);
  if (s.shield) facts.push([w.shield, String(s.shield)]);
  if (s.blood) facts.push([w.costs, w.part(Math.round(s.blood * 100))]);
  if (s.ail) facts.push([w.ail, `${w.ails[s.ail]}, ${w.second(digits(s.lasts ?? 0))}`]);
  return (
    <dl class="bi-facts">
      {facts.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd class="ir-num">{v}</dd>
        </div>
      ))}
    </dl>
  );
};
/** The four skills of the class as they are now: with the path that was chosen, and with everything that is worn. */
export const Skills = ({ g }: { g: Play }) => {
  const w = bags.value.skills;
  const cls = g.cls.value;
  const path = g.path.value;
  const words = hall.value.classes[cls];
  const me = g.party.realm?.hero(g.party.seat);
  const keys: Record<(typeof SLOTS)[number], ActionId> = { primary: 'primary', heavy: 'heavy', special: 'special', gift: 'gift' };
  return (
    <Leaf g={g} id="skills" title={w.title} text={words.name}>
      <ol class="bi-skills">
        {SLOTS.map((slot, i) => {
          const s = slot === 'gift' ? null : kit(me ?? { cls, path }, slot);
          const changed = slot !== 'gift' && !!path && JSON.stringify(kit({ cls, path }, slot)) !== JSON.stringify(kit({ cls, path: null }, slot));
          return (
            <li key={slot} class="ir-plate" tabIndex={-1}>
              <div class="bi-sign">
                <span class="ir-medal">
                  <SkillIcon cls={cls} slot={slot} />
                </span>
                {!g.touch.value && keyName(keys[slot]) && <kbd class="ir-key">{keyName(keys[slot])}</kbd>}
              </div>
              <div>
                <h3 class="ir-head">{words.skills[i]![0]}</h3>
                {slot === 'gift' && <small class="ir-sub">{w.gift}</small>}
                <p class="ir-text">{words.skills[i]![1]}</p>
                {s && <Facts g={g} s={s} />}
                {s?.ail && <p class="bi-mark" data-kind="primes">{w.primes}</p>}
                {s?.det && <p class="bi-mark" data-kind="sets">{w.sets}</p>}
                {changed && <p class="bi-mark">{w.changed(hall.value.paths[path!][0])}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {cls === 'weaver' && <Weaving />}
    </Leaf>
  );
};
/** What the five elements do, and the sets of three that are more than their parts. */
const Weaving = () => {
  const w = bags.value;
  const names = hall.value.elements;
  const say = (all: readonly Element[]): string => all.map((e) => names[e]).join(' + ');
  return (
    <section class="bi-weave ir-plate">
      <h3 class="ir-head">{w.skills.weave}</h3>
      <ul>
        {ELEMENTS.map((e, i) => (
          <li key={e}>
            <kbd class="ir-key">{i + 1}</kbd>
            <span class="bi-stones" data-one>
              <i data-element={e}>
                <Icon id={e} />
              </i>
            </span>
            <span>
              <b>{names[e]}</b> {w.brews[e]}
            </span>
          </li>
        ))}
      </ul>
      <p class="ir-dim">{w.skills.weaves}</p>
      <ul>
        {BREWS.map(([id, all]) => (
          <li key={id}>
            <span class="bi-stones" role="img" aria-label={say(all)} title={say(all)}>
              {all.map((e, i) => (
                <i key={i} data-element={e}>
                  <Icon id={e} />
                </i>
              ))}
            </span>
            <span>{w.brews[id]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
};

/* ------------------------------------------------------------ the two ways */

export const Ascendancy = ({ g }: { g: Play }) => {
  const w = bags.value.ways;
  const own = g.path.value;
  const home = g.phase.value === 'haven';
  const can = home || (g.near.value === 'path' && !own);
  return (
    <Leaf g={g} id="ways" title={w.title} text={`${w.text} ${home ? w.open : own ? '' : w.when(PATH_LEVEL)}`}>
      <ul class="bi-ways">
        {pathsOf(g.cls.value).map((id) => {
          const [name, what] = hall.value.paths[id];
          return (
            <li key={id} class="ir-plate ir-tips" data-on={own === id || undefined} data-other={(!!own && own !== id && !home) || undefined}>
              <Emblem id={WAY_ART[id]} />
              <h3 class="ir-head">{name}</h3>
              {own === id && <small class="ir-sub">{w.now}</small>}
              <p class="ir-text">{what}</p>
              {can && own !== id && (
                <button type="button" class="ir-btn quiet" onClick={() => g.choose(id, true)}>
                  {w.choose}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Leaf>
  );
};

/* ------------------------------------------------------------ on the road: stones, and the way home */

export const Stones = ({ g }: { g: Play }) => {
  const w = bags.value.stones;
  const a = hall.value.altar;
  const own = [...g.bag.value.stones].sort((x, y) => y.tier - x.tier || x.id - y.id);
  const here = g.place.value.stone;
  return (
    <Leaf g={g} id="stones" title={w.title} text={w.text}>
      {own.length ? (
        <ul class="bi-stones-list">
          {own.map((s) => (
            <li key={s.id} class="ir-row" data-stone={s.rarity} data-on={s.id === here?.id || undefined}>
              <img src={landPicture(s.biome)} alt="" loading="lazy" onError={(e) => (e.currentTarget.hidden = true)} />
              <span>
                <b class="ir-head">{hall.value.biomes[s.biome]}</b>
                <small>
                  {a.tier(s.tier)} · {a.rarity[s.rarity]}
                  {s.id === here?.id && ` · ${w.here}`}
                </small>
                {s.affixes.length > 0 && <em>{s.affixes.map((q) => affixText(hall.value, q)).join('. ')}</em>}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p class="ir-text">{w.none}</p>
      )}
    </Leaf>
  );
};

export const Home = ({ g }: { g: Play }) => {
  const w = bags.value.home;
  const [sure, ask] = useState(false);
  const leads = g.state.value.role !== 'guest';
  return (
    <Leaf g={g} id="home" title={w.title} text={w.text}>
      <div class="bi-home">
        <p class="ir-text">{w.keep}</p>
        {leads ? (
          sure ? (
            <div class="ir-few" role="group" aria-label={w.sure}>
              <button type="button" class="ir-btn quiet" onClick={() => g.home()}>
                {w.yes}
              </button>
              <button type="button" class="ir-btn quiet" autofocus onClick={() => ask(false)}>
                {bags.value.asks.no}
              </button>
            </div>
          ) : (
            <button type="button" class="ir-btn ir-deed ir-plate quiet" onClick={() => ask(true)}>
              {w.go}
            </button>
          )
        ) : (
          <p class="ir-text ir-dim">{w.guest}</p>
        )}
        <button type="button" class="ir-btn quiet" data-first onClick={() => g.open('book')}>
          {w.book}
        </button>
      </div>
    </Leaf>
  );
};
