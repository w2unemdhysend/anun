import { useEffect, useState } from 'preact/hooks';
import { plan } from '../../../app/perf';
import { t } from '../../../app/settings';
import { layout, lobby, pictures } from '../../../app/state';
import { headOf } from '../../../scene/layout';
import { SUITS } from '../../../scene/palette';
import { Avatar } from '../../../ui/art';
import { Btn } from '../../../ui/bits';
import { Frame } from '../../../ui/frames';
import { Icon } from '../../../ui/icons';
import { canStack, colorOf, mustPlayDrawn, type Color } from '../engine';
import { callAnun, calling, catchable, catchThem, challenge, chooseColor, chooseTarget, draw, isMyTurn, keep, playable, tryPlay } from '../play';
import { clock, hud, pileAt, prompt, tx, wordAbove } from '../state';
import { LazyKeys, LazyPill } from './Lazy';
import { Intro, Note } from './Rules';

const px = (n: number): string => `${n.toFixed(1)}px`;

/* Same four marks as on the cards: triangle, circle, square, star. */
const SYMBOL = [
  'M12 3L22 20.500H2z',
  'M12 2.500a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z',
  'M3.5 3.500h17v17h-17z',
  'M12 1.500l3 7 7.5.6-5.7 5 1.7 7.400L12 17.6 5.5 21.500l1.7-7.4-5.7-5L9 8.500z',
];
export const SuitMark = ({ c, size = 20 }: { c: number; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d={SYMBOL[c]} fill="currentColor" />
  </svg>
);

/** The colour behind the name drains as the turn runs out. CSS does the counting. The portrait and its frame stay free. */
const Fuse = () => {
  const c = clock.value;
  if (!c || c.total <= 0) return null;
  return <i key={c.end} class="fuse" style={{ animationDuration: `${c.total}ms`, animationDelay: `${Math.min(0, c.end - performance.now() - c.total)}ms` }} />;
};

const Badge = ({ seat, self }: { seat: number; self?: boolean }) => {
  const h = hud.value!;
  const l = layout.value!;
  const s = lobby.value!.seats[seat];
  if (!s) return null;
  const tr = tx.value.table;
  const { view } = h;
  const over = view.phase === 'roundEnd' || view.phase === 'matchEnd';
  const active = h.turn === seat && !over;
  const aiming = !self && prompt.value?.kind === 'target';
  const exposed = !self && !over && view.exposed[seat] === true && h.settled;
  const n = h.counts[seat] ?? 0;
  const place = (seat - view.me + view.counts.length) % view.counts.length;
  const spot = self ? null : l.seats[place - 1];
  if (!self && !spot) return null;
  const auto = !self && !over && s.isLazyAuto === true && !s.bot && s.online;
  const Tag = aiming || exposed ? 'button' : 'div';
  return (
    <Tag
      type={Tag === 'button' ? 'button' : undefined}
      class={`badge ${self ? 'self' : 'rival'} ${s.frame === 'none' ? '' : 'dressed'} ${active ? 'active' : ''} ${aiming ? 'aim' : ''} ${exposed ? 'exposed' : ''} ${s.online ? '' : 'away'}`}
      style={spot ? { left: px(spot.badge.x), top: px(spot.badge.y), width: px(spot.badge.w), height: px(spot.badge.h), '--a': px(l.avatar), '--head': px(headOf(spot.badge, l.avatar).h) } : undefined}
      aria-label={`${s.name}, ${t.value.common.cards(n)}${s.online ? '' : `, ${tr.waiting}`}${auto ? `, ${tx.value.lazy.mode}` : ''}`}
      onClick={aiming ? () => chooseTarget(seat) : exposed ? () => catchThem(seat) : undefined}
    >
      <span class="badge-name">
        {active && <Fuse />}
        {s.name}
      </span>
      <span class={`badge-head f-${s.frame} ${self || active ? '' : 'still'}`}>
        <span class="badge-face">
          <Avatar avatar={s.avatar} picture={pictures.value[s.id]} />
          {(aiming || exposed) && <Icon name="target" />}
          {!s.online && <Icon name="wifi-off" />}
          {s.bot && !self && (
            <i class="badge-bot">
              <Icon name="robot" size={12} />
            </i>
          )}
          {auto && <i class="badge-auto">{tx.value.lazy.tag}</i>}
        </span>
        <Frame id={s.frame} />
      </span>
      {/* The first card of a deal is no alarm. */}
      <span class={`badge-count ${n === 1 && h.turn >= 0 ? 'one' : n > 9 ? 'many' : ''}`}>
        <b key={n}>{n}</b>
        {view.rules.format === 'classic' && <small>{view.scores[seat]}</small>}
      </span>
    </Tag>
  );
};

/** Four-sector radial colour picker. */
const Wheel = ({ onPick, onCancel, title }: { onPick: (c: Color) => void; onCancel?: () => void; title: string }) => {
  const names = tx.value.colors;
  const cx = [26, 74, 74, 26];
  const cy = [26, 26, 74, 74];
  // Clockwise from top left: red, blue, yellow, green, as on the Wild card itself.
  const order: Color[] = [0, 1, 3, 2];
  const paths = ['M50 50H3A47 47 0 0 1 50 3z', 'M50 50V3A47 47 0 0 1 97 50z', 'M50 50H97A47 47 0 0 1 50 97z', 'M50 50V97A47 47 0 0 1 3 50z'];
  return (
    <div class="wheel-veil" onClick={(e) => !(e.target as Element).closest('svg, button') && onCancel?.()}>
      <div class="wheel" role="group" aria-label={title}>
        <h2>{title}</h2>
        <svg viewBox="-4 -4 108 108">
          <circle cx="50" cy="52" r="52" fill="#21090e" opacity=".55" />
          <circle cx="50" cy="50" r="52" fill="#21090e" />
          {order.map((c, i) => (
            <g
              key={c}
              class={`sector q${i}`}
              role="button"
              tabIndex={0}
              aria-label={names[c]}
              onClick={() => onPick(c)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                e.stopPropagation();
                onPick(c);
              }}
            >
              <path d={paths[i]} fill={SUITS[c]!.base} />
              <path d={paths[i]} fill={SUITS[c]!.light} opacity=".5" transform="translate(50 50) scale(.72) translate(-50 -50)" />
              <g transform={`translate(${cx[i]! - 9} ${cy[i]! - 9}) scale(.75)`} fill="#fffaf0">
                <path d={SYMBOL[c]} />
              </g>
            </g>
          ))}
          <circle cx="50" cy="50" r="9" fill="#fffaf0" stroke="#21090e" stroke-width="3" />
        </svg>
        {onCancel && (
          <Btn tone="ink" onClick={onCancel}>
            {t.value.common.cancel}
          </Btn>
        )}
      </div>
    </div>
  );
};

