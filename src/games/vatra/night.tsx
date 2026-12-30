import { useEffect, useMemo, useRef } from 'preact/hooks';
import { Button, Word } from './ui/bits';
import { Cards, End, Hud, Pause } from './ui/Fight';
import { Game, words } from './ui/game';
import { Friends, Heroes, How, Menu, Room, SettingsPage } from './ui/Screens';

const PAGES = { menu: Menu, heroes: Heroes, how: How, settings: SettingsPage, friends: Friends, room: Room };

/** The long night: a game of its own behind the altar. One canvas lies under one page at a time. */
export const Night = ({ code, onLeave }: { code: string; onLeave(): void }) => {
  const g = useMemo(() => new Game({ code, leave: onLeave }), []);
  const box = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ground = useRef<HTMLDivElement>(null);
  useEffect(() => g.attend(box.current!, canvas.current!, ground.current!), [g]);

  const page = g.page.value;
  const w = words.value;
  const waiting = g.progress.value;
  const { paused, host, away } = g.status.value;
  const Page = page === 'fight' ? null : PAGES[page];
  return (
    <main ref={box} class="va" data-at={page}>
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={ground} class="va-ground" />
      {g.broken.value ? (
        <section class="va-page va-load" data-page>
          <p role="alert">{w.broken}</p>
          <Button first onClick={() => g.eject()}>
            {w.menu.eject}
          </Button>
        </section>
      ) : waiting !== null ? (
        <section class="va-page va-load">
          <Word />
          <progress max="1" value={waiting} aria-label={w.loading} style={{ '--v': waiting }} />
        </section>
      ) : (
        <>
          {Page && <Page g={g} />}
          {page === 'fight' && (
            <>
              <Hud g={g} />
              {g.choice.value && !g.end.value && <Cards g={g} />}
              {g.menu.value && <Pause g={g} />}
              {g.end.value && <End g={g} />}
              {(away || (paused && !host && !g.menu.value)) && (
                <p class="va-plate va-note" role="status">
                  {away ? w.notes.away : w.pause.title}
                </p>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
};
