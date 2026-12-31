import { plainLook, RARITIES, type GearLook, type GearRarity } from '../equipment/types';
import { readLook } from '../equipment/look';
import type { Sign } from '../modes/course';
import type { ClassId } from '../player/classes';
import { isBoss } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import type { ChaosCard, Glow, Look, News, Reaction } from '../realm/types';
import type { UrnLook } from '../world/plan';
import { nearest } from './crowd';
import { BURSTS, changed, FALL, FLIGHT, MADE, real, SWISH, wearing, type Real } from './real';
import type { EffectId } from './recipes';
import { SOFT_GROUND, surfaceAt, wallOf } from './surface';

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
  /** Seconds later. */
  at?: number;
  /** No wall and no distance makes it dull: it hangs in the stone itself, or one has to find it. */
  clear?: boolean;
  /** It is about oneself: everything small steps aside for it, and no crowd pushes it out. */
  mine?: boolean;
  /** Everything falls silent for a moment: in how many seconds, and for how long. */
  breath?: readonly [at: number, long: number];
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

/** The same with more weight behind it. */
const heavier = (r: Real | undefined, by: number): Real | undefined => r && { keep: r.keep, layers: r.layers.map((l) => ({ ...l, rate: (l.rate ?? 1) * by })) };

const cue = (id: EffectId, more: Partial<Cue> = {}): Cue => ({ id, gain: 1, floor: 0, rate: 1, must: false, kind: null, ...more });

/** What a module says without words. The rest is heard already by what happens. */
const SIGN: Partial<Record<Sign, Voice>> = { called: ['kindle', 0.8], half: ['ring', 0.7], charged: ['bless', 0.8], wave: ['horn', 1], cleared: ['shimmer', 0.7], hazard: ['windupBig', 1.2], beacon: ['kindle', 1.1], ways: ['vortex', 0.75], evolved: ['path', 0.8], dark: ['snuff', 0.6] };
/** Stones come down behind everybody. */
export const fallen = (soft: boolean): Cue[] => (soft ? [cue('stone', { rate: 0.55, gain: 0.5 })] : [cue('slam', { rate: 0.6, gain: 0.8, must: true }), cue('stone', { rate: 0.5, gain: 0.9, must: true })]);
/** Far behind the clouds. */
export const thunder = (): Cue => cue('thunderFar', { gain: 0.8, real: real(0, { name: 'thunder-far', gain: 2 }) });

/** How a body of that weight sounds against the middle one: lower and louder the heavier it is. */
const BULK = { light: { rate: 1.12, gain: 0.82 }, medium: { rate: 1, gain: 0.92 }, heavy: { rate: 0.88, gain: 1.05 } } as const;
const CARD: Record<ChaosCard, EffectId> = { plus: 'cardPlus', reverse: 'cardReverse', skip: 'cardSkip', wild: 'cardWild' };
/** What lies there, from a dull bump to bells that one hears through any fight. */
const FOUND: Record<GearRarity, Partial<Cue> & { id: EffectId }> = {
  common: { id: 'ember', gain: 0.75, real: real(0, 'loot-common') },
  magic: { id: 'findMagic', gain: 0.9, must: true, real: real(0.5, 'loot-magic') },
  rare: { id: 'findRare', must: true, mine: true, clear: true, floor: 0.6, real: real(0.45, 'loot-rare') },
  legendary: { id: 'findBest', must: true, mine: true, clear: true, floor: 1, real: real(0.5, 'loot-legendary') },
};
/** What everybody wore the last time they changed. */
const worn = new WeakMap<Realm, Map<number, GearLook>>();

