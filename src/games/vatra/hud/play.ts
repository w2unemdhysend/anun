import { effect, signal } from '@preact/signals';
import { go } from '../../../app/nav';
import * as perf from '../../../app/perf';
import { burnSparks, progress } from '../../../app/profile';
import { here } from '../../../app/session';
import { calm, glow, lang, settings, t } from '../../../app/settings';
import { invitedTo } from '../../../app/state';
import { vatraCodeIn, vatraUrl, type NetworkAdapter } from '../../../net/adapter';
import { FrameGate } from '../../../perf/pace';
import { pixelRatio } from '../../../perf/tiers';
import { nextFocus, type Dir } from '../../../ui/spatial';
import { takeSteps } from '../animation/steps';
import { cuesOf, fallen, thunder } from '../audio/cues';
import { Purse } from '../audio/road';
import { Sound } from '../audio/sound';
import { hears, surfaceAt } from '../audio/surface';
import { sheetsFor } from '../audio/takes';
import { Throats } from '../audio/throats';
import { pathsOf, type PathId } from '../classes/paths';
import { canGive } from '../classes/deeds';
import { kit } from '../classes/kit';
import { BROKEN } from '../combat/blows';
import { Eye, type Seen } from '../camera/eye';
import { threats } from '../camera/radar';
import type { Aim } from '../camera/snap';
import { MOST_FOES } from '../config/caps';
import { PRESETS, type Knob, type PresetId } from '../config/sandbox';
import { Gate, type Door } from '../hideout/gate';
import { isHaven, type Haven } from '../hideout/haven';
import { growthOf } from '../hideout/sanctuaryGrowth';
import { Party, type Fate, type State } from '../link/party';
import { endOf, spotOf } from '../maps/passage';
import { carve, chosen, load, reforge, save, take, type Satchel } from '../maps/satchel';
import type { ModuleId, Waystone } from '../maps/waystones';
import { Drift } from '../modes/drift';
import type { Ending } from '../modes/haul';
import { SEALS, type SealId } from '../modes/seals';
import type { Affix } from '../enemies/champions';
import { aimOf, autoAim, inputOf } from '../player/aim';
import { CLASSES, onGround, PLANS, type ClassId } from '../player/classes';
import type { ActionId } from '../player/binds';
import type { Weight } from '../player/weight';
import { Controls, pluggedIn, type Tap, type Wish } from '../player/controls';
import { learnKeys } from '../player/keys';
import { MAX_CHARGES, type Slot } from '../player/moves';
import { ELEMENTS, SLOTS } from '../player/weave';
import { Hand } from '../equipment/loot';
import { better, type Who } from '../equipment/page';
import type { Loot } from '../equipment/types';
import { boons, levelsOf, type Ledger } from '../progression/forge';
import type { Fresh, Haul } from '../progression/haul';
import { STAKE } from '../progression/hubRelics';
import { attendForge, clothesOf, ledger, read, takeHome, takeLoot } from '../progression/live';
import { HEAVY, isBoss } from '../realm/kinds';
import { shootable } from '../realm/masonry';
import type { Realm } from '../realm/realm';
import type { FoeKind, Hero, News, Phase } from '../realm/types';
import type { Scenery } from '../rendering/scenery';
import { roomFor } from '../stage/crew';
import { crew, Show, type Sight } from '../stage/show';
import { Stage } from '../stage/stage';
import { PadKeys } from '../ui/input';
import { Booth } from '../ui/inventory/booth';
import { Desk, leafOf, pageOf, spotOf as pointed, type PageId } from '../ui/inventory/desk';
import { graphics, handling, setHandling, untouched } from '../ui/settings/kept';
import { Look } from '../ui/settings/look';
import { Meter } from '../ui/settings/meter';
import { Pen } from '../ui/pen';
import { seatToken } from '../ui/seat';
import type { Call } from '../words/hall.uk';
import { signText } from '../words/modes';
import { gear, hall, modes } from '../words/now';
import { BiomeRegistry } from '../world/biomes/registry';
import { gust } from '../world/nature';
import type { Spot } from '../world/plan';
import type { WeatherId } from '../world/weather';
import { cardKey, DEAF, type Deal } from './choice';
import { Calls, foremost } from './foremost';
import { Chart } from './map';
import { perils } from './perils';
import { paintRing } from './ring';
import { tab, type Tab } from './tabs';
import { Tally } from './tally';
import { amounts, flows, heftOf } from './state';
import { Watch } from './watch';

export type Page = 'menu' | 'join' | 'play';
export type Over = 'altar' | 'pause' | 'friends' | 'end' | 'path' | 'choice' | 'bag' | 'skills' | 'ways' | 'stones' | 'home' | 'book' | 'graphics' | 'controls';
export type Near = 'altar' | 'path' | 'shrine' | 'forge' | ClassId;
/** Whose health stands at the top of the screen. */
export interface Target {
  kind: Exclude<FoeKind, 'dummy'>;
  keeper: boolean;
  elite: boolean;
  affix: Affix | null;
}
export interface Mate {
  id: number;
  cls: ClassId;
  name: string;
}
export interface Summary {
  won: boolean;
  /** The master of the place. */
  boss: Target['kind'];
  time: number;
  level: number;
  ash: number;
  stones: number[];
  heroes: (Mate & { kills: number; dealt: number })[];
  /** How the run ended, everything this player has brought home, and what of it is new. */
  how: Ending;
  haul: Haul;
  fresh: Fresh[];
}

const NOBODY: State = { role: 'solo', joining: false, code: null, mates: [], seat: 0, away: false, desk: { stone: chosen(load()), module: 'expedition', seals: [], config: PRESETS.standard, lit: false } };
const REST: Wish = { x: 0, z: 0, lookX: 0, lookY: 0, point: null, turn: null, primary: false, heavy: false, special: false, sprint: false, roll: false, jump: false, element: null, flask: null, gift: false, use: false, held: false, climb: false };
/** How near one has to be for a hand on something, in metres. */
const TO_ALTAR = 3.5;
const TO_FORGE = 2.6;
const TO_CLASS = 2.4;
const TO_WAYS = 3.8;
const TO_SHRINE = 3.3;
/** An arm that strikes by itself begins a little before somebody is in reach. */
const EARLY = 0.5;
/** Seconds between the last hero down and the page that sums it up. */
const FALL = 2.2;
/** Seconds a line of news stays. */
const STAYS = 4.5;
/** Seconds until it is said again that the bag is full. */
const FULL = 12;
const CALLED = 1.3;
const COPIED = 1800;
/** Below so many pixels on its short side a picture is that of a phone, and there the eye comes closer. */
const PHONE = 560;
const CLOSER = 0.8;
/** Pages that one opens out of others, and from which one goes back there. */
const LEAVES: ReadonlySet<Over> = new Set<Over>(['bag', 'skills', 'ways', 'stones', 'home', 'book', 'graphics', 'controls']);
/** What was pressed to open a page also shuts it. */
const SHUTS: Partial<Record<Over, readonly ActionId[]>> = { pause: ['pause'], altar: ['use'], path: ['use'], book: ['use'] };
/** Milliseconds in which one press of Escape can say the same thing twice: once by letting the mouse go, once by itself. */
const TWICE = 250;
/** A page that slept does not come back with one long step. */
const LONGEST = 0.1;
/** Seconds from the view of the menu to that of the hero. */
const COMES = 1.5;
/** And from the hero to the altar, while its page is open. */
const BESIDE = 0.8;
/** Metres from it. */
const NEAR = 5.9;
const ARROWS: Partial<Record<string, Dir>> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

async function adapter(): Promise<NetworkAdapter> {
  if (new URLSearchParams(location.search).get('net') === 'local') return (await import('../../../net/broadcast')).broadcastAdapter;
  const [{ peerJsAdapter }, { relayAdapter }, { withFallback }] = await Promise.all([import('../../../net/peerjs'), import('../../../net/relay'), import('../../../net/fallback')]);
  return withFallback(peerJsAdapter, relayAdapter);
}
const deskOf = (s: Satchel, lit = false) => ({ stone: chosen(s), module: s.module, seals: s.seals, config: s.config, lit, weather: s.weather, sparks: s.sparks });
/** The ledger comes from disk in a few milliseconds. It is not waited for longer than that. */
const READS = 700;
/** What a class sets up has a body too. */
const TOOLS: Partial<Record<ClassId, readonly (readonly [string, number])[]>> = { artificer: [['guard', 12], ['snare', 24]], weaver: [['snare', 24]], warrior: [['anvil', 12]] };
const bossOf = (r: Realm): Target['kind'] => BiomeRegistry[r.place.biome].boss as Target['kind'];
const soft = (k: number): number => k * k * (3 - 2 * k);
const { min, max, hypot, sin, cos } = Math;

