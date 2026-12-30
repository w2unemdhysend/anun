import type { Sign } from '../modes/course';
import type { ClassId } from '../player/classes';
import { isBoss } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import type { Glow, Look, News, Reaction } from '../realm/types';
import type { UrnLook } from '../world/plan';
import { nearest } from './crowd';
import { BURSTS, FALL, FLIGHT, GEAR, MADE, real, SWISH, type Real } from './real';
import type { EffectId } from './recipes';
import { surfaceAt, type Surface } from './surface';

/** One sound that the news of the realm ask for. Without a place it is heard in the middle. */
export interface Cue {
  id: EffectId;
  x?: number;
  z?: number;
  gain: number;
  /** Never softer than this, however far away. */
  floor: number;
  rate: number;
  must: boolean;
  /** Sounds of one kind hold each other back. */
  kind: 'hit' | 'crit' | 'kill' | 'burst' | 'swing' | 'step' | 'wound' | null;
  /** What is heard of it once the recordings are there. Without this the table in real.ts is asked. */
  real?: Real;
}

type Voice = readonly [id: EffectId, rate: number];
/** What a blow sounds like in whose hands. */
const SWING: Record<ClassId, Voice> = { warrior: ['maul', 1], warlock: ['flare', 1], ranger: ['bow', 1], cleric: ['shimmer', 1], gravimancer: ['stone', 1], reaper: ['scythe', 1], weaver: ['ring', 0.9], artificer: ['guardShot', 0.8] };
const FLIES: Partial<Record<Look, Voice>> = { fireball: ['flare', 0.72], skull: ['flare', 1.12], stone: ['stone', 1], deadarrow: ['bow', 0.86], orb: ['shade', 1.3], snare: ['snuff', 1.2], spray: ['snuff', 1.2] };
const BOOM: Record<Glow, Voice> = { fire: ['burst', 1], oil: ['burst', 0.78], cold: ['plate', 1.35], light: ['shimmer', 0.8], steam: ['ring', 1.25], slam: ['slam', 1.1], wind: ['gust', 1.3], storm: ['arcs', 1.15], force: ['ring', 0.8], blood: ['scythe', 0.75], spore: ['spore', 1], water: ['splash', 1], arcane: ['shade', 0.8] };
const NOVA: Record<Glow, Voice> = { fire: ['ring', 1], oil: ['spore', 0.8], cold: ['plate', 1.2], light: ['bless', 1.1], steam: ['steam', 1.2], slam: ['slam', 1], wind: ['rain', 0.8], storm: ['arcs', 1], force: ['ring', 0.8], blood: ['scythe', 0.65], spore: ['spore', 0.9], water: ['splash', 0.85], arcane: ['ring', 1.2] };
const REACT: Record<Reaction, EffectId> = { slick: 'freeze', cascade: 'arcs', steam: 'steam', blaze: 'whoomp' };
const SHARDS: Record<UrnLook, Voice> = { urn: ['kill', 1.4], crate: ['crate', 1], amphora: ['amphora', 1] };
/** Two beams that met go up with a sound of their own: nothing else of this colour is so large. */
const RIFT = 5;
/** So many of a kind are worth a sound at once. */
const FEW = 4;

/** Ground on which a shoulder does not knock. */
const SOFT: ReadonlySet<Surface> = new Set<Surface>(['leaves', 'grass', 'earth', 'sand', 'snow', 'soft', 'ash', 'water']);
/** The same with more weight behind it. */
const heavier = (r: Real | undefined, by: number): Real | undefined => r && { keep: r.keep, layers: r.layers.map((l) => ({ ...l, rate: (l.rate ?? 1) * by })) };

const cue = (id: EffectId, more: Partial<Cue> = {}): Cue => ({ id, gain: 1, floor: 0, rate: 1, must: false, kind: null, ...more });

