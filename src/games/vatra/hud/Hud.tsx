import type { ComponentChildren } from 'preact';
import { kit } from '../classes/kit';
import type { Hold, Tap } from '../player/controls';
import { keyName } from '../player/keys';
import { MAX_CHARGES } from '../player/moves';
import { ELEMENTS, SLOTS } from '../player/weave';
import { HEAVY } from '../realm/kinds';
import { handling } from '../ui/settings/kept';
import { gear, hall, screen } from '../words/now';
import { Portrait } from './bits';
import { Choose } from './Cards';
import { Emblem, Engraved } from './emblems/Emblem';
import { Icon, Own, Skill } from './icons';
import { affix, biomeName } from './names';
import { Omens, Sky } from './Omens';
import type { Play } from './play';
import { Before, Board, Down, Key, Marks, Notes, Strip, Wallet } from './RunHud';

/** What one sees while playing. The numbers in it are painted by ./play.ts and ./watch.ts and never by Preact. */

/** So many relics are shown one by one, with a mouse and with thumbs. */
const ROOM = 10;
const ROOM_SMALL = 5;

/* ------------------------------------------------------------ with thumbs */

/** A button under the thumb that works for as long as it is held. */
const Held = ({ g, what, first, cls = '', label, children, of }: { g: Play; what: Hold; first?: Tap; cls?: string; label: string; children: ComponentChildren; of?: string }) => {
  const off = () => g.controls.hold(what, false);
  let at: { x: number; y: number } | null = null;
  return (
    <button
      type="button"
      class={`hx-thumb ${cls}`}
      tabIndex={-1}
      aria-label={label}
      ref={of ? g.ref(of) : undefined}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        at = { x: e.clientX, y: e.clientY };
        if (first) g.controls.tap(first);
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
const Tapped = ({ g, what, cls = '', label, children, of, on }: { g: Play; what: Tap; cls?: string; label: string; children: ComponentChildren; of?: string; on?: boolean }) => (
  <button type="button" class={`hx-thumb ${cls}`} tabIndex={-1} aria-label={label} data-on={on || undefined} ref={of ? g.ref(of) : undefined} onPointerDown={(e) => (e.preventDefault(), g.controls.tap(what))} onContextMenu={(e) => e.preventDefault()}>
    {children}
  </button>
);
const Thumbs = ({ g }: { g: Play }) => {
  const w = hall.value;
  const cls = g.cls.value;
  const skill = w.classes[cls].skills;
  const { ref } = g;
  // Something lies at hand: then the button for it is lit.
  const hand = !!(g.near.value || g.watch.stall.value || g.watch.deed.value || g.watch.fallen.value?.can);
  return (
    <div class="hx-thumbs" style={{ '--own': handling.value.thumbs }}>
      <Held g={g} what="primary" cls="t-primary" label={skill[0][0]}>
        <Skill cls={cls} slot="primary" />
        <i class="hx-flow" ref={ref('flow')} />
      </Held>
      <Tapped g={g} what="roll" cls="t-roll" label={w.hud.roll}>
        <Icon id="roll" />
      </Tapped>
      <Held g={g} what="heavy" cls="t-heavy" label={skill[1][0]} of="heavy">
        <Skill cls={cls} slot="heavy" />
        <b ref={ref('heavys')} />
      </Held>
      {/* It stays down as a key does: whoever has chosen so takes hold of an edge only while it is held. */}
      <Held g={g} what="jump" first="jump" cls="t-jump" label={w.hud.jump}>
        <Icon id="jump" />
      </Held>
      <Tapped g={g} what="use" cls="t-use" label={w.hud.use} on={hand}>
        <Icon id="hand" />
      </Tapped>
      <Held g={g} what="special" cls="t-special" label={skill[2][0]} of="special">
        <Skill cls={cls} slot="special" />
        <b ref={ref('specials')} />
      </Held>
      <Tapped g={g} what="gift" cls="t-gift" label={skill[3][0]} of="gift">
        <Skill cls={cls} slot="gift" />
      </Tapped>
      <Tapped g={g} what="heal" cls="t-heal" label={w.hud.heal} of="flask0">
        <Icon id="health" />
        <b class="n" ref={ref('flask0n')} />
      </Tapped>
      <Tapped g={g} what="swift" cls="t-swift" label={w.hud.swift} of="flask1">
        <Icon id="speed" />
        <b class="n" ref={ref('flask1n')} />
      </Tapped>
      {cls === 'weaver' &&
        ELEMENTS.map((el) => (
          <Tapped key={el} g={g} what={el} cls={`t-el ${el}`} label={w.elements[el]} of={`el${el}`}>
            <Icon id={el} />
          </Tapped>
        ))}
    </div>
  );
};
const Stick = ({ g }: { g: Play }) => {
  const at = g.stick.value;
  if (!at) return null;
  const k = Math.min(1, g.controls.reach / (Math.hypot(at.dx, at.dy) || 1));
  return (
    <i class="va-stick" style={{ transform: `translate(${at.x}px, ${at.y}px)` }}>
      <i style={{ transform: `translate(${at.dx * k}px, ${at.dy * k}px)` }} />
    </i>
  );
};

/* ------------------------------------------------------------ the own hero and the friends */

const Party = ({ g }: { g: Play }) => {
  const { seat } = g.state.value;
  const w = screen.value.fight;
  const heft = g.heft.value;
  const { ref } = g;
  return (
    <ul class="hx-party">
      {g.heroes.value.map((h) => {
        const mine = h.id === seat;
        return (
          <li key={h.id} class={mine ? 'mine' : ''} ref={ref(`hero${h.id}`)}>
            <span class="hx-face" ref={ref(`life${h.id}`)}>
              <Portrait cls={h.cls} />
            </span>
            <div>
              <p>
                <b>{h.name}</b>
                {mine && (
                  <span class="hx-n" aria-label={w.life}>
                    <span class="hx-still" ref={ref('hpn')} />
                  </span>
                )}
              </p>
              <i class="hx-hp" ref={ref(`hp${h.id}`)}>
                <i ref={ref(`sh${h.id}`)} />
              </i>
              {mine && (
                <>
                  <i class="hx-xp" ref={ref(`xp${h.id}`)} />
                  <p class="hx-rank">
                    <span ref={ref('level')} />
                    <span class="hx-way" ref={ref('way')} />
                    <i class="hx-heft" data-weight={heft} title={gear.value.weights[heft][0]} role="img" aria-label={gear.value.weights[heft][0]}>
                      {w.weight[heft]}
                    </i>
                  </p>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
};

/* ------------------------------------------------------------ in front of something in the sanctuary */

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
    <button type="button" class="vh-near" tabIndex={-1} onClick={() => (near === 'shrine' ? g.controls.tap('use') : g.use())}>
      <Key>{keyName('use')}</Key>
      {near === 'forge' ? <Emblem id="passive:heart" /> : <Icon id={near === 'shrine' ? 'shrine' : near === 'path' ? 'ways' : 'hand'} />}
      {children}
    </button>
  );
  if (near === 'altar' || near === 'path' || near === 'shrine' || near === 'forge') return <Hand>{near === 'altar' ? w.hud.altar : near === 'forge' ? screen.value.book.near : near === 'path' ? w.hud.way : w.hud.curse}</Hand>;
  const c = w.classes[near];
  const mine = near === g.cls.value;
  return (
    <div class="vh-about ir-plate ir-grow">
      <h3 class="ir-head">
        <Own cls={near} />
        {c.name}
      </h3>
      <hr class="ir-rule" />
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

/* ------------------------------------------------------------ the corners */

/** The map, what the party carries, where it is and what it owns. */
const Corner = ({ g }: { g: Play }) => {
  const w = hall.value;
  const { role, code } = g.state.value;
  const { stone } = g.place.value;
  const touch = g.touch.value;
  const haven = g.phase.value === 'haven';
  const { ref } = g;
  return (
    <aside class="hx-corner ir-grow">
      <span class="hx-map">
        <canvas width="320" height="320" ref={g.map} role="img" aria-label={w.hud.map} />
      </span>
      {touch && (
        <span class="hx-side">
          <button type="button" class="ir-slot" aria-label={w.hud.pause} onClick={() => g.open('pause')}>
            <svg class="va-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M6 4H10V20H6zM14 4H18V20H14z" />
            </svg>
          </button>
          <button type="button" class="ir-slot" aria-label={w.hud.camera} onPointerDown={(e) => (e.preventDefault(), g.controls.tap('camera'))}>
            <Icon id="camera" />
          </button>
        </span>
      )}
      {stone && (
        <p class="hx-where">
          {biomeName(stone.biome)} <b>{w.altar.tier(stone.tier)}</b>
        </p>
      )}
      {!haven && <Strip g={g} room={touch ? ROOM_SMALL : ROOM} />}
      {stone && (
        <p class="hx-loot">
          <span role="img" aria-label={w.hud.lives(g.lives.value)} title={w.hud.lives(g.lives.value)} class="hx-lives">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} class={i < g.lives.value ? 'on' : ''} />
            ))}
          </span>
          <Wallet g={g} />
          {!touch && (
            <>
              <Engraved id="mark:ash" label={w.altar.ash} />
              <b ref={ref('ash')} />
              <Icon id="stone" label={w.altar.stones} />
              <b ref={ref('stones')} />
            </>
          )}
        </p>
      )}
      <button type="button" class="hx-room" onClick={() => g.open('friends')} aria-label={w.pause.friends}>
        <Icon id="friends" />
        {role === 'solo' ? w.hud.solo : w.hud.coop}
        {role !== 'solo' && !haven && <b>{code}</b>}
      </button>
    </aside>
  );
};

/** Dodges, what is woven, the gift of the class, the time and the weather. */
const Core = ({ g }: { g: Play }) => {
  const w = hall.value;
  const { ref } = g;
  const haven = g.phase.value === 'haven';
  return (
    <div class="hx-core ir-grow">
      <span class="hx-rolls" role="img" aria-label={w.hud.roll}>
        {Array.from({ length: MAX_CHARGES + g.spare.value }, (_, i) => (
          <i key={i} ref={ref(`roll${i}`)} />
        ))}
      </span>
      {g.cls.value === 'weaver' && (
        <span class="hx-weave" role="img" aria-label={w.hud.weave}>
          {Array.from({ length: SLOTS }, (_, i) => (
            <i key={i} ref={ref(`weave${i}`)}>
              {ELEMENTS.map((el) => (
                <Icon key={el} id={el} />
              ))}
            </i>
          ))}
        </span>
      )}
      <div class="hx-gauge">
        {!haven && <Sky g={g} />}
        <i ref={ref('gauge')} role="img" aria-label={screen.value.fight.gauge} />
        {!haven && (
          <b>
            <span class="hx-still" ref={ref('w-time')} />
          </b>
        )}
      </div>
    </div>
  );
};

/** The skills with their keys, the flasks, and which way one looks at it all. */
const Arms = ({ g }: { g: Play }) => {
  const w = hall.value;
  const cls = g.cls.value;
  const skill = w.classes[cls].skills;
  const tps = g.tps.value;
  const weaves = cls === 'weaver';
  const { ref } = g;
  return (
    <div class="hx-arms ir-grow">
      {weaves && (
        <ul class="hx-elements">
          {ELEMENTS.map((el, i) => (
            <li key={el} class={el} title={w.elements[el]} ref={ref(`el${el}`)}>
              <Icon id={el} label={w.elements[el]} />
              <Key>{String(i + 1)}</Key>
            </li>
          ))}
        </ul>
      )}
      <ul class="hx-slots">
        {(['primary', 'heavy', 'special', 'gift'] as const).map((slot, i) => (
          <li key={slot} title={skill[i]![0]}>
            <span class={`ir-slot hx-skill ${slot}`} ref={slot === 'primary' ? undefined : ref(slot)}>
              <Skill cls={cls} slot={slot} />
              {(slot === 'heavy' || slot === 'special') && <b ref={ref(`${slot}s`)} />}
              {slot === 'primary' && <i class="hx-flow" ref={ref('flow')} />}
              {slot === 'primary' && g.bag.value.auto && <i class="hx-auto" />}
            </span>
            <Key>{keyName(slot)}</Key>
          </li>
        ))}
        {(['health', 'speed'] as const).map((id, i) => (
          <li key={id} title={i ? w.hud.swift : w.hud.heal}>
            <span class={`ir-slot hx-flask ${id}`} ref={ref(`flask${i}`)}>
              <Icon id={id} />
              <b class="n" ref={ref(`flask${i}n`)} />
            </span>
            <Key>{keyName(i ? 'swift' : 'heal')}</Key>
          </li>
        ))}
        <li>
          <button type="button" class="hx-view" tabIndex={-1} aria-label={`${w.hud.camera}: ${tps ? 'TPS' : 'ISO'}`} onClick={() => g.swing()}>
            <span data-on={!tps || undefined}>ISO</span>
            <span data-on={tps || undefined}>TPS</span>
          </button>
          <Key>{keyName('camera')}</Key>
        </li>
      </ul>
    </div>
  );
};

/** A dot, four ticks that come closer over somebody, and what the height and a sure blow have to say. */
const Reticle = ({ g }: { g: Play }) => {
  const { ref } = g;
  return (
    <span class="hx-reticle" ref={ref('reticles')} aria-hidden="true">
      <canvas width="560" height="560" ref={g.ring} hidden={!g.tps.value} />
      <i class="hx-ticks" ref={ref('reticle')}>
        <i />
        <i />
        <i />
        <i />
      </i>
      <i class="hx-sure" ref={ref('sure')} />
      <span class="hx-fall" ref={ref('falls')}>
        <b ref={ref('fall')} />
      </span>
    </span>
  );
};

const Foe = ({ g }: { g: Play }) => {
  const foe = g.foe.value;
  const w = hall.value;
  if (!foe) return null;
  const { ref } = g;
  return (
    <div class="hx-foe" data-big={foe.keeper || foe.elite || HEAVY.has(foe.kind) ? undefined : true}>
      <b>{foe.keeper ? w.hud.keeper : w.foes[foe.kind]}</b>
      {foe.affix && <small>{affix(foe.affix)}</small>}
      <i ref={ref('foe')} />
      <i class="jar" role="img" aria-label={w.hud.stagger} ref={ref('jar')} />
    </div>
  );
};

export const Hud = ({ g }: { g: Play }) => {
  const w = hall.value;
  const { role, away } = g.state.value;
  const tps = g.tps.value;
  const touch = g.touch.value;
  return (
    <div
      class="va-hud vh-hud"
      data-touch={touch || undefined}
      data-view={tps ? 'tps' : 'iso'}
      data-down={g.down.value || undefined}
      // Under a page nothing of the fight is seen; and what stands in the way of something larger makes room for it.
      data-hush={(g.over.value && g.over.value !== 'friends') || undefined}
      data-aside={(!!g.watch.choice.value && role !== 'solo') || undefined}
      data-hand={g.watch.stall.value ? 'stall' : g.near.value ? (g.near.value in w.classes ? 'about' : 'near') : undefined}
    >
      <i class="hx-dusk" aria-hidden="true" />
      <div class="hx-left ir-grow">
        <Board g={g} />
        <Party g={g} />
      </div>
      <Corner g={g} />
      <div class="hx-top ir-grow">
        <Foe g={g} />
        {g.curse.value !== null && (
          <p class="hx-event">
            <Icon id="shrine" />
            {w.hud.cursed(g.curse.value)}
          </p>
        )}
        <Omens g={g} />
        <p class="vh-line" role="status">
          {away ? w.hud.away : g.going.value !== null ? w.hud.going(g.going.value) : g.line.value}
        </p>
      </div>
      {g.call.value && (
        <p class={`vh-call ${g.call.value.what}`} key={g.call.value.n} aria-hidden="true">
          {w.calls[g.call.value.what]}
        </p>
      )}
      <Core g={g} />
      {touch ? <Thumbs g={g} /> : <Arms g={g} />}
      <Reticle g={g} />
      <Marks g={g} />
      {g.watch.stall.value ? <Before g={g} /> : <Near g={g} />}
      <Notes g={g} />
      <Down g={g} />
      {role !== 'solo' && !g.over.value && <Choose g={g} />}
      {g.tally.value && (
        <p class="vh-tally ir-grow">
          <b>{g.tally.value.dps}</b> {w.hud.dps}
        </p>
      )}
      {tps && !touch && !g.caught.value && !g.over.value && <p class="vh-tip ir-grow">{w.hud.catch}</p>}
      <Stick g={g} />
    </div>
  );
};