const Ask = () => {
  const h = hud.value!;
  const v = h.view;
  const tr = tx.value.table;
  const seats = lobby.value!.seats;
  if (prompt.value?.kind === 'target') {
    return (
      <div class="ask">
        <div class="ask-say">
          <h2>{tr.pickTarget}</h2>
        </div>
        <div class="ask-keys">
          <Btn tone="ink" onClick={() => (prompt.value = null)}>
            {t.value.common.cancel}
          </Btn>
        </div>
      </div>
    );
  }
  if (!isMyTurn() || prompt.value) return null;
  if (v.phase === 'play' && v.stack > 0) {
    const bold = v.challengeable >= 0;
    const canAnswer = v.hand.some((id) => canStack(v, id));
    return (
      <div class="ask hot">
        <div class="ask-say">
          <h2>{bold ? tr.challengeTitle(seats[v.challengeable]?.name ?? '') : tr.penaltyTitle(v.stack)}</h2>
          {canAnswer && <p>{tr.stackHint}</p>}
        </div>
        <div class="ask-keys">
          {bold && (
            <Btn tone="blue" icon="eye" onClick={challenge}>
              {tr.challenge}
            </Btn>
          )}
          <Btn tone="red" icon="shield" onClick={draw}>
            {tr.accept(v.stack)}
          </Btn>
        </div>
      </div>
    );
  }
  if (v.phase === 'drawn' && v.drawn !== null) {
    const id = v.drawn;
    return (
      <div class="ask">
        <div class="ask-keys">
          {!mustPlayDrawn(v, v.hand) && (
            <Btn tone="paper" icon="cards" onClick={keep}>
              {tr.keep}
            </Btn>
          )}
          <Btn tone="green" icon="play" onClick={() => tryPlay(id)}>
            {tr.play}
          </Btn>
        </div>
      </div>
    );
  }
  return null;
};

const Hint = () => {
  const h = hud.value!;
  const [gone, setGone] = useState(() => sessionStorage.getItem('anun.hint') === '1');
  const first = h.view.round === 1 && isMyTurn() && h.view.stack === 0 && h.view.phase === 'play' && !prompt.value;
  const played = h.view.counts[h.view.me]! < 7;
  useEffect(() => {
    if (!played || gone) return;
    sessionStorage.setItem('anun.hint', '1');
    setGone(true);
  }, [played]);
  if (gone || !first) return null;
  return <div class="hint">{matchMedia('(pointer: coarse)').matches ? tx.value.table.hintTouch : tx.value.table.hintMouse}</div>;
};

/** What the table is asking for right now, or a first hint, above the hand. */
export const Prompt = () =>
  hud.value && lobby.value ? (
    <>
      <Ask />
      <LazyPill />
      <Note />
      <Hint />
      <Intro />
    </>
  ) : null;

