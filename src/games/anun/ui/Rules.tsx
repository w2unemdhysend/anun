import { Icon } from '../../../ui/icons';
import { cardNote, inForce, inspect, ruleLines } from '../notes';
import { hud, prompt, tx } from '../state';
import { LazySwitch } from './Lazy';

/** While the first cards are dealt there is time to read which house rules are on. */
export const Intro = () => {
  const { view: v, turn } = hud.value!;
  const on = inForce(v.rules);
  if (turn >= 0 || v.round !== 1 || !on.length) return null;
  return (
    <ul class="rule-chips" aria-label={tx.value.notes.here}>
      {on.map((key, i) => (
        <li key={key} style={{ '--i': i }}>
          {tx.value.rules[key].name}
        </li>
      ))}
    </ul>
  );
};

/** What the card does that somebody stays on. In the strip above the hand, so it never covers a card. */
export const Note = () => {
  const { view: v } = hud.value!;
  const id = inspect.value;
  if (prompt.value || !v.hand.includes(id)) return null;
  const text = cardNote(tx.value, id, v.rules, v.counts.length);
  return text && <div class="hint card-note">{text}</div>;
};

/** All rules of the match, folded away until somebody wonders. */
const MatchRules = () => {
  const v = hud.value?.view;
  if (!v) return null;
  return (
    <details class="match-rules">
      <summary>
        <Icon name="rules" size={22} />
        <b>{tx.value.notes.here}</b>
      </summary>
      <dl>
        {ruleLines(tx.value.rules, v.rules).map((r) => (
          <div key={r.key}>
            <dt>{r.name}</dt>
            <dd>{r.text}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
};

/** ANUN's part of the pause menu. */
export const Pause = () => (
  <>
    <LazySwitch />
    <MatchRules />
  </>
);
