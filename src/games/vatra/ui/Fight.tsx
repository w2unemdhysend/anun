import { useState } from 'preact/hooks';
import { Button, Face, Gifts, Panel, Pips, Word } from './bits';
import { words, type Game } from './game';
import { clockOf } from './hud';
import { GiftIcon, Sign, SkillIcon } from './icons';
import { REACH } from './input';
import { giftText } from './numbers';
import { Options } from './Screens';

/** Up to four portraits, the clock, the fire and the skill. What moves in them is drawn by ./hud.ts. */
export const Hud = ({ g }: { g: Game }) => {
  const w = words.value;
  const { ref } = g.hud;
  const { members, mine, code } = g.status.value;
  const others = members.filter((m) => m.id !== mine);
  const way = !code ? null : g.status.value.away || others.some((m) => !m.here) ? 'lost' : others.some((m) => m.way === 'relayed') ? 'relayed' : 'direct';
  const me = g.party.value.find((h) => h.id === g.session.seat);
  const foe = g.foe.value;
  return (
    <div class="va-hud" data-touch={g.touch.value || undefined}>
      <Button class="va-pause" label={w.hud.pause} onClick={() => g.pause(true)}>
        <Sign id="pause" />
      </Button>
      <p class="va-net">
        ADUN.IO • {code ? w.hud.coop : w.hud.solo}
        {way && <Sign id={way} label={w.room.way[way]} />}
      </p>
      {foe && (
        <div class={`va-foe ${foe}`}>
          <b>{w.foes[foe]}</b>
          <i ref={ref('foe')} />
        </div>
      )}
      <ul class="va-party">
        {g.party.value.map((h) => (
          <li key={h.id} ref={ref(`hero${h.id}`)} title={h.name}>
            <Face cls={h.cls} />
            <i class="hp" ref={ref(`hp${h.id}`)}>
              <i class="shield" ref={ref(`shield${h.id}`)} />
            </i>
            <i class="xp" ref={ref(`xp${h.id}`)} />
          </li>
        ))}
      </ul>
      <div class="va-plate va-clock">
        <span>
          <b ref={ref('clock')} /> • <b ref={ref('level')} />
        </span>
        <i ref={ref('fire')} role="img" aria-label={w.hud.fire} />
      </div>
      <div class="va-arm">
        <Gifts list={g.gifts.value} />
        {me && (
          <button
            type="button"
            tabIndex={-1}
            class="va-skill quiet"
            aria-label={`${w.classes[me.cls].skill} (${w.hud.skillKey})`}
            ref={ref('skill')}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              g.controls.thumb = true;
            }}
            onPointerUp={() => (g.controls.thumb = false)}
            onPointerCancel={() => (g.controls.thumb = false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <SkillIcon cls={me.cls} />
            <b ref={ref('wait')} />
          </button>
        )}
      </div>
      {[0, 1, 2, 3].map((i) => (
        <i key={`to${i}`} class="va-to friend" hidden ref={ref(`to${i}`)}>
          <Sign id="arrow" />
        </i>
      ))}
      {[0, 1, 2, 3].map((i) => (
        <i key={`fire${i}`} class="va-to brazier" hidden ref={ref(`fire${i}`)}>
          <Sign id="arrow" />
        </i>
      ))}
      <Stick g={g} />
      <p class="va-sr" role="status">
        {g.fallen.value && w.notes.down(g.fallen.value)} {g.dawn.value && w.notes.dawn}
      </p>
    </div>
  );
};

const Stick = ({ g }: { g: Game }) => {
  const at = g.stick.value;
  if (!at) return null;
  const k = Math.min(1, REACH / (Math.hypot(at.dx, at.dy) || 1));
  return (
    <i class="va-stick" style={{ transform: `translate(${at.x}px, ${at.y}px)` }}>
      <i style={{ transform: `translate(${at.dx * k}px, ${at.dy * k}px)` }} />
    </i>
  );
};

/** The numbers stand out from the words around them. */
const NUMBER = /([−+]?\d+(?:[.,]\d+)?[%°]?(?: → [−+]?\d+(?:[.,]\d+)?[%°]?)?)/;
const numbered = (text: string) => text.split(NUMBER).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

