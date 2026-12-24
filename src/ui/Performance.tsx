import { useEffect, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { answerOffer, cover, offer, pace, plan, setDynamic, setKnob, setMeter, setPreset, share } from '../app/perf';
import { settings, t } from '../app/settings';
import { layout } from '../app/state';
import { AMBIENCES, MIRRORS, pixelRatio, PRESETS, RATES, SCALES, SMOOTHS, TIERS, type Preset } from '../perf/tiers';
import { Btn, Switch } from './bits';
import { Icon } from './icons';

/** Five rising blocks, as many of them lit as the preset asks of the device. Auto is a dial that finds its own place. */
const Power = ({ preset }: { preset: Exclude<Preset, 'custom'> }) => (
  <svg class="power" width="34" height="26" viewBox="0 0 34 26" aria-hidden="true">
    {preset === 'auto' ? (
      <>
        <path d="M5 23A13 13 0 1 1 29 23" fill="none" stroke="currentColor" stroke-width="5" stroke-dasharray="7.500 2.200" />
        <path d="M14.500 20L25 7.500 19.500 23z" fill="currentColor" />
      </>
    ) : (
      TIERS.map((_, i) => <path key={i} class={i <= TIERS.indexOf(preset) ? 'lit' : ''} d={`M${i * 6.7 + 1.5} ${19 - i * 4}h3l1.200-1.200V24H${i * 6.7 + 0.3}V${20.2 - i * 4}z`} />)
    )}
  </svg>
);

/** One line of the fine tuning: a name, what it does, and a row of keys. */
function Choice<T extends string | number>(p: { label: string; hint: string; options: readonly T[]; names: Record<T, string>; value: T; onPick: (v: T) => void }) {
  return (
    <div class="set-row">
      <b>
        {p.label}
        <small>{p.hint}</small>
      </b>
      <div class="pips" role="radiogroup" aria-label={p.label}>
        {p.options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={p.value === o} class={p.value === o ? 'on' : ''} onClick={() => p.value !== o && p.onPick(o)}>
            {p.names[o]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Presets, fine tuning and the FPS counter: in Settings and in the in-game menu. Every change is live. */
export const PerfControls = () => {
  const tr = t.value.perf;
  const { preset, meter, dynamic } = settings.value.perf;
  const p = plan.value;
  const [open, setOpen] = useState(preset === 'custom');
  const l = layout.value;
  const k = pixelRatio(p.scale, p.smooth, l ? l.W * l.H : 0) * share.value;
  const size = l ? `${Math.floor(l.W * k)} × ${Math.floor(l.H * k)}` : '';
  return (
    <section class="perf" aria-label={tr.title}>
      <header>
        <Icon name="gauge" size={28} />
        <b>{tr.title}</b>
        <output class={`perf-now ${preset}`}>{preset === 'auto' ? tr.autoNow(tr.presets[p.tier]) : tr.presets[preset]}</output>
      </header>
      <div class="perf-presets" role="radiogroup" aria-label={tr.title}>
        {PRESETS.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={preset === id} class={`${id} ${preset === id ? 'on' : ''}`} title={tr.hints[id]} onClick={() => setPreset(id)}>
            <Power preset={id} />
            <span>{tr.presets[id]}</span>
          </button>
        ))}
      </div>
      <p>{preset === 'custom' ? tr.customHint(tr.presets[p.tier]) : tr.hints[preset]}</p>
      <button type="button" class={`perf-more ${open ? 'on' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="sliders" size={20} />
        <span>{tr.advanced}</span>
        <Icon name="down" size={18} />
      </button>
      {open && (
        <div class="perf-tune">
          <Choice label={tr.scale} hint={tr.scaleHint(size)} options={SCALES} names={{ 0.6: tr.times(0.6), 0.75: tr.times(0.75), 1: tr.times(1), 1.25: tr.times(1.25), 1.5: tr.times(1.5), native: tr.native }} value={p.scale} onPick={(scale) => setKnob({ scale })} />
          <div class="set-row">
            <b>
              {tr.dynamic}
              <small>{tr.dynamicHint}</small>
            </b>
            <Switch on={dynamic} label={tr.dynamic} onChange={setDynamic} />
          </div>
          <Choice label={tr.fps} hint={tr.fpsHint} options={RATES} names={{ 30: '30', 60: '60', max: tr.max }} value={p.fps} onPick={(fps) => setKnob({ fps })} />
          <Choice label={tr.smooth} hint={tr.smoothHint} options={SMOOTHS} names={tr.smooths} value={p.smooth} onPick={(smooth) => setKnob({ smooth })} />
          <Choice label={tr.mirror} hint={tr.mirrorHint} options={MIRRORS} names={tr.mirrors} value={p.mirror} onPick={(mirror) => setKnob({ mirror })} />
          <Choice label={tr.ambience} hint={tr.ambienceHint} options={AMBIENCES} names={tr.ambiences} value={p.ambience} onPick={(ambience) => setKnob({ ambience })} />
          <div class="set-row">
            <b>
              {tr.glass}
              <small>{tr.glassHint}</small>
            </b>
            <Switch on={p.glass} label={tr.glass} onChange={(glass) => setKnob({ glass })} />
          </div>
          <div class="set-row">
            <b>
              {tr.meter}
              <small>{tr.meterHint}</small>
            </b>
            <Switch on={meter} label={tr.meter} onChange={setMeter} />
          </div>
        </div>
      )}
    </section>
  );
};

/** Tiny corner counter. Hidden while a screen covers the table, because then hardly anything is drawn. */
export const FpsMeter = () => {
  const now = pace.value;
  if (!settings.value.perf.meter || !now || cover.value !== 'open') return null;
  return (
    <div class={`fps ${now.fps < 24 ? 'bad' : now.fps < 45 && plan.value.fps !== 30 ? 'fair' : ''}`} aria-hidden="true">
      <b>{now.fps}</b> FPS <i>
        {t.value.perf.ms(now.ms)}
        {share.value < 0.995 && ` ${Math.round(share.value * 100)}%`}
      </i>
    </div>
  );
};

const OFFERED = 20000;

/** Shown once when Auto has nothing quiet left to give up. It never blocks the game and goes away by itself. */
export const PerfOffer = () => {
  const show = offer.value && settings.value.perf.preset === 'auto';
  useEffect(() => {
    if (!show) return;
    sfx.toggle(false);
    const id = setTimeout(() => (offer.value = false), OFFERED);
    return () => clearTimeout(id);
  }, [show]);
  if (!show) return null;
  const tr = t.value.perf;
  return (
    <div class="perf-offer" role="status">
      <Icon name="gauge" size={30} />
      <p>
        <b>{tr.offer}</b>
        <span>{tr.offerAsk(tr.presets.lite)}</span>
      </p>
      <Btn tone="green" onClick={() => answerOffer(true)}>
        {tr.offerYes}
      </Btn>
      <Btn tone="ink" cls="square" icon="close" label={tr.offerNo} onClick={() => answerOffer(false)} />
    </div>
  );
};
