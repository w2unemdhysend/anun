import { calm } from '../../../../app/settings';
import type { Play } from '../../hud/play';
import { FEEL, type Feel } from '../../maps/feel';
import { HANDLING, REACHES, type Handling } from '../../player/binds';
import { hall } from '../../words/now';
import { options } from '../../words/options';
import { handling, setHandling } from './kept';
import { Keys } from './Keys';
import { Few, Flip, Group, Range } from './rows';
import { Sheet } from './Sheet';

const FEELS = Object.keys(FEEL) as (keyof Feel)[];
const whole = (v: number): string => `${Math.round(v * 100)} %`;

export const Controls = ({ g }: { g: Play }) => {
  const w = options.value.hands;
  const h = handling.value;
  const reset = (...keys: (keyof Handling)[]) => () => setHandling(Object.fromEntries(keys.map((k) => [k, HANDLING[k]])));
  /** A slider for one of the numbers. */
  const much = (k: keyof typeof REACHES, name: string, about?: string, text: (v: number) => string = whole, step = 0.05) => <Range name={name} about={about} value={h[k]} low={REACHES[k][0]} high={REACHES[k][1]} step={step} text={text(h[k])} set={(v) => setHandling({ [k]: v })} />;
  const thumbs = (g.touch.value || navigator.maxTouchPoints > 0) && (
    <Group title={w.thumb} reset={reset('thumbs', 'rests')}>
      {much('thumbs', w.thumbs)}
      {much('rests', w.rests[0], w.rests[1], whole, 0.02)}
    </Group>
  );
  return (
    <Sheet g={g} at="controls">
      {g.touch.value ? thumbs : <Keys g={g} />}
      <Group title={w.look} reset={reset('mouseX', 'mouseY', 'invert', 'soft', 'fov', 'arm', 'side')}>
        {much('mouseX', w.mouseX[0], w.mouseX[1])}
        {much('mouseY', w.mouseY)}
        <Flip name={w.invert} on={h.invert} set={(invert) => setHandling({ invert })} />
        {much('soft', w.soft[0], w.soft[1])}
        {much('fov', w.fov[0], w.fov[1], w.degrees, 1)}
        {much('arm', w.arm)}
        <Few name={w.side} list={[[-1, w.sides.left], [0, w.sides.middle], [1, w.sides.right]] as const} value={h.side} set={(side) => g.shoulder(side)} />
      </Group>
      <Group title={w.moves} reset={reset('runs', 'strikes', 'climbs', 'dodges')}>
        <Few name={w.runs[0]} about={h.runs === 'toggle' ? w.runs[1] : undefined} list={[['hold', w.ways.hold], ['toggle', w.ways.toggle]] as const} value={h.runs} set={(runs) => setHandling({ runs })} />
        <Few name={w.strikes[0]} about={h.strikes === 'toggle' ? w.strikes[1] : undefined} list={[['hold', w.ways.hold], ['toggle', w.ways.toggle]] as const} value={h.strikes} set={(strikes) => setHandling({ strikes })} />
        <Few name={w.climbs[0]} about={w.climbs[1]} list={[['jump', w.climb.jump], ['hold', w.climb.hold], ['always', w.climb.always]] as const} value={h.climbs} set={(climbs) => setHandling({ climbs })} />
        <Few name={w.dodges[0]} about={w.dodges[1]} list={[['walk', w.dodge.walk], ['aim', w.dodge.aim]] as const} value={h.dodges} set={(dodges) => setHandling({ dodges })} />
      </Group>
      <Group title={w.feel} reset={() => g.set({ feel: { ...FEEL } })}>
        {FEELS.map((id) => {
          // Eye-Comfort holds the camera still, whatever is chosen here.
          const off = id === 'bob' && calm.value && options.value.picture.needs.calm;
          const v = off ? 0 : g.bag.value.feel[id];
          return <Range key={id} name={hall.value.settings[id]} off={off} value={v} low={0} high={1} step={0.05} text={whole(v)} set={(to) => g.set({ feel: { ...g.bag.peek().feel, [id]: to } })} />;
        })}
      </Group>
      <Group title={w.gamepad} reset={reset('pad', 'padRests')}>
        {much('pad', w.pad)}
        {much('padRests', w.rests[0], w.rests[1], whole, 0.02)}
      </Group>
      {g.touch.value ? <Keys g={g} /> : thumbs}
    </Sheet>
  );
};
