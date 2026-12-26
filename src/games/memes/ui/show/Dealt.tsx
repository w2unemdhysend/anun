import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { calm } from '../../../../app/settings';
import { sfx } from '../../../../audio/sfx';
import { Icon } from '../../../../ui/icons';
import type { Meme, OwnTemplate } from '../../meme';
import { bench } from '../../table/ground';
import { useDrawing } from '../MemeCanvas';
import { Pic } from './bits';

/** How long a meme takes from the stand to the pile of those that have been seen. */
export const SWEEP = 380;

/** The meme before this one, on its way to the pile on the right. */
export const Swept = ({ meme, info, done }: { meme: Meme; info: OwnTemplate; done: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pic = ref.current!.querySelector('.mf-pic')!.getBoundingClientRect();
    const to = bench.smithy?.pile('seen');
    if (calm.peek() || !to || !pic.width) return done();
    const [dx, dy] = [to.x - pic.x - pic.width / 2, to.y - pic.y - pic.height / 2];
    const go = ref.current!.animate(
      [
        { transform: 'none', easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)' },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 40}px) scale(0.62) rotateX(26deg) rotateZ(7deg)`, offset: 0.5, opacity: 1, easing: 'cubic-bezier(0.2, 0.5, 0.5, 1)' },
        { transform: `translate(${dx}px, ${dy}px) scale(${to.w / pic.width}) rotateX(52deg) rotateZ(4deg)`, opacity: 0.6 },
      ],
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
    const [dx, dy] = [from.x - pic.x - pic.width / 2, from.y - pic.y - pic.height / 2];
    const k = from.w / pic.width;
    // It lies flat on the table, comes up in an arc, and is set down on its lower edge.
    const fly = el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${k}) rotateX(52deg) rotateZ(-6deg)`, easing: 'cubic-bezier(0.3, 0, 0.5, 1)' },
        { transform: `translate(${dx * 0.42}px, ${dy * 0.5 - 60}px) scale(${k + (1 - k) * 0.66}) rotateX(24deg) rotateZ(-9deg)`, offset: 0.5, easing: 'cubic-bezier(0.4, 0, 0.7, 1)' },
        { transform: 'translate(0, -16px) scale(1.02) rotateX(-7deg) rotateZ(1deg)', offset: 0.82, easing: 'ease-in' },
        { transform: 'none' },
      ],
      { duration: 640, delay: 90, fill: 'backwards' },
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
