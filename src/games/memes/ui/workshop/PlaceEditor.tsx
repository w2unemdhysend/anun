import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { sfx } from '../../../../audio/sfx';
import { Btn } from '../../../../ui/bits';
import { ALIGNS, FONTS, INKS, LOOKS, type OwnTemplate, type Slot, type TextBox } from '../../meme';
import type { OwnPack } from '../../own';
import { tx } from '../../state';
import { light } from '../editor/pieces';
import { Sample } from '../editor/Sample';
import { MemeCanvas } from '../MemeCanvas';
import { ARRANGEMENTS, isArranged, LEAST, MAX_PLACES, movePlace, nextPlace, stretchPlace, turnPlace, type Arrangement } from './places';
import { startWork } from './room';
import { Sign, SignBtn } from './signs';
import { savePlaces, settle } from './supply';
import { useSample } from './Thumb';

/** The way a place writes when nothing has been said about it. The same as for the game's own pictures. */
const styled = (s: Slot): Pick<TextBox, 'f' | 'c' | 'k' | 'al'> & { up: boolean } => ({ f: s.f ?? 'classic', c: s.c ?? '#ffffff', k: s.k ?? 'outline', al: s.al ?? 'c', up: s.up ?? (s.f ?? 'classic') === 'classic' });

/** An arrangement as a small picture. */
const Plan = ({ of }: { of: Arrangement }) => (
  <svg viewBox="0 0 48 36" aria-hidden="true">
    <path class="paper" d="M0 0h48v36H0z" />
    {of.slots.map((s, i) => (
      <rect key={i} x={(s.x - s.w / 2) * 48 + 1} y={(s.y - s.h / 2) * 36 + 1} width={s.w * 48 - 2} height={s.h * 36 - 2} rx="1.500" />
    ))}
  </svg>
);

const Slide = ({ name, value, min, max, unit, middle, on }: { name: string; value: number; min: number; max: number; unit: string; middle?: boolean; on(v: number): void }) => (
  <label class="ws-slide">
    <b>{name}</b>
    <output>
      {value}
      {unit}
    </output>
    <input type="range" class={middle ? 'from-middle' : ''} min={min} max={max} value={value} style={{ '--v': (value - min) / (max - min) }} onInput={(e) => on(Number(e.currentTarget.value))} />
  </label>
);

type Grip = 'move' | 'size' | 'turn';

