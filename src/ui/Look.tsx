import { useId } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { shown, wallet } from '../app/profile';
import { patch, setDesign, settings, t } from '../app/settings';
import { modal, screen, studio, trial } from '../app/state';
import { gateOf, isOpen } from '../profile/cosmetics';
import { packOf, type Design, type Layer } from '../profile/design';
import { BACKS, SKINS, THEME, THEMES, type ThemeId } from '../scene/palette';
import { CardThumb } from './art';
import { Btn, Switch } from './bits';
import { LockTag } from './Profile';

/** What is drawn on each kind of table, seen from above. */
const PATTERNS = [
  <path d="M0 20L48 44 22 96M48 44L80 0M48 44L112 52 160 14M112 52L132 96M112 52L80 0M0 70L22 96" />,
  <path d="M0 30H160M0 52H160M0 78H160M80 30L20 96M80 30L58 96M80 30L102 96M80 30L140 96M80 30L-20 78M80 30L180 78" />,
  <path d="M14 50a66 34 0 1 0 132 0 66 34 0 1 0-132 0zM22 50a58 28 0 1 0 116 0 58 28 0 1 0-116 0zM80 30L104 50 80 70 56 50z" />,
  <path d="M0 28L160 4M0 60L160 36M0 92L160 68M34 0L54 96M104 0L124 96" />,
  <>
    <path d="M-6 88a18 18 0 0 1 36 0M2 88a10 10 0 0 1 20 0M22 88a18 18 0 0 1 36 0M130 88a18 18 0 0 1 36 0M138 88a10 10 0 0 1 20 0" />
    <path fill="#ffc9d6" stroke="none" d="M20 22c8-8 14-2 10 6-6 2-10 0-10-6zM132 16c8-6 14 0 9 8-6 1-10-2-9-8zM126 58c7-7 13-1 9 6-6 2-9-1-9-6zM40 56c5-7 12-3 10 4-5 3-9 1-10-4zM92 12c6-6 12-1 9 5-5 2-9 0-9-5z" />
  </>,
  <>
    <path fill="#ff9a5a" stroke="none" d="M54 34a26 26 0 0 1 52 0h-52z" />
    <path stroke-width="2" d="M58 26h44M55 31h50" stroke="#5a1140" />
    <path d="M0 36H160M0 46H160M0 62H160M0 84H160M80 36L26 96M80 36L62 96M80 36L98 96M80 36L134 96M80 36L-24 80M80 36L184 80" />
  </>,
  <>
    <path d="M0 24H160M0 48H160M0 72H160M30 0V24M110 0V24M64 24V48M138 24V48M18 48V72M96 48V72M52 72V96M124 72V96" opacity=".6" />
    <path stroke-width="3" stroke-dasharray="7 4" d="M34 50a46 23 0 1 0 92 0 46 23 0 1 0-92 0z" />
  </>,
  <>
    <path fill="#ffd3a0" stroke="none" d="M118 24a13 13 0 1 0 26 0 13 13 0 1 0-26 0z" />
    <path stroke="#ffd3a0" stroke-width="2.500" d="M110 30c10 5 34-4 42-13" />
    <path fill="#fff" stroke="none" d="M20 14h2v2h-2zM48 26h1.500v1.500H48zM12 54h1.500v1.500H12zM34 80h2v2h-2zM92 10h1.500v1.500H92zM66 14h2v2h-2zM150 62h2v2h-2zM118 84h1.500v1.500H118zM140 80h2v2h-2z" />
  </>,
  <path d="M14 26a14 6 0 1 0 28 0 14 6 0 1 0-28 0zM22 26a6 2.500 0 1 0 12 0 6 2.500 0 1 0-12 0zM120 18a18 8 0 1 0 36 0 18 8 0 1 0-36 0zM129 18a9 4 0 1 0 18 0 9 4 0 1 0-18 0zM112 80a16 7 0 1 0 32 0 16 7 0 1 0-32 0zM26 82a10 4 0 1 0 20 0 10 4 0 1 0-20 0z" />,
];

/** The table seen from above in a theme's own light. */
export const ThemeArt = ({ id, card = true }: { id: ThemeId; card?: boolean }) => {
  const { idle: m, suits, pattern } = THEME[id];
  const key = useId();
  return (
    <svg viewBox="0 0 160 96" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id={key} cx=".5" cy=".46" r=".62">
          <stop offset="0" stop-color={m.hot} />
          <stop offset=".5" stop-color={m.mid} />
          <stop offset="1" stop-color={m.edge} />
        </radialGradient>
      </defs>
      <rect width="160" height="96" fill={`url(#${key})`} />
      <g fill="none" stroke={m.line} stroke-width="1.6" opacity={pattern === 3 ? 0.9 : 0.65}>
        {PATTERNS[pattern]}
      </g>
      {card && (
        <>
          <ellipse cx="80" cy="50" rx="30" ry="15" fill="none" stroke="#fff" stroke-width="4" opacity=".85" />
          <g transform="translate(80 47) rotate(-14)">
            <rect x="-8" y="-12" width="16" height="24" rx="2.5" fill="#fffaf0" />
            <rect x="-6" y="-10" width="12" height="20" rx="1.5" fill={suits[id === 'arena' ? 1 : 0].mid} />
          </g>
        </>
      )}
    </svg>
  );
};