/** What a module says without words. The rest is heard already by what happens. */
const SIGN: Partial<Record<Sign, Voice>> = { called: ['kindle', 0.8], half: ['ring', 0.7], charged: ['bless', 0.8], wave: ['horn', 1], cleared: ['shimmer', 0.7], hazard: ['windupBig', 1.2], beacon: ['kindle', 1.1], ways: ['vortex', 0.75], evolved: ['path', 0.8], dark: ['snuff', 0.6] };
/** Stones come down behind everybody. */
export const fallen = (soft: boolean): Cue[] => (soft ? [cue('stone', { rate: 0.55, gain: 0.5 })] : [cue('slam', { rate: 0.6, gain: 0.8, must: true }), cue('stone', { rate: 0.5, gain: 0.9, must: true })]);
/** Far behind the clouds. */
export const thunder = (): Cue => cue('thunderFar', { gain: 0.8 });

export function cuesOf(r: Realm, news: readonly News[], me: number): Cue[] {
  const out: Cue[] = [];
  const own = r.hero(me) ?? r.heroes[0] ?? { x: 0, z: 0 };
  const hits: Extract<News, { e: 'hit' }>[] = [];
  const dead: Extract<News, { e: 'die' }>[] = [];
  /** Whose shot has been heard already: a volley is one sound. */
  const shot = new Set<number>();
  let warned = false;
  const at = ({ x, z }: { x: number; z: number }) => ({ x, z });
  const gearOf = (id: number): string => `${GEAR[r.hero(id)?.cls ?? 'ranger']}-move`;
  for (const n of news)
    switch (n.e) {
      case 'swing': {
        const h = r.hero(n.by);
        if (h) out.push(cue(SWING[h.cls][0], { ...at(n), rate: SWING[h.cls][1] * (n.heavy ? 0.82 : 1), gain: n.by === me ? (n.heavy ? 1 : 0.8) : 0.4, kind: 'swing', real: n.heavy ? heavier(SWISH[h.cls], 0.86) : SWISH[h.cls] }));
        break;
      }
      case 'shot': {
        const h = r.hero(n.s.by);
        if (shot.has(n.s.by)) break;
        shot.add(n.s.by);
        const [id, rate] = n.s.tool ? (['guardShot', 1.1] as const) : (FLIES[n.s.look] ?? (h ? SWING[h.cls] : (['shade', 1.3] as const)));
        out.push(cue(id, { ...at(n.s), rate: rate * (n.s.heavy ? 0.84 : 1), gain: n.s.by === me && !n.s.tool ? 0.9 : 0.4, kind: 'swing', real: heavier(n.s.tool ? FLIGHT.slug : (FLIGHT[n.s.look] ?? (h && SWISH[h.cls])), n.s.heavy ? 0.86 : 1) }));
        break;
      }
      case 'hit':
        if (n.how !== 'burn') hits.push(n);
        break;
      case 'die':
        dead.push(n);
        break;
      case 'splat':
        out.push(cue('slam', { ...at(n), rate: 1.28 - Math.min(0.3, n.speed * 0.012), gain: Math.min(1, 0.45 + n.speed * 0.03), must: true, real: real(0.45, 'thud', { name: 'hit-stone', gain: 0.6 }) }));
        break;
      case 'boom':
        if (n.how === 'arcane' && n.r > RIFT) {
          out.push(cue('collapse', { ...at(n), floor: 0.3, must: true, real: real(0.8, 'rock', { name: 'void', gain: 0.8 }) }));
          break;
        }
        out.push(cue(BOOM[n.how][0], { ...at(n), rate: BOOM[n.how][1] * Math.max(0.85, 1.12 - n.r * 0.05), gain: n.how === 'oil' ? 1 : Math.min(1, 0.5 + n.r * 0.12), floor: 0.1, kind: 'burst', real: heavier(BURSTS[n.how], Math.max(0.85, 1.12 - n.r * 0.05)) }));
        break;
      case 'nova':
        out.push(cue(NOVA[n.how][0], { ...at(n), rate: NOVA[n.how][1], gain: n.by === me ? 1 : 0.6, floor: 0.2, must: true, real: BURSTS[n.how] }));
        break;
      case 'chain':
        if (n.pts[0]) out.push(cue('shimmer', { ...at(n.pts[0]), rate: 1.18, gain: n.by === me ? 0.8 : 0.4, kind: 'swing', real: real(0.5, 'zap') }));
        break;
      case 'pad': {
        // A mushroom throws softer than a vent.
        const cap = r.place.pads.some((p) => p.look === 'cap' && Math.hypot(p.x - n.x, p.z - n.z) < 3);
        out.push(cue(cap ? 'bounce' : 'ring', { ...at(n), rate: 1.3, gain: n.by === me ? 0.8 : 0.5, real: cap ? real(0.7, 'bubble') : real(0.5, 'gust') }));
        break;
      }
      case 'roll':
      case 'jump': {
        const roll = n.e === 'roll';
        const ground = surfaceAt(r.place, n.x, n.z, r.zones, n.y);
        // The drawn breath is much softer than its own gain says, so the recording brings its loudness along.
        const heard = roll ? real(0.5, { name: SOFT.has(ground) ? 'roll-soft' : 'roll-hard', gain: 2 }, { name: gearOf(n.by), gain: 1.6, at: 0.06 }) : real(0.5, { name: gearOf(n.by), gain: 1.5 }, { name: `${ground}-scuff`, gain: 1.6 });
        out.push(cue('snuff', { ...at(n), rate: roll ? 1.5 : 1.9, gain: n.by === me ? 0.42 : 0.2, kind: 'step', real: heard }));
        break;
      }
      case 'land':
        if (n.speed > 5) out.push(cue('hit', { ...at(n), rate: 0.6, gain: Math.min(0.8, n.speed * 0.05), kind: 'step', real: real(0.3, { name: `${surfaceAt(r.place, n.x, n.z, r.zones, n.y)}-land`, gain: 1.3 }, { name: gearOf(n.by), gain: 0.9, at: 0.03 }) }));
        break;
      case 'hurt':
        if (n.id === me) out.push(cue('hurt', { gain: Math.min(1, 0.5 + (n.n / (r.hero(me)?.max ?? 100)) * 4), must: true, kind: 'wound' }));
        break;
      case 'fall':
      case 'wake': {
        const h = r.hero(n.id);
        out.push(cue(n.e === 'fall' ? 'down' : 'rise', { ...(h ? at(h) : {}), gain: n.id === me ? 1 : 0.75, floor: 0.5, must: true, ...(n.e === 'fall' && { real: real(0.9, 'fall-flesh', { name: gearOf(n.id), at: 0.08 }) }) }));
        break;
      }
      case 'pit':
        out.push(cue('flare', { ...at(n), rate: 0.6 }));
        break;
      case 'urn': {
        const u = r.place.urns[n.i];
        if (u) out.push(cue(SHARDS[u.look][0], { ...at(u), rate: SHARDS[u.look][1], gain: 0.7, kind: 'kill', real: real(0.2, u.look) }));
        break;
      }
      case 'spark':
        if (n.by === me) out.push(cue('ember', { rate: { force: 0.75, fire: 0.9, water: 1.05, frost: 1.2, storm: 1.45 }[n.el], gain: 0.55 }));
        break;
      case 'flask':
        out.push(cue(n.which ? 'lure' : 'heal', { gain: n.by === me ? 0.9 : 0.4, must: n.by === me, real: real(0.8, 'flask') }));
        break;
      case 'level':
        out.push(cue('level', { must: true }));
        break;
      case 'got':
        if (n.kind === 'chest') out.push(cue('chest', { ...at(n), floor: 0.5, must: true }));
        else out.push(n.kind === 'globe' ? cue('heart', { ...at(n), gain: n.by === me ? 0.8 : 0.4 }) : n.kind === 'stone' ? cue('take', { gain: 1, must: true, real: real(1, 'pick') }) : cue('soul', { ...at(n), rate: 1 + Math.random() * 0.3, gain: 0.6, kind: 'step' }));
        break;
      case 'gate':
        out.push(cue('plate', { rate: 0.55, must: true, real: real(0.35, 'gate') }));
        break;
      case 'sign': {
        const v = SIGN[n.what];
        if (v) out.push(cue(v[0], { rate: v[1], must: true }));
        break;
      }
      case 'boss': {
        const boss = r.foes.find((f) => isBoss(f.kind));
        out.push(cue('roar', { rate: Math.max(0.84, 1.04 - n.phase * 0.05), must: true, ...(boss && { real: real(0.7, { name: `${boss.kind}-alert`, gain: 1.4 }) }) }));
        break;
      }
      case 'end':
        out.push(cue(n.won ? 'dawn' : 'dusk', { must: true }));
        break;
      case 'ice':
        out.push(cue('plate', { ...at(n), rate: 1.6, gain: 0.5, real: real(0.35, { name: 'ice-form', gain: 1.6 }) }));
        break;
      case 'burst':
        out.push(cue('burstChain', { ...at(n), rate: 1.08 - n.ails.length * 0.05, gain: n.by === me ? 1 : 0.7, floor: 0.15, kind: 'burst', real: real(0.75, { name: 'blow-deep', gain: 0.8 }) }));
        break;
      case 'break':
        out.push(cue('breakdown', { ...at(n), floor: 0.4, must: true, real: real(0.6, 'blow-deep', { name: 'rock', gain: 0.7 }) }));
        break;
      case 'react':
        out.push(cue(REACT[n.what], { ...at(n), gain: Math.min(1, 0.6 + n.r * 0.08), floor: 0.1, kind: n.what === 'blaze' ? 'burst' : null }));
        break;
      case 'cross':
        out.push(cue('vortex', { ...at(n), floor: 0.3, must: true, real: real(0.75, 'gust') }));
        break;
      case 'zone':
        if (n.z.kind === 'well' || n.z.kind === 'stasis') out.push(cue('well', { ...at(n.z), rate: n.z.kind === 'well' ? 1 : 1.5, gain: n.z.by === me ? 1 : 0.6, real: real(0.75, 'void') }));
        break;
      case 'wind': {
        // The common dead raise an arm all the time. Whoever is large is heard before the blow, from where they stand.
        const f = r.foes.find((q) => q.id === n.id);
        if (!f || !(f.elite || f.kind === 'knight' || isBoss(f.kind))) break;
        out.push(isBoss(f.kind) ? cue('windupBig', { ...at(f), floor: 0.5, must: true }) : cue('windup', { ...at(f), gain: 0.9 }));
        break;
      }
      case 'omen':
        if (warned || n.o.r < 2) break;
        warned = true;
        out.push(cue('windup', { ...at(n.o), rate: 1.12 }));
        break;
      case 'work':
        out.push(cue(n.w.kind === 'guard' ? 'guardSet' : n.w.kind === 'snare' ? 'snare' : 'freeze', { ...at(n.w), gain: n.w.by === me ? 0.9 : 0.5, kind: n.w.kind === 'wall' ? 'step' : null }));
        break;
      case 'unwork':
        if (n.broken) out.push(cue('plate', { rate: 1.45, gain: 0.35, kind: 'step' }));
        break;
      case 'pod': {
        const p = r.place.pods[n.i];
        if (p) out.push(cue('spore', at(p)));
        break;
      }
      case 'brush': {
        const b = r.place.brush[n.i];
        if (b && n.s === 1) out.push(cue('whoomp', { ...at(b), rate: 1.2, gain: 0.5, kind: 'burst' }));
        break;
      }
      case 'bounce':
        out.push(cue('plate', { ...at(n), rate: 2, gain: 0.22, kind: 'step' }));
        break;
      case 'gift': {
        const h = r.hero(n.by);
        // The others are heard by what they do.
        if (n.on && h && (h.cls === 'warrior' || h.cls === 'ranger' || h.path === 'infernalist')) out.push(cue('rage', { ...at(h), rate: h.cls === 'ranger' ? 1.3 : 1, gain: n.by === me ? 1 : 0.5, must: n.by === me }));
        break;
      }
      case 'rail': {
        const bow = r.hero(n.by)?.cls === 'ranger';
        out.push(cue(bow ? 'bow' : 'kick', { ...at(n), rate: bow ? 0.68 : 1, gain: n.by === me ? 1 : 0.6, must: n.by === me, real: bow ? FLIGHT.heavy : real(0.6, 'whoosh-heavy', { name: 'slam', gain: 0.5 }) }));
        break;
      }
      case 'hurl':
        out.push(cue('hurl', { ...at(n), gain: n.by === me ? 1 : 0.6 }));
        break;
      case 'shrine':
        out.push(n.s === 'on' ? cue('shrine', { must: true }) : cue(n.s === 'won' ? 'bless' : 'snuff', { rate: 0.8, must: true }));
        break;
      case 'block': {
        // Steel, or the shell on a back. When a shield goes down one hears that it lies there.
        const shell = r.foes.some((f) => f.id === n.id && MADE[f.kind] === 'shell');
        out.push(cue('plate', { ...at(n), rate: 1.5, gain: 0.7, kind: 'hit', real: real(0.3, ...(shell ? [{ name: 'hit-shell' }, { name: 'shield', gain: 0.5 }] : [{ name: 'shield' }]), ...(n.down ? [{ name: 'fall-metal', at: 0.09 }] : [])) }));
        break;
      }
      case 'altar':
        out.push(cue('path', { ...at(n), rate: 0.8, gain: 0.7, floor: 0.4, must: true }));
        break;
      case 'path':
        out.push(cue('path', { gain: n.by === me ? 1 : 0.4, must: n.by === me }));
        if (n.path === 'forgemaster') out.push(cue('anvil', { gain: n.by === me ? 0.8 : 0.3 }));
        break;
      default:
    }
  const hard = hits.filter((n) => n.how === 'crit' || n.how === 'splat');
  const soft = hits.filter((n) => n.how !== 'crit' && n.how !== 'splat');
  /** Of whoever is dead already the news of its fall still knows the kind. */
  const madeOf = (id: number) => MADE[r.foes.find((f) => f.id === id)?.kind ?? dead.find((d) => d.id === id)?.kind ?? 'husk'];
  for (const n of nearest(own, hard, 2)) out.push(cue('crit', { ...at(n), kind: 'crit', real: real(0.5, { name: `hit-${madeOf(n.id)}` }, { name: 'blow-deep', gain: 0.9 }) }));
  for (const n of nearest(own, soft, FEW - Math.min(2, hard.length))) out.push(cue('hit', { ...at(n), gain: n.by === me ? 1 : 0.5, kind: 'hit', real: real(0.4, `hit-${madeOf(n.id)}`) }));
  for (const n of nearest(own, dead, 3)) {
    const big = n.elite || n.kind === 'knight' || n.kind === 'sentinel' || isBoss(n.kind);
    const falls = FALL[MADE[n.kind]];
    out.push(
      big
        ? cue('plate', { ...at(n), floor: 0.3, must: true, real: real(0.5, { name: falls, rate: 0.9 }, { name: 'slam', gain: 0.6, at: 0.12 }) })
        : cue(n.kind === 'mara' ? 'shade' : 'kill', { ...at(n), rate: n.kind === 'crawler' ? 1.16 : 1, kind: 'kill', real: real(MADE[n.kind] === 'bone' ? 0.4 : 0.25, falls) }),
    );
  }
  return out;
}
