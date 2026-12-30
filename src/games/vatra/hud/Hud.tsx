import type { ComponentChildren } from 'preact';
import { kit } from '../classes/kit';
import type { Hold, Tap } from '../player/controls';
import { MAX_CHARGES } from '../player/moves';
import { ELEMENTS, SLOTS } from '../player/weave';
import { HEAVY } from '../realm/kinds';
import { REACH } from '../ui/input';
import { hall, screen } from '../words/now';
import { Portrait } from './bits';
import { Emblem } from './emblems/Emblem';
import { Icon, Own, Skill } from './icons';
import { affix, biomeName } from './names';
import type { Play } from './play';
import { Before, Board, Choose, Down, Key, Marks, Notes, Strip, Wallet } from './RunHud';

/** A button under the thumb that works for as long as it is held. */
const Held = ({ g, what, cls = '', label, children, of }: { g: Play; what: Hold; cls?: string; label: string; children: ComponentChildren; of?: string }) => {
  const off = () => g.controls.hold(what, false);
  let at: { x: number; y: number } | null = null;
  return (
    <button
      type="button"
      class={`va-skill quiet ${cls}`}
      tabIndex={-1}
      aria-label={label}
      ref={of ? g.ref(of) : undefined}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        at = { x: e.clientX, y: e.clientY };
        g.controls.hold(what, true);
      }}
      onPointerMove={(e) => {
        if (!at) return;
        // The thumb that strikes turns the view as well.
        g.controls.swipe(e.clientX - at.x, e.clientY - at.y);
        at = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => (at = (off(), null))}
      onPointerCancel={() => (at = (off(), null))}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
};
const Tapped = ({ g, what, cls = '', label, children, of }: { g: Play; what: Tap; cls?: string; label: string; children: ComponentChildren; of?: string }) => (
  <button type="button" class={`va-skill quiet ${cls}`} tabIndex={-1} aria-label={label} ref={of ? g.ref(of) : undefined} onPointerDown={(e) => (e.preventDefault(), g.controls.tap(what))} onContextMenu={(e) => e.preventDefault()}>
    {children}
  </button>
);
const Party = ({ g }: { g: Play }) => {
  const { seat } = g.state.value;
  return (
    <ul class="vh-party">
      {g.heroes.value.map((h) => (
        <li key={h.id} class={h.id === seat ? 'mine' : ''} ref={g.ref(`hero${h.id}`)}>
          <Portrait cls={h.cls} />
          <b>{h.name}</b>
          <i class="hp" ref={g.ref(`hp${h.id}`)}>
            <i ref={g.ref(`sh${h.id}`)} />
          </i>
          <i class="xp" ref={g.ref(`xp${h.id}`)} />
        </li>
      ))}
    </ul>
  );
};

/** Whether a skill lays something on enemies or sets it off. */
const Deed = ({ s }: { s: { ail?: unknown; det?: boolean } }) => {
  const w = hall.value.hud;
  return s.det || s.ail ? <em>{s.det ? w.sets : w.primes}</em> : null;
};

const Near = ({ g }: { g: Play }) => {
  const near = g.near.value;
  const w = hall.value;
  if (!near) return null;
  const Hand = ({ children }: { children: ComponentChildren }) => (
    // A curse is woken by the hero, like everything else in the rules.
    <button type="button" class="vh-near quiet" tabIndex={-1} onClick={() => (near === 'shrine' ? g.controls.tap('use') : g.use())}>
      <Key>E</Key>
      {near === 'forge' ? <Emblem id="passive:heart" /> : <Icon id={near === 'shrine' ? 'shrine' : near === 'path' ? 'ways' : 'hand'} />}
      {children}
    </button>
  );
  if (near === 'altar' || near === 'path' || near === 'shrine' || near === 'forge') return <Hand>{near === 'altar' ? w.hud.altar : near === 'forge' ? screen.value.book.near : near === 'path' ? w.hud.way : w.hud.curse}</Hand>;
  const c = w.classes[near];
  const mine = near === g.cls.value;
  return (
    <div class="vh-about">
      <h3>
        <Own cls={near} />
        {c.name}
      </h3>
      <ul>
        {(['primary', 'heavy', 'special', 'gift'] as const).map((slot, i) => (
          <li key={slot}>
            <Skill cls={near} slot={slot} />
            <span>
              <b>{c.skills[i]![0]}</b>
              {c.skills[i]![1]}
              {slot !== 'gift' && <Deed s={kit({ cls: near, path: null }, slot)} />}
            </span>
          </li>
        ))}
      </ul>
      <Hand>{mine ? w.hud.way : w.hud.be(c.name)}</Hand>
    </div>
  );
};

