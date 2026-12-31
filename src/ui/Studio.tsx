import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { foresee } from '../app/foresee';
import { live } from '../app/live';
import { closeStudio, openStudio } from '../app/nav';
import { buyAll, locksOf, progress, shown, wallet } from '../app/profile';
import { design, patch, setDesign, settings, t } from '../app/settings';
import { askPack, firstTab, lobby, screen, showcase, studio, styling, trial, type StudioTab } from '../app/state';
import { gameOf } from '../games';
import { gateOf, isOpen } from '../profile/cosmetics';
import { CALLS, changes, FORGES, LAYERS, missing, PACK_IDS, PACKS, packOf, SHOUTS, TUNES, VFX_STYLES, wearable, type Design, type ForgeId, type Layer, type PackId } from '../profile/design';
import { CardThumb } from './art';
import { Btn, Panel, Volume } from './bits';
import { half } from './later';
import { strikes } from './strikes';
import { Icon } from './icons';
import { CALL_ART, SHOUT_ART, TUNE_ART, VFX_ART } from './layerArt';
import { choose, DesignLink, Picker, SlotBar, Symbols, ThemeArt, Worlds } from './Look';
import { Backs } from './OwnBack';
import { Spreads } from './PilesArt';
import { Coin, Coins, LockTag } from './Profile';
import { TableWindow } from './TableWindow';

export const TABS: { id: StudioTab; icon: string }[] = [
  { id: 'packs', icon: 'pack' },
  { id: 'boards', icon: 'arena' },
  { id: 'piles', icon: 'piles' },
  { id: 'cards', icon: 'cards' },
  { id: 'vfx', icon: 'spark' },
  { id: 'music', icon: 'music' },
  { id: 'calls', icon: 'shout' },
  { id: 'forge', icon: 'anvil' },
];

/** The next section, round and round: keys Q and E. */
export function turnTab(step: 1 | -1): void {
  const at = TABS.findIndex((x) => x.id === studio.peek());
  if (at >= 0) studio.value = TABS[(at + step + TABS.length) % TABS.length]!.id;
}

const testEffect = (): void => live.demo?.testEffect();
const testCall = (): void => live.demo?.testCall();

/** What a layer's choice is called. */
const nameOf = <L extends Layer>(layer: L, id: Design[L]): string => {
  const { look, design: d } = t.value;
  const names: Record<Layer, Record<string, string>> = { theme: look.themes, world: look.worlds, piles: d.piles, skin: look.skins, back: look.backs, vfx: d.vfx, music: d.music, call: d.calls, shout: d.shouts, forge: d.forges };
  return names[layer][id]!;
};

/* ------------------------------------------------------------ packs */

const PackTile = ({ id }: { id: PackId }) => {
  const tr = t.value.design;
  const pack = PACKS[id];
  const locked = missing(pack, wallet.value).length > 0;
  const on = packOf(design.value) === id && !locked;
  return (
    <button
      type="button"
      class={`packtile ${on ? 'on' : ''}`}
      aria-pressed={on}
      {...foresee(pack)}
      onClick={() => {
        // The table wears it behind the question.
        trial.value = pack;
        askPack.value = id;
      }}
    >
      <span class="packtile-art">
        <ThemeArt id={pack.theme} card={false} />
        <span>
          <CardThumb width={40} back={pack.back} />
          <CardThumb width={46} face={7} skin={pack.skin} />
          <CardThumb width={40} face={51} skin={pack.skin} />
        </span>
      </span>
      <b>{tr.packs[id].name}</b>
      <small>{tr.packs[id].text}</small>
      {(on || locked) && (
        <em>
          <Icon name={on ? 'check' : 'lock'} size={14} />
          {on ? tr.worn : t.value.profile.lock.level(Math.max(...missing(pack, wallet.value).map((g) => g.level)))}
        </em>
      )}
    </button>
  );
};

