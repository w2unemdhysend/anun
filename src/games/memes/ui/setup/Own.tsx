import { useEffect } from 'preact/hooks';
import { sfx } from '../../../../audio/sfx';
import { workshop } from '../../../../app/state';
import { Btn } from '../../../../ui/bits';
import { Icon } from '../../../../ui/icons';
import { MAX_OWN } from '../../core';
import type { Rules } from '../../engine';
import type { OwnTemplate } from '../../meme';
import { loadOwn, ownPacks, stillHere } from '../../own';
import { tx } from '../../state';
import { Peek } from './Packs';

/** The host's own packs, each a switch, and the way to the workshop where they are made. */
export const Own = ({ rules: r, locked, set }: { rules: Rules; locked: boolean; set(patch: Partial<Rules>): void }) => {
  const tr = tx.value.setup.own;
  const packs = ownPacks.value;
  useEffect(() => void (locked || loadOwn()), [locked]);
  // What is not there any more must not be dealt.
  useEffect(() => {
    if (locked || !r.own.length) return;
    let now = true;
    void stillHere(r.own).then((own) => now && own.length < r.own.length && set({ own }));
    return () => void (now = false);
  }, [packs, r.own, locked]);
  // Somebody else's packs are none of a guest's business: they see what is in the game.
  if (locked)
    return r.own.length > 0 ? (
      <ul class="mfr-own">
        {r.own.slice(0, 6).map((t) => (
          <li key={t.id}>
            <Peek info={t} />
          </li>
        ))}
      </ul>
    ) : null;
  const inGame = new Set(r.own.map((t) => t.id));
  const known = new Set(packs.flatMap((p) => p.items.map((t) => t.id)));
  const loose = r.own.filter((t) => !known.has(t.id));
  const free = MAX_OWN - r.own.length;
  let refused = false;
  const row = (id: string, name: string, items: readonly OwnTemplate[]) => {
    const missing = items.filter((t) => !inGame.has(t.id));
    const some = missing.length < items.length;
    const on = items.length > 0 && !missing.length;
    // A pack that does not fit any more can only be taken out.
    const full = missing.length > free;
    if (full && !some) refused = true;
    const flip = (): void => {
      if (missing.length && !full) {
        sfx.toggle(true);
        return set({ own: [...r.own, ...missing] });
      }
      const gone = new Set(items.map((t) => t.id));
      const own = r.own.filter((t) => !gone.has(t.id));
      if (!own.length && !r.packs.length) return sfx.deny();
      sfx.toggle(false);
      set({ own });
    };
    return (
      <li key={id}>
        <button type="button" role="switch" aria-checked={on} disabled={!items.length || (full && !some)} class={`mfr-pack line ${on ? 'on' : ''}`} onClick={flip}>
          <Peek info={items[0]} />
          <span>
            <b>{name}</b>
            <small>{items.length ? tr.count(items.length) : tr.empty}</small>
          </span>
          {on && <Icon name="check" size={14} />}
        </button>
      </li>
    );
  };
  const rows = [...packs.map((p) => row(p.id, p.name || tr.unnamed, p.items)), ...(loose.length ? [row('loose', tr.loose, loose)] : [])];
  return (
    <div class="mfr-own-body">
      {rows.length ? <ul class="mfr-own">{rows}</ul> : <p class="mfr-none">{tr.none}</p>}
      {refused && <p class="mfr-full">{tr.full(MAX_OWN)}</p>}
      <p class="mfr-note">
        <Icon name="eye" size={18} />
        {tr.note}
      </p>
      <Btn tone="yellow" icon="anvil" cls="mfr-open" onClick={() => (workshop.value = 'packs')}>
        {tr.workshop}
      </Btn>
    </div>
  );
};