export function cuesOf(r: Realm, news: readonly News[], me: number): Cue[] {
  const out: Cue[] = [];
  let wore = worn.get(r);
  // What they came in is written down before anybody changes, or the first piece would sound like all of it.
  if (!wore) worn.set(r, (wore = new Map(r.heroes.map((h) => [h.id, h.dress]))));
  const own = r.hero(me) ?? r.heroes[0] ?? { x: 0, z: 0 };
  const hits: Extract<News, { e: 'hit' }>[] = [];
  const dead: Extract<News, { e: 'die' }>[] = [];
  /** Whose shot has been heard already: a volley is one sound. */
  const shot = new Set<number>();
  let warned = false;
  const at = ({ x, z }: { x: number; z: number }) => ({ x, z });
  const gearOf = (id: number): string => {
    const h = r.hero(id);
    return `${h ? wearing(h.cls, h.dress?.weight) : 'leather'}-move`;
  };
  const bulk = (id: number) => BULK[r.hero(id)?.dress?.weight ?? 'medium'];
  /** One's own is heard as it is, that of a friend from where they are. */
  const mine = (id: number, friend = 0.5): number => (id === me ? 1 : friend);
  /** The best of what falls out of one chest. */
  let find: { rare: number; x: number; z: number } | null = null;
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
        if (n.how === 'storm' && n.by < 0) {
          // Out of the sky: it is heard from everywhere.
          out.push(cue('arcs', { ...at(n), floor: 0.4, must: true, real: real(0.5, 'thunder-near', { name: 'zap', gain: 0.9 }) }));
          break;
        }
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
        const heard = roll ? real(0.5, { name: SOFT_GROUND.has(ground) ? 'roll-soft' : 'roll-hard', gain: 2 }, { name: gearOf(n.by), gain: 1.6, at: 0.06 }) : real(0.5, { name: gearOf(n.by), gain: 1.5 }, { name: `${ground}-scuff`, gain: 1.6 });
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
        if (n.o.hue === 'storm') {
          out.push(cue('shimmer', { ...at(n.o), rate: 1.4, gain: 0.5, floor: 0.4, must: true, real: real(0.4, { name: 'stroke-soon', gain: 2 }) }));
          break;
        }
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
      case 'climb': {
        // Hands first, then the whole body, and the boots come last.
        const top = surfaceAt(r.place, n.tx, n.tz, r.zones, n.ty);
        out.push(cue('snuff', { ...at(n), rate: 1.8, gain: mine(n.by, 0.55), kind: 'step', real: real(0.2, 'grab', { name: gearOf(n.by), gain: 0.7, at: 0.08 }, { name: 'haul', gain: 0.95, at: Math.max(0.06, n.long * 0.35) }, { name: `${top}-scuff`, gain: 0.8, at: n.long }) }));
        break;
      }
      case 'kick': {
        const wall = wallOf(r.place, n.x, n.z, n.nx, n.nz);
        const { rate, gain } = bulk(n.by);
        const boot = { name: `boot-${wall === 'ice' ? 'stone' : wall}`, rate, gain };
        out.push(cue('hit', { ...at(n), rate: 0.7, gain: mine(n.by, 0.55), kind: 'step', real: real(0.15, boot, { name: gearOf(n.by), gain: 0.8, at: 0.03 }, ...(wall === 'ice' ? [{ name: 'ice-form', gain: 0.6 }] : wall === 'stone' ? [{ name: 'crumbs', at: 0.12 }] : [])) }));
        break;
      }
      case 'dash': {
        const { rate, gain } = bulk(n.by);
        out.push(cue('snuff', { ...at(n), rate: 1.3, gain: mine(n.by, 0.5), kind: 'step', real: real(0.3, { name: 'dash', rate, gain: 1.1 }, { name: gearOf(n.by), gain: 0.7 * gain }) }));
        break;
      }
      case 'slide':
        out.push(cue('snuff', { ...at(n), rate: 1.2, gain: mine(n.by, 0.5), kind: 'step', real: real(0.3, { name: `${surfaceAt(r.place, n.x, n.z, r.zones, n.y)}-scuff`, gain: 1.6, rate: 0.85 }, { name: `${surfaceAt(r.place, n.x, n.z, r.zones, n.y)}-scuff`, gain: 1.2, rate: 0.75, at: 0.16 }, { name: gearOf(n.by), gain: 0.8 }) }));
        break;
      case 'plunge': {
        // From high up more of it comes down with the hero.
        const { rate, gain } = bulk(n.by);
        const deep = Math.min(1, 0.72 + n.high * 0.035);
        out.push(cue('slam', { ...at(n), rate: 0.8 * rate, gain: gain * deep * mine(n.by, 0.7), floor: 0.25, must: true, mine: n.by === me, real: real(0.4, { name: 'quake', rate }, { name: `${surfaceAt(r.place, n.x, n.z, r.zones, n.y)}-land`, gain: 0.9 }, { name: gearOf(n.by), at: 0.04 }) }));
        break;
      }
      case 'flow':
        // Only whoever may strike it needs to know.
        if (n.by === me) out.push(cue('flow', { gain: 1.4, must: true, mine: true }));
        break;
      case 'finish': {
        // The arm goes up, for one breath there is nothing, then it falls.
        const falls = n.long * 0.6;
        const own = n.by === me;
        const loud = own ? 1 : 0.6;
        const body = MADE[r.foes.find((f) => f.id === n.id)?.kind ?? 'husk'];
        out.push(cue('hurl', { ...at(n), rate: 0.8, gain: 0.8 * loud, must: true, mine: own, real: real(0.3, { name: 'whoosh-heavy', rate: 0.85 }, { name: gearOf(n.by), gain: 0.8 }), ...(own && { breath: [falls - 0.14, 0.12] as const }) }));
        out.push(cue('crit', { ...at(n), rate: 0.72, gain: loud, floor: 0.2, must: true, mine: own, at: falls, real: real(0.6, { name: 'blow-deep', rate: 0.86, gain: 1.15 }, { name: `hit-${body}`, rate: 0.9 }, { name: 'quake', rate: 1.15, gain: n.duo ? 0.8 : 0.55 }, ...(n.duo ? [{ name: 'ring', rate: 0.8, gain: 0.9 }, { name: 'blow-deep', rate: 1.05, at: 0.05 }] : [])) }));
        break;
      }
      case 'launch':
        out.push(n.how === 'field' ? cue('gust', { ...at(n), rate: 1.3, gain: mine(n.by), real: real(0.4, { name: 'gust', rate: 1.2 }, { name: 'dash' }) }) : cue('kick', { ...at(n), gain: mine(n.by), rate: 1.2, real: real(0.25, ...(n.how === 'shield' ? [{ name: 'shield', rate: 0.9 }] : []), { name: 'dash', gain: 1.1, rate: 0.9 }, { name: gearOf(n.by), gain: 0.7 }) }));
        break;
      case 'secret': {
        const s = r.place.secrets?.[n.i];
        out.push(cue('breakdown', { ...(s && at(s)), rate: 0.7, floor: 0.55, must: true, clear: true, real: real(0.3, 'wall-fall') }));
        break;
      }
      case 'hanging': {
        const q = r.place.hangings?.[n.i];
        out.push(n.s === 1 ? cue('plate', { ...(q && at(q)), rate: 1.7, gain: 0.9, floor: 0.35, must: true, clear: true, real: real(0.2, 'chain-snap') }) : cue('whoomp', { ...(q && at(q)), rate: 0.9, floor: 0.35, must: true, clear: true, real: real(0.4, 'bowl-burst', { name: 'fire-burst', gain: 0.8 }) }));
        break;
      }
      case 'lift': {
        const q = r.place.lifts?.[n.i];
        out.push(cue('guardSet', { ...(q && at(q)), rate: 0.7, gain: mine(n.by, 0.7), floor: 0.15, must: n.by === me, clear: true, real: real(0.2, 'chain-pull') }));
        break;
      }
      case 'loot':
        if (n.l.seat !== me && n.l.seat >= 0) break;
        if ('gear' in n.l.what) {
          const rare = RARITIES.indexOf(n.l.what.gear.rarity);
          if (!find || rare > find.rare) find = { rare, ...at(n.l) };
        } else out.push(cue('ember', { ...at(n.l), rate: 0.85, gain: 0.75, floor: 0.5, must: true, mine: true, real: real(1, 'loot-magic', { name: 'fire-small', gain: 1.1 }) }));
        break;
      case 'taken':
        if (n.by === me) out.push(cue('take', { gain: 0.55, must: true, real: real(0.4, { name: 'pick', gain: 1.6 }, { name: 'leather-move', gain: 1.3, at: 0.05 }) }));
        break;
      case 'dress': {
        const h = r.hero(n.by);
        if (!h) break;
        const now = readLook(n.look, h.cls) ?? h.dress;
        const what = changed(wore.get(n.by) ?? plainLook(h.cls), now, h.cls);
        wore.set(n.by, now);
        const by = n.by === me ? 1 : 0.35;
        out.push(cue('guardSet', { ...(n.by !== me && at(h)), rate: 0.9, gain: by, must: n.by === me, real: what === 'steel' ? real(0, { name: 'wear-leather' }, { name: 'shield', gain: 0.35, rate: 1.2, at: 0.12 }) : real(0, `wear-${what}`) }));
        break;
      }
      case 'weather':
        out.push(n.id === 'storm' ? cue('thunderFar', { must: true, real: real(0.4, { name: 'thunder-far', gain: 2.2 }, { name: 'gust', gain: 0.7, rate: 0.8 }) }) : n.id === 'ash' ? cue('gust', { rate: 0.6, gain: 0.9, must: true, real: real(0.6, { name: 'gust', rate: 0.6 }, { name: 'crackle', gain: 0.6, at: 0.4 }) }) : cue('shimmer', { rate: 0.7, gain: 0.7, real: real(0.6, { name: 'gust', rate: 0.75, gain: 0.6 }) }));
        break;
      case 'flip':
        out.push(cue(CARD[n.card], { must: true, mine: true, real: real(0.85, 'card-turn') }));
        break;
      case 'event':
        if (n.s === 'begins') out.push(n.what === 'runner' ? cue('kindle', { ...at(n), rate: 1.4, gain: 0.7, floor: 0.8, must: true, clear: true, real: real(0.2, { name: 'purse', gain: 2.2 }, { name: 'purse', gain: 2.4, at: 0.22 }, { name: 'purse', gain: 2, at: 0.46 }) }) : cue('horn', { ...at(n), rate: 0.8, floor: 0.7, must: true, clear: true, real: real(0.35, 'horn-call', { name: 'fire-burst', gain: 0.6, at: 0.2 }) }));
        else out.push(n.s === 'won' ? cue('bless', { ...at(n), rate: 0.9, floor: 0.7, must: true, ...(n.what === 'runner' && { real: real(0.8, { name: 'coins', gain: 1.5 }, { name: 'purse', gain: 1.6, at: 0.1 }) }) }) : cue('snuff', { ...at(n), rate: 0.6, gain: 0.9, floor: 0.7, must: true }));
        break;
      case 'path':
        out.push(cue('path', { gain: n.by === me ? 1 : 0.4, must: n.by === me }));
        if (n.path === 'forgemaster') out.push(cue('anvil', { gain: n.by === me ? 0.8 : 0.3 }));
        break;
      default:
    }
  if (find) {
    const { id, ...how } = FOUND[RARITIES[find.rare] ?? 'common'];
    out.push(cue(id, { ...how, x: find.x, z: find.z }));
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