/* ------------------------------------------------------------ choosing */

/** Wears what is open. In the studio a locked thing is only tried on. */
export function choose<L extends Layer>(layer: L, id: Design[L]): void {
  const { [layer]: _, ...rest } = trial.peek() ?? {};
  const open = isOpen(gateOf(layer, id), wallet.peek());
  if (open) setDesign({ [layer]: id } as Partial<Design>);
  const next = open ? rest : { ...rest, [layer]: id };
  trial.value = Object.keys(next).length ? next : null;
}

const TILE: { readonly [L in 'theme' | 'skin' | 'back']: { ids: readonly Design[L][]; cls: string; Art: (p: { id: Design[L] }) => preact.JSX.Element } } = {
  theme: { ids: THEMES, cls: '', Art: ThemeArt },
  back: { ids: BACKS, cls: 'card', Art: ({ id }) => <CardThumb width={74} back={id} /> },
  skin: {
    ids: SKINS,
    cls: 'card pair',
    Art: ({ id }) => (
      <div>
        <CardThumb width={62} face={7} skin={id} symbols={settings.value.symbols} />
        <CardThumb width={62} face={24} skin={id} symbols={settings.value.symbols} />
      </div>
    ),
  },
};

/** Tiles for one layer. With `tryOn` the locked ones can be put on the table too, just not kept. */
export const Picker = <L extends 'theme' | 'skin' | 'back'>({ layer, tryOn = false }: { layer: L; tryOn?: boolean }) => {
  const tr = t.value.look;
  const names: Record<string, string> = layer === 'theme' ? tr.themes : layer === 'skin' ? tr.skins : tr.backs;
  const { ids, cls, Art } = TILE[layer];
  const on = shown.value[layer];
  return (
    <div class={`look-row ${layer}s`} role="radiogroup" aria-label={tr[layer]}>
      {ids.map((id) => {
        const gate = gateOf(layer, id);
        const open = isOpen(gate, wallet.value);
        return (
          <div key={id} class={`gated ${open ? '' : 'shut'}`}>
            <button type="button" role="radio" aria-checked={on === id} disabled={!open && !tryOn} class={`swatch ${cls} ${on === id ? 'on' : ''}`} onClick={() => choose(layer, id)}>
              <Art id={id} />
              <span>{names[id]}</span>
            </button>
            {!open && gate && <LockTag gate={gate} onOpen={() => choose(layer, id)} />}
          </div>
        );
      })}
    </div>
  );
};

export const Symbols = () => {
  const tr = t.value.look;
  const { symbols } = settings.value;
  return (
    <section class="look-cb">
      <div>
        <h3>{tr.symbols}</h3>
        <p>{tr.symbolsHint}</p>
      </div>
      <Switch on={symbols} label={tr.symbols} onChange={(on) => patch({ symbols: on })} />
    </section>
  );
};

/* ------------------------------------------------------------ the four saved designs */

/** What a mix is called: the pack it matches, or else its arena. */
export const mixName = (d: Design): string => {
  const pack = packOf(d);
  return pack ? t.value.design.packs[pack].name : t.value.look.themes[d.theme];
};

export function wearSlot(slot: number): void {
  trial.value = null;
  if (slot === settings.peek().slot) return;
  sfx.toggle(true);
  patch({ slot });
}

/** One press puts on another saved design. `names` when there is room for them. */
export const SlotBar = ({ names = false }: { names?: boolean }) => {
  const tr = t.value.design;
  const { designs, slot } = settings.value;
  return (
    <div class={`slots ${names ? 'named' : ''}`} role="radiogroup" aria-label={tr.slots}>
      {designs.map((d, i) => (
        <button key={i} type="button" role="radio" aria-checked={i === slot} class={i === slot ? 'on' : ''} aria-label={`${tr.slot(i + 1)}: ${mixName(d)}`} title={`${tr.slot(i + 1)}: ${mixName(d)}`} onClick={() => wearSlot(i)}>
          <span class="slot-art">
            <ThemeArt id={d.theme} card={false} />
            <CardThumb width={names ? 26 : 20} back={d.back} />
          </span>
          <b>{i + 1}</b>
          {names && <small>{mixName(d)}</small>}
        </button>
      ))}
    </div>
  );
};

/** The short way to change the look: in Settings and in the lobby. The studio has the rest. */
export const LookPanel = () => {
  const tr = t.value;
  return (
    <div class="look">
      <section>
        <h3>{tr.design.slots}</h3>
        <SlotBar names />
        {/* The shelf has no table to show a design on, and a match is using its own. */}
        {screen.value !== 'hub' && screen.value !== 'game' && (
          <Btn
            tone="yellow"
            icon="brush"
            onClick={() => {
              modal.value = null;
              studio.value = 'packs';
            }}
          >
            {tr.design.open}
          </Btn>
        )}
      </section>
      <section>
        <h3>{tr.look.theme}</h3>
        <Picker layer="theme" />
      </section>
      <section>
        <h3>{tr.look.back}</h3>
        <Picker layer="back" />
        <p>{tr.look.own}</p>
      </section>
      <section>
        <h3>{tr.look.skin}</h3>
        <Picker layer="skin" />
      </section>
      <Symbols />
    </div>
  );
};