/** Where the words go on one of the player's own pictures. */
export const PlaceEditor = ({ pack, info }: { pack: OwnPack; info: OwnTemplate }) => {
  const tr = tx.value.workshop.places;
  const [slots, setSlots] = useState<readonly Slot[]>(info.slots);
  const [chosen, setChosen] = useState(0);
  const now = useMemo<OwnTemplate>(() => ({ ...info, slots }), [info, slots]);
  const sample = useSample(now, tr.samples);
  const stage = useRef<HTMLDivElement>(null);
  const held = useRef<{ grip: Grip; at: number; from: Slot; x: number; y: number } | null>(null);
  const at = Math.min(chosen, slots.length - 1);
  const slot = slots[at];
  useEffect(() => settle, []);

  const change = (next: readonly Slot[]): void => {
    setSlots(next);
    savePlaces(pack.id, info.id, [...next]);
  };
  const put = (i: number, s: Slot): void => change(slots.map((o, k) => (k === i ? s : o)));
  const set = (patch: Partial<Slot>): void => void (slot && put(at, { ...slot, ...patch }));
  const add = (): void => {
    change([...slots, nextPlace(slots)]);
    setChosen(slots.length);
  };
  const remove = (i: number): void => {
    change(slots.filter((_, k) => k !== i));
    setChosen(Math.max(0, i - 1));
  };

  /* ---------------------------------------- fingers, mouse and keys */

  const point = (e: PointerEvent): { x: number; y: number } => {
    const r = stage.current!.getBoundingClientRect();
    return { x: (e.clientX - r.x) / r.width, y: (e.clientY - r.y) / r.height };
  };
  const down = (i: number) => (e: PointerEvent): void => {
    if (e.button || held.current) return;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    held.current = { grip: ((e.target as HTMLElement).dataset.grip as Grip | undefined) ?? 'move', at: i, from: slots[i]!, ...point(e) };
    setChosen(i);
  };
  const move = (e: PointerEvent): void => {
    const h = held.current;
    if (!h) return;
    const p = point(e);
    if (h.grip === 'move') put(h.at, movePlace(h.from, p.x - h.x, p.y - h.y, 0.014));
    else put(h.at, (h.grip === 'size' ? stretchPlace : turnPlace)(h.from, p.x, p.y, info));
  };
  const up = (): void => void (held.current = null);
  const key = (i: number) => (e: KeyboardEvent): void => {
    const far = e.shiftKey ? 0.05 : 0.01;
    const way = { ArrowLeft: [-far, 0], ArrowRight: [far, 0], ArrowUp: [0, -far], ArrowDown: [0, far] }[e.key] as [number, number] | undefined;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (way) put(i, movePlace(slots[i]!, ...way));
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      remove(i);
      stage.current?.querySelector<HTMLElement>('.ws-place')?.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const look = slot && styled(slot);
  const ed = tx.value.editor;
  const mixed = !!look && !(INKS as readonly string[]).includes(look.c);
  return (
    <div class="ws-places">
      <div class="ws-fit">
        <div class="ws-fitted ws-paper" ref={stage} style={{ '--r': info.w / info.h }}>
          <MemeCanvas meme={sample} info={info} label="" />
          {slots.map((s, i) => (
            <button
              key={i}
              type="button"
              class={`ws-place quiet ${i === at ? 'on' : ''}`}
              aria-label={tr.place(i + 1)}
              aria-pressed={i === at}
              style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: `${s.w * 100}%`, height: `${s.h * 100}%`, rotate: `${s.a ?? 0}deg` }}
              onPointerDown={down(i)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onLostPointerCapture={up}
              onFocus={() => setChosen(i)}
              onKeyDown={key(i)}
            >
              <i class="ws-no">{i + 1}</i>
              {i === at && (
                <>
                  <i class="ws-grip turn" data-grip="turn" />
                  <i class="ws-grip size" data-grip="size" />
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      <div class="ws-panel">
        <p>{tr.hint}</p>
        <h3>{tr.ready}</h3>
        <div class="ws-plans" role="radiogroup" aria-label={tr.ready}>
          {ARRANGEMENTS.map((a) => {
            const on = isArranged(a, slots);
            return (
              <button
                key={a.id}
                type="button"
                role="radio"
                class={on ? 'on' : ''}
                aria-checked={on}
                aria-label={tr.options[a.id]}
                title={tr.options[a.id]}
                onClick={() => {
                  sfx.toggle(true);
                  change(a.slots);
                  setChosen(0);
                }}
              >
                <Plan of={a} />
              </button>
            );
          })}
        </div>
        <div class="ws-which">
          <div class="pips" role="radiogroup" aria-label={tr.title}>
            {slots.map((_, i) => (
              <button key={i} type="button" role="radio" aria-checked={i === at} aria-label={tr.place(i + 1)} class={i === at ? 'on' : ''} onClick={() => setChosen(i)}>
                {i + 1}
              </button>
            ))}
          </div>
          <Btn tone="ink" cls="square" icon="plus" label={tr.add} disabled={slots.length >= MAX_PLACES} onClick={add} />
          <SignBtn of="trash" label={tr.remove} disabled={!slot} onClick={() => remove(at)} />
        </div>
        {slot && look ? (
          <>
            <Slide name={tr.width} value={Math.round(slot.w * 100)} min={LEAST.w * 100} max={100} unit="%" on={(v) => set({ w: v / 100 })} />
            <Slide name={tr.height} value={Math.round(slot.h * 100)} min={LEAST.h * 100} max={100} unit="%" on={(v) => set({ h: v / 100 })} />
            <Slide name={ed.angle} value={slot.a ?? 0} min={-180} max={180} unit="°" middle on={(v) => set({ a: v })} />
            <h3>{ed.tabs.font}</h3>
            <div class="ws-keys" role="radiogroup" aria-label={ed.tabs.font}>
              {FONTS.map((f) => (
                <button key={f} type="button" role="radio" class={`ed-key ${look.f === f ? 'on' : ''}`} aria-checked={look.f === f} aria-label={ed.fonts[f]} title={ed.fonts[f]} onClick={() => set({ f, up: look.up })}>
                  <Sample text={ed.fonts[f]} style={{ f, k: 'plain' }} fill={0.5} />
                </button>
              ))}
              <button type="button" class={`ed-key ws-caps ${look.up ? 'on' : ''}`} aria-pressed={look.up} aria-label={ed.caps} title={ed.caps} onClick={() => set({ up: !look.up })}>
                {ed.sample.toLocaleUpperCase('uk')}
              </button>
            </div>
            <h3>{ed.tabs.look}</h3>
            <div class="ws-keys looks" role="radiogroup" aria-label={ed.tabs.look}>
              {LOOKS.map((k) => (
                <button key={k} type="button" role="radio" class={`ed-key ed-shot ${look.k === k ? 'on' : ''}`} aria-checked={look.k === k} aria-label={ed.looks[k]} title={ed.looks[k]} onClick={() => set({ k })}>
                  <Sample text={ed.sample} style={{ f: look.f, k, c: look.c }} />
                  <small>{ed.looks[k]}</small>
                </button>
              ))}
            </div>
            <h3>{ed.tabs.colour}</h3>
            <div class="ws-inks" role="radiogroup" aria-label={ed.tabs.colour}>
              {INKS.map((c, i) => (
                <button key={c} type="button" role="radio" class={`ed-ink ${look.c === c ? 'on' : ''}`} style={{ '--ink-is': c, '--tick': light(c) > 0.6 ? '#141014' : '#ffffff' }} aria-checked={look.c === c} aria-label={ed.inks[i]} title={ed.inks[i]} onClick={() => set({ c })} />
              ))}
              <label class={`ed-ink mix ${mixed ? 'on' : ''}`} style={{ '--ink-is': mixed ? look.c : 'transparent' }} title={ed.mix}>
                <input type="color" aria-label={ed.mix} value={look.c} onInput={(e) => set({ c: e.currentTarget.value.toLowerCase() })} />
              </label>
            </div>
            <div class="ws-keys aligns" role="radiogroup" aria-label={ed.tabs.place}>
              {ALIGNS.map((al) => (
                <button key={al} type="button" role="radio" class={`ed-key ${look.al === al ? 'on' : ''}`} aria-checked={look.al === al} aria-label={ed.aligns[al]} title={ed.aligns[al]} onClick={() => set({ al })}>
                  <Sign of={al} size={20} />
                </button>
              ))}
            </div>
          </>
        ) : (
          <p>{tr.none}</p>
        )}
        <p class="ws-hint">{tr.keys}</p>
        <Btn
          tone="red"
          icon="anvil"
          onClick={() => {
            settle();
            startWork(now, 'packs');
          }}
        >
          {tr.try}
        </Btn>
      </div>
    </div>
  );
};
