import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { live } from '../../../app/live';
import { calm } from '../../../app/settings';
import { pictured } from '../../../app/state';
import type { ForgeId } from '../../../profile/design';
import { rectOf, useWindow } from '../../../ui/TableWindow';
import { sheetOf, type Meme, type OwnTemplate } from '../meme';
import { bench, layBench, settle } from '../table/ground';
import { Swept } from './show/Dealt';
import { Hero } from './show/Hero';

/** One meme on its way through the forge. Another `key` is another meme, or the same one once more. */
export interface Forged {
  key: string;
  meme: Meme;
  info: OwnTemplate;
  way: ForgeId;
}

/**
 * A window onto the player's own table with the stand of the forge on it: what is made there looks as it does in a match. The meme
 * before goes to the pile. Where another game is being played on the table, the forge has a dark room of its own.
 */
export const ForgeTable = ({ now, quiet = false, plain = false, cls = '', onClick, done, children }: { now: Forged | null; quiet?: boolean; /** The frame does not say where the picture is from: that stands elsewhere. */ plain?: boolean; cls?: string; onClick?: () => void; done?: () => void; children?: ComponentChildren }) => {
  const root = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const match = useRef(!!live.stage).current;
  const real = !!live.arena && (!match || !!bench.smithy);
  const { w, h } = now ? sheetOf(now.meme.sheet, now.info) : { w: 4, h: 3 };
  const last = useRef<Forged | null>(null);
  const seen = useRef(0);
  const [swept, sweep] = useState('');
  const old = !match && last.current && now && last.current.key !== now.key && swept !== now.key ? last.current : null;

  useLayoutEffect(() => {
    if (!real) return;
    const clear = layBench(live.arena!);
    if (!match) bench.smithy!.stack(0);
    pictured.value++;
    return () => {
      pictured.value--;
      clear();
      // The match goes on where it was.
      if (match) settle();
    };
  }, [real]);
  useWindow(root, {
    on: real,
    key: `${w / h}`,
    mesa: () => ({ board: rectOf(board.current!), desk: null, seats: 0, beside: 0.3 }),
    moved: () => {
      const at = rectOf(board.current!);
      bench.smithy?.stand(Math.min(at.w, (at.h * w) / h));
    },
  });
  useEffect(() => {
    if (now && (swept === now.key || !old)) last.current = now;
  });
  return (
    <div ref={root} class={`table-window forge-window ${real ? '' : 'dark'} ${cls}`} onClick={onClick}>
      <div class="mf-board" ref={board}>
        {old && (
          <Swept
            key={`${old.key} old`}
            meme={old.meme}
            info={old.info}
            done={() => {
              if (!calm.peek()) bench.smithy?.stack(0, ++seen.current);
              sweep(now!.key);
            }}
          />
        )}
        {now && <Hero key={now.key} meme={now.meme} info={now.info} forge={now.way} quiet={quiet} plain={plain} wait={old ? 430 : 0} done={() => done?.()} />}
      </div>
      {children}
    </div>
  );
};
