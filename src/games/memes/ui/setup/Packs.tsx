import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../../../../audio/sfx';
import { Icon } from '../../../../ui/icons';
import { PACK_IDS, PACKS, type PackId } from '../../catalog';
import { pool, type Rules } from '../../engine';
import type { OwnTemplate, TemplateInfo } from '../../meme';
import { tx } from '../../state';
import { MemeCanvas } from '../MemeCanvas';
import { Credit } from '../Source';

/** A picture without words. It is fetched when it comes into view: nobody waits for the pictures of all packs. */
export const Peek = ({ info }: { info: OwnTemplate | undefined }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near) return;
    const eye = new IntersectionObserver((seen) => seen.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '80px' });
    eye.observe(ref.current!);
    return () => eye.disconnect();
  }, [near]);
  return (
    <span ref={ref} class="mfr-peek">
      {near && info && <MemeCanvas still meme={{ tpl: info.id, sheet: 'over', boxes: [] }} info={info} label="" />}
    </span>
  );
};

/** The pictures of a pack that would be dealt right now. */
const dealt = (id: PackId, moving: Rules['moving']): readonly TemplateInfo[] => (PACKS[id] as readonly TemplateInfo[]).filter((t) => moving === 'all' || !!t.ms === (moving === 'moving'));

export const Packs = ({ rules: r, locked, set }: { rules: Rules; locked: boolean; set(patch: Partial<Rules>): void }) => {
  const tr = tx.value.setup.packs;
  const all = r.packs.length === PACK_IDS.length;
  // Something has to be dealt.
  const last = r.packs.length === 1 && !r.own.length;
  const flip = (id: PackId): void => {
    const on = r.packs.includes(id);
    if (on && last) return sfx.deny();
    sfx.toggle(!on);
    set({ packs: on ? r.packs.filter((p) => p !== id) : [...r.packs, id] });
  };
  return (
    <article class={`rule blue r-packs on ${locked ? 'locked' : ''}`}>
      <header>
        <h3>{tr.name}</h3>
        <p aria-live="polite">{last ? tr.last : r.packs.length ? tr.on(r.packs.length, PACK_IDS.length, pool({ ...r, own: [] }).length) : tr.none}</p>
        <div class="pips" role="group" aria-label={tr.name}>
          <button
            type="button"
            role="checkbox"
            aria-checked={all}
            disabled={locked}
            class={all ? 'on' : ''}
            onClick={() => {
              if (all) return;
              sfx.toggle(true);
              set({ packs: [...PACK_IDS] });
            }}
          >
            {tr.all}
          </button>
        </div>
      </header>
      <ul>
        {PACK_IDS.map((id) => {
          const on = r.packs.includes(id);
          const list = dealt(id, r.moving);
          return (
            <li key={id}>
              <button type="button" role="switch" aria-checked={on} disabled={locked} class={`mfr-pack ${on ? 'on' : ''}`} onClick={() => flip(id)}>
                <Peek key={r.moving} info={list[0] ?? PACKS[id][0]} />
                <span>
                  <b>{tr.options[id]}</b>
                  <small>{list.length}</small>
                </span>
                {on && <Icon name="check" size={14} />}
              </button>
            </li>
          );
        })}
      </ul>
      <Credit />
    </article>
  );
};
