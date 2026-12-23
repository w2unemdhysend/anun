import { signal } from '@preact/signals';
import { render, type ComponentChildren } from 'preact';
import { settings } from '../app/settings';
import type { Theme } from '../app/theme';
import { anun } from '../games/anun/core';
import { RuleCards } from '../games/anun/ui/RuleCards';
import { FRAMES } from '../profile/cosmetics';
import { fontsReady } from '../scene/cardInk';
import css from '../theme.css?raw';
import { Btn, KeyHints, LangSwitch, NetSign, Switch, ThemePicker, Volume } from '../ui/bits';
import { FrameDefs, Framed } from '../ui/frames';
import { Icon, P } from '../ui/icons';
import { ART, CARDS, cardSvg, SUIT_NAMES, suitSvg, WIFI } from './files';
import './kit.css';
import { SCENES, type SceneId, type Stage } from './scenes';
import { Sheet, snapshot } from './snapshot';
import { designTokens, RADII, readThemes } from './tokens';
import { WORDS } from './words';

const THEMES: readonly Theme[] = ['dark', 'light'];
const SIZES = { desktop: [1280, 800], phone: [375, 812], landscape: [844, 390] } as const;
type Size = keyof typeof SIZES;

/** `&screens=hub,game` and `&size=phone` make a smaller page for a quicker import. A phone on its side only comes when asked for. */
const search = new URLSearchParams(location.search);
const list = (name: string): string[] | null => search.get(name)?.split(',').filter(Boolean) ?? null;
const scenes = SCENES.filter((id) => list('screens')?.includes(id) ?? true);
const sizes = (Object.keys(SIZES) as Size[]).filter((id) => (list('size') ?? ['desktop', 'phone']).includes(id));
const parts = !search.has('screens');

const shots = signal<Record<string, string>>({});
const styles = signal<Record<string, string>>({});
const finished = signal(false);
const words = WORDS[settings.value.lang];
const themes = readThemes(css);
const markup = (html: string) => ({ dangerouslySetInnerHTML: { __html: html } });

/* ------------------------------------------------------------ components, live until they are taken apart */

/** One board per theme, next to each other. */
const Boards = ({ name, title, children }: { name: string; title: string; children: (theme: Theme) => ComponentChildren }) => (
  <section>
    <h2>{title}</h2>
    <div class="kit-pair">
      {THEMES.map((theme) => (
        <div key={theme} class={`kit-board ${name}`} data-theme={theme} data-part={`${name}-${theme}`}>
          {children(theme)}
        </div>
      ))}
    </div>
  </section>
);

const type = (designTokens(css).core as { type: Record<string, { $value: { fontFamily: string; fontWeight: number; fontSize: string; lineHeight: number } }> }).type;

