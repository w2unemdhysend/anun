import { signal } from '@preact/signals';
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
