import { useEffect, useRef, useState } from 'preact/hooks';
import { lang } from '../../../app/settings';
import { BundleError } from '../../../profile/bundle';
import { CLASSES } from '../player/classes';
import { hazardsOf, pagesOf, trophies, type Page } from '../progression/codex';
import { costOf, givesOf, levelsOf, mastery, PASSIVE_IDS, PASSIVES, type Ledger, type PassiveId } from '../progression/forge';
import { buyPassive, exportForge, ledger, readForge, takeForge, unlockAll } from '../progression/live';
import { REWARDS } from '../progression/rewards';
import { ITEM_IDS, ITEMS } from '../items/items';
import { Button, Panel } from '../ui/bits';
import { clockOf } from '../ui/pen';
import { forgeWords } from '../words/forge';
import { itemName } from '../words/items';
import { hall, screen, things } from '../words/now';
import type { BiomeId } from '../world/plan';
import { Shut } from './Bag';
import { Portrait } from './bits';
import { Emblem, Token } from './emblems/Emblem';
import { landPicture } from './lands';
import { biomeName } from './names';
import type { Play } from './play';
import { Prize } from './Prize';
import { tab, TABS, type Tab } from './tabs';

const SIGNS = { forge: 'passive:heart', codex: 'mark:codex', mastery: 'mark:mastery', backup: 'mark:backup' } as const;

const nameOf = (t: Tab): string => {
  const w = forgeWords.value;
  return t === 'forge' ? w.title : t === 'codex' ? w.codex.title : t === 'mastery' ? w.mastery.title : w.file.title;
};

/** What stays from run to run: the forge, the codex of the lands, the mastery of the classes, and the file to keep it all in. */
export const Book = ({ g }: { g: Play }) => {
  const l = ledger.value;
  const at = tab.value;
  return (
    <Panel over class="vb-page vb-book" label={screen.value.book.title}>
      <header>
        <nav role="tablist" aria-label={screen.value.book.title}>
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" class="vb-tab quiet" aria-label={nameOf(t)} aria-selected={at === t} data-first={at === t || undefined} onClick={() => g.leaf(t)}>
              <Emblem id={SIGNS[t]} />
              <span>{nameOf(t)}</span>
            </button>
          ))}
        </nav>
        <span class="vh-purse">
          <Emblem id="mark:ash" label={hall.value.altar.ash} />
          {l.bag.ash}
        </span>
        <Shut g={g} />
      </header>
      <div class="vb-body" role="tabpanel" aria-label={nameOf(at)} key={at}>
        <h2 class="vb-name">{nameOf(at)}</h2>
        {at === 'forge' ? <Forge g={g} l={l} /> : at === 'codex' ? <Codex g={g} l={l} /> : at === 'mastery' ? <Mastery l={l} /> : <Backup />}
      </div>
    </Panel>
  );
};

/* ------------------------------------------------------------ the forge */

const Passive = ({ g, l, id }: { g: Play; l: Ledger; id: PassiveId }) => {
  const w = forgeWords.value;
  const x = screen.value.book;
  const level = levelsOf(l)[id] ?? 0;
  const top = PASSIVES[id].cost.length;
  const cost = costOf(l, id);
  const [name, text] = w.passives[id];
  const short = cost !== null && l.bag.ash < cost;
  return (
    <li class="vb-passive" data-level={level === top ? 'top' : level ? 'some' : 'none'}>
      <Emblem id={`passive:${id}`} />
      <div>
        <h3>{name}</h3>
        <span class="vb-steps" role="img" aria-label={x.level(level, top)}>
          {Array.from({ length: top }, (_, i) => (
            <i key={i} class={i < level ? 'on' : ''} />
          ))}
        </span>
        {level > 0 && <p>{text(givesOf(id, level))}</p>}
        {level < top && <p class={level ? 'dim' : ''}>{level ? x.next(text(givesOf(id, level + 1))) : text(givesOf(id, 1))}</p>}
      </div>
      {cost === null ? (
        <em>{w.top}</em>
      ) : (
        <Button class="va-plate" disabled={short} label={`${w.buy}: ${name}. ${x.price(cost)}`} onClick={() => g.smith(buyPassive(id))}>
          {w.buy}
          <span class="vh-cost">
            <Emblem id="mark:ash" />
            {cost}
          </span>
        </Button>
      )}
    </li>
  );
};
const Forge = ({ g, l }: { g: Play; l: Ledger }) => {
  const w = forgeWords.value;
  const x = screen.value.book;
  const [asks, ask] = useState(false);
  const deep = g.phase.value !== 'haven';
  return (
    <>
      <p class="vb-say">
        {w.text} {deep && x.later}
      </p>
      <ul class="vb-forge">
        {PASSIVE_IDS.map((id) => (
          <Passive key={id} g={g} l={l} id={id} />
        ))}
      </ul>
      <section class="vb-open" data-on={l.open || undefined}>
        <Emblem id={l.open ? 'mark:open' : 'mark:closed'} />
        <div>
          <h3>{l.open ? w.open.on : w.open.title}</h3>
          <p>{w.open.text}</p>
        </div>
        {l.open ? (
          <Button class="va-plate" onClick={() => (unlockAll(false), ask(false))}>
            {w.open.off}
          </Button>
        ) : asks ? (
          <span class="vb-ask">
            <Button class="va-plate" onClick={() => (unlockAll(true), ask(false))}>
              {x.sure}
            </Button>
            <Button onClick={() => ask(false)}>{x.keep}</Button>
          </span>
        ) : (
          <Button class="va-plate" onClick={() => ask(true)}>
            {w.open.title}
          </Button>
        )}
      </section>
    </>
  );
};