const Parts = () => (
  <>
    <Boards name="kit-colors" title={words.colors}>
      {(theme) =>
        [...themes[theme], ...themes.core].filter(([, v]) => v.startsWith('#')).map(([name, value]) => (
          <p key={name}>
            <i style={{ background: value }} />
            <b>{name}</b>
            <span>{value}</span>
          </p>
        ))
      }
    </Boards>
    <Boards name="kit-type" title={words.type}>
      {() =>
        Object.entries(type).map(([name, { $value: v }]) => (
          <p key={name}>
            <span style={{ fontFamily: `${v.fontFamily}, "${v.fontFamily} Variable"`, fontWeight: v.fontWeight, fontSize: v.fontSize, lineHeight: v.lineHeight }}>ANUN 0123 Їжак</span>
            <small>{`${name}: ${v.fontFamily} ${v.fontWeight}, ${v.fontSize}`}</small>
          </p>
        ))
      }
    </Boards>
    <Boards name="kit-shapes" title={words.shape}>
      {() =>
        Object.entries(RADII).map(([name, r]) => (
          <p key={name}>
            <i style={{ borderRadius: `${r}px` }} />
            <small>{`${name}: ${r}px`}</small>
          </p>
        ))
      }
    </Boards>
    <Boards name="kit-icons" title={words.icons}>
      {() =>
        Object.keys(P).filter((n) => !n.startsWith('wifi')).map((name) => (
          <p key={name}>
            <Icon name={name} size={32} />
            <small>{name}</small>
          </p>
        ))
      }
    </Boards>
    <Boards name="kit-icons" title={words.signal}>
      {() =>
        (Object.keys(WIFI) as (keyof typeof WIFI)[]).map((state) => (
          <p key={state}>
            <NetSign of={state} size={48} />
            <small>{state}</small>
          </p>
        ))
      }
    </Boards>
    <Boards name="kit-controls" title={words.controls}>
      {() => (
        <>
          {(['yellow', 'red', 'blue', 'green', 'paper', 'ink'] as const).map((tone) => (
            <Btn key={tone} tone={tone} icon="play" onClick={() => {}}>
              {tone}
            </Btn>
          ))}
          <Btn tone="paper" icon="play" disabled onClick={() => {}}>
            disabled
          </Btn>
          {['sticker', 'dots', 'sound', 'gear', 'brush', 'sun', 'moon'].map((icon) => (
            <Btn key={icon} tone="ink" cls="square" icon={icon} onClick={() => {}} />
          ))}
          <Btn tone="yellow" cls="square" icon="sticker" tag="×5" onClick={() => {}} />
          <LangSwitch />
          <Switch on label="" onChange={() => {}} />
          <Switch on={false} label="" onChange={() => {}} />
          <div class="kit-wide">
            <ThemePicker />
          </div>
          <div class="kit-wide">
            <Volume of="music" />
          </div>
          <KeyHints />
        </>
      )}
    </Boards>
    <Boards name="kit-rules" title={words.rules}>
      {() => <RuleCards rules={anun.defaultRules} locked={false} set={() => {}} />}
    </Boards>
    <Boards name="kit-art" title={words.art}>
      {() => (
        <>
          {Object.entries(ART).map(([name, art]) => (
            <p key={name} class="kit-cover">
              {art}
              <small>{name}</small>
            </p>
          ))}
          {FRAMES.map((f, i) => (
            <p key={f.id} class="kit-face">
              <Framed avatar={`${i % 2 ? 'e' : 'p'}${i % 12}`} frame={f.id} still />
              <small>{f.id}</small>
            </p>
          ))}
        </>
      )}
    </Boards>
  </>
);

/** Vector cards need no theme: they look the same day and night. */
const Cards = () => (
  <section>
    <h2>{words.suits}</h2>
    <div class="kit-cards small">
      {SUIT_NAMES.flatMap((name, suit) => [false, true].map((printed) => <i key={`${name}${printed}`} data-name={name} {...markup(suitSvg(suit, printed))} />))}
    </div>
    <h2>{words.cards}</h2>
    <div class="kit-cards">
      {Object.entries(CARDS)
        .filter(([name]) => /^(prism|back)-|-(red-7|wild-draw-4)$/.test(name))
        .map(([name, art], i) => (
          <i key={name} data-name={name} {...markup(cardSvg(art, `c${i}-`))} />
        ))}
    </div>
  </section>
);

const shotId = (scene: SceneId, size: Size, theme: Theme): string => `${scene}-${size}-${theme}`;

