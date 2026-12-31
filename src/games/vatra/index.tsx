import { signal } from '@preact/signals';
import type { FunctionComponent } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { Altar } from './hud/Altar';
import { Book } from './hud/Book';
import { Choose, Ways } from './hud/Cards';
import { Metals } from './hud/emblems/Emblem';
import { Hud } from './hud/Hud';
import { landPicture } from './hud/lands';
import { Join, Menu } from './hud/Menu';
import { biomeName } from './hud/names';
import { End, Friends, Pause } from './hud/Pages';
import { Play } from './hud/play';
import { Button, Word } from './ui/bits';
import { pageOf } from './ui/inventory/desk';
import { Inventory } from './ui/inventory/Inventory';
import { Nav } from './ui/inventory/Nav';
import { Ascendancy, Home, Skills, Stones } from './ui/inventory/Pages';
import { Controls } from './ui/settings/Controls';
import { Graphics } from './ui/settings/Graphics';
import { MeterPlate } from './ui/settings/meter';
import './ui/vatra.css';
import './hud/iron.css';
import './hud/hall.css';
import './hud/run.css';
import './hud/fight.css';
import './hud/cards.css';
import './hud/altar.css';
import './hud/pages.css';
import './ui/inventory/inventory.css';
import { forgeWords } from './words/forge';
import { hall } from './words/now';

/** Which of the two games is on: null is the sanctuary, a text the long night with the code of its room. */
const night = signal<string | null>(null);
const part = signal<FunctionComponent<{ code: string; onLeave(): void }> | null>(null);
const been = signal(false);

function dusk(code: string): void {
  been.value = true;
  void import('./night').then(
    ({ Night }) => {
      part.value = Night;
      night.value = code;
    },
    () => {},
  );
}

export const Vatra = () => {
  const code = night.value;
  const Night = part.value;
  // Whoever takes the cartridge out begins at the menu next time.
  useEffect(() => () => void ((night.value = null), (been.value = false)), []);
  return code !== null && Night ? <Night code={code} onLeave={() => (night.value = null)} /> : <Hall />;
};

const Choice = ({ g }: { g: Play }) => <Choose g={g} over />;
const OVER = { altar: Altar, pause: Pause, friends: Friends, end: End, path: Ways, choice: Choice, bag: Inventory, skills: Skills, ways: Ascendancy, stones: Stones, home: Home, book: Book, graphics: Graphics, controls: Controls };

const Hall = () => {
  const g = useMemo(() => new Play({ night: dusk, home: been.peek() }), []);
  const box = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ground = useRef<HTMLDivElement>(null);
  useEffect(() => g.attend(box.current!, canvas.current!, ground.current!), [g]);

  const w = hall.value;
  const page = g.page.value;
  const waiting = g.progress.value;
  const { stone } = g.place.value;
  const Over = g.over.value && OVER[g.over.value];
  return (
    <main ref={box} class="va" data-at={page}>
      <Metals />
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={ground} class="va-ground" />
      {g.broken.value ? (
        <section class="va-page va-load" data-page>
          <p role="alert">{w.broken}</p>
          <Button first onClick={() => g.eject()}>
            {w.menu.eject}
          </Button>
        </section>
      ) : waiting !== null && !(page === 'join') ? (
        <section class="va-page va-load">
          {stone && <img class="va-far" src={landPicture(stone.biome)} alt="" onError={(e) => (e.currentTarget.hidden = true)} />}
          <Word />
          <progress max="1" value={waiting} aria-label={w.loading} style={{ '--v': waiting }} />
          {stone && (
            <p>
              <b>
                {biomeName(stone.biome)}. {w.altar.tier(stone.tier)}
              </b>
              {forgeWords.value.lands[stone.biome]}
            </p>
          )}
        </section>
      ) : page === 'menu' ? (
        <Menu g={g} />
      ) : page === 'join' ? (
        <Join g={g} />
      ) : (
        <>
          <Hud g={g} />
          {pageOf(g.over.value) && <Nav g={g} />}
          {Over && <Over g={g} />}
        </>
      )}
      <MeterPlate meter={g.gauge} />
    </main>
  );
};