/* ------------------------------------------------------------ the codex */

export const Land = ({ id, known }: { id: BiomeId; known: boolean }) => <img class="vb-land" src={landPicture(id)} alt="" draggable={false} loading="lazy" data-dark={known ? undefined : true} onError={(e) => (e.currentTarget.hidden = true)} />;

const Codex = ({ g, l }: { g: Play; l: Ledger }) => {
  const w = forgeWords.value.codex;
  const pages = pagesOf(l);
  const own = g.place.value.stone?.biome;
  const [at, open] = useState<BiomeId>(() => (own && pages.some((p) => p.id === own) ? own : (pages.find((p) => p.known)?.id ?? pages[0]!.id)));
  const page = pages.find((p) => p.id === at)!;
  const found = ITEM_IDS.filter((id) => l.items[id]).length;
  // On a narrow page the land lies above the list, and may be out of sight.
  const show = (id: BiomeId, from: HTMLElement): void => {
    open(id);
    const leaf = from.closest('.vb-codex')?.querySelector('.vb-leaf');
    if (leaf && leaf.getBoundingClientRect().bottom < 160) leaf.scrollIntoView({ block: 'start' });
  };
  return (
    <div class="vb-codex">
      <div>
        <p class="vb-say">
          {w.found(pages.filter((p) => l.lands[p.id]).length)}. {w.items}: {screen.value.run.of(found, ITEM_IDS.length)}
        </p>
        <ul class="vb-lands">
          {pages.map((p) => (
            <li key={p.id}>
              <button type="button" class="quiet" aria-pressed={p.id === at} data-known={p.known || undefined} onClick={(e) => show(p.id, e.currentTarget)} onFocus={() => open(p.id)}>
                <Land id={p.id} known={p.known} />
                <b>{p.known ? biomeName(p.id) : w.closed}</b>
              </button>
            </li>
          ))}
        </ul>
        <ul class="vb-found">
          {ITEM_IDS.map((id) => (
            <li key={id} title={l.items[id] || l.open ? itemName(things.value, id) : undefined} data-none={l.items[id] || l.open ? undefined : true}>
              <Token id={id} grade={ITEMS[id].grade} label={l.items[id] || l.open ? itemName(things.value, id) : w.none} />
            </li>
          ))}
        </ul>
      </div>
      <Leaf p={page} />
    </div>
  );
};
/** One land: what it looks like, who lives there, what the ground does, and what one has done there. */
const Leaf = ({ p }: { p: Page }) => {
  const w = forgeWords.value;
  const c = w.codex;
  const foes = hall.value.foes;
  if (!p.known)
    return (
      <article class="vb-leaf closed" aria-live="polite">
        <Land id={p.id} known={false} />
        <Emblem id="mark:closed" />
        <p>{c.closed}</p>
      </article>
    );
  return (
    <article class="vb-leaf" aria-live="polite">
      <Land id={p.id} known />
      <h3>{biomeName(p.id)}</h3>
      <p>{w.lands[p.id]}</p>
      {p.log && (
        <dl>
          {([[c.first, p.log.first ? new Date(`${p.log.first}T12:00`).toLocaleDateString(lang.value) : c.none], [c.runs, p.log.runs], [c.foes, p.log.foes], [c.masters, p.log.masters], [c.best, p.log.best ? clockOf(p.log.best) : c.none], [c.tier, p.log.tier || c.none]] as const).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <h4>{c.master}</h4>
      <p class="master">{foes[p.master as keyof typeof foes]}</p>
      <h4>{c.lives}</h4>
      <p>{p.foes.map((f) => foes[f as keyof typeof foes]).join(', ')}</p>
      {hazardsOf(p.id).length > 0 && (
        <>
          <h4>{c.hazards}</h4>
          <ul>
            {hazardsOf(p.id).map((h) => (
              <li key={h}>
                <b>{w.hazards[h][0]}.</b> {w.hazards[h][1]}
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
};

/* ------------------------------------------------------------ mastery, rewards */

const Mastery = ({ l }: { l: Ledger }) => {
  const w = forgeWords.value;
  return (
    <>
      <ul class="vb-mastery">
        {CLASSES.map((cls) => {
          const step = mastery(l, cls);
          const log = l.classes[cls];
          return (
            <li key={cls} data-step={step}>
              <Portrait cls={cls} />
              <div>
                <h3>{hall.value.classes[cls].name}</h3>
                <span class="vb-marks" role="img" aria-label={step ? w.mastery.steps[step - 1] : w.codex.none}>
                  {[0, 1, 2].map((i) => (
                    <i key={i} class={i < step ? 'on' : ''} />
                  ))}
                </span>
                <p>{step === 3 ? w.masteries[cls] : w.mastery.how[step]}</p>
                {log && log.tier > 0 && <p class="dim">{`${w.codex.tier}: ${log.tier}`}</p>}
              </div>
            </li>
          );
        })}
      </ul>
      <h3>{w.reward.title}</h3>
      <ul class="vb-prizes">
        {REWARDS.map((r) => (
          <li key={r.id}>
            <Prize id={r.id} won={l.won.includes(r.id)} />
          </li>
        ))}
      </ul>
      <p class="vb-say">{w.reward.where}</p>
      <dl class="vb-bests">
        {(['tier', 'loop', 'drift'] as const).map((k) => (
          <div key={k}>
            <dt>{w.bests[k]}</dt>
            <dd>{l[k] || w.codex.none}</dd>
          </div>
        ))}
      </dl>
      <h3>{w.codex.masters}</h3>
      <ul class="vb-trophies">
        {trophies(l).map(({ id, n }) => (
          <li key={id} data-none={n ? undefined : true}>
            <Emblem id="module:masters" />
            <b>{hall.value.foes[id as keyof typeof hall.value.foes]}</b>
            <span>{n || w.codex.none}</span>
          </li>
        ))}
      </ul>
    </>
  );
};

/* ------------------------------------------------------------ the file */

function save(): string {
  const { name, blob } = exportForge();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return name;
}
const Backup = () => {
  const w = forgeWords.value.file;
  const pick = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [theirs, bring] = useState<Ledger | null>(null);
  const [said, say] = useState('');
  const [sure, ask] = useState(false);
  // The question takes the focus, and it begins with what loses nothing.
  useEffect(() => void (theirs && box.current?.querySelector('button')?.focus()), [theirs]);
  const read = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    ask(false);
    try {
      bring(readForge(await file.text()));
      say('');
    } catch (e) {
      bring(null);
      say(e instanceof BundleError && e.reason in w ? w[e.reason as 'foreign' | 'damaged' | 'newer'] : w.damaged);
    }
  };
  const take = async (how: 'merge' | 'replace'): Promise<void> => {
    if (!theirs) return;
    await takeForge(theirs, how);
    bring(null);
    say(w.done);
  };
  return (
    <div class="vb-file">
      <Emblem id="mark:backup" />
      <p class="vb-say">{w.text}</p>
      {!theirs ? (
        <span class="vb-ask">
          <Button class="va-plate" onClick={() => say(screen.value.book.file(save()))}>
            {w.out}
          </Button>
          <Button class="va-plate" onClick={() => pick.current?.click()}>
            {w.into}
          </Button>
        </span>
      ) : (
        <div class="vb-theirs" ref={box} role="group" aria-label={w.found}>
          <h3>{w.found}</h3>
          <p>
            {screen.value.book.ash(theirs.bag.ash)}, {w.lands(Object.keys(theirs.lands).length)}, {w.levels(Object.values(theirs.levels).reduce((n, v) => n + (v ?? 0), 0))}
          </p>
          <div>
            <Button class="va-plate" onClick={() => void take('merge')}>
              {w.merge}
            </Button>
            <p>{w.mergeText}</p>
          </div>
          <div>
            <Button class={`va-plate ${sure ? 'va-sure' : ''}`} onClick={() => (sure ? void take('replace') : ask(true))}>
              {sure ? screen.value.book.over : w.replace}
            </Button>
            <p>{w.replaceText}</p>
          </div>
          <Button onClick={() => bring(null)}>{w.cancel}</Button>
        </div>
      )}
      <p role="status">{said}</p>
      <input ref={pick} type="file" accept=".adun,.anun,application/json" hidden onChange={(e) => (void read(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))} />
    </div>
  );
};
