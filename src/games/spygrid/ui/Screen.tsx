import { useEffect, useRef, useState } from 'preact/hooks';
import { act } from '../../../app/session';
import { lobby, modal, toast } from '../../../app/state';
import { Btn } from '../../../ui/bits';
import { Icon } from '../../../ui/icons';
import { FpsMeter, PerfOffer } from '../../../ui/Performance';
import { Toast } from '../../../ui/Table';
import { botsKnow } from '../bots';
import { checkClue, MAX_CLUE } from '../clue';
import { ENDLESS, guessLimit, isAgent, isCaptain, teamOf, type PlayerView, type Team } from '../engine';
import { clock, results, tx, verdict, view } from '../state';
import { Board, canGuess, Face, Keycard } from './Board';
import { Emblem } from './emblems';

const Count = ({ n }: { n: number }) => (n === ENDLESS ? <Icon name="endless" size={26} /> : <>{n}</>);
const teamName = (team: Team): string => (view.value?.teams.length === 1 ? tx.value.ours : tx.value.teams[team]!.short);

/* ------------------------------------------------------------ whose turn it is */

const Clock = () => {
  const c = clock.value;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!c) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [c]);
  if (!c) return null;
  const left = Math.max(0, c.end - performance.now());
  const s = Math.min(Math.ceil(c.total / 1000), Math.ceil(left / 1000));
  return (
    <span class={`spy-clock ${s <= 10 ? 'late' : ''}`} role="timer" aria-label={`${s}`}>
      <i style={{ '--left': Math.min(1, left / c.total) }} />
      <b>{s}</b>
    </span>
  );
};

const Banner = ({ v }: { v: PlayerView }) => {
  const tr = tx.value.table;
  if (v.outcome)
    return (
      <header class={`spy-banner c${v.outcome.winner ?? 4}`} aria-live="polite">
        <Emblem color={v.outcome.winner ?? 4} />
        <div>
          <b>{verdict.value}</b>
          <small>{tx.value.over.reason[v.outcome.reason]}</small>
        </div>
      </header>
    );
  const mine = teamOf(v.role) === v.team;
  const limit = v.clue && guessLimit(v.clue.count);
  const hot = mine && (v.phase === 'clue' ? isCaptain(v.role) : canGuess(v));
  return (
    <header class={`spy-banner c${v.team} ${hot ? 'hot' : ''}`} aria-live="polite">
      <Emblem color={v.team} />
      <div>
        <small>
          {v.teams.length === 1 ? tx.value.ours : tr.turn(teamName(v.team))}
          {v.turns !== null && <em>{tr.turns(v.turns)}</em>}
        </small>
        {v.clue ? (
          <b class="clue" key={v.log.length} style={{ '--len': v.clue.word.length }}>
            {v.clue.word}
            <i>
              <Count n={v.clue.count} />
            </i>
          </b>
        ) : (
          <b>{hot ? tr.yourClue : tr.thinking}</b>
        )}
        {v.clue && (
          <small>
            <span class="who">{hot ? tr.yourGuess : tr.guessing}:</span> {limit == null ? tr.endless : tr.left(limit - v.hits)}
          </small>
        )}
      </div>
      <Clock />
    </header>
  );
};

/** How many words each side still has to find. Upright phones show it between the corner buttons. */
const Tally = ({ v }: { v: PlayerView }) => (
  <p class="spy-tally" aria-hidden="true">
    {v.teams.map((team, i) => (
      <span key={i} class={`c${i} ${team.out ? 'out' : ''} ${i === v.team ? 'on' : ''}`}>
        <Emblem color={i as Team} />
        {team.left}
      </span>
    ))}
  </p>
);

/* ------------------------------------------------------------ who is who */

const Member = ({ seat, lead }: { seat: number; lead: boolean }) => {
  const s = lobby.value?.seats[seat];
  if (!s) return null;
  return (
    <li class={`${lead ? 'lead' : ''} ${seat === view.value?.me ? 'me' : ''} ${s.online ? '' : 'away'}`} data-seat={seat} title={`${s.name}: ${lead ? tx.value.captain : tx.value.agent}`}>
      <Face seat={seat} />
      {lead && <Icon name="keycard" size={15} />}
      <b>{s.name}</b>
    </li>
  );
};

