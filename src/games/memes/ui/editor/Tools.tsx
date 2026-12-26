import type { ComponentChildren } from 'preact';
import { signal, useComputed } from '@preact/signals';
import { useState } from 'preact/hooks';
import { sfx } from '../../../../audio/sfx';
import { ALIGNS, FONTS, INKS, LOOKS, SHEETS, SIZES } from '../../meme';
import { tx } from '../../state';
import type { Bench } from './bench';
import { light, type Piece } from './pieces';
import { Sample } from './Sample';
import { Sign } from './signs';
import { STYLES } from './styles';
import { Moves } from './Timeline';

type Rack = 'style' | 'font' | 'look' | 'colour' | 'place' | 'time' | 'sheet';
const RACKS: readonly Rack[] = ['style', 'font', 'look', 'colour', 'place', 'time', 'sheet'];

/** Whether the finer choices are open on a computer. It stays so until the page is loaded again. */
const fine = signal(false);

/** A key of the panel. */
const Key = ({ on, name, cls = '', off, hit, children }: { on?: boolean; name: string; cls?: string; off?: boolean; hit: () => void; children: ComponentChildren }) => (
  <button
    type="button"
    class={`ed-key ${cls} ${on ? 'on' : ''}`}
    {...(on !== undefined && { 'aria-pressed': on })}
    aria-label={name}
    title={name}
    disabled={off}
    onClick={() => {
      sfx.click();
      hit();
    }}
  >
    {children}
  </button>
);

/** A slider that follows the piece in hand by itself, so that nothing else has to be drawn while it moves. */
const Slide = ({ bench, name, sign, min, max, step = 1, read, write, touched, reset }: { bench: Bench; name: string; sign: string; min: number; max: number; step?: number; read: (p: Piece) => number; write: (v: number) => Partial<Piece>; touched: (p: Piece) => boolean; reset: () => void }) => {
  const value = useComputed(() => (bench.piece.value ? read(bench.piece.value) : null));
  const changed = useComputed(() => !!bench.piece.value && touched(bench.piece.value));
  const v = value.value ?? min;
  return (
    <div class="ed-slide">
      <Sign name={sign} size={17} />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={v}
        disabled={value.value === null}
        style={{ '--v': (v - min) / (max - min) }}
        aria-label={name}
        title={name}
        onInput={(e) => {
          const p = bench.piece.peek();
          if (p) bench.hold({ ...p, ...write(Number(e.currentTarget.value)) });
        }}
        onChange={() => bench.drop()}
      />
      <button type="button" class={`ed-value ${changed.value ? 'changed' : ''}`} disabled={!changed.value} aria-label={tx.value.editor.reset(name)} title={tx.value.editor.reset(name)} onClick={reset}>
        <b>{value.value === null ? '' : sign === 'angle' ? `${v}°` : v}</b>
        {changed.value && <Sign name="turn" size={12} />}
      </button>
    </div>
  );
};

/** Letters are measured in the units of the picture, so the number is the same on every screen. */
const UNIT = 640;

