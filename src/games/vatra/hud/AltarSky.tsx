import { progress } from '../../../app/profile';
import type { Desk } from '../link/party';
import { STAKE } from '../progression/hubRelics';
import { world } from '../words/now';
import { worldText } from '../words/world';
import { WEATHERS } from '../world/weather';
import { SkyIcon } from './Omens';
import type { Play } from './play';

/** Which weather a run gets, and sparks from the other tables for the Deck of Chaos. A guest sees what the host has laid in. */
export const AltarSky = ({ g, desk, mine }: { g: Play; desk: Desk; mine: boolean }) => {
  const w = world.value;
  const sky = desk.weather ?? null;
  const has = progress.value.sparks;
  const told = sky ? w.weathers[sky] : w.altar.free;
  const short = mine && !desk.sparks && has < STAKE;
  return (
    <>
      <section class="ia-sky">
        <h3 class="ir-head">{w.altar.weather}</h3>
        <div class="ir-few" role="group" aria-label={w.altar.weather}>
          {([null, ...WEATHERS] as const).map((id) => (
            <button key={id ?? 'free'} type="button" class="ir-btn" aria-pressed={sky === id} disabled={!mine} onClick={() => g.sky(id)}>
              <SkyIcon id={id} />
              {(id ? w.weathers[id] : w.altar.free)[0]}
            </button>
          ))}
        </div>
        <p aria-live="polite">{worldText(told[1])}</p>
      </section>
      <section class="ia-deck" data-on={desk.sparks || undefined}>
        <h3 class="ir-head">
          {w.altar.deck[0]}
          {mine && <b>{w.altar.sparks(has)}</b>}
        </h3>
        <p>
          {worldText(w.altar.deck[1])} {short && w.altar.poor}
        </p>
        {mine && !short && (
          <button type="button" class="ir-btn" aria-pressed={desk.sparks} onClick={() => g.stake(!desk.sparks)}>
            {desk.sparks ? w.altar.take : w.altar.lay(STAKE)}
          </button>
        )}
      </section>
    </>
  );
};
