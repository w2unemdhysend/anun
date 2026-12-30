import { signal } from '@preact/signals';
import { patch, settings } from '../../../app/settings';
import type { ClassId } from '../player/classes';
import { Own } from './icons';

const base = `${import.meta.env.BASE_URL}vatra/`;
const lost = signal<ReadonlySet<ClassId>>(new Set());

/** The portrait of a class, or its sign if the picture did not come. */
export const Portrait = ({ cls }: { cls: ClassId }) => (
  <span class="va-face">{lost.value.has(cls) ? <Own cls={cls} /> : <img src={`${base}face-${cls}.webp`} alt="" draggable={false} onError={() => (lost.value = new Set(lost.value).add(cls))} />}</span>
);

export const Slider = ({ name, value, low, high, step, text, off, onInput }: { name: string; value: number; low: number; high: number; step: number; text?: string; off?: boolean; onInput(v: number): void }) => (
  <label class="va-row">
    <span>
      {name}
      {text && <b class="vh-much">{text}</b>}
    </span>
    <input type="range" min={low} max={high} step={step} value={value} disabled={off} aria-valuetext={text} style={{ '--v': (value - low) / (high - low) }} onInput={(e) => onInput(Number(e.currentTarget.value))} />
  </label>
);

export const Volume = ({ of, name }: { of: 'music' | 'sfx'; name: string }) => {
  const s = settings.value;
  const v = (of === 'music' ? s.musicOff : s.sfxOff) ? 0 : s[of];
  return <Slider name={name} value={v} low={0} high={1} step={0.05} onInput={(now) => patch(of === 'music' ? { music: now, musicOff: now === 0 } : { sfx: now, sfxOff: now === 0 })} />;
};

export const Switch = ({ name, on, set }: { name: string; on: boolean; set(on: boolean): void }) => (
  <button type="button" class="va-row quiet" role="switch" aria-checked={on} onClick={() => set(!on)}>
    <span>{name}</span>
    <i class="va-switch" />
  </button>
);