/** Round counter of a long match, under the menu button. */
export const RoundTag = () => {
  const v = hud.value?.view;
  if (v?.rules.format !== 'classic') return null;
  return (
    <span class="round-tag">
      <b>{tx.value.table.round(v.round)}</b>
      <small>{tx.value.table.target}</small>
    </span>
  );
};

/** ANUN's part of the screen: rivals, piles, prompts and the player's own controls. */
export const Hud = () => {
  const h = hud.value;
  const l = layout.value;
  const room = lobby.value;
  if (!h || !l || !room) return null;
  const tr = tx.value.table;
  const v = h.view;
  const over = v.phase === 'roundEnd' || v.phase === 'matchEnd';
  const mine = isMyTurn();
  const stuck = mine && v.phase === 'play' && v.stack === 0 && !v.hand.some(playable);
  const call = calling();
  const target = h.settled ? catchable(v) : -1;
  const p = pileAt.value;
  const suit = SUITS[h.color]!;
  const top = v.discard[v.discard.length - 1];
  const wildTop = top !== undefined && colorOf(top) === null;
  const within = (n: number, least: number, most: number): number => Math.max(least, Math.min(most, n));
  // Everything on the piles grows and shrinks with the table, so it never reaches the rivals' cards.
  const chip = wildTop ? within(l.ppu * 0.5, 20, 44) : within(l.ppu * 0.36, 16, 30);
  const heat = Math.min(1, h.stack / 16);
  const alarm = within(l.ppu * (0.5 + 0.24 * heat), 20, 62);
  const alarmHalf = alarm * 0.38 * (1 + String(h.stack).length) + 8;
  return (
    <>
      {v.counts.map((_, i) => i !== v.me && <Badge key={room.seats[i]?.id ?? i} seat={i} />)}

      {/* Pile, active colour, danger counter: anchored to the 3D table. */}
      <button type="button" class="pile-hit" style={{ left: px(p.x), top: px(p.y), width: px(l.ppu * 1.15), height: px(l.ppu * 1.1) }} disabled={!mine || v.phase !== 'play'} onClick={draw} aria-label={`${tr.draw}. ${tr.pile(h.pile)}`}>
        {/* Without a deck there is nothing to count. A tap on the middle still draws a card. */}
        {l.deck && <i class={wordAbove.value ? 'covered' : ''}>{h.pile}</i>}
      </button>
      {!over && h.turn >= 0 && v.phase !== 'openingColor' && (
        <span key={h.color} class={`suit-chip ${wildTop ? 'loud' : ''} ${wordAbove.value ? 'covered' : ''}`} style={{ left: px(l.centre.x), top: px(l.centre.y + l.ppu * 0.72), width: px(chip), height: px(chip), background: suit.base, color: '#fffaf0', '--deep': suit.deep }} aria-label={tx.value.colors[h.color]}>
          <SuitMark c={h.color} size={chip * 0.54} />
        </span>
      )}
      {/* On every other preset the sum stands by the pile as a thing of its own. */}
      {h.stack > 0 && plan.value.detail === 0 && !wordAbove.value && (
        <span key={h.stack} class="danger" style={{ left: px(Math.min(l.centre.x + l.ppu * 0.72, l.zone.x + l.zone.w - alarmHalf)), top: px(l.centre.y - l.ppu * 0.5), fontSize: px(alarm) }}>
          +{h.stack}
        </span>
      )}

      <div class="own">
        <Badge seat={v.me} self />
        {mine && !l.portrait && <span class="own-turn">{tr.yourTurn}</span>}
      </div>

      <div class="acts">
        {target >= 0 && (
          <Btn tone="yellow" cls="catch" icon="target" label={tr.catchHint(room.seats[target]?.name ?? '')} onClick={() => catchThem()}>
            {tr.catch}
          </Btn>
        )}
        {/* Over the other keys: they stay where they are when it comes and goes. */}
        {call !== 'none' && (
          <div class={`shout-box ${call}`}>
            <button type="button" class={`shout ${call}`} disabled={!h.settled || call === 'armed'} onClick={callAnun}>
              <span>{tr.anun}</span>
              {call === 'armed' && <small>{tr.armed}</small>}
            </button>
          </div>
        )}
        <div class="hands">
          {mine && v.phase === 'play' && v.stack === 0 && (
            <Btn tone={stuck ? 'green' : 'paper'} cls={`take ${stuck ? 'urge' : ''}`} icon="draw" label={tr.draw} onClick={draw}>
              {tr.draw}
            </Btn>
          )}
          {!over && <LazyKeys />}
        </div>
      </div>

      {prompt.value?.kind === 'color' && <Wheel title={tr.pickColor} onPick={chooseColor} onCancel={() => (prompt.value = null)} />}
      {v.phase === 'openingColor' && mine && <Wheel title={tr.pickColorFirst} onPick={chooseColor} />}
    </>
  );
};

