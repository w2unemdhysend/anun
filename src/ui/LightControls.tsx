import { sfx } from '../audio/sfx';
import { patch, settings, t } from '../app/settings';
import { layout, screen } from '../app/state';
import { HIGHLIGHTS } from '../scene/highlight';
import { Switch, ThemePicker } from './bits';
import { Icon } from './icons';

/**
 * While the slider is held the panel steps aside, so the change is judged on the table itself. The slider's own plate
 * moves up or down to the free strip between the piles and the hand. It never moves sideways: the value under the
 * finger would jump.
 */
function peek(e: PointerEvent): void {
  const root = document.documentElement;
  const plate = (e.currentTarget as HTMLElement).closest<HTMLElement>('.lights-glow')!;
  const l = screen.value === 'game' ? layout.value : null;
  const box = plate.getBoundingClientRect();
  if (l) {
    plate.parentElement!.style.minHeight = `${plate.parentElement!.offsetHeight}px`;
    plate.style.setProperty('--at-x', `${box.left}px`);
    plate.style.setProperty('--at-w', `${box.width}px`);
    plate.style.setProperty('--at-y', `${l.H - l.strip.y - l.strip.h}px`);
    plate.classList.add('afloat');
  }
  root.toggleAttribute('data-peek', true);
  const end = (): void => {
    root.toggleAttribute('data-peek', false);
    plate.classList.remove('afloat');
    plate.parentElement!.style.minHeight = '';
    for (const type of ['pointerup', 'pointercancel', 'blur'] as const) window.removeEventListener(type, end);
  };
  for (const type of ['pointerup', 'pointercancel', 'blur'] as const) window.addEventListener(type, end);
}

/** Glow of the table, light around playable cards, and Eye-Comfort: in Settings and in the in-game menu. */
export const LightControls = () => {
  const tr = t.value.settings;
  const { glow, cardGlow, comfort } = settings.value;
  const pct = Math.round(glow * 100);
  return (
    <section class="lights" aria-label={tr.light} style={{ '--v': glow }}>
      <ThemePicker />
      <div class="lights-glow" title={tr.glowHint}>
        <span class="lamp" aria-hidden="true">
          <Icon name="glow" size={30} />
        </span>
        <b id="glow-name">{tr.glow}</b>
        <output class="meter" for="glow-range">
          {pct}%
        </output>
        <input
          id="glow-range"
          class="cells"
          type="range"
          min="0"
          max="100"
          step="1"
          value={pct}
          aria-labelledby="glow-name"
          aria-valuetext={tr.glowValue(pct)}
          onPointerDown={peek}
          onInput={(e) => patch({ glow: Number(e.currentTarget.value) / 100 })}
          onChange={() => sfx.toggle(true)}
        />
        <small>{comfort ? tr.comfortGlow : tr.glowHint}</small>
      </div>
      <div class="lights-card" title={tr.cardGlowHint}>
        <Icon name="cardglow" size={30} />
        <b id="card-glow-name">{tr.cardGlow}</b>
        <div class="pips" role="radiogroup" aria-labelledby="card-glow-name">
          {HIGHLIGHTS.map((h) => (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={cardGlow === h}
              class={cardGlow === h ? 'on' : ''}
              title={tr.cardGlows[h].tip}
              onClick={() => {
                sfx.toggle(h !== 'off');
                patch({ cardGlow: h });
              }}
            >
              {tr.cardGlows[h].name}
            </button>
          ))}
        </div>
        <small>{tr.cardGlowHint}</small>
      </div>
      <div class={`lights-calm ${comfort ? 'on' : ''}`} title={tr.comfortHint}>
        <Icon name="calm" size={34} />
        <div>
          <b>{tr.comfort}</b>
          <small>{tr.comfortHint}</small>
        </div>
        <Switch on={comfort} label={tr.comfort} onChange={(on) => patch({ comfort: on })} />
      </div>
    </section>
  );
};