export const Cards = ({ g }: { g: Game }) => {
  const c = g.choice.value;
  if (!c) return null;
  const w = words.value.choice;
  const waiting = c.others.filter((o) => !o.done);
  return (
    <Panel over class="va-cards" key={`${c.why}${c.level}`} label={c.why === 'level' ? w.level(c.level) : w.brazier}>
      <h2>{c.why === 'level' ? w.level(c.level) : w.brazier}</h2>
      <div class={`va-offers ${c.mine === null ? '' : 'va-set'}`}>
        {c.offers.map((o, i) => (
          <button
            key={o.gift}
            type="button"
            class={`va-card quiet ${c.mine === i ? 'mine' : ''}`}
            data-first={i === 0 || undefined}
            style={{ '--i': i }}
            onClick={() => g.choose(i)}
            aria-pressed={c.mine === i}
          >
            <kbd>{i + 1}</kbd>
            <GiftIcon id={o.gift} />
            <b>{words.value.gifts[o.gift][0]}</b>
            <span>{numbered(giftText(words.value, o.gift, o.level))}</span>
            {o.level === 1 && <em>{w.fresh}</em>}
            <Pips level={o.level} max={o.max} />
          </button>
        ))}
      </div>
      {c.others.length > 0 && (
        <div class="va-others">
          {c.left !== null && (
            <b class="va-left" role="timer">
              {w.left(c.left)}
            </b>
          )}
          {c.others.map((o) => (
            <span key={o.id} class={o.done ? 'va-in' : ''} title={o.name}>
              <Face cls={o.cls} />
            </span>
          ))}
          <span class="va-sr" role="status">
            {waiting.length ? w.waiting(waiting.map((o) => o.name).join(', ')) : ''}
          </span>
        </div>
      )}
    </Panel>
  );
};

export const Pause = ({ g }: { g: Game }) => {
  const w = words.value.pause;
  const { host, paused } = g.status.value;
  const [sure, setSure] = useState(false);
  return (
    <Panel over class="va-halt" label={w.title}>
      {/* A guest cannot stop the night, so it is not called a pause. */}
      {host || paused ? <h2>{w.title}</h2> : <Word />}
      {!host && !paused && <p>{w.running}</p>}
      <Button first class="va-big" onClick={() => g.pause(false)}>
        {host ? w.on : w.go}
      </Button>
      <Options g={g} />
      <Gifts list={g.gifts.value} />
      <Button class={sure ? 'va-sure' : ''} onClick={() => (sure ? g.leave() : setSure(true))}>
        {sure ? w.sure : host ? w.end : words.value.room.leave}
      </Button>
    </Panel>
  );
};

const count = (n: number): string => Math.round(n).toLocaleString(words.value.point === ',' ? 'uk' : 'en');

export const End = ({ g }: { g: Game }) => {
  const e = g.end.value;
  if (!e) return null;
  const w = words.value.end;
  const { host } = g.status.value;
  return (
    <Panel over class={`va-end ${e.won ? 'won' : 'lost'}`} label={e.won ? w.won : w.lost}>
      <h2>{e.won ? w.won : w.lost}</h2>
      <dl class="va-sum">
        <div>
          <dt>{w.time}</dt>
          <dd>{clockOf(e.time)}</dd>
        </div>
        <div>
          <dt>{w.level}</dt>
          <dd>{e.level}</dd>
        </div>
        <div>
          <dt>{w.kills}</dt>
          <dd>{count(e.kills)}</dd>
        </div>
        <div class={e.record ? 'record' : ''}>
          <dt>{w.record}</dt>
          <dd>{clockOf(e.record ? e.time : (e.best?.time ?? e.time))}</dd>
        </div>
      </dl>
      <ul class="va-tally">
        {e.heroes.map((h) => (
          <li key={h.id}>
            <Face cls={h.cls} />
            <b>{h.name}</b>
            <span>
              {w.kills} {count(h.kills)} • {w.damage} {count(h.dealt)}
            </span>
            <Gifts list={h.gifts} />
          </li>
        ))}
      </ul>
      <footer>
        {host ? (
          <Button first class="va-big" onClick={() => g.again()}>
            {w.again}
          </Button>
        ) : (
          <p>{w.wait}</p>
        )}
        <Button first={!host} onClick={() => g.leave()}>
          {w.menu}
        </Button>
      </footer>
    </Panel>
  );
};
