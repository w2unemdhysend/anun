import { outfit, wallet } from '../app/profile';
import { patch, settings, t } from '../app/settings';
import { BACK_GATES, isOpen, THEME_GATES } from '../profile/cosmetics';
import { BACKS, SKINS, THEME, THEMES, type ThemeId } from '../scene/palette';
import { CardThumb } from './art';
import { Switch } from './bits';
import { LockTag } from './Profile';

/** The table seen from above in a theme's own light. */
const ThemeArt = ({ id }: { id: ThemeId }) => {
  const { idle, suits, pattern } = THEME[id];
  const m = id === 'club' ? suits[2] : id === 'neon' ? idle : idle;
  return (
    <svg viewBox="0 0 160 96" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id={`th-${id}`} cx=".5" cy=".46" r=".62">
          <stop offset="0" stop-color={m.hot} />
          <stop offset=".5" stop-color={m.mid} />
          <stop offset="1" stop-color={m.edge} />
        </radialGradient>
      </defs>
      <rect width="160" height="96" fill={`url(#th-${id})`} />
      <g fill="none" stroke={m.line} stroke-width="1.6" opacity={pattern === 3 ? 0.9 : 0.6}>
        {pattern === 0 && <path d="M0 20L48 44 22 96M48 44L80 0M48 44L112 52 160 14M112 52L132 96M112 52L80 0M0 70L22 96" />}
        {pattern === 1 && <path d="M0 30H160M0 52H160M0 78H160M80 30L20 96M80 30L58 96M80 30L102 96M80 30L140 96M80 30L-20 78M80 30L180 78" />}
        {pattern === 2 && (
          <>
            <ellipse cx="80" cy="50" rx="66" ry="34" />
            <ellipse cx="80" cy="50" rx="58" ry="28" />
            <path d="M80 30L104 50 80 70 56 50z" />
          </>
        )}
        {pattern === 3 && <path d="M0 28L160 4M0 60L160 36M0 92L160 68M34 0L54 96M104 0L124 96" />}
      </g>
      <ellipse cx="80" cy="50" rx="30" ry="15" fill="none" stroke="#fff" stroke-width="4" opacity=".85" />
      <g transform="translate(80 47) rotate(-14)">
        <rect x="-8" y="-12" width="16" height="24" rx="2.5" fill="#fffaf0" />
        <rect x="-6" y="-10" width="12" height="20" rx="1.5" fill={suits[id === 'arena' ? 1 : 0].mid} />
      </g>
    </svg>
  );
};

export const LookPanel = () => {
  const tr = t.value.look;
  const s = settings.value;
  const { theme, back } = outfit.value;
  return (
    <div class="look">
      <section>
        <h3>{tr.theme}</h3>
        <div class="look-row themes" role="radiogroup" aria-label={tr.theme}>
          {THEMES.map((id) => {
            const gate = THEME_GATES[id];
            const open = isOpen(gate, wallet.value);
            const take = (): void => patch({ theme: id });
            return (
              <div key={id} class={`gated ${open ? '' : 'shut'}`}>
                <button type="button" role="radio" aria-checked={theme === id} disabled={!open} class={`swatch ${theme === id ? 'on' : ''}`} onClick={take}>
                  <ThemeArt id={id} />
                  <span>{tr.themes[id]}</span>
                </button>
                {!open && gate && <LockTag gate={gate} onOpen={take} />}
              </div>
            );
          })}
        </div>
      </section>
      <section>
        <h3>{tr.back}</h3>
        <div class="look-row" role="radiogroup" aria-label={tr.back}>
          {BACKS.map((id) => {
            const gate = BACK_GATES[id];
            const open = isOpen(gate, wallet.value);
            const take = (): void => patch({ back: id });
            return (
              <div key={id} class={`gated ${open ? '' : 'shut'}`}>
                <button type="button" role="radio" aria-checked={back === id} disabled={!open} class={`swatch card ${back === id ? 'on' : ''}`} onClick={take}>
                  <CardThumb width={74} back={id} />
                  <span>{tr.backs[id]}</span>
                </button>
                {!open && gate && <LockTag gate={gate} onOpen={take} />}
              </div>
            );
          })}
        </div>
        <p>{tr.own}</p>
      </section>
      <section>
        <h3>{tr.skin}</h3>
        <div class="look-row" role="radiogroup" aria-label={tr.skin}>
          {SKINS.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={s.skin === id} class={`swatch card pair ${s.skin === id ? 'on' : ''}`} onClick={() => patch({ skin: id })}>
              <div>
                <CardThumb width={62} face={7} skin={id} symbols={s.symbols} />
                <CardThumb width={62} face={24} skin={id} symbols={s.symbols} />
              </div>
              <span>{tr.skins[id]}</span>
            </button>
          ))}
        </div>
      </section>
      <section class="look-cb">
        <div>
          <h3>{tr.symbols}</h3>
          <p>{tr.symbolsHint}</p>
        </div>
        <Switch on={s.symbols} label={tr.symbols} onChange={(symbols) => patch({ symbols })} />
      </section>
    </div>
  );
};