const Stick = ({ g }: { g: Play }) => {
  const at = g.stick.value;
  if (!at) return null;
  const k = Math.min(1, REACH / (Math.hypot(at.dx, at.dy) || 1));
  return (
    <i class="va-stick" style={{ transform: `translate(${at.x}px, ${at.y}px)` }}>
      <i style={{ transform: `translate(${at.dx * k}px, ${at.dy * k}px)` }} />
    </i>
  );
};

/** What one sees while playing. The numbers in it are painted by ./play.ts and never by Preact. */
export const Hud = ({ g }: { g: Play }) => {
  const w = hall.value;
  const { role, code, away } = g.state.value;
  const cls = g.cls.value;
  const tps = g.tps.value;
  const touch = g.touch.value;
  const haven = g.phase.value === 'haven';
  const { stone } = g.place.value;
  const { ref } = g;
  const skill = w.classes[cls].skills;
  const weaves = cls === 'weaver';
  const foe = g.foe.value;
  return (
    <div class="va-hud vh-hud" data-touch={touch || undefined} data-view={tps ? 'tps' : 'iso'} data-down={g.down.value || undefined}>
      <div class="vr-left">
        <Party g={g} />
        <Board g={g} />
        {!haven && <Strip g={g} room={touch ? 6 : 16} />}
      </div>

      <aside class="vh-corner">
        <button type="button" class="vh-pill quiet" onClick={() => g.open('friends')} aria-label={w.pause.friends}>
          ANUN.IO <i>•</i> {role === 'solo' ? w.hud.solo : w.hud.coop}
          {role !== 'solo' && !haven && <b>{code}</b>}
        </button>
        <span class="vh-map">
          <canvas width="216" height="216" ref={g.map} role="img" aria-label={w.hud.map} />
        </span>
        <span class="vh-where">
          {stone ? (
            <>
              {biomeName(stone.biome)} <b>{stone.tier}</b>
            </>
          ) : null}
        </span>
        {stone && (
          <span class="vh-loot">
            <span role="img" aria-label={w.hud.lives(g.lives.value)} class="vh-lives">
              {[0, 1, 2, 3].map((i) => (
                <i key={i} class={i < g.lives.value ? 'on' : ''} />
              ))}
            </span>
            <Wallet g={g} />
            {!touch && (
              <>
                <Emblem id="mark:ash" label={w.altar.ash} />
                <b ref={ref('ash')} />
                <Icon id="stone" label={w.altar.stones} />
                <b ref={ref('stones')} />
              </>
            )}
          </span>
        )}
        {touch && (
          <button type="button" class="vh-round quiet" aria-label={w.hud.pause} onClick={() => g.open('pause')}>
            <svg class="va-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M4.500 2.500H10V21.500H4.500zM14 2.500H19.500V21.500H14z" />
            </svg>
          </button>
        )}
      </aside>

      {foe && (
        <div class={`va-foe ${foe.keeper || foe.elite || HEAVY.has(foe.kind) ? '' : 'morok'}`}>
          <b>{foe.keeper ? w.hud.keeper : w.foes[foe.kind]}</b>
          <i ref={ref('foe')} />
          <i class="jar" role="img" aria-label={w.hud.stagger} ref={ref('jar')} />
          {foe.affix && <small>{affix(foe.affix)}</small>}
        </div>
      )}
      {g.curse.value !== null && (
        <p class="vh-curse">
          <Icon id="shrine" />
          {w.hud.cursed(g.curse.value)}
        </p>
      )}
      {g.call.value && (
        <p class={`vh-call ${g.call.value.what}`} key={g.call.value.n} aria-hidden="true">
          {w.calls[g.call.value.what]}
        </p>
      )}

      <div class="vh-core">
        {!haven && (
          <span class="vh-time">
            <span ref={ref('level')} />
          </span>
        )}
        <span class="vh-rolls" role="img" aria-label={w.hud.roll}>
          {Array.from({ length: MAX_CHARGES }, (_, i) => (
            <i key={i} ref={ref(`roll${i}`)} />
          ))}
        </span>
        {weaves && (
          <span class="vh-weave" role="img" aria-label={w.hud.weave}>
            {Array.from({ length: SLOTS }, (_, i) => (
              <i key={i} ref={ref(`weave${i}`)}>
                {ELEMENTS.map((el) => (
                  <Icon key={el} id={el} />
                ))}
              </i>
            ))}
          </span>
        )}
      </div>

      {touch ? (
        <div class="vh-thumbs">
          <Held g={g} what="primary" cls="t-primary" label={skill[0][0]}>
            <Skill cls={cls} slot="primary" />
          </Held>
          <Held g={g} what="heavy" cls="t-heavy" label={skill[1][0]} of="heavy">
            <Skill cls={cls} slot="heavy" />
            <b ref={ref('heavys')} />
          </Held>
          <Held g={g} what="special" cls="t-special" label={skill[2][0]} of="special">
            <Skill cls={cls} slot="special" />
            <b ref={ref('specials')} />
          </Held>
          <Tapped g={g} what="gift" cls="t-gift" label={skill[3][0]} of="gift">
            <Skill cls={cls} slot="gift" />
          </Tapped>
          <Tapped g={g} what="roll" cls="t-roll" label={w.hud.roll}>
            <Icon id="roll" />
          </Tapped>
          <Tapped g={g} what="jump" cls="t-jump" label={w.hud.jump}>
            <Icon id="jump" />
          </Tapped>
          <Tapped g={g} what="heal" cls="t-heal" label={w.hud.heal} of="flask0">
            <Icon id="health" />
            <b ref={ref('flask0n')} />
          </Tapped>
          <Tapped g={g} what="swift" cls="t-swift" label={w.hud.swift} of="flask1">
            <Icon id="speed" />
            <b ref={ref('flask1n')} />
          </Tapped>
          <Tapped g={g} what="camera" cls="t-camera" label={w.hud.camera}>
            <Icon id="camera" />
          </Tapped>
          {weaves && ELEMENTS.map((el) => (
            <Tapped key={el} g={g} what={el} cls={`t-el ${el}`} label={w.elements[el]} of={`el${el}`}>
              <Icon id={el} />
            </Tapped>
          ))}
        </div>
      ) : (
        <div class="vh-arms">
          {weaves && (
            <ul class="vh-elements">
              {ELEMENTS.map((el, i) => (
                <li key={el} class={el} title={w.elements[el]} ref={ref(`el${el}`)}>
                  <Icon id={el} label={w.elements[el]} />
                  <Key>{String(i + 1)}</Key>
                </li>
              ))}
            </ul>
          )}
          <ul class="vh-slots">
            {(['primary', 'heavy', 'special'] as const).map((slot, i) => (
              <li key={slot} class="va-skill" title={skill[i]![0]} ref={slot === 'primary' ? undefined : ref(slot)}>
                <Skill cls={cls} slot={slot} />
                {slot !== 'primary' && <b ref={ref(`${slot}s`)} />}
                {slot === 'primary' && (
                  <span class="vh-auto" data-on={g.bag.value.auto || undefined}>
                    <Key>G</Key>
                  </span>
                )}
                {slot === 'special' && <Key>Q</Key>}
              </li>
            ))}
            <li class="va-skill vh-gift" title={skill[3][0]} ref={ref('gift')}>
              <Skill cls={cls} slot="gift" />
              <Key>C</Key>
            </li>
            {(['health', 'speed'] as const).map((id, i) => (
              <li key={id} class={`va-skill vh-flask ${id}`} title={i ? w.hud.swift : w.hud.heal} ref={ref(`flask${i}`)}>
                <Icon id={id} />
                <b ref={ref(`flask${i}n`)} />
                <Key>{weaves ? (i ? 'T' : 'R') : i ? '2' : '1'}</Key>
              </li>
            ))}
          </ul>
          <button type="button" class="vh-badge quiet" tabIndex={-1} aria-label={w.hud.camera} onClick={() => g.swing()}>
            <Icon id="camera" />
            {tps ? 'TPS' : 'ISO'}
            <Key>V</Key>
          </button>
        </div>
      )}

      <span class="vh-reticle" ref={ref('reticles')} aria-hidden="true">
        <canvas width="480" height="480" ref={g.ring} hidden={!tps} />
        <i ref={ref('reticle')} />
      </span>
      <Marks g={g} />
      {g.watch.stall.value ? <Before g={g} /> : <Near g={g} />}
      <Notes g={g} />
      <Down g={g} />
      {role !== 'solo' && !g.over.value && <Choose g={g} />}
      {g.tally.value && (
        <p class="vh-tally">
          <b>{g.tally.value.dps}</b> {w.hud.dps}
        </p>
      )}
      <p class="vh-line" role="status">
        {away ? w.hud.away : g.going.value !== null ? w.hud.going(g.going.value) : g.line.value}
      </p>
      {tps && !touch && !g.caught.value && !g.over.value && <p class="vh-tip">{w.hud.catch}</p>}
      <Stick g={g} />
    </div>
  );
};
