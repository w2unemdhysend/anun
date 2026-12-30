import { useState } from 'preact/hooks';
import { KNOBS, PRESET_IDS, presetOf, RANGE } from '../config/sandbox';
import type { Desk } from '../link/party';
import { MODULES, rerollCost, terms, type ModuleId } from '../maps/waystones';
import { sealGain, SEALS, type SealId } from '../modes/seals';
import { ledger } from '../progression/live';
import { Button, Panel } from '../ui/bits';
import { forgeWords } from '../words/forge';
import { affixText } from '../words/hall';
import { sealText, sealWorth } from '../words/modes';
import { hall, modes, screen } from '../words/now';
import { Shut } from './Bag';
import { Slider } from './bits';
import { Emblem } from './emblems/Emblem';
import { Scene } from './emblems/scenes';
import { Icon } from './icons';
import { landPicture } from './lands';
import type { Play } from './play';

/** The altar: here a run is put together. What one plays, where, by which seals and rules. A guest sees what the host has laid in it. */
export const Altar = ({ g }: { g: Play }) => {
  const w = hall.value.altar;
  const x = screen.value.altar;
  const { desk, role } = g.state.value;
  const bag = g.bag.value;
  const mine = role !== 'guest';
  const night = desk.module === 'night';
  return (
    <Panel over class="vt-altar" label={w.title}>
      <header>
        <h2>{w.title}</h2>
        <Button class="va-plate vt-book" onClick={() => g.open('book')}>
          <Emblem id="mark:codex" />
          {x.forge}
        </Button>
        <span class="vh-purse">
          <Emblem id="mark:ash" label={w.ash} />
          {bag.ash}
        </span>
        <Shut g={g} />
      </header>
      <div class="vt-body">
        {!mine && <p class="vb-say">{x.friends}</p>}
        <div class="vt-modules" role="group" aria-label={x.where}>
          {MODULES.map((m) => (
            <Module key={m} g={g} id={m} on={desk.module === m} mine={mine} />
          ))}
        </div>
        <p class="vt-say" aria-live="polite">
          {w.modules[desk.module][1]} {night && role !== 'solo' && w.alone}
        </p>
        {!night && (
          <div class="vt-desk">
            <Stone g={g} desk={desk} mine={mine} />
            <div class="vt-side">
              <Seals g={g} desk={desk} mine={mine} />
              <Rules g={g} desk={desk} mine={mine} />
            </div>
          </div>
        )}
      </div>
      <Foot g={g} desk={desk} mine={mine} />
    </Panel>
  );
};

/** The best one has done in a module, where the ledger keeps that. */
function bestOf(id: ModuleId): string {
  const l = ledger.value;
  const w = forgeWords.value.bests;
  if (id === 'drift' && l.drift) return `${w.drift}: ${l.drift}`;
  if (id === 'expedition' && l.tier) return `${w.tier}: ${l.tier}`;
  return '';
}
const Module = ({ g, id, on, mine }: { g: Play; id: ModuleId; on: boolean; mine: boolean }) => {
  const best = bestOf(id);
  return (
    <button type="button" class="vt-module quiet" aria-pressed={on} disabled={!mine} data-first={(mine && on) || undefined} onClick={() => g.module(id)}>
      <Scene id={id} />
      <span>
        <Emblem id={`module:${id}`} />
        <b>{modes.value.modules[id][0]}</b>
      </span>
      {best && <small>{best}</small>}
    </button>
  );
};

const Stone = ({ g, desk, mine }: { g: Play; desk: Desk; mine: boolean }) => {
  const w = hall.value.altar;
  const { stone } = desk;
  const bag = g.bag.value;
  const gain = Math.round((terms(stone).gain - 1) * 100);
  const cost = rerollCost(stone);
  return (
    <section class="vt-stone" data-rarity={stone.rarity}>
      <div class="vt-land">
        <img src={landPicture(stone.biome)} alt="" draggable={false} onError={(e) => (e.currentTarget.hidden = true)} />
        <i class="vt-slab">
          <b>{stone.tier}</b>
        </i>
        <div>
          <h3>{hall.value.biomes[stone.biome]}</h3>
          <p>
            {w.tier(stone.tier)}. {w.rarity[stone.rarity]}
          </p>
        </div>
      </div>
      <ul class="vt-affixes">
        {stone.affixes.map((a) => (
          <li key={a}>{affixText(hall.value, a)}</li>
        ))}
        {!stone.affixes.length && <li class="calm">{w.calm}</li>}
        {gain > 0 && <li class="gain">{w.gain(gain)}</li>}
      </ul>
      {mine && (
        <>
          <h4>{w.stones}</h4>
          <ul class="vt-stones">
            {[...bag.stones]
              .sort((a, b) => b.tier - a.tier || a.id - b.id)
              .map((s) => (
                <li key={s.id}>
                  <button type="button" class="vt-slab quiet" data-rarity={s.rarity} aria-pressed={s.id === stone.id} aria-label={`${hall.value.biomes[s.biome]}. ${w.tier(s.tier)}. ${w.rarity[s.rarity]}`} title={hall.value.biomes[s.biome]} onClick={() => g.pick(s.id)}>
                    <b>{s.tier}</b>
                  </button>
                </li>
              ))}
          </ul>
          <span class="vb-ask">
            <Button class="va-plate" disabled={bag.ash < cost} label={`${w.forge}. ${screen.value.book.price(cost)}`} onClick={() => g.forge()}>
              <Icon id="forge" />
              {w.forge}
              <span class="vh-cost">
                <Emblem id="mark:ash" />
                {cost}
              </span>
            </Button>
            {bag.stones.every((s) => s.tier > 1 || s.affixes.length > 0) && <Button onClick={() => g.carve()}>{w.carve}</Button>}
          </span>
        </>
      )}
      <small class="vt-seed">
        {w.seed} {stone.seed.toString(36).toUpperCase()}
      </small>
    </section>
  );
};