/** Holds the 3D game together while it is on the screen: the party, the picture, the sound, the pages over it and the loop. */
export class Play {
  readonly bag = signal<Satchel>(load());
  readonly page = signal<Page>('menu');
  readonly over = signal<Over | null>(null);
  /** 0 to 1 while a place is on the way, null when it is there. */
  readonly progress = signal<number | null>(0);
  readonly broken = signal(false);
  readonly state = signal<State>(NOBODY);
  readonly trouble = signal<Exclude<Fate, 'night'> | null>(null);
  readonly code = signal('');
  readonly copied = signal(false);

  readonly heroes = signal<readonly Mate[]>([]);
  readonly cls = signal<ClassId>(this.bag.peek().cls);
  readonly tps = signal(false);
  readonly phase = signal<Phase>('haven');
  /** What is in reach: the altar, the stone of the two ways, a curse, a class on its pedestal, or nothing. */
  readonly near = signal<Near | null>(null);
  /** The way the own hero has chosen. */
  readonly path = signal<PathId | null>(null);
  /** Whole seconds until everybody goes through the portal. */
  readonly going = signal<number | null>(null);
  readonly foe = signal<Target | null>(null);
  /** Seconds one still has to hold out at a shrine. */
  readonly curse = signal<number | null>(null);
  readonly call = signal<{ what: Call; n: number } | null>(null);
  readonly down = signal(false);
  readonly lives = signal(4);
  readonly line = signal('');
  readonly tally = signal<{ dps: number; sum: number } | null>(null);
  readonly sum = signal<Summary | null>(null);
  /** The mouse turns the view. */
  readonly caught = signal(false);
  /** Which of the two ways is looked at. */
  readonly fork = signal(0);
  /** How heavy the own hero is dressed, and dodges beyond those everybody has. */
  readonly heft = signal<Weight>('medium');
  readonly spare = signal(0);
  /** Something better than what is worn came into the bag, and nobody has looked yet. */
  readonly finer = signal(false);
  readonly touch = signal(globalThis.matchMedia?.('(pointer: coarse)').matches ?? false);
  readonly stick = signal<{ x: number; y: number; dx: number; dy: number } | null>(null);
  /** The place that is shown, for its name. */
  readonly place = signal<{ stone: Waystone | null }>({ stone: null });

  readonly sound = new Sound();
  private readonly purse = new Purse();
  readonly controls = new Controls();
  readonly party: Party;
  private readonly pen = new Pen();
  readonly ref = this.pen.ref;
  /** What a run says: the state of its module, items, choices, whoever has fallen. */
  readonly watch = new Watch(this.pen);
  readonly map = { current: null as HTMLCanvasElement | null };
  readonly ring = { current: null as HTMLCanvasElement | null };
  readonly eye = new Eye();
  stage: Stage | null = null;
  private show: Show | null = null;
  private readonly chart = new Chart();
  private readonly gate = new Gate();
  private readonly meter = new Tally();
  private calls = new Calls();
  private readonly me = { token: seatToken(), name: '' };
  private readonly pads = new PadKeys();
  private readonly pace = new FrameGate();
  /** The page of the bag: what it does, and the hero on their slab in the middle of it. */
  readonly desk = new Desk({ cls: () => this.cls.value, more: () => this.carries(), sound: (what) => this.sound.ui(what), leaf: (page) => this.goTo(page), shut: () => this.close() });
  readonly booth = new Booth();
  /** Changes the picture while everybody plays, and counts how fast it is. */
  readonly look = new Look({ stage: () => this.stage, shown: () => this.shown, swap: (next, s) => this.swap(next, s), again: () => this.rebuilt(), fit: () => this.fit(), still: () => this.still });
  readonly gauge = new Meter();
  private readonly stops: (() => void)[] = [];
  private box: HTMLElement | null = null;
  private ground: HTMLElement | null = null;
  /** The realm that the picture belongs to. */
  private shown: Realm | null = null;
  private turn = 0;
  private last = 0;
  private frame = 0;
  private clock = 0;
  private alpha = 1;
  /** 1 is the view of the menu, 0 that of the hero. */
  private away = 1;
  private lost = 0;
  private said = 0;
  private keys: Record<string, string> = {};
  aim: Aim | null = null;

  constructor(
    private readonly o: {
      /** The long night takes over the screen, with a code when it is somebody else's. */
      night(code: string): void;
      /** Comes back from the long night: there is no menu on the way. */
      home: boolean;
    },
  ) {
    const bag = this.bag.peek();
    this.party = new Party({ adapter, me: this.me, cls: bag.cls, desk: deskOf(bag), load: (r) => this.bring(r), changed: (s) => this.changed(s), over: (why) => this.fail(why), most: () => MOST_FOES[perf.tier.peek()], levels: () => levelsOf(ledger.peek()), grown: () => growthOf(ledger.peek()), dress: clothesOf, home: (haul, how) => this.banked(haul, how), prepare: (r) => this.foresee(r), crossed: (from, to, by) => this.crossed(from, to, by) });
    this.party.patient = true;
    if (o.home) {
      this.page.value = 'play';
      this.away = 0;
    }
  }

  /* ------------------------------------------------------------ coming and going */

