import { useEffect, useState } from 'preact/hooks';
import { callAnun, canCall, catchable, catchThem, challenge, chooseColor, chooseTarget, draw, isMyTurn, keep, playable, throwSticker, tryPlay } from '../app/play';
import { settings, t } from '../app/settings';
import { clock, hud, layout, lobby, modal, pictures, pileAt, prompt, toast, trayOpen } from '../app/state';
import { canStack, colorOf, mustPlayDrawn, type Color } from '../engine';
import { SUITS } from '../scene/palette';
import { stickers } from '../stickers/pack';
import { Avatar } from './art';
import { Btn, LangSwitch, SoundButton } from './bits';
import { Icon } from './icons';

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

/** Frame around an avatar that drains as the turn runs out. CSS does the counting. */
const TurnFrame = () => {
  const c = clock.value;
  const left = c ? c.end - performance.now() : 0;
  return (
    <svg class="turn-frame" viewBox="0 0 100 100" aria-hidden="true">
      <path class="rail" d="M50 3H97V85L85 97H3V15L15 3z" />
      {c && c.total > 0 && (
        <path key={c.end} class="fuse" pathLength={1} d="M50 3H97V85L85 97H3V15L15 3z" style={{ animationDuration: `${c.total}ms`, animationDelay: `${Math.min(0, left - c.total)}ms` }} />
      )}
    </svg>
  );
};

const Badge = ({ seat, self }: { seat: number; self?: boolean }) => {
  const h = hud.value!;
  const l = layout.value!;
  const s = lobby.value!.seats[seat];
  if (!s) return null;
  const tr = t.value;
  const { view } = h;
  const over = view.phase === 'roundEnd' || view.phase === 'matchEnd';
  const active = h.turn === seat && !over;
  const aiming = !self && prompt.value?.kind === 'target';
  const exposed = !self && !over && view.exposed[seat] === true && h.settled;
  const n = h.counts[seat] ?? 0;
  const spot = self ? null : l.seats[(seat - view.me + view.counts.length) % view.counts.length - 1];
  if (!self && !spot) return null;
  const Tag = aiming || exposed ? 'button' : 'div';
  return (
    <Tag
      type={Tag === 'button' ? 'button' : undefined}
      class={`badge ${self ? 'self' : ''} ${active ? 'active' : ''} ${aiming ? 'aim' : ''} ${exposed ? 'exposed' : ''} ${s.online ? '' : 'away'}`}
      style={spot ? { left: px(spot.badge.x), top: px(spot.badge.y), '--a': px(l.avatar) } : undefined}
      aria-label={`${s.name}, ${tr.common.cards(n)}${s.online ? '' : `, ${tr.hud.waiting}`}`}
      onClick={aiming ? () => chooseTarget(seat) : exposed ? () => catchThem(seat) : undefined}
    >
      <span class="badge-name">{s.name}</span>
      <span class="badge-face">
        <Avatar avatar={s.avatar} picture={pictures.value[s.id]} />
        {active && <TurnFrame />}
        {aiming && <Icon name="target" />}
        {!s.online && <Icon name="offline" />}
        {s.bot && !self && (
          <i class="badge-bot">
            <Icon name="robot" size={12} />
          </i>
        )}
      </span>
      <span class={`badge-count ${n === 1 ? 'one' : ''}`}>
        <b key={n}>{n}</b>
        {view.rules.format === 'classic' && <small>{view.scores[seat]}</small>}
      </span>
    </Tag>
  );
};

