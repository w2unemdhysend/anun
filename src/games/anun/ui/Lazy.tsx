import { Switch } from '../../../ui/bits';
import { Icon } from '../../../ui/icons';
import { lazy, setLazy } from '../lazy';
import { isMyTurn, quickPlay } from '../play';
import { tx } from '../state';

/** The pair in the player's corner: play this turn for me, and play every turn for me. */
export const LazyKeys = () => {
  const tr = tx.value.lazy;
  const on = lazy.value;
  return (
    <div class={`lazy ${on ? 'on' : ''}`} role="group" aria-label={tr.mode}>
      <button type="button" class="btn blue lazy-go" disabled={!isMyTurn()} title={tr.quickHint} onClick={quickPlay}>
        <Icon name="quick" size={20} />
        <span>{tr.quick}</span>
      </button>
      <button type="button" class={`btn lazy-auto ${on ? 'green' : 'ink'}`} role="switch" aria-checked={on} aria-label={tr.mode} title={on ? tr.stop : tr.mode} onClick={() => setLazy(!on)}>
        <Icon name="auto" size={18} />
        <i />
      </button>
    </div>
  );
};

/** While the turns play themselves it says so above the hand. The whole plate is the way out. */
export const LazyPill = () =>
  lazy.value ? (
    <button type="button" class="lazy-pill" onClick={() => setLazy(false)}>
      <Icon name="auto" size={18} />
      <span>{tx.value.lazy.on}</span>
      <b>{tx.value.lazy.stop}</b>
    </button>
  ) : null;

/** The same switch in the pause menu, with a word on what it does. */
export const LazySwitch = () => {
  const tr = tx.value.lazy;
  return (
    <section class={`lights-calm lazy-set ${lazy.value ? 'on' : ''}`}>
      <Icon name="auto" size={34} />
      <div>
        <b>{tr.mode}</b>
        <small>{tr.hint}</small>
      </div>
      <Switch on={lazy.value} label={tr.mode} onChange={setLazy} />
    </section>
  );
};