/** Five seals of wax. The one that is looked at says what it does; otherwise those that are on. */
const Seals = ({ g, desk, mine }: { g: Play; desk: Desk; mine: boolean }) => {
  const w = hall.value.altar;
  const x = screen.value.altar;
  const { seals } = desk;
  const [seen, see] = useState<SealId | null>(null);
  const told = seen ? [seen] : seals;
  return (
    <section class="vt-seals">
      <h3>
        {x.seals}
        {seals.length > 0 && <b>+{Math.round(sealGain(seals) * 100)}%</b>}
      </h3>
      <div role="group" aria-label={x.seals} onPointerLeave={() => see(null)}>
        {SEALS.map((s) => (
          <button key={s} type="button" class="vt-seal quiet" aria-pressed={seals.includes(s)} aria-label={`${w.seals[s][0]}. ${sealText(modes.value, s)} ${w.gain(sealWorth(s))}`} disabled={!mine} onFocus={() => see(s)} onBlur={() => see(null)} onClick={() => g.seal(s)}>
            <Emblem id={`seal:${s}`} />
            <b>{w.seals[s][0]}</b>
            <small>+{sealWorth(s)}%</small>
          </button>
        ))}
      </div>
      <div class="vt-told">
        {told.map((s) => (
          <p key={s}>
            <b>{w.seals[s][0]}.</b> {sealText(modes.value, s)} {w.gain(sealWorth(s))}.
          </p>
        ))}
        {!told.length && <p class="dim">{mine ? x.reads : x.noSeals}</p>}
      </div>
    </section>
  );
};

const Rules = ({ g, desk, mine }: { g: Play; desk: Desk; mine: boolean }) => {
  const w = hall.value.altar;
  const { config } = desk;
  const preset = presetOf(config);
  return (
    <details class="vt-rules">
      <summary>
        <Icon id="knob" />
        {w.sandbox}
        {preset && <b>{w.presets[preset]}</b>}
      </summary>
      <div class="vh-presets" role="group" aria-label={w.sandbox}>
        {PRESET_IDS.map((id) => (
          <Button key={id} class="va-plate" pressed={preset === id} disabled={!mine} onClick={() => g.preset(id)}>
            {w.presets[id]}
          </Button>
        ))}
      </div>
      {KNOBS.map((k) => (
        <Slider key={k} name={w.knobs[k]} value={config[k]} low={RANGE[k][0]} high={RANGE[k][1]} step={0.05} off={!mine} text={`×${config[k].toLocaleString(undefined, { maximumFractionDigits: 2 })}`} onInput={(v) => g.knob(k, v)} />
      ))}
      {config.glass > 1 && <p>{w.glass}</p>}
    </details>
  );
};

/** What lies in the altar, in one line, and the fire. */
const Foot = ({ g, desk, mine }: { g: Play; desk: Desk; mine: boolean }) => {
  const w = hall.value.altar;
  const { module, stone, seals, lit } = desk;
  const night = module === 'night';
  const gain = Math.round((terms(stone).gain - 1 + sealGain(seals)) * 100);
  return (
    <footer>
      <p>
        <Emblem id={`module:${module}`} />
        <span>
          <b>{w.modules[module][0]}</b>
          {!night && `${hall.value.biomes[stone.biome]}, ${w.tier(stone.tier).toLowerCase()}`}
        </span>
        {!night && seals.map((s) => <Emblem key={s} id={`seal:${s}`} label={w.seals[s][0]} />)}
        {!night && gain > 0 && <em title={w.gain(gain)}>+{gain}%</em>}
      </p>
      {mine ? (
        <Button class="va-big vt-light" pressed={lit} disabled={night && g.state.value.role !== 'solo'} onClick={() => g.light()}>
          <Icon id={night ? 'night' : 'portal'} />
          {night ? w.night : lit ? w.out : w.light}
        </Button>
      ) : (
        <span class="vt-wait" data-lit={lit || undefined}>
          {lit ? screen.value.run.lit : screen.value.run.unlit}
        </span>
      )}
    </footer>
  );
};