export const Tools = ({ bench, children }: { bench: Bench; children?: ComponentChildren }) => {
  const tr = tx.value.editor;
  const [chosen, setTab] = useState<Rack>('style');
  const { boxes, sheet } = bench.work.value;
  const at = bench.picked.value;
  const p = boxes[at];
  const off = !p;
  const racks = RACKS.filter((r) => (r !== 'sheet' || !bench.locked) && (r !== 'time' || bench.moves));
  // Another picture may have come, and it stands still.
  const tab = racks.includes(chosen) ? chosen : 'style';
  const mixed = p && !INKS.some((c) => c === p.c) ? p.c : null;
  const rack = (id: Rack, inside: ComponentChildren) => (
    <section key={id} class={`ed-rack for-${id} ${tab === id ? 'open' : ''} ${off && id !== 'sheet' ? 'idle' : ''}`} role="group" aria-label={tr.tabs[id]}>
      <h3>{tr.tabs[id]}</h3>
      <div>{inside}</div>
    </section>
  );
  return (
    <>
      <nav class="ed-tabs" role="tablist">
        {racks.map((id) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} class={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            <Sign name={id === 'sheet' ? sheet : id} size={19} />
            <span>{tr.tabs[id]}</span>
          </button>
        ))}
      </nav>
      <div class={`ed-racks ${fine.value ? 'fine' : ''}`}>
        {rack(
          'style',
          STYLES.map(({ id, f, k, c, up }) => (
            <Key key={id} name={tr.styles[id]} cls="ed-shot" off={off} on={p && p.f === f && p.k === k && p.c === c && !!p.up === up} hit={() => bench.edit({ f, k, c, up })}>
              <Sample text={tr.styles[id]} style={{ f, k, c, up }} fill={0.52} />
            </Key>
          )),
        )}
        {/* One tap on a style is enough for most memes. On a computer the parts it is made of wait behind this. */}
        <button type="button" class="ed-more" aria-expanded={fine.value} onClick={() => (sfx.click(), (fine.value = !fine.value))}>
          <span>{tr.fine}</span>
          <Sign name="more" size={16} />
        </button>
        {rack(
          'font',
          <>
            {FONTS.map((f) => (
              <Key key={f} name={tr.fonts[f]} off={off} on={p?.f === f} hit={() => bench.edit({ f })}>
                <Sample text={tr.fonts[f]} style={{ f, k: 'plain' }} fill={0.5} />
              </Key>
            ))}
            <Key name={tr.caps} cls="ed-caps" off={off} on={!!p?.up} hit={() => bench.edit({ up: !p?.up })}>
              <b>{tr.sample.toLocaleUpperCase('uk')}</b>
            </Key>
          </>,
        )}
        {rack(
          'look',
          LOOKS.map((k) => (
            <Key key={k} name={tr.looks[k]} cls="ed-shot" off={off} on={p?.k === k} hit={() => bench.edit({ k })}>
              <Sample text={tr.sample} style={{ f: p?.f ?? 'classic', k, c: p?.c ?? '#ffffff' }} />
              <small>{tr.looks[k]}</small>
            </Key>
          )),
        )}
        {rack(
          'colour',
          <>
            {INKS.map((c, i) => (
              <button key={c} type="button" class={`ed-ink ${p?.c === c ? 'on' : ''}`} style={{ '--ink-is': c, '--tick': light(c) > 0.6 ? '#141014' : '#ffffff' }} aria-pressed={p?.c === c} aria-label={tr.inks[i]} title={tr.inks[i]} disabled={off} onClick={() => (sfx.click(), bench.edit({ c }))} />
            ))}
            <label class={`ed-ink mix ${mixed ? 'on' : ''}`} style={{ '--ink-is': mixed ?? 'transparent' }} title={tr.mix}>
              <input type="color" value={p?.c ?? '#ffffff'} disabled={off} aria-label={tr.mix} onInput={(e) => bench.edit({ c: e.currentTarget.value }, 'mix')} />
            </label>
          </>,
        )}
        {rack(
          'place',
          <>
            <p class="ed-keys">
              {ALIGNS.map((al) => (
                <Key key={al} name={tr.aligns[al]} off={off} on={p?.al === al} hit={() => bench.edit({ al })}>
                  <Sign name={al} />
                </Key>
              ))}
              <Key name={tr.behind} off={off} hit={() => bench.raise(-1)}>
                <Sign name="behind" />
              </Key>
              <Key name={tr.front} off={off} hit={() => bench.raise(1)}>
                <Sign name="front" />
              </Key>
              <Key name={tr.copy} off={off} hit={() => bench.copy()}>
                <Sign name="copy" />
              </Key>
              <Key name={tr.remove} cls="ed-bin" off={off} hit={bench.remove}>
                <Sign name="bin" />
              </Key>
            </p>
            <Slide
              bench={bench}
              name={tr.size}
              sign="size"
              min={Math.round(SIZES.min * UNIT)}
              max={Math.round(SIZES.max * UNIT)}
              read={(q) => Math.round(q.z * UNIT)}
              write={(v) => ({ z: v / UNIT, own: true })}
              touched={(q) => !!q.own && q.room !== undefined}
              reset={() => bench.edit({ own: undefined })}
            />
            <Slide bench={bench} name={tr.angle} sign="angle" min={-180} max={180} read={(q) => Math.round(q.a)} write={(a) => ({ a })} touched={(q) => q.a !== 0} reset={() => bench.edit({ a: 0 })} />
          </>,
        )}
        {bench.moves && rack('time', <Moves bench={bench} />)}
        {!bench.locked &&
          rack(
            'sheet',
            <>
              {SHEETS.map((id) => (
                <Key key={id} name={tr.sheetHints[id]} cls="ed-tall" on={sheet === id} hit={() => bench.setSheet(id)}>
                  <Sign name={id} />
                  <small>{tr.sheets[id]}</small>
                </Key>
              ))}
              <Key name={tr.restartHint} cls="ed-tall" hit={bench.restart}>
                <Sign name="turn" />
                <small>{tr.restart}</small>
              </Key>
            </>,
          )}
      </div>
      {children && <div class="ed-foot">{children}</div>}
    </>
  );
};
