import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { cover, ownBack, shown, wallet, wear } from '../app/profile';
import { plan, setPreset } from '../app/perf';
import { foresee } from '../app/foresee';
import { patch, setDesign, settings, t } from '../app/settings';
import { openStudio } from '../app/nav';
import { trial } from '../app/state';
import { gateOf, isOpen } from '../profile/cosmetics';
import { packOf, WORLDS, type Design, type Layer } from '../profile/design';
import { BACKS, SKINS, THEME, THEMES, type ThemeId } from '../scene/palette';
import { CardThumb } from './art';
import { Btn, Switch } from './bits';
import { Icon } from './icons';
import { LockTag } from './Profile';
import { WorldArt } from './WorldArt';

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
    {/* The far half of the ring, the planet, and the near half over it. */}
    <g transform="translate(130 25) rotate(-18)">
      <path stroke="#c98e5a" stroke-width="3" d="M-25 0A25 6.500 0 0 1 25 0" />
      <circle r="14" fill="#c9683c" stroke="none" />
      <path fill="#f2a869" stroke="none" d="M-13.800-2.500A14 14 0 0 1 9.500-10.300C2-6 -5-3 -13.800-2.500z" />
      <path fill="#ffd3a0" stroke="none" d="M-10.500-9.200A14 14 0 0 1-1-13.960C-3-11-6-9.300-10.500-9.200z" />
      <path stroke="#ffe0b4" stroke-width="3.400" d="M-25 0A25 6.500 0 0 0 25 0" />
    </g>
    <path fill="#fff" stroke="none" d="M20 14h2v2h-2zM48 26h1.500v1.500H48zM12 54h1.500v1.500H12zM34 80h2v2h-2zM92 10h1.500v1.500H92zM66 14h2v2h-2zM150 62h2v2h-2zM118 84h1.500v1.500H118zM140 80h2v2h-2z" />
  </>,
  <path d="M14 26a14 6 0 1 0 28 0 14 6 0 1 0-28 0zM22 26a6 2.500 0 1 0 12 0 6 2.500 0 1 0-12 0zM120 18a18 8 0 1 0 36 0 18 8 0 1 0-36 0zM129 18a9 4 0 1 0 18 0 9 4 0 1 0-18 0zM112 80a16 7 0 1 0 32 0 16 7 0 1 0-32 0zM26 82a10 4 0 1 0 20 0 10 4 0 1 0-20 0z" />,
  // A checked blanket on the grass.
  <>
    <path fill="#4e8a26" stroke="none" d="M0 0H160V96H0z" />
    <path stroke="#7cbc3e" stroke-width="1.500" d="M6 12l2-6 2 6M22 88l2-6 2 6M140 14l2-6 2 6M150 74l2-6 2 6M8 60l2-6 2 6M118 94l2-6 2 6" />
    <rect x="24" y="14" width="112" height="70" rx="7" fill="#fff6ea" stroke="#f2dfb8" stroke-width="3" />
    <path stroke="#e23b34" stroke-width="9" opacity=".62" d="M26 25H134M26 49H134M26 73H134M40 16V82M66 16V82M94 16V82M120 16V82" />
  </>,
  // The rings of a tree stump.
  <>
    <path fill="#1c2a16" stroke="none" d="M0 0H160V96H0z" />
    <path fill="#c98d50" stroke="#3a2314" stroke-width="5" d="M80 8c26-3 50 6 58 22 7 14 5 34-10 46-14 11-34 13-52 12-22-1-42-7-51-22-7-14-4-34 8-45C44 11 62 10 80 8z" />
    <path stroke="#7c4a24" d="M80 18c20-2 40 5 46 17 6 12 3 26-9 34-11 8-28 10-43 9-17-1-32-6-39-17-5-11-3-26 7-33 10-8 24-9 38-10zM80 30c14-1 27 3 31 11 4 9 1 18-7 23-8 5-19 6-29 5-12-1-22-4-26-11-3-8-1-17 6-22 7-5 16-6 25-6zM80 41c8 0 14 3 14 8s-6 9-15 9-15-3-15-8 7-9 16-9M80 50L132 30M80 50L30 74M80 50L96 86" />
  </>,
  // Planks on the water.
  <>
    <path fill="#2f6a78" stroke="none" d="M0 0H160V96H0z" />
    <path stroke="#ffd2a0" opacity=".7" d="M4 10h14M140 8h16M2 70h12M146 60h12M10 90h20M124 92h18" />
    <rect x="22" y="13" width="116" height="72" rx="9" fill="#7a4a30" stroke="#a65c34" stroke-width="6" />
    <path stroke="#3c2216" d="M26 27H134M26 41H134M26 55H134M26 69H134M62 13V27M98 27V41M54 41V55M104 55V69M70 69V84" />
    <path stroke="#efe2c4" stroke-width="3" d="M38 15V83M122 15V83" />
  </>,
  // A carpet over the clouds.
  <>
    <path fill="#2c3a78" stroke="none" d="M0 0H160V96H0z" />
    <path fill="#8f9fd4" stroke="none" opacity=".8" d="M0 22c8-10 18-6 20 0 6-6 14-2 14 4H0zM126 88c4-12 16-12 20-4 6-6 14-2 14 3v9h-34zM0 92c6-10 18-8 20 4H0z" />
    <rect x="22" y="14" width="116" height="70" rx="5" fill="#a82638" stroke="#e8b04a" stroke-width="3" />
    <path stroke="#e8d8a8" stroke-width="1.500" d="M29 21H131V77H29z" />
    <path fill="#2a1a22" stroke="#e8d8a8" d="M80 24c6 8 14 6 26 10 0 8 8 10 12 15-4 5-12 7-12 15-12 4-20 2-26 10-6-8-14-6-26-10 0-8-8-10-12-15 4-5 12-7 12-15 12-4 20-2 26-10z" />
    <path stroke="#c8ccd8" stroke-width="1.200" d="M20 20h-7M20 28h-7M20 36h-7M20 44h-7M20 52h-7M20 60h-7M20 68h-7M20 76h-7M140 20h7M140 28h7M140 36h7M140 44h7M140 52h7M140 60h7M140 68h7M140 76h7" />
  </>,
  // Ink on paper: hills in mist, a sheet with a ring of one stroke, and the seal.
  <>
    <path fill="#cdc5b4" stroke="none" d="M0 0H160V96H0z" />
    <path fill="#a9a599" stroke="none" d="M0 34C10 20 18 6 28 14c8-12 16-14 26 4 10-10 20-12 30 0 8-14 22-18 34-2 10-8 26-6 42 14v14H0z" />
    <rect x="24" y="16" width="112" height="70" rx="12" fill="#efe7d5" stroke="#22222a" stroke-width="5" />
    <path stroke="#1c1b24" stroke-width="7" stroke-linecap="round" d="M96 34C74 28 48 36 48 50c0 11 16 18 34 18 19 0 34-8 33-19-1-7-7-11-13-13" />
    <path fill="#b3261c" stroke="none" d="M119 69h9v9h-9z" />
  </>,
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
export const Picker = <L extends 'theme' | 'skin' | 'back'>({ layer, tryOn = false, first }: { layer: L; tryOn?: boolean; first?: ComponentChildren }) => {
  const tr = t.value.look;
  const names: Record<string, string> = layer === 'theme' ? tr.themes : layer === 'skin' ? tr.skins : tr.backs;
  const { ids, cls, Art } = TILE[layer];
  // A back the player has made lies over the one in the mix.
  const on = layer === 'back' && ownBack.value ? null : shown.value[layer];
  return (
    <div class={`look-row ${layer}s`} role="radiogroup" aria-label={tr[layer]}>
      {first && <div class="gated">{first}</div>}
      {ids.map((id) => {
        const gate = gateOf(layer, id);
        const open = isOpen(gate, wallet.value);
        return (
          <div key={id} class={`gated ${open ? '' : 'shut'}`}>
            <button type="button" role="radio" aria-checked={on === id} disabled={!open && !tryOn} class={`swatch ${cls} ${on === id ? 'on' : ''}`} {...(layer === 'theme' && foresee({ theme: id as ThemeId }))} onClick={() => choose(layer, id)}>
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

/** The upgrade for the arena: what stands around the table. */
export const Worlds = () => {
  const tr = t.value.look;
  const { world, theme } = shown.value;
  const { presets } = t.value.perf;
  return (
    <section class="worlds">
      <h3>{tr.world}</h3>
      <div class="look-row" role="radiogroup" aria-label={tr.world}>
        {WORLDS.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={world === id} class={`swatch ${world === id ? 'on' : ''}`} {...foresee({ world: id })} onClick={() => choose('world', id)}>
            {id === 'pixel' ? <WorldArt id={theme} /> : <ThemeArt id={theme} />}
            <span>{tr.worlds[id]}</span>
            <small>{tr.worldText[id]}</small>
          </button>
        ))}
      </div>
      {world === 'pixel' && !plan.value.scenery ? (
        <p class="note">
          {tr.worldWeak(presets.high)}
          <Btn tone="yellow" icon="gauge" onClick={() => setPreset('high')}>
            {tr.worldRaise(presets.high)}
          </Btn>
        </p>
      ) : (
        <p>{tr.worldHint}</p>
      )}
    </section>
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
  const { designs, covers, slot } = settings.value;
  return (
    <div class={`slots ${names ? 'named' : ''}`} role="radiogroup" aria-label={tr.slots}>
      {designs.map((d, i) => (
        <button key={i} type="button" role="radio" aria-checked={i === slot} class={i === slot ? 'on' : ''} aria-label={`${tr.slot(i + 1)}: ${mixName(d)}`} title={`${tr.slot(i + 1)}: ${mixName(d)}`} {...foresee(d)} onClick={() => wearSlot(i)}>
          <span class="slot-art">
            <ThemeArt id={d.theme} card={false} />
            <CardThumb width={names ? 26 : 20} back={d.back} cover={covers[i] ? cover.value : null} />
          </span>
          <b>{i + 1}</b>
          {names && <small>{mixName(d)}</small>}
        </button>
      ))}
    </div>
  );
};

/** The way to MyDesign from Settings and from a small lobby: the arena and the cards that are on, and what else is in there. */
export const DesignLink = () => {
  const tr = t.value.design;
  const { theme, skin } = shown.value;
  const { back, cover } = wear.value;
  return (
    <button type="button" class="design-link" onClick={openStudio}>
      <span class="design-link-art">
        <ThemeArt id={theme} card={false} />
        <span>
          <CardThumb width={48} back={back} cover={cover?.data} />
          <CardThumb width={58} face={7} skin={skin} />
          <CardThumb width={48} face={51} skin={skin} />
        </span>
      </span>
      <span class="design-link-text">
        <b>{tr.title}</b>
        <span>{mixName(shown.value)}</span>
        <small>{tr.what}</small>
      </span>
      <i class="design-link-go">
        <Icon name="back" size={26} />
      </i>
    </button>
  );
};
