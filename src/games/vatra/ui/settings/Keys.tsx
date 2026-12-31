import { useEffect, useRef, useState } from 'preact/hooks';
import type { Play } from '../../hud/play';
import { bind, BINDS, CLASSIC, holders, MOST, refused, unbind, type ActionId, type Binds } from '../../player/binds';
import { capName, fullName } from '../../player/keys';
import { options } from '../../words/options';
import { handling, setHandling } from './kept';
import { Few, Group } from './rows';

const GROUPS = {
  walk: ['ahead', 'back', 'left', 'right', 'jump', 'roll', 'sprint', 'climb'],
  fight: ['primary', 'heavy', 'special', 'gift', 'heal', 'swift', 'use', 'auto'],
  view: ['camera', 'shoulder'],
  pages: ['bag', 'skills', 'ways', 'stones', 'home', 'pause'],
} as const satisfies Record<string, readonly ActionId[]>;
const SETS = { fresh: BINDS, classic: CLASSIC } as const;

const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((c, i) => c === b[i]);
/** The ready set these keys come from, and whether nothing in it was changed. */
function origin(b: Binds): { base: keyof typeof SETS; pure: boolean } {
  const off = (s: Binds): number => (Object.keys(s) as ActionId[]).filter((a) => !same(b[a], s[a])).length;
  const [fresh, classic] = [off(BINDS), off(CLASSIC)];
  return { base: classic < fresh ? 'classic' : 'fresh', pure: !Math.min(fresh, classic) };
}

interface Spot {
  action: ActionId;
  at: 0 | 1;
}
/** Every action with its keys. One is chosen, the next key or button of the mouse is it. */
export const Keys = ({ g }: { g: Play }) => {
  const w = options.value.keys;
  const { binds } = handling.value;
  const [waits, wait] = useState<Spot | null>(null);
  /** A key that belongs to somebody else already. */
  const [clash, meet] = useState<(Spot & { code: string; by: ActionId[] }) | null>(null);
  const [note, say] = useState('');
  const spot = useRef<HTMLButtonElement | null>(null);
  const { base, pure } = origin(binds);

  const put = (next: Binds): void => setHandling({ binds: next });
  const stop = (): void => {
    g.grab = null;
    wait(null);
    say('');
    spot.current?.focus();
  };
  const give = (s: Spot, code: string): void => {
    const now = handling.peek().binds;
    const by = holders(now, s.action, code);
    if (by.length) meet({ ...s, code, by });
    else put(bind(now, s.action, s.at, code));
  };
  const ask = (s: Spot): void => {
    meet(null);
    say('');
    wait(s);
    g.grab = (code) => {
      if (code === null) return stop();
      if (code === 'Backspace') {
        put(unbind(handling.peek().binds, s.action, s.at));
        return stop();
      }
      const why = refused(code);
      if (why) return say(`${fullName(code)}. ${w.refused[why]}`);
      stop();
      give(s, code);
    };
  };
  // Whoever leaves the page in between waits for nothing any more.
  useEffect(() => () => void (g.grab = null), [g]);

  const row = (action: ActionId) => {
    const own = binds[action];
    const twins = own.length > 1 && capName(own[0]!) === capName(own[1]!);
    const first = SETS[base][action];
    const here = waits?.action === action;
    const met = clash?.action === action ? clash : null;
    return (
      <div key={action} class="vo-key" role="group" aria-label={w.actions[action]}>
        <b>{w.actions[action]}</b>
        {!same(own, first) && (
          <button
            type="button"
            class="quiet vo-undo"
            aria-label={w.resets(w.actions[action])}
            title={w.reset}
            onClick={() => {
              put({ ...binds, [action]: [] });
              first.forEach((code, at) => give({ action, at: at as 0 | 1 }, code));
            }}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 3v4h4M3.400 7A5.500 5.500 0 1 1 3 10.500" />
            </svg>
          </button>
        )}
        {Array.from({ length: MOST }, (_, i) => {
          const at = i as 0 | 1;
          const code = own[at];
          const now = here && waits.at === at;
          return (
            <button key={at} ref={now ? spot : undefined} type="button" class={`ir-btn quiet vo-cap ${code ? '' : 'none'} ${twins && !now ? 'both' : ''}`} aria-label={w[at ? 'second' : 'first'](w.actions[action], code ? fullName(code) : w.none)} data-on={now || undefined} onClick={(e) => ((spot.current = e.currentTarget), ask({ action, at }))}>
              {now ? '…' : code ? (twins ? fullName : capName)(code) : '+'}
            </button>
          );
        })}
        {here && (
          <p class="vo-ask" role="status">
            <span>
              <b>{w.press}.</b> {note || w.cancel}
            </span>
            <button type="button" class="ir-btn quiet vo-small" data-spare onClick={() => (put(unbind(binds, action, waits.at)), stop())}>
              {w.drop}
            </button>
            <button type="button" class="ir-btn quiet vo-small" data-spare onClick={stop}>
              {w.leave}
            </button>
          </p>
        )}
        {met && (
          <p class="vo-ask" role="alert">
            <span>{w.taken(fullName(met.code), met.by.map((a) => w.actions[a]).join(', '))}</span>
            <button type="button" class="ir-btn quiet vo-small" ref={(el) => el?.focus()} onClick={() => (put(bind(binds, action, met.at, met.code)), meet(null), spot.current?.focus())}>
              {w.take}
            </button>
            <button type="button" class="ir-btn quiet vo-small" onClick={() => (meet(null), spot.current?.focus())}>
              {w.leave}
            </button>
          </p>
        )}
      </div>
    );
  };

  return (
    <Group title={w.title}>
      <Few name={w.sets} about={w.setsHint} list={[['fresh', w.fresh] as const, ['classic', w.classic] as const]} value={pure ? base : ''} set={(id) => id && (meet(null), put(SETS[id as keyof typeof SETS]))} />
      <p class="vo-hint">{w.hint}</p>
      {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((id) => (
        <section key={id} class="vo-keys">
          <h4>{w.groups[id]}</h4>
          {GROUPS[id].map(row)}
        </section>
      ))}
      <dl class="vo-fixed">
        {w.fixed.map(([key, does]) => (
          <div key={key}>
            <dt>
              <kbd class="ir-key">{key}</kbd>
            </dt>
            <dd>{does}</dd>
          </div>
        ))}
      </dl>
      {!pure && (
        <button type="button" class="ir-btn quiet vo-clear" onClick={() => (meet(null), put(SETS[base]))}>
          {w.all}
        </button>
      )}
    </Group>
  );
};