/** Four-sector radial colour picker. */
const Wheel = ({ onPick, onCancel, title }: { onPick: (c: Color) => void; onCancel?: () => void; title: string }) => {
  const names = t.value.colors;
  const cx = [26, 74, 74, 26];
  const cy = [26, 26, 74, 74];
  // Clockwise from top left: red, blue, yellow, green, as on the Wild card itself.
  const order: Color[] = [0, 1, 3, 2];
  const paths = ['M50 50H3A47 47 0 0 1 50 3z', 'M50 50V3A47 47 0 0 1 97 50z', 'M50 50H97A47 47 0 0 1 50 97z', 'M50 50V97A47 47 0 0 1 3 50z'];
  return (
    <div class="wheel-veil" onClick={(e) => e.target === e.currentTarget && onCancel?.()}>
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

const Tray = () => {
  const tr = t.value.stickers;
  return (
    <div class="tray">
      <div class="tray-grid" role="group" aria-label={t.value.hud.stickers}>
        {stickers.value.map((s, i) => (
          <button key={s.id} type="button" class="quiet" aria-label={tr.names[s.id] ?? s.title} title={tr.names[s.id] ?? s.title} onClick={() => throwSticker(i)}>
            <img src={s.url} alt="" loading="lazy" decoding="async" draggable={false} />
            {s.hotkey && <i>{s.hotkey}</i>}
          </button>
        ))}
      </div>
      <a class="credit" href="https://bluemoji.io/" target="_blank" rel="noreferrer noopener">
        {tr.credit}
      </a>
    </div>
  );
};

const Toast = () => {
  const [show, setShow] = useState(false);
  const v = toast.value;
  useEffect(() => {
    if (!v) return;
    setShow(true);
    const id = setTimeout(() => setShow(false), 1900);
    return () => clearTimeout(id);
  }, [v?.at]);
  return show && v ? (
    <div class="toast" role="status" key={v.at}>
      {t.value.errors[v.key]}
    </div>
  ) : null;
};

/** What the table is asking for right now, above the hand. */
const Ask = () => {
  const h = hud.value!;
  const v = h.view;
  const tr = t.value.hud;
  const seats = lobby.value!.seats;
  if (prompt.value?.kind === 'target') {
    return (
      <div class="ask">
        <h2>{tr.pickTarget}</h2>
        <div>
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
        <h2>{bold ? tr.challengeTitle(seats[v.challengeable]?.name ?? '') : tr.penaltyTitle(v.stack)}</h2>
        {canAnswer && <p>{tr.stackHint}</p>}
        <div>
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
        <div>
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
  return <div class="hint">{matchMedia('(pointer: coarse)').matches ? t.value.hud.hintTouch : t.value.hud.hintMouse}</div>;
};

export const Hud = () => {
  const h = hud.value;
  const l = layout.value;
  const room = lobby.value;
  if (!h || !l || !room) return null;
  const tr = t.value;
  const v = h.view;
  const over = v.phase === 'roundEnd' || v.phase === 'matchEnd';
  const mine = isMyTurn();
  const stuck = mine && v.phase === 'play' && v.stack === 0 && !v.hand.some(playable);
  const call = canCall(v) && h.settled;
  const target = h.settled ? catchable(v) : -1;
  const portrait = l.portrait;
  const short = !portrait && l.H < 520;
  const p = pileAt.value;
  const suit = SUITS[h.color]!;
  const top = v.discard[v.discard.length - 1];
  const wildTop = top !== undefined && colorOf(top) === null;
  return (
    <div
      class={`hud ${portrait ? 'portrait' : short ? 'short' : 'wide'} ${mine ? 'my-turn' : ''}`}
      style={{ '--side': `${l.hand.x0}px`, '--hand': `${l.hand.budget}px`, '--bottom': `${l.H - l.hand.bottom}px` }}
    >
      <div class="corner left">
        <Btn tone="ink" cls="square" icon="dots" label={tr.hud.menu} onClick={() => (modal.value = 'leave')} />
        <SoundButton />
        {v.rules.format === 'classic' && l.W >= 900 && (
          <span class="round-tag">
            <b>{tr.hud.round(v.round)}</b>
            <small>{tr.hud.target}</small>
          </span>
        )}
      </div>
      <div class="corner right">
        {settings.value.spam && <Btn tone="ink" cls={`square ${trayOpen.value ? 'on' : ''}`} icon="sticker" label={tr.hud.stickers} onClick={() => (trayOpen.value = !trayOpen.value)} />}
        <LangSwitch />
      </div>

      {v.counts.map((_, i) => i !== v.me && <Badge key={room.seats[i]?.id ?? i} seat={i} />)}

      {/* Pile, active colour, danger counter: anchored to the 3D table. */}
      <button type="button" class={`pile-hit ${stuck ? 'urge' : ''}`} style={{ left: px(p.x), top: px(p.y), width: px(l.ppu * 1.15), height: px(l.ppu * 1.1) }} disabled={!mine || v.phase !== 'play'} onClick={draw} aria-label={`${tr.hud.draw}. ${tr.hud.pile(h.pile)}`}>
        <i>{h.pile}</i>
      </button>
      {!over && h.turn >= 0 && v.phase !== 'openingColor' && (
        <span key={h.color} class={`suit-chip ${wildTop ? 'loud' : ''}`} style={{ left: px(l.centre.x), top: px(l.centre.y + l.ppu * 0.74), background: suit.base, color: '#fffaf0', '--deep': suit.deep }} aria-label={tr.colors[h.color]}>
          <SuitMark c={h.color} size={wildTop ? 20 : 15} />
        </span>
      )}
      {h.stack > 0 && (
        <span key={h.stack} class="danger" style={{ left: px(l.centre.x + l.ppu * 0.78), top: px(l.centre.y - l.ppu * 0.5), '--heat': Math.min(1, h.stack / 16) }}>
          +{h.stack}
        </span>
      )}

      <div class="own">
        <Badge seat={v.me} self />
        {mine && !portrait && <span class="own-turn">{tr.hud.yourTurn}</span>}
      </div>

      <div class="acts">
        {target >= 0 && (
          <Btn tone="yellow" cls="catch" icon="target" label={tr.hud.catchHint(room.seats[target]?.name ?? '')} onClick={() => catchThem()}>
            {tr.hud.catch}
          </Btn>
        )}
        {mine && v.phase === 'play' && v.stack === 0 && (
          <Btn tone={stuck ? 'green' : 'paper'} cls={`take ${stuck ? 'urge' : ''}`} icon="draw" onClick={draw}>
            {tr.hud.draw}
          </Btn>
        )}
        {!over && (
          <div class={`shout-box ${call ? 'ready' : ''}`}>
            <button type="button" class={`shout ${call ? 'ready' : ''} ${v.called[v.me] && v.hand.length <= 2 ? 'said' : ''}`} disabled={!call} onClick={callAnun}>
              <span>{tr.hud.anun}</span>
            </button>
          </div>
        )}
      </div>

      <Ask />
      <Hint />
      {trayOpen.value && <Tray />}
      <Toast />
      {prompt.value?.kind === 'color' && <Wheel title={tr.hud.pickColor} onPick={chooseColor} onCancel={() => (prompt.value = null)} />}
      {v.phase === 'openingColor' && mine && <Wheel title={tr.hud.pickColorFirst} onPick={chooseColor} />}
    </div>
  );
};