  attend(box: HTMLElement, canvas: HTMLCanvasElement, ground: HTMLElement): () => void {
    this.box = box;
    this.ground = ground;
    const { controls } = this;
    controls.touched = (on) => void (this.touch.value = on);
    controls.shown = (at) => void (this.stick.value = at && { ...at });
    controls.heard = (tap) => this.heard(tap);
    controls.pressed = () => this.playing && this.lock(true);
    this.stops.push(controls.attend(ground));
    const stop = new AbortController();
    const { signal: until } = stop;
    window.addEventListener('keydown', (e) => this.press(e), { capture: true, signal: until });
    window.addEventListener('keyup', (e) => this.release(e), { capture: true, signal: until });
    document.addEventListener('pointerlockchange', () => this.catches(document.pointerLockElement === ground), { signal: until });
    window.addEventListener('pointerdown', (e) => this.grabs(e), { capture: true, signal: until });
    box.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && this.hover(e.target as HTMLElement), { signal: until });
    // Whoever closes the page in the middle of a run has walked away from it, and keeps what one keeps then.
    window.addEventListener('pagehide', (e) => e.persisted || this.party.leave(), { signal: until });
    canvas.addEventListener('webglcontextlost', (e) => (e.preventDefault(), perf.onContextLost()), { signal: until });
    const fit = new ResizeObserver(() => this.fit());
    fit.observe(box);
    this.stops.push(
      () => stop.abort(),
      () => fit.disconnect(),
      attendForge(this.bag),
      ledger.subscribe((l) => this.owns(l)),
      effect(() => {
        perf.plan.value;
        perf.share.value;
        this.fit();
      }),
      effect(() => {
        perf.plan.value;
        graphics.value;
        this.look.ask();
      }),
      effect(() => {
        controls.hand = handling.value;
        box.style.setProperty('--thumb', String(handling.value.thumbs));
        this.eye.side = handling.value.side;
      }),
      effect(() => {
        const { hitstop } = graphics.value;
        if (this.show) this.show.stops = hitstop;
      }),
      () => this.look.stop(),
    );
    if (import.meta.env.DEV) Object.assign(window, { vatra: this });
    this.begin(canvas);
    this.frame = requestAnimationFrame(this.run);
    return () => this.dispose();
  }

  private begin(canvas: HTMLCanvasElement): void {
    try {
      this.stage = new Stage(canvas, perf.plan.peek(), graphics.peek());
      this.dress(this.stage);
    } catch {
      this.broken.value = true;
      return;
    }
    const bag = this.bag.peek();
    // The shoulder was chosen before there was a page for it.
    if (untouched && bag.side !== handling.peek().side) setHandling({ side: bag.side });
    learnKeys();
    this.see(bag.tps, -Math.PI / 2);
    this.introduce();
    const code = invitedTo.peek();
    invitedTo.value = '';
    if (code) {
      this.code.value = code;
      this.page.value = 'join';
      // Whoever has no name yet is asked for one first.
      if (settings.peek().name.trim()) return this.join();
    }
    // The hall shows what its owner has done, so the ledger is read first. Whoever has gone to friends meanwhile is not called back.
    void Promise.race([read, new Promise((go) => setTimeout(go, READS))]).then(() => {
      if (this.box && !this.party.realm && this.state.peek().role === 'solo') this.party.solo();
    });
  }

  private dress(stage: Stage): void {
    this.show = new Show(stage, this.eye);
    this.show.stops = graphics.peek().hitstop;
    stage.idle = () => this.still;
    stage.onThunder = () => this.sound.thunder([thunder()], this.eye.at);
  }
  /** Another stage goes on from here. Nobody who plays notices more than that the picture is another one. */
  private swap(next: Stage, s: Scenery): void {
    const { stage: old, shown, ahead } = this;
    if (!old || !shown) return;
    if (ahead) old.drop(ahead.scenery);
    this.dress(next);
    this.show!.world = shown.place;
    next.show(s);
    this.stage = next;
    this.fit();
    old.dispose(next);
    this.pace.reset();
    this.tick(0);
    this.ahead = null;
    if (ahead) void this.party.again();
  }
  /** The place on the screen was built once more, and so has to be the one after it. */
  private rebuilt(): void {
    const { stage, ahead } = this;
    this.show?.again();
    if (!stage || !ahead) return;
    stage.drop(ahead.scenery);
    this.ahead = null;
    void this.party.again();
  }

  private dispose(): void {
    cancelAnimationFrame(this.frame);
    this.box = null;
    this.turn++;
    this.lock(false);
    this.party.leave();
    this.address(null);
    for (const stop of this.stops) stop();
    this.sound.dispose();
    this.booth.dispose();
    this.desk.dispose();
    this.stage?.dispose();
    this.stage = this.show = null;
  }

  /** Brings the picture of a place. The time in it begins afterwards. */
  private async bring(r: Realm): Promise<void> {
    const mine = ++this.turn;
    const { stage, show, eye } = this;
    const sum = r.mode === 'haven' ? this.owed : null;
    this.owed = null;
    this.ahead = null;
    this.shown = null;
    this.gate.shut();
    this.fresh();
    this.progress.value = 0;
    this.place.value = { stone: r.stone };
    if (!stage || !show) return;
    const far = (share: number): void => void (mine === this.turn && (this.progress.value = share));
    try {
      await stage.load(r.place.biome, crew(r.place, [...new Set(r.heroes.map((h) => h.cls))]), (share) => far(share * 0.5), r.place);
      if (mine !== this.turn || !this.box) return;
      show.empty();
      show.world = r.place;
      stage.set(r.place, r.terms.light);
      this.fit();
      // The card needs as long for its part as the net for the files: nobody should look at a full bar for all of that time.
      // Only there does another land follow without a screen like this one.
      const more = r.course instanceof Drift && stage.lacks;
      await stage.ready(undefined, undefined, (share) => far(0.5 + share * (more ? 0.3 : 0.5)));
      if (more) await stage.stock((share) => far(0.8 + share * 0.2));
      await this.booth.rehearse(stage, r.hero(this.party.seat));
    } catch {
      if (mine === this.turn) this.broken.value = true;
      return;
    }
    if (mine !== this.turn || !this.box) return;
    this.shown = r;
    const h = r.hero(this.party.seat);
    eye.yaw = h?.yaw ?? -Math.PI / 2;
    eye.pitch = -0.14;
    eye.cut();
    this.chart.begin(r.place, r.mode === 'haven');
    this.progress.value = null;
    this.look.ask();
    if (sum) {
      this.sum.value = sum;
      this.over.value = 'end';
      this.lock(false);
    } else if (r.mode === 'depths') this.say(hall.peek().biomes[r.place.biome]);
  }

  /** What the page at the end says, on the way home or where everybody fell. */
  private owed: Summary | null = null;
  private summed(r: Realm, haul: Haul, how: Ending, fresh: Fresh[]): Summary {
    return { won: how === 'won', boss: bossOf(r), time: haul.time, level: r.level, ash: haul.ash, stones: haul.stones, heroes: r.heroes.filter((h) => !h.gone).map(({ id, cls, name, kills, dealt }) => ({ id, cls, name, kills, dealt })), how, haul, fresh };
  }
  private had: Ledger = ledger.peek();
  /** Something was bought, or put on or off. What only lies in the bag is nobody's business. */
  private owns(l: Ledger): void {
    const was = this.had;
    this.had = l;
    if (l.levels !== was.levels || l.open !== was.open) this.party.refit();
    if (l.gear.worn !== was.gear.worn) this.party.wear();
  }
  private readonly hand = new Hand();
  /** What was picked up last, for the line that tells of it. `better`: more than what is worn. */
  readonly got = signal<{ what: Loot['what']; better: boolean; n: number } | null>(null);
  private crammed = -99;
  /** The own hero has taken something up. It is kept at once, whatever comes of the run. */
  private pockets(what: Loot['what'], h: Hero): void {
    if (!takeLoot(what)) return;
    this.got.value = { what, better: 'gear' in what && better(what.gear, h), n: this.clock };
    if (this.got.peek()!.better) this.finer.value = true;
  }
  /** A run is over: the ledger gets what is left of it, and the page at the end tells. */
  private banked(haul: Haul, how: Ending): void {
    const r = this.party.realm;
    const fresh = takeHome(haul);
    if (r) this.owed = this.summed(r, haul, how, fresh);
  }

  /* ------------------------------------------------------------ from one land into the next */

  /** The picture of the place after this one, made while everybody plays. */
  private ahead: { realm: Realm; scenery: Scenery } | null = null;
  private async foresee(r: Realm): Promise<void> {
    try {
      // Another stage may take over in the meantime, and it needs one, too. The one before must not be held by whoever waits here.
      for (let stage = this.stage; stage && this.shown && this.shown !== r; stage = this.stage) {
        await stage.load(r.place.biome, crew(r.place, [...new Set(r.heroes.map((h) => h.cls))]), undefined, r.place);
        const scenery = await stage.prepare(r.place, r.terms.light);
        if (this.stage !== stage || !this.shown || this.shown === r) {
          stage.drop(scenery);
          continue;
        }
        if (this.ahead) stage.drop(this.ahead.scenery);
        this.ahead = { realm: r, scenery };
        return;
      }
    } catch {
      // Without a picture of its own it is made in one go when everybody is there.
    }
  }
  private crossed(from: Realm, to: Realm, by: Spot): void {
    const { stage, show, ahead } = this;
    if (!stage || !show || this.shown !== from) return;
    // The others have gone on while this browser was still at it: behind the loading screen all of its pictures come.
    if (ahead?.realm !== to) {
      if (ahead) stage.drop(ahead.scenery);
      return void this.bring(to);
    }
    const old = stage.shown;
    stage.show(ahead.scenery, by);
    if (old) stage.drop(old);
    this.ahead = null;
    show.world = to.place;
    show.move(by);
    this.eye.move(by);
    const into = endOf(to.place, 'in');
    if (into) show.shut(to, spotOf(into, 0.9, 3), calm.peek());
    this.sound.cues(fallen(calm.peek()), { x: 0, z: 0 }, 0);
    this.sound.through(true);
    this.shown = to;
    this.place.value = { stone: to.stone };
    this.chart.begin(to.place, false);
    this.gate.shut();
    this.say(hall.peek().biomes[to.place.biome]);
  }

  /** Nothing of the last place is left on the screen. */
  private fresh(): void {
    this.keys = {};
    this.over.value = null;
    this.near.value = this.going.value = this.tally.value = this.sum.value = null;
    this.foe.value = this.curse.value = this.call.value = this.path.value = null;
    this.watch.clear();
    this.from = null;
    this.calls = new Calls();
    this.down.value = false;
    this.line.value = '';
    this.got.value = null;
    this.lost = 0;
    this.meter.clear();
    this.controls.clear();
    this.aim = null;
  }

  private fit(): void {
    const { box, stage } = this;
    if (!box || !stage) return;
    const { scale, smooth } = perf.plan.peek();
    const [w, h] = [box.clientWidth, box.clientHeight];
    this.eye.close = min(w, h) < PHONE ? CLOSER : 1;
    this.watch.zoom = Number(getComputedStyle(box).getPropertyValue('--ir-zoom')) || 1;
    const { scale: own } = stage.grade;
    const all = min(2, devicePixelRatio || 1);
    if (!w || !h) return;
    const k = (own === null ? pixelRatio(scale, smooth, w * h) : all * own) * perf.share.peek();
    stage.resize(w, h, k);
    const { size } = this.look;
    const now = { w: Math.round(w * k), h: Math.round(h * k), share: Math.round((k / all) * 100) / 100 };
    if (now.w !== size.peek().w || now.h !== size.peek().h || now.share !== size.peek().share) size.value = now;
  }

  private keep(next: Satchel): void {
    this.bag.value = next;
    save(next);
  }

  /** The code of the room stands in the address, so a page that is loaded again finds the way back. */
  private address(code: string | null): void {
    const url = new URL(here.url);
    if (code) url.searchParams.set('vatra', code);
    else url.searchParams.delete('vatra');
    if (url.href === here.url) return;
    here.url = url.href;
    history.replaceState(history.state, '', url);
  }

  private introduce(): void {
    this.me.name = settings.peek().name.trim() || t.peek().menu.defaultName;
  }

  /* ------------------------------------------------------------ what the player does */

  /** Somebody walks: nothing lies over the world. */
  get playing(): boolean {
    return this.page.peek() === 'play' && !this.over.peek() && this.progress.peek() === null && !this.broken.peek();
  }
  /** Alone the world waits for whoever reads. With friends it never does. */
  private get still(): boolean {
    // While something is chosen the realm waits by itself.
    return this.state.peek().role === 'solo' && !!this.over.peek() && this.over.peek() !== 'choice';
  }
  get leads(): boolean {
    return this.state.peek().role !== 'guest';
  }

  enter(): void {
    this.sound.ui('start');
    this.page.value = 'play';
    this.controls.clear();
    this.lock(true);
  }
  host(): void {
    this.enter();
    this.introduce();
    this.open('friends');
    this.unlock();
  }
  /** Lets friends in. */
  unlock(): void {
    this.trouble.value = null;
    void this.party.open();
  }
  ask(): void {
    this.sound.ui('pick');
    this.trouble.value = null;
    this.page.value = 'join';
  }
  join(): void {
    this.sound.ui('pick');
    this.introduce();
    this.trouble.value = null;
    void this.party.join(vatraCodeIn(this.code.peek()));
  }
  async invite(): Promise<void> {
    const { code } = this.state.peek();
    if (!code) return;
    this.sound.ui('pick');
    try {
      await navigator.clipboard.writeText(vatraUrl(code));
    } catch {
      return void prompt(hall.peek().room.copy, vatraUrl(code));
    }
    this.copied.value = true;
    setTimeout(() => (this.copied.value = false), COPIED);
  }

  /** Where one goes back to from a page that was opened out of another. */
  private from: Over | null = null;
  open(over: Over): void {
    this.sound.ui('pick');
    this.controls.clear();
    this.lock(false);
    const was = this.over.peek();
    this.grab = null;
    this.from = LEAVES.has(over) && (was === 'altar' || was === 'pause') ? was : LEAVES.has(over) && was && LEAVES.has(was) ? this.from : null;
    if (over === 'bag') {
      // The sign at the edge of the screen has called for the gear.
      if (this.finer.peek()) this.desk.tab.value = 'gear';
      this.finer.value = false;
    }
    // The way that is walked already is the one that is looked at.
    if (over === 'path') this.fork.value = max(0, pathsOf(this.cls.peek()).indexOf(this.path.peek()!));
    this.opened = this.clock;
    this.over.value = over;
  }
  /** When the page that is open came up. The key that has opened it shall not choose on it at once. */
  private opened = 0;
  close(): void {
    const { from } = this;
    this.grab = null;
    this.from = null;
    if (from) return this.open(from);
    this.sound.ui('back');
    this.over.value = null;
    this.controls.clear();
    this.lock(true);
  }

  /** From one page of the bar to another. Shutting it leads back to the game and not to the page before. */
  goTo(page: PageId): void {
    const to = leafOf(page, this.shown?.mode !== 'depths');
    if (this.over.peek() === to) return;
    this.open(to);
    this.from = null;
  }
  /** Everything a run has given the own hero, for the numbers beside them. */
  private carries(): Partial<Who> {
    const { items, cards } = this.watch;
    return { path: this.path.value, items: Object.fromEntries(items.value), cards: Object.fromEntries(cards.value), level: this.booth.level.value, tough: boons(ledger.value).hp };
  }
  /** Leafs through the book. */
  leaf(to: Tab): void {
    if (tab.peek() === to) return;
    this.sound.ui('move');
    tab.value = to;
  }
  smith(done: boolean): void {
    if (done) this.sound.ui('gift');
  }
  /** One of what is offered, by its number. -1 takes nothing. */
  take(n: number): void {
    const c = this.watch.choice.peek();
    if (!c || !this.watch.hears || !this.party.pick(c.id, n)) return;
    this.sound.ui(n < 0 ? 'back' : 'gift');
  }

  /** The page after a dungeon is read. */
  done(): void {
    if (this.shown?.mode === 'depths') return this.home();
    this.sum.value = null;
    this.close();
  }
  home(): void {
    if (!this.leads) return;
    this.sound.ui('back');
    this.party.travel(null);
    this.lay();
  }
  /** Out of the room and back to the menu. */
  leave(): void {
    this.sound.ui('back');
    this.lock(false);
    this.party.leave();
    this.owed = null;
    this.page.value = 'menu';
    this.away = 1;
    this.party.solo();
  }
  eject(): void {
    this.sound.ui('back');
    this.sound.mood('off');
    this.party.leave();
    go('hub');
  }

  /** One step back, whatever it means here. */
  back(): void {
    if (this.broken.peek()) return this.eject();
    const page = this.page.peek();
    if (page === 'menu') return this.eject();
    if (page === 'join') {
      if (this.state.peek().joining) return this.leave();
      this.sound.ui('back');
      this.page.value = 'menu';
      return;
    }
    if (this.progress.peek() !== null) return;
    if (!this.over.peek()) return this.open('pause');
    if (this.over.peek() === 'choice') return this.open('pause');
    if (this.over.peek() === 'end') return this.shown?.mode === 'haven' ? this.done() : undefined;
    if (this.over.peek() === 'bag' && this.desk.back()) return;
    this.close();
  }

  private heard(tap: Tap): void {
    if (tap === 'pause') return this.back();
    if (!this.playing) return;
    if (tap === 'camera') this.swing();
    else if (tap === 'shoulder') this.other();
    else if (tap === 'use') this.use();
    else if (tap === 'auto') this.auto();
    // In front of the stone of the two ways its key opens the stone itself.
    else if (tap === 'ways' && this.near.peek() === 'path') this.open('path');
    else if (tap === 'bag' || tap === 'skills' || tap === 'ways' || tap === 'stones' || tap === 'home') this.goTo(tap);
  }
  /** Whoever changes a key waits for the next one, whatever it is. null lets go. */
  grab: ((code: string | null) => void) | null = null;
  private grabs(e: PointerEvent): void {
    const { grab } = this;
    // Its own buttons can still be pressed while it waits.
    if (!grab || (e.target as Element | null)?.closest?.('[data-spare]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // The same press must not click on whatever lies under it. With its release it is over.
    const done = new AbortController();
    const swallow = (c: Event): void => (c.preventDefault(), c.stopImmediatePropagation());
    for (const type of ['click', 'auxclick', 'contextmenu', 'mousedown', 'mouseup']) window.addEventListener(type, swallow, { capture: true, signal: done.signal });
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => setTimeout(() => done.abort(), 40), { capture: true, signal: done.signal });
    grab(e.pointerType === 'mouse' ? `Mouse${e.button}` : null);
  }
  /** From above to behind the shoulder and back. */
  swing(): void {
    const h = this.shown?.hero(this.party.seat);
    this.see(!this.eye.tps, h?.yaw ?? this.eye.yaw);
    this.sound.ui('move');
    this.keep({ ...this.bag.peek(), tps: this.eye.tps });
    this.lock(this.eye.tps);
  }
  other(): void {
    this.shoulder(handling.peek().side > 0 ? -1 : 1);
  }
  shoulder(side: 1 | 0 | -1): void {
    setHandling({ side });
    // The satchel is older and knows only two of them.
    if (side) this.keep({ ...this.bag.peek(), side });
  }
  private see(tps: boolean, facing: number): void {
    if (this.eye.tps !== tps) this.eye.toggle(facing);
    this.tps.value = this.controls.turning = tps;
    this.controls.clear();
  }
  /** Catches the mouse, or lets it go. A browser that does not want to is not asked twice. */
  private lock(on: boolean): void {
    if (!on) {
      this.letting = true;
      return void (document.pointerLockElement && document.exitPointerLock());
    }
    const { ground } = this;
    if (!ground || !this.eye.tps || this.touch.peek() || document.pointerLockElement === ground || !ground.requestPointerLock) return;
    try {
      void Promise.resolve(ground.requestPointerLock()).catch(() => {});
    } catch {
      // The next click asks again.
    }
  }

  private letting = false;
  /** The page itself has let the mouse go. */
  private freed = -Infinity;
  private catches(on: boolean): void {
    this.caught.value = this.controls.locked = on;
    if (on) this.letting = false;
    // Escape gives the mouse back before anybody hears of it, and so does another window. Both mean a pause.
    else if (!this.letting && this.playing) {
      this.freed = performance.now();
      this.open('pause');
    }
  }

  /** The hand on whatever is near. */
  use(): void {
    const near = this.near.peek();
    if (near === 'altar' || near === 'path') return this.open(near);
    if (near === 'forge') return this.open('book');
    // The curse hears it from the hero, together with everything else one wants.
    if (!near || near === 'shrine') return;
    // The ways of the own class can be tried where it stands.
    if (near === this.cls.peek()) return this.open('path');
    this.be(near);
  }
  /** The arm strikes by itself, or waits for the button again. */
  auto(on = !this.bag.peek().auto): void {
    this.sound.ui('move');
    this.keep({ ...this.bag.peek(), auto: on });
    this.say(hall.peek().hud.auto(on));
  }
  choose(path: PathId, stays = false): void {
    if (!this.party.choose(path)) return;
    if (stays) this.sound.ui('gift');
    else this.close();
  }
  /** The body of a class, and what it sets up. */
  private fetch(cls: ClassId): void {
    const p = this.shown?.place;
    if (!p) return;
    for (const e of crew(p, [cls])) if (e.name === cls && !e.stone) void this.stage?.need(e.name, e.most).catch(() => {});
    for (const [name, most] of TOOLS[cls] ?? []) void this.stage?.need(name, most).catch(() => {});
  }
  be(cls: ClassId): void {
    if (cls === this.cls.peek()) return;
    this.sound.ui('gift');
    this.keep({ ...this.bag.peek(), cls });
    this.fetch(cls);
    this.party.swap(cls);
  }

  /* ------------------------------------------------------------ the altar */

  /** What lies in the altar is told to everybody. A change puts the portals out. */
  private lay(lit = false): void {
    if (this.leads) this.party.lay(deskOf(this.bag.peek(), lit));
  }
  private change(next: Satchel): void {
    if (!this.leads) return;
    this.keep(next);
    this.lay();
  }
  pick(id: number): void {
    this.sound.ui('pick');
    this.change({ ...this.bag.peek(), chosen: id });
  }
  sky(weather: WeatherId | null): void {
    this.sound.ui('pick');
    this.change({ ...this.bag.peek(), weather });
  }
  /** Lays sparks into the altar, or takes them out again. */
  stake(sparks: boolean): void {
    if (sparks && progress.peek().sparks < STAKE) return;
    this.sound.ui('pick');
    this.change({ ...this.bag.peek(), sparks });
  }
  module(module: ModuleId): void {
    this.sound.ui('pick');
    this.change({ ...this.bag.peek(), module });
  }
  /** Lays a seal beside the stone, or takes it away again. */
  seal(id: SealId): void {
    const { seals } = this.bag.peek();
    this.sound.ui('pick');
    this.change({ ...this.bag.peek(), seals: SEALS.filter((s) => (s === id) !== seals.includes(s)) });
  }
  carve(): void {
    this.sound.ui('gift');
    this.change(carve(this.bag.peek()));
  }
  forge(): void {
    const was = this.bag.peek();
    const next = reforge(was, was.chosen);
    if (next === was) return;
    this.sound.ui('gift');
    this.change(next);
  }
  preset(id: PresetId): void {
    this.sound.ui('pick');
    this.change({ ...this.bag.peek(), config: { ...PRESETS[id] } });
  }
  knob(id: Knob, v: number): void {
    const { config } = this.bag.peek();
    this.change({ ...this.bag.peek(), config: { ...config, [id]: v } });
  }
  light(): void {
    if (!this.leads) return;
    if (this.bag.peek().module === 'night') {
      if (this.state.peek().role !== 'solo') return;
      this.sound.ui('start');
      this.lock(false);
      return this.o.night('');
    }
    const lit = !this.state.peek().desk.lit;
    this.sound.ui(lit ? 'start' : 'back');
    this.lay(lit);
    this.over.value = null;
    this.controls.clear();
    this.lock(true);
  }
  private depart(): void {
    const { stone } = this.state.peek().desk;
    // Sparks burn too. Whoever has none left goes without the deck.
    if (this.bag.peek().sparks) {
      if (!burnSparks(STAKE)) this.change({ ...this.bag.peek(), sparks: false });
      this.keep({ ...this.bag.peek(), sparks: false });
    }
    // It burns on the way in.
    this.keep(take(this.bag.peek(), stone.id));
    this.party.travel(stone);
    this.lay();
  }

  set(more: Partial<Pick<Satchel, 'shake' | 'numbers' | 'auto' | 'feel'>>): void {
    this.keep({ ...this.bag.peek(), ...more });
  }

  /* ------------------------------------------------------------ keys and gamepads */

  private press(e: KeyboardEvent): void {
    if (this.grab) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return void (e.repeat || this.grab(e.code === 'Escape' ? null : e.code || 'Unidentified'));
    }
    // On the way through the television there is nothing to press.
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key) || document.documentElement.hasAttribute('data-tube')) return;
    e.stopImmediatePropagation();
    const field = (e.target as HTMLElement).closest?.<HTMLInputElement>('input');
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!e.repeat && performance.now() - this.freed > TWICE) this.back();
      return;
    }
    const dir = ARROWS[e.key];
    if (field && !(dir === 'up' || dir === 'down')) return;
    if (this.chooses(e)) return;
    if (this.playing) {
      if (!this.controls.ours(e.code)) return;
      e.preventDefault();
      return void this.controls.key(e.code, true);
    }
    const over = this.over.peek();
    const page = pageOf(over);
    if (page) {
      const { desk } = this;
      desk.by.value = 'keys';
      if (!desk.spot.peek()) desk.look(pointed(document.activeElement?.getAttribute('data-spot')));
      if (desk.key(e.code, page, handling.peek().binds, e.repeat)) {
        e.preventDefault();
        if (over === 'bag' && (e.code === 'KeyZ' || e.code === 'KeyC')) this.booth.turn = e.code === 'KeyZ' ? -1 : 1;
        return;
      }
    }
    if (!e.repeat && over && SHUTS[over]?.some((a) => handling.peek().binds[a].includes(e.code))) {
      e.preventDefault();
      return this.back();
    }
    if (!dir) return;
    e.preventDefault();
    this.walk(dir);
  }
  /** While cards lie there the keys mean them: all that move and take where the world waits, only arrows, Enter and numbers in a fight that goes on. */
  private chooses(e: KeyboardEvent): boolean {
    const over = this.over.peek();
    const c = this.watch.choice.peek();
    const ways = over === 'path';
    if (!ways && (!c || (over && over !== 'choice'))) return false;
    // A button beside the cards that has the focus is pressed by Enter as everywhere.
    if (over && e.key === 'Enter' && !(document.activeElement as HTMLElement | null)?.matches('.ic-card')) return false;
    const to = cardKey(ways ? 2 : c!.list.length, e.code, handling.peek().binds, !!over, !ways && c!.of === 'scrap');
    if (!to) return false;
    e.preventDefault();
    if (typeof to === 'object' && 'by' in to) this.lean(to.by);
    else if (!e.repeat) this.deal(to);
    return true;
  }
  private deal(to: Exclude<Deal, { by: number }>): void {
    if (this.over.peek() !== 'path') return this.take(to === 'take' ? this.watch.at.peek() : to.take);
    if (this.clock - this.opened > DEAF) this.choose(pathsOf(this.cls.peek())[to === 'take' ? this.fork.peek() : to.take]!);
  }
  private lean(by: -1 | 1): void {
    if (this.over.peek() === 'path') this.fork.value = 1 - this.fork.peek();
    else this.watch.turn(by);
    this.sound.ui('move');
  }
  private release(e: KeyboardEvent): void {
    if (e.code === 'KeyZ' || e.code === 'KeyC') this.booth.turn = 0;
    this.controls.key(e.code, false);
    // A button that had the focus is not pressed by the roll.
    if (this.playing && this.controls.ours(e.code)) e.preventDefault();
  }

  private walk(dir: Dir): void {
    // What lies in a closed fold has a size, but nobody can get there.
    const root = this.box?.querySelector('[data-modal]') ?? this.box?.querySelector('[data-over]') ?? this.box?.querySelector('[data-page]');
    const all = [...(root?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), summary') ?? [])].filter((el) => el.getClientRects().length && (el.checkVisibility?.() ?? true));
    if (!all.length) return;
    const boxes = all.map((el) => {
      const { x, y, width: w, height: h } = el.getBoundingClientRect();
      return { x, y, w, h };
    });
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = all[at < 0 ? max(0, all.findIndex((el) => el.dataset.start !== undefined)) : nextFocus(boxes, at, dir)];
    if (!to || to === document.activeElement) {
      // A page with nothing more to press is only read: it rolls.
      if (dir === 'up' || dir === 'down') root?.scrollBy({ top: dir === 'down' ? 140 : -140 });
      return;
    }
    this.sound.ui('move');
    to.focus({ focusVisible: true } as FocusOptions);
  }
  /** A gamepad moves the slider it is on, as the arrows of the keyboard do. */
  private slides(dir: Dir): boolean {
    const at = document.activeElement;
    if (!(at instanceof HTMLInputElement) || at.type !== 'range' || (dir !== 'left' && dir !== 'right')) return false;
    if (dir === 'left') at.stepDown();
    else at.stepUp();
    at.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  /** One thing is chosen at a time, whether by keys or by the mouse. */
  private hover(at: HTMLElement): void {
    const to = at.closest<HTMLElement>('button:not(:disabled), summary');
    const now = document.activeElement;
    if (!to || to === now || now?.matches('input[type=text]') || !to.closest('[data-page], [data-over]')) return;
    this.sound.ui('move');
    to.focus({ preventScroll: true });
  }
  private pad(): void {
    const pads = pluggedIn();
    if (!pads.some(Boolean)) return;
    const pressed = this.pads.look(pads);
    // In the world the buttons belong to the hero, and ./controls.ts asks for them.
    if (this.playing) return this.padChoice(pads);
    if (this.grab && pressed.length) return this.grab(null);
    if (pageOf(this.over.peek())) this.padPage(pads, pressed.length > 0);
    for (const key of pressed) {
      if (key === 'back' || (key === 'pause' && this.over.peek() === 'pause')) this.back();
      else if (key === 'ok') (document.activeElement as HTMLElement | null)?.click();
      else if (key !== 'pause' && !this.slides(key)) this.walk(key);
    }
  }

  /** On the pages of the hero: the shoulders leaf, X breaks up, Y keeps, the right trigger lays open, the right stick turns the hero. */
  private padWas = 0;
  private padPage(pads: readonly (Gamepad | null)[], pressed: boolean): void {
    const { desk, booth } = this;
    const down = (i: number): boolean => pads.some((p) => p?.buttons[i]?.pressed);
    const now = [2, 3, 4, 5, 7].reduce((n, i) => n | (down(i) ? 1 << i : 0), 0);
    const hit = (i: number): boolean => !!(now & ~this.padWas & (1 << i));
    if (pressed || now) desk.by.value = 'pad';
    const page = pageOf(this.over.peek())!;
    if (hit(4) || hit(5)) desk.turn(page, hit(5) ? 1 : -1);
    else if (page === 'bag') {
      if (hit(2)) desk.deed('break');
      if (hit(3)) desk.deed('keep');
      if (hit(7)) desk.deed('more');
      const x = pads.reduce((n, p) => (Math.abs(p?.axes[2] ?? 0) > Math.abs(n) ? p!.axes[2]! : n), 0);
      if (Math.abs(x) > 0.2) booth.turn = x;
      else if (desk.by.peek() === 'pad') booth.turn = 0;
    }
    this.padWas = now;
  }

  /** With friends the fight goes on while one chooses: the cross leans to a card, and the button for the hand takes it. */
  private padHeld = '';
  private padChoice(pads: readonly (Gamepad | null)[]): void {
    const down = (i: number): boolean => pads.some((p) => p?.buttons[i]?.pressed);
    const now = !this.watch.choice.peek() ? '' : down(14) ? 'left' : down(15) ? 'right' : down(2) ? 'take' : '';
    if (now && now !== this.padHeld) {
      if (now === 'take') this.take(this.watch.at.peek());
      else this.lean(now === 'left' ? -1 : 1);
    }
    this.padHeld = now;
  }

  /* ------------------------------------------------------------ the party */

  private changed(s: State): void {
    const was = this.state.peek();
    this.state.value = s;
    this.address(s.code && !s.joining ? s.code : null);
    this.heroes.value = s.mates.filter((m) => m.here).map(({ seat, cls, name }) => ({ id: seat, cls, name }));
    const own = s.mates.find((m) => m.seat === s.seat);
    if (own) this.cls.value = own.cls;
    for (const m of s.mates) if (!was.mates.some((q) => q.cls === m.cls)) this.fetch(m.cls);
    if (s.role === 'guest' && !s.joining && this.page.peek() === 'join') {
      this.page.value = 'play';
      this.away = 0;
      this.sound.ui('ready');
    }
    if (s.role === 'host' && s.mates.length > was.mates.length && was.role === 'host') this.sound.ui('ready');
  }

  private fail(why: Fate): void {
    if (why === 'night') return this.o.night(vatraCodeIn(this.code.peek()));
    this.trouble.value = why;
    this.owed = null;
    this.sound.ui('back');
    // The own sanctuary stays when only the door to it did not open.
    if (this.party.realm) return this.open('friends');
    this.lock(false);
    this.page.value = 'join';
    this.away = 1;
    this.party.solo();
  }

  /** Whose health stands at the top of the screen, so that it need not stand over the head too. */
  private high = -1;

  private say(text: string): void {
    this.line.value = text;
    this.said = this.clock;
  }

  /* ------------------------------------------------------------ the loop */

  private readonly run = (now: number): void => {
    this.frame = requestAnimationFrame(this.run);
    const { fps } = perf.plan.peek();
    const own = this.stage?.grade.fps ?? null;
    this.pace.limit = own === null ? fps : own || 'max';
    if (!this.pace.pass(now)) return;
    const ms = now - this.last;
    this.last = now;
    perf.onFrame(ms, this.pace.limit);
    this.pad();
    this.tick(ms / 1000);
    this.gauge.frame(ms, this.calls_);
  };

  private readonly calls_ = (): number => this.stage?.info.calls ?? 0;

  /** One picture. */
  tick(real: number): void {
    const { party, stage, show, eye, controls } = this;
    const dt = min(LONGEST, real);
    this.clock += dt;
    const r = this.shown;
    if (!r || r !== party.realm || !stage || !show) return void party.frame(real, inputOf(REST, { id: -1, ...(party.realm?.place.start ?? { x: 0, y: 0, z: 0 }) }, 0));
    const h = r.hero(party.seat);
    const playing = this.playing;
    controls.weaves = h?.cls === 'weaver';
    let wish = playing ? controls.read(dt) : REST;
    const { wide } = stage;
    if (eye.tps) eye.look(wish.lookX, wish.lookY);
    this.aim = h ? aimOf(r.place, eye, h, r.foes, wish, wide, r.place.hangings.length ? shootable(r) : undefined) : null;
    if (h && playing) wish = this.itself(r, h, wish);
    const hand = handling.peek();
    const input = inputOf(wish, this.aim ?? { id: -1, ...r.place.start }, eye.forward, hand);
    if (!this.still) {
      this.alpha = party.frame(real, input);
      // By the real time: with few pictures a second the way out would take longer than it says.
      this.ways(r, min(1, real));
      // The way out may have changed the place just now. In a drift the next one stands there already.
      if (r !== party.realm) return this.shown === party.realm ? this.tick(0) : undefined;
    }
    this.hand.step(r, party.seat, ledger.peek().gear, (id) => party.takes(id));
    if (this.hand.full && this.clock - this.crammed > FULL) {
      this.crammed = this.clock;
      this.say(gear.peek().full);
    }
    const news = party.news();
    const quiet = calm.peek();
    stage.calm = quiet;
    const bag = this.bag.peek();
    stage.seen = bag.feel.seen;
    show.cast.feel = bag.feel;
    const sight: Sight = { me: party.seat, aim: playing ? this.aim : null, plan: h && playing ? this.planned(h, wish) : null, open: this.gate.open, calm: quiet, numbers: bag.numbers, top: this.high };
    show.news(r, news, sight);
    if (h) {
      const { alpha: a } = this;
      const seen: Seen = { x: h.ox + (h.x - h.ox) * a, y: h.oy + (h.y - h.oy) * a, z: h.oz + (h.z - h.oz) * a, yaw: h.yaw, vx: h.vx, vz: h.vz, fast: h.sprinting || h.thrown > 0, air: !h.grounded, m: h.m };
      show.cast.beat(h.id, seen);
      eye.update(r.place, seen, this.aim ?? h, dt, { calm: quiet || !bag.shake, wide, bob: quiet ? 0 : bag.feel.bob, lag: bag.feel.lag, fov: hand.fov, arm: hand.arm });
    }
    this.view(r, dt);
    stage.glow = glow.peek();
    const { booth } = this;
    const bagged = this.over.peek() === 'bag';
    if (bagged && h) booth.feel(h, r.level, dt);
    // While the bag is open nobody sees the world: one hero is drawn in its place.
    if (!bagged || !h || !booth.draw(stage, (this.desk.mate.peek() !== null && r.hero(this.desk.mate.peek()!)) || h, r.level, r.run.loop, dt, quiet)) {
      booth.ready(stage);
      show.draw(r, this.alpha, dt, sight);
    }
    this.hearing(r, h ?? null, news);
    if (h) this.follow(r, h, news, dt);
  }

  /** The ground skill whose landing is shown. Behind the shoulder one never sees the ground at one's feet, so there it is shown before the button goes down. */
  private planned(h: Hero, w: Wish): Slot | null {
    const lands = (slot: Slot): boolean => onGround(kit(h, slot));
    if (h.m.act && lands(h.m.act.slot)) return h.m.act.slot;
    for (const slot of ['special', 'heavy', 'primary'] as const) if (w[slot] && lands(slot)) return slot;
    if (!this.eye.tps) return null;
    if (lands('primary')) return 'primary';
    return lands('heavy') && h.cool.heavy <= 0 ? 'heavy' : null;
  }

  /** The arm that strikes by itself does so only while the hands want nothing else. Behind the shoulder it takes whom one looks at. */
  private itself(r: Realm, h: Hero, w: Wish): Wish {
    if (!this.bag.peek().auto || w.primary || w.heavy || w.special || h.down) return w;
    const reach = kit(h, 'primary').reach + EARLY;
    const { aim } = this;
    if (!this.eye.tps) {
      const at = autoAim(r.place, h, r.foes, reach);
      if (!at) return w;
      this.aim = at;
    } else if (!aim || aim.id < 0 || hypot(aim.x - h.x, aim.z - h.z) > reach) return w;
    return { ...w, primary: true };
  }

  /** The dead of the realm that is played now, and when it was last asked which recordings it needs. */
  private throats: { of: Realm; ears: Throats; asked: number } | null = null;

  private hearing(r: Realm, h: Hero | null, news: readonly News[]): void {
    const { sound, eye, stage } = this;
    const { seat } = this.party;
    const me = h ?? r.place.start;
    const yaw = eye.above > 0.5 ? eye.forward : eye.yaw;
    if (this.throats?.of !== r) this.throats = { of: r, ears: new Throats(), asked: -Infinity };
    const { throats } = this;
    const now = performance.now() / 1000;
    if (now - throats.asked > 1.5) {
      throats.asked = now;
      sound.need(sheetsFor(r.place, r.heroes.map((q) => q.cls), [...r.foes.map((f) => f.kind), ...r.course.soon()]));
    }
    const ear = { x: me.x, y: me.y + 1.6, z: me.z };
    sound.walls((x, z) => hears(r.place, ear, x, z));
    sound.steps(takeSteps(), (s) => surfaceAt(r.place, s.x, s.z, r.zones, s.y), me, seat, yaw, this.bag.peek().feel.steps, (id) => r.hero(id)?.dress?.weight);
    sound.voices(throats.ears.hear(r.foes, news, me, now), me, yaw);
    sound.stand(r, h, calm.peek(), perf.tier.peek());
    sound.cues([...cuesOf(r, news, seat), ...this.purse.hear(r, me, now)], me, yaw);
    sound.beams(r.beams.map((b) => ({ el: b.el, x: b.from.x, z: b.from.z, own: b.id % 10 === seat })), me, yaw);
    const { biome, from } = r.place;
    if (r.mode === 'haven') sound.bed('hearth');
    else sound.bed(BiomeRegistry[biome].bed, from && BiomeRegistry[from].bed, stage?.mix ?? 0);
    sound.gust(gust(r.place, r.time).k);
  }

  private ways(r: Realm, dt: number): void {
    const { gate, party } = this;
    const haven = isHaven(r.place) ? r.place : null;
    gate.lit = haven ? party.desk.lit : r.ways.length > 0;
    const out: readonly Door[] = haven ? haven.portals : r.ways;
    const gone = gate.step(dt, r.heroes.filter((q) => !q.gone && !q.down), out);
    if (!gone || !this.leads || !party.live) return;
    if (haven) this.depart();
    else {
      this.sound.through(calm.peek());
      party.pass(gate.kind);
      this.lay();
    }
  }

  /** Behind the menu the picture goes slowly around the fire, and from there it comes down to the hero. */
  /** While the page of the altar is open the camera stands near it, looking down on the slab. */
  private beside = 0;
  private angle: number | null = null;
  private lookAt({ altar }: Haven, h: Hero | undefined): void {
    const { eye } = this;
    const k = soft(this.beside);
    // From the side one has come from, but past the hero.
    if (h && this.angle === null) this.angle = Math.atan2(h.z - altar.z, h.x - altar.x) + 0.72;
    const a = (this.angle ?? 0) + sin(this.clock * 0.09) * (calm.peek() ? 0 : 0.06);
    const at = { x: altar.x + cos(a) * NEAR, y: altar.y + 3.2, z: altar.z + sin(a) * NEAR };
    const n = hypot(NEAR, 1.95);
    const to = { x: (-cos(a) * NEAR) / n, y: -1.95 / n, z: (-sin(a) * NEAR) / n };
    for (const q of ['x', 'y', 'z'] as const) {
      eye.at[q] += (at[q] - eye.at[q]) * k;
      eye.way[q] += (to[q] - eye.way[q]) * k;
    }
    const l = hypot(eye.way.x, eye.way.y, eye.way.z) || 1;
    for (const q of ['x', 'y', 'z'] as const) eye.way[q] /= l;
    eye.fov += (46 - eye.fov) * k;
  }
  private view(r: Realm, dt: number): void {
    const menu = this.page.peek() !== 'play';
    this.away = menu ? 1 : max(0, this.away - dt / COMES);
    const here = isHaven(r.place) && !menu;
    this.beside = calm.peek() ? Number(this.over.peek() === 'altar') : min(1, max(0, this.beside + (this.over.peek() === 'altar' ? dt : -dt) / BESIDE));
    if (!this.beside) this.angle = null;
    if (here && this.beside > 0) this.lookAt(r.place as Haven, r.hero(this.state.peek().seat));
    if (this.away <= 0 || !isHaven(r.place)) return;
    const { eye } = this;
    const k = soft(this.away);
    const { altar } = r.place;
    const a = 1.18 + sin(this.clock * 0.07) * 0.2;
    const at = { x: altar.x + cos(a) * 13.5, y: 2.5 + sin(this.clock * 0.05) * 0.35, z: altar.z + sin(a) * 13.5 };
    // The fire stands to the right of the words, or under them on a phone.
    const side = (this.stage?.wide ?? 1) > 1 ? 4.3 : 0;
    const to = { x: altar.x - sin(a) * side, y: side ? 2.7 : 4.6, z: altar.z + cos(a) * side };
    const n = hypot(to.x - at.x, to.y - at.y, to.z - at.z);
    for (const q of ['x', 'y', 'z'] as const) {
      eye.at[q] += (at[q] - eye.at[q]) * k;
      eye.way[q] += ((to[q] - at[q]) / n - eye.way[q]) * k;
    }
    const l = hypot(eye.way.x, eye.way.y, eye.way.z) || 1;
    for (const q of ['x', 'y', 'z'] as const) eye.way[q] /= l;
    eye.fov += (44 - eye.fov) * k;
    if (menu) eye.above = 0;
  }

  /** Tells the page what has changed, and only that. */
  private follow(r: Realm, h: Hero, news: readonly News[], dt: number): void {
    this.when('phase', r.phase, () => (this.phase.value = r.phase));
    this.when('wave', String(r.course.now.wave), () => r.course.soon().forEach((k) => void this.stage?.need(k, roomFor(k)).catch(() => {})));
    for (const n of news) {
      if (n.e === 'level') this.say(hall.peek().hud.level(n.n));
      else if (n.e === 'hit' && n.by === h.id && r.mode === 'haven') this.meter.add(n.n, r.time);
      // That the portals are open stands on the board already.
      else if (n.e === 'sign' && n.what !== 'ways') this.say(n.what === 'hazard' && r.course.now.hazard ? modes.peek().hazards[r.course.now.hazard].join('. ') : signText(modes.peek(), n.what, n.n));
      else if (n.e === 'taken') {
        const what = this.hand.taken(n.id, n.by, h.id);
        if (what) this.pockets(what, h);
      } else if (n.e === 'altar') this.say(hall.peek().hud.risen);
      else if (n.e === 'path' && n.by === h.id) this.say(hall.peek().hud.walks(hall.peek().paths[n.path][0]));
      else if (n.e === 'shrine' && (n.s === 'won' || n.s === 'lost')) this.say(n.s === 'won' ? hall.peek().hud.lifted : hall.peek().hud.faded);
    }
    const { eye, box } = this;
    this.watch.follow(r, h, news, dt, { at: this.gate.at, open: this.gate.open > 0, lens: { at: eye.at, way: eye.way, fov: eye.fov, w: box?.clientWidth ?? 1, h: box?.clientHeight ?? 1, sees: this.stage?.sees }, touch: this.touch.peek() });
    this.offered();
    if (this.line.peek() && this.clock - this.said > STAYS) this.line.value = '';
    if (this.got.peek() && this.clock - this.got.peek()!.n > STAYS) this.got.value = null;
    this.heft.value = heftOf(h);
    this.spare.value = max(0, Math.round(h.boon.rolls));
    const call = this.calls.hear(news, h, h.id, this.clock);
    if (call) this.call.value = { what: call, n: this.clock };
    else if (this.call.peek() && this.clock - this.call.peek()!.n > CALLED) this.call.value = null;
    this.when('near', this.reach(r, h) ?? '', (near) => {
      this.near.value = (near || null) as Near | null;
      // Whoever was thrown away from the stone does not go on reading it.
      if (!near && this.over.peek() === 'path') this.close();
    });
    this.when('path', h.path ?? '', () => (this.path.value = h.path));
    this.when('curse', r.shrine?.state === 'on' ? String(Math.ceil(r.shrine.left)) : '', (s) => (this.curse.value = s ? Number(s) : null));
    this.when('going', this.gate.left === null ? '' : String(max(0, Math.ceil(this.gate.left))), (s) => (this.going.value = s ? Number(s) : null));
    this.when('down', String(h.down > 0), () => (this.down.value = h.down > 0));
    this.when('lives', String(r.portals), () => (this.lives.value = r.portals));
    const m = r.mode === 'haven' ? this.meter.at(r.time) : null;
    this.when('dps', m ? `${m.dps} ${m.sum}` : '', () => (this.tally.value = m));
    const foe = foremost(r.foes, this.aim?.id ?? -1);
    this.high = foe?.id ?? -1;
    this.when('foe', foe ? `${foe.id} ${foe.kind} ${foe.affix}` : '', () => (this.foe.value = foe && { kind: foe.kind as Target['kind'], keeper: foe.keeper, elite: foe.elite, affix: foe.affix }));
    if (foe) {
      this.pen.bar('foe', foe.hp / foe.max);
      this.pen.bar('jar', foe.broken > 0 ? foe.broken / BROKEN : foe.jar);
      this.pen.mark('jar', foe.broken > 0 ? 'broken' : 'fills');
    }
    const boss = !!foe && isBoss(foe.kind);

    if (r.phase === 'lost' && !this.sum.peek() && (this.lost += dt) > FALL) {
      this.party.bank('lost');
      this.sum.value = this.owed;
      this.owed = null;
      this.controls.clear();
      this.lock(false);
      this.over.value = 'end';
    }
    const elite = r.foes.some((f) => (f.elite || HEAVY.has(f.kind)) && f.act !== 'sleep' && f.kind !== 'dummy');
    const awake = r.foes.reduce((n, f) => n + (f.act !== 'sleep' && f.kind !== 'dummy' ? 1 : 0), 0);
    this.sound.mood(r.phase === 'won' && r.run.module !== 'drift' ? 'won' : r.phase === 'lost' ? 'lost' : r.mode === 'haven' ? 'menu' : boss ? 'morok' : elite ? 'champion' : 'night');
    this.sound.press(min(1, awake / 26));
    this.paint(r, h, dt);
  }

  /** Alone, a choice is a page of its own, and it comes and goes with what is offered. */
  private offered(): void {
    const over = this.over.peek();
    const c = this.watch.choice.peek();
    if (over === 'choice') {
      if (this.state.peek().role !== 'solo') this.over.value = null;
      else if (!c) this.over.value = null, this.controls.clear(), this.lock(true);
    } else if (c && !over && this.playing && this.state.peek().role === 'solo') {
      this.controls.clear();
      this.lock(false);
      this.sound.ui('ready');
      this.over.value = 'choice';
    }
  }

  private when(key: string, value: string, tell: (value: string) => void): void {
    if (this.keys[key] === value) return;
    this.keys[key] = value;
    tell(value);
  }

  private reach(r: Realm, h: Hero): Near | null {
    const { place, altar, shrine } = r;
    if (h.down) return null;
    if (!isHaven(place)) {
      const near = (q: { x: number; y: number; z: number }, d: number): boolean => hypot(q.x - h.x, q.z - h.z) < d && Math.abs(q.y - h.y) < 2;
      if (altar && !h.path && near(altar, TO_WAYS)) return 'path';
      return shrine?.state === 'idle' && r.phase === 'seek' && near(shrine, TO_SHRINE) ? 'shrine' : null;
    }
    if (h.y > 1.5) return null;
    if (hypot(place.altar.x - h.x, place.altar.z - h.z) < TO_ALTAR) return 'altar';
    if (hypot(place.forge.x - h.x, place.forge.z - h.z) < TO_FORGE) return 'forge';
    const i = place.pedestals.findIndex((q) => hypot(q.x - h.x, q.z - h.z) < TO_CLASS);
    return i < 0 ? null : CLASSES[i]!;
  }

  /** The numbers that change all the time go straight into the page. */
  private life = { n: -1, lang: '', text: '' };
  private paint(r: Realm, me: Hero, dt: number): void {
    const { pen, eye } = this;
    pen.text('level', hall.peek().hud.level(r.level));
    pen.text('way', me.path ? hall.peek().paths[me.path][0] : '');
    const life = Math.ceil(me.hp) * 65536 + Math.round(me.max);
    if (life !== this.life.n || lang.peek() !== this.life.lang) this.life = { n: life, lang: lang.peek(), text: `${amounts(me.hp, lang.peek())} / ${amounts(me.max, lang.peek())}` };
    pen.text('hpn', this.life.text);
    pen.text('ash', String(r.ash));
    pen.text('stones', String(r.stones.length));
    for (const h of r.heroes) {
      pen.bar(`hp${h.id}`, h.hp / h.max);
      pen.bar(`life${h.id}`, h.hp / h.max);
      pen.bar(`sh${h.id}`, h.shield / h.max);
      pen.bar(`xp${h.id}`, r.share);
      pen.mark(`hero${h.id}`, h.down ? 'down' : h.hp < h.max * 0.3 ? 'weak' : 'fine');
    }
    for (let i = 0; i < MAX_CHARGES + this.spare.peek(); i++) pen.bar(`roll${i}`, me.m.charges - i);
    for (let i = 0; i < SLOTS; i++) pen.mark(`weave${i}`, me.weave[i] ?? 'none');
    for (const el of ELEMENTS) pen.mark(`el${el}`, me.sparks >= 1 && me.weave.length < 3 ? 'ready' : 'wait');
    for (const slot of ['heavy', 'special'] as const) {
      const { cool } = kit(me, slot);
      pen.bar(slot, cool ? me.cool[slot] / cool : 0);
      pen.mark(slot, me.cool[slot] > 0 ? 'wait' : 'ready');
      pen.text(`${slot}s`, me.cool[slot] > 0.95 ? String(Math.ceil(me.cool[slot])) : '');
    }
    const { long, cool, cost } = PLANS[me.cls].gift;
    const free = me.path === 'infernalist';
    const full = me.gift > 0 ? (free ? 1 : me.gift / long) : min(free ? 1 : me.gauge / cost, me.rest > 0 ? 1 - me.rest / (long + cool) : 1);
    const gift = me.gift > 0 ? 'on' : canGive(me) ? 'ready' : 'wait';
    pen.bar('gauge', full);
    pen.mark('gauge', gift);
    pen.bar('gift', full);
    pen.mark('gift', gift);
    pen.mark('sure', flows(me) ? 'on' : 'off');
    for (const i of [0, 1] as const) {
      const n = Math.floor(me.flasks[i] + 1e-6);
      pen.text(`flask${i}n`, String(n));
      pen.mark(`flask${i}`, n ? 'ready' : 'wait');
    }
    pen.mark('reticle', this.aim && this.aim.id >= 0 ? 'on' : 'off');
    const ways = isHaven(r.place) ? (this.gate.lit ? r.place.portals : [r.place.altar]) : r.ways;
    this.chart.draw(this.map.current, r, me.id, eye.forward, dt, ways);
    // The mark in the middle comes and goes with the view, and not with the button.
    pen.bar('reticles', this.stage?.mask.view.reticle ?? 0);
    if (!eye.tps) return;
    const half = Math.atan(Math.tan((eye.fov * Math.PI) / 360) * (this.stage?.wide ?? 1.6)) * 0.92;
    paintRing(this.ring.current, threats({ x: me.x, z: me.z, yaw: eye.yaw, half }, perils(r, me)), this.clock, calm.peek());
  }
}