const Page = () => {
  const all = scenes.length * sizes.length * THEMES.length;
  const done = Object.keys(shots.value).length;
  return (
    <main class={finished.value ? 'kit' : 'kit busy'}>
      <header>
        <h1>{words.title}</h1>
        <p>{words.lead}</p>
        <p class="kit-status" role="status">
          {finished.value ? words.done : words.progress(done, all)}
        </p>
        {finished.value && (
          <button type="button" class="kit-save" onClick={save}>
            {words.save}
          </button>
        )}
      </header>
      {parts && <Parts />}
      {parts && <Cards />}
      {sizes.map((size) => (
        <section key={size}>
          <h2>{`${words.screens}, ${SIZES[size].join(' × ')}`}</h2>
          <div class={`kit-screens ${size}`}>
            {scenes.map((scene) => (
              <div key={scene} class="kit-pair">
                {THEMES.map((theme) => (
                  <figure key={theme}>
                    <figcaption>{`${words.scenes[scene]}, ${words[theme].toLowerCase()}`}</figcaption>
                    <div
                      class="kit-screen"
                      id={shotId(scene, size, theme)}
                      data-screen={shotId(scene, size, theme)}
                      style={{ width: `${SIZES[size][0]}px`, height: `${SIZES[size][1]}px` }}
                      {...markup(shots.value[shotId(scene, size, theme)] ?? '')}
                    />
                  </figure>
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
      <FrameDefs />
      <style {...markup(Object.values(styles.value).join('\n'))} />
    </main>
  );
};

/* ------------------------------------------------------------ taking the game apart */

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The real game at a real window size, out of sight while it poses. */
async function shoot(size: Size): Promise<void> {
  const [w, h] = SIZES[size];
  const frame = document.createElement('iframe');
  frame.className = 'kit-frame';
  frame.width = String(w);
  frame.height = String(h);
  frame.src = `?kit-frame=${size}&net=local&lang=${settings.value.lang}`;
  document.body.append(frame);
  try {
    const inside = (): Stage | undefined => (frame.contentWindow as (Window & { kitStage?: Stage }) | null)?.kitStage;
    while (!inside()) await wait(50);
    const stage = inside()!;
    for (const scene of scenes) {
      await stage.show(scene);
      const taken: Record<string, string> = {};
      for (const theme of THEMES) taken[shotId(scene, size, theme)] = await stage.shot(theme);
      styles.value = { ...styles.value, [size]: stage.css };
      shots.value = { ...shots.value, ...taken };
    }
  } finally {
    frame.remove();
  }
}

/** Everything on the page is inside the page: the file opens anywhere, and html.to.design takes it as it is. */
function save(): void {
  const fonts = 'https://fonts.googleapis.com/css2?family=Rubik:wght@300..900&family=Unbounded:wght@200..900&display=swap';
  const rules = [...document.styleSheets].flatMap((s) => [...s.cssRules]).map((r) => r.cssText).filter((r) => /\.kit|^\.k\w*-|^:root|^html|^\*/.test(r));
  const page = document.querySelector('.kit')!.cloneNode(true) as HTMLElement;
  page.querySelectorAll('.kit-save, .kit-status, style').forEach((el) => el.remove());
  const html = `<!doctype html><html lang="${settings.value.lang}" data-kit><meta charset="utf-8"><title>${words.title}</title><link rel="stylesheet" href="${fonts}"><style>${rules.join('\n')}</style><body>${page.outerHTML}</body></html>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  a.download = 'anun-figma-kit.html';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function open(ui: HTMLElement): Promise<void> {
  document.documentElement.toggleAttribute('data-kit', true);
  for (const id of ['stage', 'fx', 'spam']) document.getElementById(id)?.remove();
  render(<Page />, ui);
  await fontsReady();
  await wait(300);
  if (parts) {
    // The components pose too, or their cut corners would be lost on the way.
    const sheet = new Sheet('kp-');
    for (const a of document.getAnimations()) a.effect?.getComputedTiming().endTime === Infinity ? a.cancel() : a.finish();
    const boards = [...document.querySelectorAll<HTMLElement>('[data-part]')];
    const plain = boards.map((board) => snapshot(board, sheet, { stage: () => '' }));
    boards.forEach((board, i) => {
      const holder = document.createElement('div');
      holder.className = 'kit-part';
      holder.id = board.dataset.part!;
      holder.dataset.screen = holder.id;
      holder.innerHTML = plain[i]!;
      board.replaceWith(holder);
    });
    styles.value = { parts: sheet.css };
  }
  await Promise.all(sizes.map(shoot));
  finished.value = true;
}
