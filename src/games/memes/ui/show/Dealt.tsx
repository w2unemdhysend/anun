import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { calm } from '../../../../app/settings';
import { sfx } from '../../../../audio/sfx';
import { Icon } from '../../../../ui/icons';
import type { Meme, OwnTemplate } from '../../meme';
import { bench } from '../../table/ground';
import { useDrawing } from '../MemeCanvas';
import { Pic } from './bits';

/** How long a meme takes from the stand to the pile of those that have been seen. */
export const SWEEP = 860;
/** And from the other pile to the stand. */
const DEAL = 920;

const soft = (k: number): number => k * k * k * (k * (k * 6 - 15) + 10);
const part = (t: number, from: number, to: number): number => Math.max(0, Math.min(1, (t - from) / (to - from)));
/** A way that is no polygon: so many short steps that nobody sees them, and the browser needs no script to go along it. */
const way = (at: (t: number) => Keyframe): Keyframe[] => Array.from({ length: 33 }, (_, i) => at(i / 32));

/** How far a sheet leans back when it lies on the table, in degrees. */
const FLAT = 52;
/**
 * From where a picture stands to where a sheet lies. Everything here turns and shrinks around the middle of its lower edge, so it is
 * the lower edge that has to get there.
 */
const pathTo = (pic: DOMRect, lies: { x: number; y: number; w: number }): { dx: number; dy: number; k: number } => {
  const k = lies.w / pic.width;
  return { dx: lies.x - pic.x - pic.width / 2, dy: lies.y - pic.bottom + (pic.height * k * Math.cos((FLAT * Math.PI) / 180)) / 2, k };
};

/** The meme before this one, on its way to the pile on the right. */
export const Swept = ({ meme, info, done }: { meme: Meme; info: OwnTemplate; done: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pic = ref.current!.querySelector('.mf-pic')!.getBoundingClientRect();
    const to = bench.smithy?.pile('seen');
    if (calm.peek() || !to || !pic.width) return done();
    const { dx, dy, k: small } = pathTo(pic, to);
    const lift = 34 + Math.abs(dx) * 0.16;
    // It is lifted out of the stand, sails over and lies down flat like a sheet of tin that rides on the air for a moment.
    const go = ref.current!.animate(
      way((t) => {
        const k = soft(part(t, 0.06, 1));
        const high = Math.sin(Math.PI * Math.min(1, t * 1.06) ** 0.85) * lift;
        return {
          transform: `translate(${dx * k}px, ${dy * k - high}px) scale(${1 + (small - 1) * k}) rotateX(${FLAT * soft(part(t, 0.12, 0.94))}deg) rotateZ(${4 * k + 7 * Math.sin(Math.PI * k)}deg)`,
          opacity: 1 - part(t, 0.93, 1) * 0.5,
        };
      }),
      { duration: SWEEP, fill: 'forwards' },
    );
    go.onfinish = done;
    return () => go.cancel();
  }, []);
  return (
    <div class="mf-dealt plain mf-swept" ref={ref} aria-hidden="true">
      <Pic meme={meme} info={info} still bare />
    </div>
  );
};

/**
 * A meme that comes from the pile on the table: it flies to the stand face down, and turns over as soon as its picture is there.
 * `hidden` is false where it has been seen before.
 */
export const Dealt = ({ meme, info, hidden }: { meme: Meme; info: OwnTemplate; hidden: boolean }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [plain] = useState(() => calm.peek() || !hidden);
  const [landed, land] = useState(plain);
  const there = useDrawing(info) !== null;
  useLayoutEffect(() => {
    const el = ref.current!;
    if (plain) return void (calm.peek() && el.animate([{ opacity: 0 }, { opacity: 1 }], 260));
    const pic = el.querySelector('.mf-pic')!.getBoundingClientRect();
    const from = bench.smithy?.pile() ?? { x: innerWidth / 2, y: innerHeight + 80, w: 120 };
    const { dx, dy, k } = pathTo(pic, from);
    // It lies flat on the table, comes up in an arc, waits above the stand for a moment, and is set down on its lower edge.
    const fly = el.animate(
      way((t) => {
        const up = soft(part(t, 0, 0.8));
        const down = part(t, 0.84, 1) ** 2;
        const over = Math.sin(Math.PI * part(t, 0, 0.84)) * (40 + Math.abs(dx) * 0.12);
        return {
          transform: `translate(${dx * (1 - up)}px, ${dy * (1 - up) - over - 15 * up * (1 - down)}px) scale(${k + (1 - k) * up + 0.02 * up * (1 - down)}) rotateX(${FLAT * (1 - up) - 6 * Math.sin(Math.PI * part(t, 0.55, 1))}deg) rotateZ(${-6 * (1 - up) - 5 * Math.sin(Math.PI * up)}deg)`,
        };
      }),
      { duration: DEAL, delay: 90, fill: 'backwards' },
    );
    fly.onfinish = () => {
      land(true);
      bench.strike(0.16);
      sfx.pop(2);
    };
    return () => fly.cancel();
  }, []);
  return (
    <div class={`mf-dealt ${landed && (there || plain) ? 'open' : ''} ${plain ? 'plain' : ''}`} ref={ref}>
      <Pic meme={meme} info={info}>
        {!plain && (
          <i class="mf-back" aria-hidden="true">
            <Icon name="anvil" size={64} />
          </i>
        )}
      </Pic>
    </div>
  );
};
