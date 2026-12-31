import * as perf from '../../../../app/perf';
import { calm, patch, settings, t } from '../../../../app/settings';
import type { Preset } from '../../../../perf/tiers';
import { AOS, BOUNCES, EDGES, FARS, FPS, graded, isOwn, plainly, RAYS, SHADOWS, SHARPS, SPANS, STONES, type Graphics as Wishes } from '../../config/graphics';
import type { Play } from '../../hud/play';
import { options } from '../../words/options';
import { choosePreset, graphics, setGraphics } from './kept';
import { Few, Flip, Group, Range } from './rows';
import { Sheet } from './Sheet';

const PRESETS = ['auto', 'lite', 'low', 'balanced', 'high', 'ultra'] as const satisfies readonly Exclude<Preset, 'custom'>[];
const whole = (v: number): string => `${Math.round(v * 100)} %`;

export const Graphics = ({ g }: { g: Play }) => {
  const w = options.value.picture;
  const p = t.value.perf;
  const { preset, dynamic } = settings.value.perf;
  const tier = perf.tier.value;
  const wish = graphics.value;
  // What a row shows as long as nobody has chosen: that which the preset gives.
  const now = graded(tier, wish);
  const own = isOwn(wish);
  const set = (more: Partial<Wishes>): void => setGraphics(more);
  const { w: wide, h: high, share } = g.look.size.value;
  const name = preset === 'auto' ? p.autoNow(p.presets[tier]) : p.presets[preset];
  const stone = now.detail < 2 ? 'flat' : now.deep ? 'deep' : 'slopes';
  const far = FARS.find((f) => graded(tier, { ...wish, far: f }).far === now.far) ?? 'far';
  const ao = now.ao > 1 ? 'full' : now.ao ? 'light' : 'off';
  const { fps } = perf.plan.value;
  const still = calm.value && w.needs.calm;
  return (
    <Sheet g={g} at="graphics">
      <section class="vo-group">
        <Few wide name={w.preset} about={own || preset === 'custom' ? w.own(name) : w.presetHint} list={PRESETS.map((id) => [id, p.presets[id]] as const)} value={own ? '' : preset} set={(id) => id && choosePreset(id as Exclude<Preset, 'custom'>)} />
        {own && (
          <button type="button" class="ir-btn quiet vo-clear" onClick={() => set(plainly(wish))}>
            {w.clear}
          </button>
        )}
      </section>
      <Group title={w.groups.size}>
        <Range name={w.scale[0]} about={w.scale[1]} own={wish.scale !== null} value={wish.scale ?? share} low={SPANS.scale[0]} high={SPANS.scale[1]} step={0.05} text={`${whole(wish.scale ?? share)} · ${w.size(wide, high)}`} set={(scale) => set({ scale })} />
        <Flip name={w.dynamic[0]} about={w.dynamic[1]} on={dynamic} set={perf.setDynamic} />
        <Few name={w.fps[0]} about={w.fps[1]} own={wish.fps !== null} list={FPS.map((n) => [n, n ? String(n) : w.max] as const)} value={wish.fps ?? (fps === 'max' ? 0 : fps)} set={(v) => set({ fps: v as Wishes['fps'] })} />
        <Few name={w.edges[0]} about={w.edges[1]} own={wish.edges !== null} list={EDGES.map((id) => [id, w.edge[id]] as const)} value={now.edges} set={(edges) => set({ edges })} />
      </Group>
      <Group title={w.groups.light}>
        <Few name={w.shadows[0]} about={w.shadows[1]} own={wish.shadows !== null} list={SHADOWS.map((n) => [n, n ? String(n) : w.off] as const)} value={now.shadow} set={(v) => set({ shadows: v as Wishes['shadows'] })} />
        <Range name={w.shadowFar[0]} about={w.shadowFar[1]} own={wish.shadowFar !== null} off={!now.shadow && w.needs.shadows} value={now.reach} low={SPANS.shadowFar[0]} high={SPANS.shadowFar[1]} step={2} text={w.metres(now.reach)} set={(shadowFar) => set({ shadowFar })} />
        <Few name={w.bounce[0]} about={wish.stone === 'flat' && wish.bounce === 'full' ? w.needs.slopes : w.bounce[1]} own={wish.bounce !== null} list={BOUNCES.map((id) => [id, w.bounces[id]] as const)} value={now.bounce} set={(bounce) => set({ bounce })} />
        <Few name={w.ao[0]} about={w.ao[1]} own={wish.ao !== null} list={AOS.map((id) => [id, w.aos[id]] as const)} value={ao} set={(v) => set({ ao: v })} />
        <Few name={w.rays[0]} about={now.rays === 3 && !now.shadow ? w.needs.beams : w.rays[1]} own={wish.rays !== null} list={RAYS.map((n) => [n, w.ray[n]] as const)} value={now.rays} set={(v) => set({ rays: v as Wishes['rays'] })} />
        <Range name={w.glow[0]} about={w.glow[1]} value={settings.value.glow} low={0} high={2} step={0.05} text={whole(settings.value.glow)} set={(glow) => patch({ glow })} />
      </Group>
      <Group title={w.groups.land}>
        <Few name={w.stone[0]} about={w.stone[1]} own={wish.stone !== null} list={STONES.map((id) => [id, w.stones[id]] as const)} value={stone} set={(v) => set({ stone: v })} />
        <Few name={w.sharp[0]} about={w.sharp[1]} own={wish.sharp !== null} list={SHARPS.map((n) => [n, w.times(n)] as const)} value={now.sharp} set={(v) => set({ sharp: v as Wishes['sharp'] })} />
        <Range name={w.plants[0]} about={w.plants[1]} own={wish.plants !== null} value={now.much} low={SPANS.plants[0]} high={SPANS.plants[1]} step={0.05} text={whole(now.much)} set={(plants) => set({ plants })} />
        <Few name={w.far[0]} about={w.far[1]} own={wish.far !== null} list={FARS.map((id) => [id, w.fars[id]] as const)} value={far} set={(v) => set({ far: v })} />
      </Group>
      <Group title={w.groups.film}>
        <Range name={w.grain[0]} about={w.grain[1]} off={!now.post && w.needs.last} value={wish.grain} low={0} high={1} step={0.05} text={whole(wish.grain)} set={(grain) => set({ grain })} />
        <Range name={w.vignette[0]} about={w.vignette[1]} off={!now.post && w.needs.last} value={wish.vignette} low={0} high={1} step={0.05} text={whole(wish.vignette)} set={(vignette) => set({ vignette })} />
        <Flip name={w.shake} off={still} on={g.bag.value.shake && !still} set={(shake) => g.set({ shake })} />
        <Flip name={w.hitstop[0]} about={w.hitstop[1]} off={still} on={wish.hitstop && !still} set={(hitstop) => set({ hitstop })} />
      </Group>
      <Group title={w.groups.meter}>
        <Flip name={w.meter[0]} about={w.meter[1]} on={wish.meter} set={(meter) => set({ meter })} />
      </Group>
    </Sheet>
  );
};
