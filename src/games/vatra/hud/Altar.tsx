import { useState } from 'preact/hooks';
import { KNOBS, PRESET_IDS, presetOf, RANGE, type Knob } from '../config/sandbox';
import type { Desk } from '../link/party';
import { MODULES, rerollCost, terms, type ModuleId } from '../maps/waystones';
import { sealGain, SEALS, type SealId } from '../modes/seals';
import { ledger } from '../progression/live';
import { forgeWords } from '../words/forge';
import { affixText } from '../words/hall';
import { sealText, sealWorth } from '../words/modes';
import { hall, modes, screen } from '../words/now';
import { AltarSky } from './AltarSky';
import { Shut } from './Bag';
import { Engraved } from './emblems/Emblem';
import { Icon } from './icons';
import type { Play } from './play';

/**
 * The altar: here a run is put together. What one plays stands at the left, the stone above the altar, seals and rules at the right,
 * and the middle stays free for the altar itself. A guest sees what the host has laid in it.
 */
export const Altar = ({ g }: { g: Play }) => {
  const w = hall.value.altar;
  const x = screen.value.altar;
  const { desk, role } = g.state.value;
  const mine = role !== 'guest';
  const night = desk.module === 'night';
  return (
    <section class="ia-page ir-grow" data-over data-night={night || undefined} role="dialog" aria-label={w.title}>
      <div class="ia-left">
        <h2 class="ir-title">{w.title}</h2>
        <hr class="ir-rule" />
        <div class="ia-modules" role="group" aria-label={x.where}>
          {MODULES.map((m, i) => (
            <Module key={m} g={g} id={m} n={m === 'night' ? 0 : i + 1} on={desk.module === m} mine={mine} />
          ))}
        </div>
        <p class="ia-say" aria-live="polite">
          {w.modules[desk.module][1]} {night && role !== 'solo' && w.alone}
        </p>
      </div>
      <header class="ia-top">
        {night ? <h3 class="ir-title">{w.modules.night[0]}</h3> : <Stone desk={desk} />}
        {!mine && <p class="ia-guest">{x.friends}</p>}
      </header>
      <div class="ia-right">
        <div class="ia-tools">
          <button type="button" class="ir-btn" onClick={() => g.open('book')}>
            <Engraved id="mark:codex" />
            {x.forge}
          </button>
          <span class="ia-ash" title={w.ash}>
            <Engraved id="mark:ash" label={w.ash} />
            {g.bag.value.ash}
          </span>
          <Shut g={g} />
        </div>
        {!night && (
          <div class="ia-rolls">
            <Seals g={g} desk={desk} mine={mine} />
            <Rules g={g} desk={desk} mine={mine} />
            <AltarSky g={g} desk={desk} mine={mine} />
          </div>
        )}
      </div>
      <footer class="ia-foot">
        {!night && mine && <Stones g={g} desk={desk} />}
        <Light g={g} desk={desk} mine={mine} />
      </footer>
    </section>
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
const Module = ({ g, id, n, on, mine }: { g: Play; id: ModuleId; n: number; on: boolean; mine: boolean }) => (
  <button type="button" class="ia-module ir-row" aria-pressed={on} disabled={!mine} data-first={(mine && on) || undefined} onClick={() => g.module(id)}>
    <i aria-hidden="true">{n ? `0${n}` : <Icon id="night" />}</i>
    <span>
      <b class="ir-head">{modes.value.modules[id][0]}</b>
      <small>{bestOf(id) || screen.value.altar.short[id]}</small>
    </span>
  </button>
);

/** The stone that lies in the altar, and what it brings together with the seals. */
const Stone = ({ desk }: { desk: Desk }) => {
  const w = hall.value.altar;
  const { stone, seals } = desk;
  const gain = Math.round((terms(stone).gain - 1 + sealGain(seals)) * 100);
  return (
    <div class="ia-stone" data-stone={stone.rarity}>
      <h3 class="ir-title">{hall.value.biomes[stone.biome]}</h3>
      <p class="ia-kind">
        <b>{w.tier(stone.tier)}</b>
        {w.rarity[stone.rarity]}
        <small>
          {w.seed} {stone.seed.toString(36).toUpperCase()}
        </small>
      </p>
      <hr class="ir-rule" />
      <ul>
        {stone.affixes.map((a) => (
          <li key={a}>{affixText(hall.value, a)}</li>
        ))}
        {!stone.affixes.length && <li>{w.calm}</li>}
        {gain > 0 && <li class="gain">{w.gain(gain)}</li>}
      </ul>
    </div>
  );
};

/** The stones one has, the anvil for them, and a new one for whoever has none that is easy enough. */
const Stones = ({ g, desk }: { g: Play; desk: Desk }) => {
  const w = hall.value.altar;
  const bag = g.bag.value;
  const cost = rerollCost(desk.stone);
  return (
    <div class="ia-stones">
      <ul aria-label={w.stones}>
        {[...bag.stones]
          .sort((a, b) => b.tier - a.tier || a.id - b.id)
          .map((s) => {
            const name = `${hall.value.biomes[s.biome]}. ${w.tier(s.tier)}. ${w.rarity[s.rarity]}`;
            return (
              <li key={s.id}>
                <button type="button" class="ia-slab" data-stone={s.rarity} aria-pressed={s.id === desk.stone.id} aria-label={name} title={name} onClick={() => g.pick(s.id)}>
                  <b>{s.tier}</b>
                </button>
              </li>
            );
          })}
      </ul>
      <span>
        <button type="button" class="ir-btn" disabled={bag.ash < cost} aria-label={`${w.forge}. ${screen.value.book.price(cost)}`} onClick={() => g.forge()}>
          <Icon id="forge" />
          {w.forge}
          <span class="ia-ash">
            <Engraved id="mark:ash" />
            {cost}
          </span>
        </button>
        {bag.stones.every((s) => s.tier > 1 || s.affixes.length > 0) && (
          <button type="button" class="ir-btn" onClick={() => g.carve()}>
            {w.carve}
          </button>
        )}
      </span>
    </div>
  );
};

/** Five engraved medals. The one that is looked at says what it does. A guest cannot touch them, and reads all that are on. */
const Seals = ({ g, desk, mine }: { g: Play; desk: Desk; mine: boolean }) => {
  const w = hall.value.altar;
  const x = screen.value.altar;
  const { seals } = desk;
  const [seen, see] = useState<SealId | null>(null);
  const told = seen ? [seen] : mine && seals.length > 1 ? [] : seals;
  return (
    <section class="ia-seals">
      <h3 class="ir-head">
        {x.seals}
        {seals.length > 0 && <b>+{Math.round(sealGain(seals) * 100)}%</b>}
      </h3>
      <div role="group" aria-label={x.seals} onPointerLeave={() => see(null)}>
        {SEALS.map((s) => (
          <button key={s} type="button" class="ia-seal" aria-pressed={seals.includes(s)} aria-label={`${w.seals[s][0]}. ${sealText(modes.value, s)} ${w.gain(sealWorth(s))}`} disabled={!mine} onPointerEnter={() => see(s)} onFocus={() => see(s)} onBlur={() => see(null)} onClick={() => g.seal(s)}>
            <span class="ir-medal" data-on={seals.includes(s) || undefined}>
              <Engraved id={`seal:${s}`} />
            </span>
            {w.seals[s][0]}
          </button>
        ))}
      </div>
      <div class="ia-told">
        {told.map((s) => (
          <p key={s}>
            {told.length > 1 ? (
              <>
                <b>{w.seals[s][0]}.</b> {sealText(modes.value, s)}
              </>
            ) : (
              `${sealText(modes.value, s)} ${w.gain(sealWorth(s))}.`
            )}
          </p>
        ))}
        {!told.length && <p class="ir-dim">{mine ? x.reads : x.noSeals}</p>}
      </div>
    </section>
  );
};

/** The four sliders of the world, and what is set with one touch. */
const Rules = ({ g, desk, mine }: { g: Play; desk: Desk; mine: boolean }) => {
  const w = hall.value.altar;
  const { config } = desk;
  const preset = presetOf(config);
  return (
    <section class="ia-rules">
      <h3 class="ir-head">{w.sandbox}</h3>
      <div class="ir-few" role="group" aria-label={w.sandbox}>
        {PRESET_IDS.map((id) => (
          <button key={id} type="button" class="ir-btn" aria-pressed={preset === id} disabled={!mine} onClick={() => g.preset(id)}>
            {w.presets[id]}
          </button>
        ))}
      </div>
      {KNOBS.map((k) => (
        <Turn key={k} k={k} g={g} value={config[k]} mine={mine} />
      ))}
      {config.glass > 1 && <p class="ia-hot">{w.glass}</p>}
    </section>
  );
};
const Turn = ({ g, k, value, mine }: { g: Play; k: Knob; value: number; mine: boolean }) => {
  const [low, high] = RANGE[k];
  const text = `×${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  return (
    <label class="ia-turn">
      <span>{hall.value.altar.knobs[k]}</span>
      <input type="range" class="ir-range" min={low} max={high} step={0.05} value={value} disabled={!mine} aria-valuetext={text} style={{ '--v': (value - low) / (high - low) }} onInput={(e) => g.knob(k, Number(e.currentTarget.value))} />
      <b>{text}</b>
    </label>
  );
};

/** The fire. */
const Light = ({ g, desk, mine }: { g: Play; desk: Desk; mine: boolean }) => {
  const w = hall.value.altar;
  const night = desk.module === 'night';
  if (!mine)
    return (
      <span class="ia-wait ir-over" data-lit={desk.lit || undefined}>
        {desk.lit ? screen.value.run.lit : screen.value.run.unlit}
      </span>
    );
  return (
    <button type="button" class="ia-light ir-btn ir-deed ir-plate" aria-pressed={desk.lit} disabled={night && g.state.value.role !== 'solo'} onClick={() => g.light()}>
      <Icon id={night ? 'night' : 'portal'} />
      {night ? w.night : desk.lit ? w.out : w.light}
    </button>
  );
};