/** What a pack changes, layer by layer, before anything is put on. */
const PackPanel = ({ id }: { id: PackId }) => {
  const tr = t.value.design;
  const pack = PACKS[id];
  /** What it speaks of: the world around the table stays as it is. */
  const layers = LAYERS.filter((l): l is keyof typeof pack => l in pack);
  const now = design.value;
  const fresh = changes(now, pack);
  const locks = locksOf(pack);
  const price = locks.reduce((sum, g) => sum + g.price, 0);
  const poor = progress.value.coins < price;
  const wear = (d: Partial<Design>): void => {
    setDesign(d);
    trial.value = askPack.value = null;
    sfx.swap();
  };
  const cancel = (): void => void (trial.value = askPack.value = null);
  return (
    <Panel title={tr.packs[id].name} cls="slim ask-pack" onClose={cancel}>
      <p>{fresh.length ? tr.pack.changes : tr.pack.worn}</p>
      <dl class="diff">
        {layers.map((l) => {
          const open = isOpen(gateOf(l, pack[l]), wallet.value);
          return (
            <div key={l} class={fresh.includes(l) ? '' : 'same'}>
              <dt>{tr.layers[l]}</dt>
              <dd>
                {fresh.includes(l) ? (
                  <>
                    <s>{nameOf(l, now[l])}</s>
                    <b>
                      {!open && <Icon name="lock" size={14} />}
                      {nameOf(l, pack[l])}
                    </b>
                  </>
                ) : (
                  <span>{tr.pack.same}</span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <div class="stack">
        {fresh.length === 0 ? (
          <Btn tone="red" onClick={cancel}>
            {t.value.common.close}
          </Btn>
        ) : locks.length === 0 ? (
          <Btn tone="red" icon="check" onClick={() => wear(pack)}>
            {tr.pack.wear}
          </Btn>
        ) : (
          <>
            <button type="button" class="btn yellow" disabled={poor} onClick={() => buyAll(locks) && wear(pack)}>
              <Coin />
              <span>{poor ? tr.poor(price) : tr.getAll(price)}</span>
            </button>
            <Btn tone="paper" icon="eye" onClick={() => (askPack.value = null)}>
              {tr.pack.tryOn}
            </Btn>
            {locks.length < layers.length && (
              <Btn tone="paper" onClick={() => wear(Object.fromEntries(Object.entries(wearable({ ...now, ...pack }, wallet.value)).filter(([l, v]) => l in pack && v === pack[l as keyof typeof pack])))}>
                {tr.pack.wearOpen}
              </Btn>
            )}
          </>
        )}
      </div>
    </Panel>
  );
};

/* ------------------------------------------------------------ effects, music and calls */

/** The forge is large, and only this tab shows it: it is not asked for before somebody opens the tab. */
const forge = half(() => import('./ForgeWindow'), { quiet: false });
const ForgeWindow = forge.part((f) => f.ForgeWindow, TableWindow);
const ForgeThumb = forge.part<{ id: ForgeId }>((f) => f.ForgeThumb, () => <canvas class="tile-art forge-thumb" aria-hidden="true" />);
const FORGE_ART = Object.fromEntries(FORGES.map((id) => [id, () => <ForgeThumb id={id} />])) as unknown as Record<Design['forge'], () => preact.JSX.Element>;
const ART = { vfx: VFX_ART, music: TUNE_ART, call: CALL_ART, shout: SHOUT_ART, forge: FORGE_ART } as const;

/** One row per choice. Picking one also shows it, or lets it be heard. */
const Rows = <L extends keyof typeof ART>({ layer, ids, text, after }: { layer: L; ids: readonly Design[L][]; text: Record<Design[L], string>; after?: () => void }) => (
  <div class="rows" role="radiogroup" aria-label={t.value.design.layers[layer]}>
    {ids.map((id) => {
      const gate = gateOf(layer, id);
      const open = isOpen(gate, wallet.value);
      const on = shown.value[layer] === id;
      const take = (): void => {
        choose(layer, id);
        after?.();
      };
      return (
        <div key={id} class={`row ${on ? 'on' : ''} ${open ? '' : 'shut'}`}>
          <button type="button" role="radio" class="quiet" aria-checked={on} onClick={take}>
            {(ART[layer] as Record<Design[L], () => preact.JSX.Element>)[id]()}
            <span>
              <b>{nameOf(layer, id)}</b>
              <small>{text[id]}</small>
            </span>
            {on && <Icon name={layer === 'music' && !settings.value.musicOff ? 'music' : 'check'} size={20} />}
          </button>
          {!open && gate && <LockTag gate={gate} onOpen={take} />}
        </div>
      );
    })}
  </div>
);

const Section = ({ tab }: { tab: StudioTab }) => {
  const tr = t.value;
  const d = tr.design;
  switch (tab) {
    case 'packs':
      return (
        <div class="packs">
          {PACK_IDS.map((id) => (
            <PackTile key={id} id={id} />
          ))}
        </div>
      );
    case 'boards':
      return (
        <>
          <Worlds />
          <h3>{d.layers.theme}</h3>
          <Picker layer="theme" tryOn />
        </>
      );
    case 'piles':
      return <Spreads />;
    case 'cards':
      return (
        <>
          <h3>{d.layers.skin}</h3>
          <Picker layer="skin" tryOn />
          <Symbols />
          <h3>{d.layers.back}</h3>
          <Backs />
          <p>{tr.look.own}</p>
        </>
      );
    case 'vfx':
      return (
        <>
          <p>{d.vfxHint}</p>
          <Rows layer="vfx" ids={VFX_STYLES} text={d.vfxText} after={testEffect} />
        </>
      );
    case 'music':
      return (
        <>
          <Volume of="music" />
          {settings.value.musicOff && (
            <p class="note">
              {d.musicOff}
              <Btn tone="yellow" icon="music" onClick={() => patch({ musicOff: false })}>
                {d.musicOn}
              </Btn>
            </p>
          )}
          <Rows layer="music" ids={TUNES} text={d.musicText} />
        </>
      );
    case 'calls':
      return (
        <>
          <p>{d.callsHint}</p>
          <h3>{d.layers.shout}</h3>
          <Rows layer="shout" ids={SHOUTS} text={d.shoutsText} after={testCall} />
          <h3>{d.layers.call}</h3>
          <Volume of="voice" />
          <Rows layer="call" ids={CALLS} text={d.callsText} after={testCall} />
        </>
      );
    case 'forge':
      return (
        <>
          <p>{d.forgeHint}</p>
          <Rows layer="forge" ids={FORGES} text={d.forgesText} after={() => strikes.value++} />
        </>
      );
  }
};

/* ------------------------------------------------------------ around the table */

/** Shown while something locked is on the table: what it costs to keep, and the way back. */
const Trying = () => {
  const tr = t.value.design;
  const mix = { ...design.value, ...trial.value };
  const locks = locksOf(mix);
  if (!trial.value || askPack.value || !locks.length) return null;
  const price = locks.reduce((sum, g) => sum + g.price, 0);
  const poor = progress.value.coins < price;
  return (
    <div class="trying" role="status">
      <span>{tr.trying}</span>
      <button
        type="button"
        class="btn yellow"
        disabled={poor}
        onClick={() => {
          if (!buyAll(locks)) return;
          setDesign(trial.value!);
          trial.value = null;
          sfx.swap();
        }}
      >
        <Coin size={17} />
        <span>{poor ? tr.poor(price) : tr.getAll(price)}</span>
      </button>
      <Btn tone="ink" onClick={() => (trial.value = null)}>
        {tr.takeOff}
      </Btn>
    </div>
  );
};

const Sections = ({ on, pick }: { on: StudioTab; pick: (id: StudioTab) => void }) => (
  <nav class="tabs" role="tablist">
    {TABS.map(({ id, icon }) => (
      <button key={id} type="button" role="tab" aria-selected={on === id} class={on === id ? 'on' : ''} onClick={() => pick(id)}>
        <Icon name={icon} size={20} />
        <span>{t.value.design.tabs[id]}</span>
      </button>
    ))}
  </nav>
);

const Tests = ({ tab }: { tab: StudioTab }) => {
  const tr = t.value.design;
  if (tab === 'forge')
    return (
      <Btn tone="red" icon="anvil" onClick={() => strikes.value++}>
        {tr.testForge}
      </Btn>
    );
  return (
    <>
      <Btn tone="blue" icon="spark" onClick={testEffect}>
        {tr.testVfx}
      </Btn>
      <Btn tone="red" icon="shout" onClick={testCall}>
        {tr.testCall}
      </Btn>
    </>
  );
};

/** MyDesign as a tab of the lobby. Where the lobby is too small for a table next to it, there is only the way to the studio. */
export const DesignBoard = () => {
  const [tab, setTab] = useState<StudioTab>(firstTab.peek());
  const [roomy, setRoomy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const tr = t.value.design;
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setRoomy(e!.contentRect.width >= 720 && e!.contentRect.height >= 380));
    watch.observe(root.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    styling.value = roomy;
    return () => {
      styling.value = false;
      // The studio keeps what is being tried on.
      if (!studio.peek()) trial.value = askPack.value = null;
    };
  }, [roomy]);
  useEffect(() => body.current?.scrollTo(0, 0), [tab]);
  return (
    <div class={`mydesign ${roomy ? 'roomy' : ''}`} ref={root}>
      {roomy ? (
        <>
          <section class="sheet">
            <SlotBar names />
            <Sections on={tab} pick={setTab} />
            <div class="sheet-body" ref={body} role="tabpanel">
              <Section tab={tab} />
            </div>
          </section>
          {tab === 'forge' ? <ForgeWindow /> : <TableWindow />}
          <div class="studio-acts">
            <Trying />
            <div>
              <Tests tab={tab} />
              <Btn tone="ink" icon="expand" cls="full-btn" onClick={openStudio}>
                {tr.open}
              </Btn>
            </div>
          </div>
          {askPack.value && !studio.value && <PackPanel id={askPack.value} />}
        </>
      ) : (
        <div class="design-short">
          <DesignLink />
          <h3>{tr.slots}</h3>
          <SlotBar names />
          <Symbols />
        </div>
      )}
    </div>
  );
};

/** MyDesign: the choices on a sheet, the table they change next to it. Full screen leaves only the table. */
export const Studio = () => {
  const tab = studio.value!;
  const full = showcase.value;
  const match = screen.value === 'game';
  const tr = t.value.design;
  const body = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => body.current?.scrollTo(0, 0), [tab]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    root.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  return (
    <div class={`studio ${full ? 'full' : ''}`} role="dialog" aria-modal="true" aria-label={tr.title} tabIndex={-1} ref={root}>
      <section class="sheet">
        <header>
          <Btn tone="ink" cls="square" icon="back" label={full ? tr.exitFull : t.value.common.back} onClick={() => (full ? (showcase.value = false) : closeStudio())} />
          <h2>{tr.title}</h2>
          {full ? <SlotBar /> : <Coins n={progress.value.coins} />}
        </header>
        {!full && (
          <>
            <SlotBar names />
            <Sections on={tab} pick={(id) => (studio.value = id)} />
            <div class="sheet-body" ref={body} role="tabpanel">
              <Section tab={tab} />
            </div>
          </>
        )}
      </section>
      {tab === 'forge' ? <ForgeWindow /> : <TableWindow />}
      <div class="studio-acts">
        <Trying />
        <div>
          {/* A match has its own effects on the table. Whoever is waited for finds the way back to it. */}
          {match ? (
            <Btn tone="red" icon="cards" cls={gameOf(lobby.value?.game ?? '').waiting?.() ? 'called' : ''} onClick={closeStudio}>
              {gameOf(lobby.value?.game ?? '').waiting?.() ? t.value.hud.yourTurn : tr.back}
            </Btn>
          ) : (
            <Tests tab={tab} />
          )}
          <Btn tone="ink" icon={full ? 'back' : 'expand'} cls="full-btn" onClick={() => (showcase.value = !full)}>
            {full ? tr.exitFull : tr.full}
          </Btn>
        </div>
        {full && !match && <p>{tr.tapHint}</p>}
      </div>
      {askPack.value && <PackPanel id={askPack.value} />}
    </div>
  );
};