const Crews = ({ v }: { v: PlayerView }) => {
  const tr = tx.value;
  const seats = (role: string): number[] => v.players.flatMap((r, i) => (r === role ? [i] : []));
  return (
    <section class={`spy-crews n${v.teams.length}`}>
      {v.teams.map((team, i) => (
        <article key={i} class={`crew-plate c${i} ${team.out ? 'out' : ''} ${i === v.team && v.phase !== 'over' ? 'on' : ''}`} aria-label={`${tr.teams[i]!.name}: ${tr.over.found(team.total - team.left, team.total)}`}>
          <header>
            <Emblem color={i as Team} />
            <h3>{v.teams.length === 1 ? tr.ours : tr.teams[i]!.short}</h3>
            <strong key={team.left}>{team.out ? tr.table.out : team.left}</strong>
          </header>
          <ul>
            {seats(`c${i}`).map((s) => (
              <Member key={s} seat={s} lead />
            ))}
            {seats(`a${i}`).map((s) => (
              <Member key={s} seat={s} lead={false} />
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
};

/** Everybody without a team, whenever they came. */
const Watchers = ({ v }: { v: PlayerView }) => {
  const seats = (lobby.value?.seats ?? []).flatMap((s, i) => (teamOf(v.players[i]) === null && s.online ? [i] : []));
  if (!seats.length) return null;
  return (
    <div class="spy-watchers">
      <small>
        <Icon name="eye" size={15} />
        {tx.value.table.spectators}
      </small>
      <ul>
        {seats.map((s) => (
          <li key={s} data-seat={s} title={lobby.value!.seats[s]!.name}>
            <Face seat={s} />
          </li>
        ))}
      </ul>
    </div>
  );
};

/* ------------------------------------------------------------ what was said so far */

const Log = ({ v }: { v: PlayerView }) => {
  const tr = tx.value.table;
  const list = useRef<HTMLOListElement>(null);
  // The newest clue is always in sight.
  useEffect(() => void (list.current && (list.current.scrollTop = list.current.scrollHeight)), [v.log.length]);
  return (
    <div class="spy-log">
      <h3>{tr.log}</h3>
      {v.log.length ? (
        <ol ref={list} tabIndex={0} aria-label={tr.log}>
          {v.log.map((e, i) => (
            <li key={i} class={`c${e.team}`}>
              <Emblem color={e.team} size={13} />
              <b>{e.word ?? tr.late}</b>
              {e.word !== null && (
                <i>
                  <Count n={e.count} />
                </i>
              )}
              <span>
                {e.hits.map((h) => (
                  <em key={h.tile} class={`c${h.color}`} title={v.words[h.tile]}>
                    <Emblem color={h.color} size={9} />
                  </em>
                ))}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p>{tr.logEmpty}</p>
      )}
    </div>
  );
};

/* ------------------------------------------------------------ what this player can do */

/** Chrome on Android tells a page that asked for it how tall its keyboard is. Safari shrinks the visual viewport instead. */
type Keys = EventTarget & { overlaysContent: boolean; boundingRect: DOMRect };

/** While somebody types on a phone, the keyboard covers the foot of the page: the board makes room for it. */
function useAboveKeyboard(): (on: boolean) => void {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!typing) return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    const keys = (navigator as Navigator & { virtualKeyboard?: Keys }).virtualKeyboard;
    if (keys) keys.overlaysContent = true;
    const fit = (): void => {
      const tall = Math.max(keys?.boundingRect.height ?? 0, vv ? innerHeight - vv.height - vv.offsetTop : 0);
      root.toggleAttribute('data-typing', tall > 80);
      root.style.setProperty('--keyboard', `${Math.max(0, tall)}px`);
    };
    fit();
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    keys?.addEventListener('geometrychange', fit);
    return () => {
      vv?.removeEventListener('resize', fit);
      vv?.removeEventListener('scroll', fit);
      keys?.removeEventListener('geometrychange', fit);
      root.removeAttribute('data-typing');
      root.style.removeProperty('--keyboard');
    };
  }, [typing]);
  return setTyping;
}

const ClueForm = ({ v }: { v: PlayerView }) => {
  const tr = tx.value;
  const [word, setWord] = useState('');
  const [count, setCount] = useState(1);
  const setTyping = useAboveKeyboard();
  const field = useRef<HTMLInputElement>(null);
  // A keyboard that slides over the board would be rude before anybody asked for it.
  useEffect(() => void (matchMedia('(hover: hover)').matches && field.current?.focus({ preventScroll: true })), []);
  const hidden = v.words.filter((_, i) => v.tiles[i] === null);
  const checked = word.trim() ? checkClue(word, hidden, v.lang) : null;
  const wrong = checked && 'error' in checked ? checked : null;
  const agents = v.players.flatMap((r, i) => (r === `a${v.team}` ? [lobby.value?.seats[i]] : []));
  const bots = agents.length > 0 && agents.every((s) => s?.bot);
  const send = (): void => {
    if (!checked) toast.value = { key: 'clueEmpty', at: performance.now() };
    else if (!wrong) {
      act({ type: 'clue', word: word.trim(), count });
      field.current?.blur();
    }
  };
  const note = wrong ? `${tr.errors[wrong.error]}${wrong.with ? `: ${wrong.with}` : ''}` : checked && bots ? (botsKnow(word, v.lang) ? tr.table.botsKnow : tr.table.botsLost) : tr.table.clueHint;
  return (
    <form
      class="spy-dock"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div class="spy-row">
        <input
          ref={field}
          class={wrong ? 'bad' : ''}
          value={word}
          maxLength={MAX_CLUE + 4}
          placeholder={tr.table.clueField}
          aria-label={tr.table.clueField}
          aria-invalid={!!wrong}
          autocomplete="off"
          autocapitalize="characters"
          enterkeyhint="send"
          spellcheck={false}
          onInput={(e) => setWord(e.currentTarget.value)}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
        />
        <span class="spy-count" role="group" aria-label={tr.table.count}>
          <button type="button" class="quiet" aria-label={tr.table.fewer} disabled={count === 0} onClick={() => setCount(count - 1)}>
            <Icon name="minus" size={18} />
          </button>
          <output aria-label={count === ENDLESS ? tr.table.any : String(count)}>
            <Count n={count} />
          </output>
          <button type="button" class="quiet" aria-label={tr.table.more} disabled={count === ENDLESS} onClick={() => setCount(count + 1)}>
            <Icon name="plus" size={18} />
          </button>
        </span>
        <button type="submit" class="btn green send" disabled={!!wrong} aria-label={tr.table.send}>
          <Icon name="send" />
          <span>{tr.table.send}</span>
        </button>
      </div>
      <Say text={note} bad={!!wrong || (!!checked && bots && !botsKnow(word, v.lang))} />
    </form>
  );
};

/** One line under the controls. A refusal takes its place for a moment. */
const Say = ({ text, bad = false }: { text: string; bad?: boolean }) => (
  <div class="spy-say">
    <p class={bad ? 'bad' : ''}>{text}</p>
    <Toast errors={tx.value.errors} />
  </div>
);

const Guess = ({ v }: { v: PlayerView }) => {
  const tr = tx.value.table;
  const mine = v.votes[v.me] ?? null;
  const crew = v.players.flatMap((r, i) => (r === `a${v.team}` ? [i] : []));
  const same = crew.filter((s) => mine !== null && v.votes[s] === mine).length;
  return (
    <div class="spy-dock">
      <div class="spy-row">
        <Btn tone="green" icon="eye" cls="reveal" disabled={mine === null} onClick={() => act({ type: 'reveal', tile: mine })}>
          {mine === null ? tr.revealNone : tr.reveal(v.words[mine]!)}
          {mine !== null && crew.length > 1 && <small>{tr.agree(same, crew.length)}</small>}
        </Btn>
        <Btn tone="ink" cls="end" onClick={() => act({ type: 'end' })}>
          {tr.end}
        </Btn>
      </div>
      <Say text={tr.voteHint} />
    </div>
  );
};

/** Spectators choose between the captain's view and a place on a team. The first rules out the second. */
const Watch = ({ v }: { v: PlayerView }) => {
  const tr = tx.value.table;
  const alive = v.teams.flatMap((team, i) => (team.out ? [] : [i as Team]));
  return (
    <div class="spy-dock">
      <div class="spy-row choices">
        {v.canSit &&
          alive.map((i) => (
            <Btn key={i} tone="ink" cls={`join c${i}`} label={tr.join(teamName(i))} onClick={() => act({ type: 'sit', role: `a${i}` })}>
              <Icon name="plus" size={16} />
              <Emblem color={i} />
              {teamName(i)}
            </Btn>
          ))}
        {!v.peeked && (
          <Btn tone="yellow" icon="keycard" onClick={() => act({ type: 'peek' })}>
            {tr.peek}
          </Btn>
        )}
      </div>
      <Say text={v.peeked ? tr.peeked : v.canSit ? tr.peekHint : tr.lateHint} />
    </div>
  );
};

const Dock = ({ v }: { v: PlayerView }) => {
  const tr = tx.value;
  if (v.phase === 'over') {
    return (
      <div class="spy-dock">
        <div class="spy-row">
          {results.value === 'folded' && (
            <Btn tone="yellow" icon="trophy" onClick={() => (results.value = 'open')}>
              {tr.over.back}
            </Btn>
          )}
        </div>
        <Say text="" />
      </div>
    );
  }
  const team = teamOf(v.role);
  if (team === null) return <Watch v={v} />;
  if (team === v.team && v.phase === 'clue' && isCaptain(v.role)) return <ClueForm key={v.log.length} v={v} />;
  if (canGuess(v)) return <Guess v={v} />;
  const text = v.teams[team]!.out ? tr.table.knocked(teamName(team)) : team !== v.team ? tr.table.wait(teamName(v.team)) : isAgent(v.role) ? tr.table.thinking : tr.table.guessing;
  return (
    <div class="spy-dock">
      <p class="spy-row waiting">
        <i />
        {text}
      </p>
      <Say text="" />
    </div>
  );
};

export const Screen = () => {
  const v = view.value;
  if (!v) return null;
  return (
    <div class={`spy ${v.key ? 'keyed' : ''} ${modal.value ? 'behind' : ''}`} data-size={v.rules.size}>
      <Tally v={v} />
      <Crews v={v} />
      <Banner v={v} />
      <Board v={v} />
      <Dock v={v} />
      <aside class="spy-aside">
        <PerfOffer />
        <Keycard v={v} />
        <Log v={v} />
        <Watchers v={v} />
        <FpsMeter />
      </aside>
    </div>
  );
};
