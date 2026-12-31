import { ClampToEdgeWrapping, LinearFilter, NoColorSpace, RepeatWrapping, TextureLoader, Vector3, Vector4, type Texture } from 'three';
import { BASE } from '../rendering/store';
import { RISE, CELL, FLOOR, type BiomeId, type Place } from '../world/plan';
import type { Rgb } from './fx';
import { LOOKS, sunWay } from './looks';

/** What can stand at the horizon. The numbers are those of `yonder` in glsl-sky.ts. */
export const YONDER = { none: 0, mountains: 1, conifers: 2, crowns: 3, cliffs: 4, needles: 5, ruins: 6, roofs: 7, dunes: 8, ice: 9, islands: 10, burnt: 11 } as const;
/** What it is, how many metres away, how high, and how much air is before it. The nearest comes first. */
type Row = readonly [what: keyof typeof YONDER, at: number, high: number, haze: number];
interface Vista {
  hue: Rgb;
  rows: readonly [Row, Row, Row];
  /** How hard, how colourful and how bright the scanned clouds are here. */
  clouds: Rgb;
  scan?: Scan;
  /** Gas between the stars, the dark star, light of the north, rays from behind the clouds. */
  wonder?: readonly [number, number, number, number];
}
export const VISTAS: Partial<Record<BiomeId, Vista>> = {
  pinewood: { hue: [0.10, 0.15, 0.18], rows: [['conifers', 96, 26, 0.18], ['conifers', 165, 52, 0.45], ['mountains', 330, 120, 0.62]], clouds: [1.35, 0.4, 0.95], scan: 'veil' },
  jungle: { hue: [0.16, 0.26, 0.12], rows: [['crowns', 92, 34, 0.30], ['crowns', 160, 60, 0.58], ['mountains', 330, 150, 0.70]], clouds: [1.1, 0.35, 0.95], scan: 'pale', wonder: [0, 0, 0, 0.3] },
  ashwood: { hue: [0.20, 0.13, 0.10], rows: [['burnt', 92, 26, 0.25], ['burnt', 160, 46, 0.52], ['mountains', 330, 110, 0.70]], clouds: [1.15, 0.55, 0.9], scan: 'dusk', wonder: [0, 0, 0, 0.6] },
  citadel: { hue: [0.34, 0.27, 0.20], rows: [['ruins', 105, 38, 0.32], ['ruins', 180, 64, 0.58], ['mountains', 340, 120, 0.60]], clouds: [1.2, 0.5, 0.95], scan: 'low', wonder: [0, 0, 0, 0.6] },
  canals: { hue: [0.24, 0.19, 0.20], rows: [['roofs', 100, 32, 0.30], ['roofs', 175, 50, 0.56], ['mountains', 340, 80, 0.66]], clouds: [1.15, 0.6, 0.95], scan: 'dusk', wonder: [0, 0, 0, 0.4] },
  coast: { hue: [0.115, 0.125, 0.13], rows: [['needles', 118, 50, 0.14], ['needles', 200, 78, 0.42], ['cliffs', 330, 112, 0.50]], clouds: [1.5, 0.35, 1.05], scan: 'storm', wonder: [0, 0, 0, 1.1] },
  dunes: { hue: [0.52, 0.34, 0.20], rows: [['dunes', 110, 32, 0.25], ['dunes', 190, 62, 0.50], ['mountains', 340, 90, 0.60]], clouds: [1.2, 0.5, 0.95], scan: 'low', wonder: [0, 0, 0, 0.4] },
  glacier: { hue: [0.34, 0.42, 0.52], rows: [['ice', 120, 40, 0.22], ['ice', 205, 76, 0.42], ['ice', 340, 128, 0.62]], clouds: [1.2, 0.35, 1.0], scan: 'pale', wonder: [0, 0, 0.55, 0.3] },
  astral: { hue: [0.16, 0.13, 0.24], rows: [['islands', 105, 52, 0.20], ['islands', 190, 96, 0.42], ['none', 300, 1, 1]], clouds: [1, 0, 1], wonder: [1, 1, 0, 0] },
};
/** Scans of real clouds, public/textures/vatra/sky/<name>.webp: where the sun stood in them, as a part of the way around and in degrees, and how bright they are low over the ground against the plain sky there. The first two are also in art/assetManifest.ts. */
const SCANS = { storm: [0.611, 54.5, 0.46], dusk: [0.655, 3.5, 1.63], low: [0.614, 19, 1.75], pale: [0.618, 3.7, 0.94], veil: [0.62, 23.7, 1.16] } as const;
type Scan = keyof typeof SCANS;
/** So many scans of clouds are kept. One is 5 MB on the card. */
const KEPT = 2;
const DEG = Math.PI / 180;

/** Which clouds hang over a land and what stands at its horizon. Fades over by itself when the land changes. */
export class Skies {
  readonly uniforms = {
    uVault: { value: null as Texture | null, enter: (lands: readonly [BiomeId, BiomeId], mix: number, place: Place, fresh: boolean): void => this.enter(lands, mix, place, fresh) },
    uVaultK: { value: new Vector4(0, 1, 1, 0) },
    uVaultC: { value: new Vector3(1, 1, 1) },
    uFar: { value: [new Vector4(), new Vector4(), new Vector4()] },
    uFarAt: { value: new Vector4() },
    uFarHue: { value: new Vector4() },
    uWonder: { value: new Vector4() },
  };
  private readonly maps = new Map<Scan, { map: Texture | null; last: number; done?: Promise<void> }>();
  private clock = 0;
  private at: Place | null = null;
  private shown: BiomeId | null = null;
  private there = 0;

  /** `scans`: whether this tier fetches pictures of clouds at all. */
  constructor(private readonly scans: boolean, private readonly fetch: (url: string) => Promise<Texture> = (url) => new TextureLoader().loadAsync(url)) {}

  /** Behind the loading screen: the clouds of the first of these lands that has any. Never fails, for without them a sky is painted. */
  async come(lands: readonly BiomeId[]): Promise<void> {
    const name = this.scans ? lands.map((l) => VISTAS[l]?.scan).find((n) => n) : undefined;
    if (!name) return;
    this.scan(name);
    await this.maps.get(name)?.done;
  }

  /** Once a frame while there is a sky. mix: 0 one is in the first land, 1 in the second. */
  enter(lands: readonly [BiomeId, BiomeId], mix: number, place: Place, fresh: boolean): void {
    const [a, b] = lands;
    // A hall has no sky of its own: from inside of it one sees that of the other land.
    const want = VISTAS[mix > 0.5 ? b : a] ? (mix > 0.5 ? b : a) : mix > 0.5 ? a : b;
    const v = VISTAS[want];
    const u = this.uniforms;
    if (this.at !== place) {
      this.at = place;
      u.uFarAt.value.set((place.w * CELL) / 2, low(place), (place.d * CELL) / 2, 0);
    }
    const both = a !== b && VISTAS[a] && VISTAS[b];
    if (v) u.uFarHue.value.w = Math.min(1, (0.35 * v.rows[0][1]) / (Math.hypot(place.w, place.d) * CELL * 0.5));
    const part = both ? Math.min(1, Math.abs(mix - 0.5) * 2.2) : 1;
    u.uFarAt.value.w = v ? part : 0;
    if (!v) {
      u.uVaultK.value.w = 0;
      return;
    }
    if (this.shown !== want) {
      this.shown = want;
      this.there = 0;
      v.rows.forEach(([what, at, high, haze], i) => u.uFar.value[i]!.set(YONDER[what], at, high, haze));
      u.uFarHue.value.set(...v.hue, 1);
      u.uVaultC.value.set(...v.clouds);
      u.uWonder.value.set(...(v.wonder ?? ([0, 0, 0, 0] as const)));
    }
    const name = this.scans ? v.scan : undefined;
    const map = name ? this.scan(name) : null;
    this.there = map ? (fresh ? 1 : Math.min(1, this.there + 0.03)) : 0;
    u.uVault.value = map;
    u.uVaultK.value.w = this.there * part;
    if (!map || !name) return;
    const [at, up, even] = SCANS[name];
    // What fades into the air has the colour of the plain sky. Clouds much darker or brighter than that would show its outline.
    u.uVaultC.value.z = v.clouds[2] * even ** (-0.6 * v.clouds[0]);
    const way = sunWay(LOOKS[want]);
    const here = Math.asin(way[1]);
    u.uVaultK.value.x = at - Math.atan2(way[2], way[0]) / (2 * Math.PI);
    u.uVaultK.value.y = here;
    // A sun that hung much lower there would be drawn out to twice its size here.
    u.uVaultK.value.z = Math.min(here * 1.5, Math.max(here * 0.6, up * DEG));
  }
  private scan(name: Scan): Texture | null {
    const has = this.maps.get(name);
    if (has) {
      has.last = ++this.clock;
      return has.map;
    }
    const slot: { map: Texture | null; last: number; done?: Promise<void> } = { map: null, last: ++this.clock };
    this.maps.set(name, slot);
    for (const [n, q] of this.maps) if (this.maps.size > KEPT && n !== name && q.map !== this.uniforms.uVault.value) {
      q.map?.dispose();
      this.maps.delete(n);
    }
    slot.done = this.fetch(`${BASE}textures/vatra/sky/${name}.webp`).then((map) => {
      if (this.maps.get(name) !== slot) return map.dispose();
      map.colorSpace = NoColorSpace;
      map.wrapS = RepeatWrapping;
      map.wrapT = ClampToEdgeWrapping;
      map.generateMipmaps = false;
      map.minFilter = map.magFilter = LinearFilter;
      slot.map = map;
    }, () => undefined);
    return null;
  }
  dispose(): void {
    for (const q of this.maps.values()) q.map?.dispose();
    this.maps.clear();
    this.uniforms.uVault.value = null;
  }
}
/** The height of the lowest floor: there the horizon stands. */
function low(p: Place): number {
  let y = Infinity;
  for (let c = 0; c < p.kind.length; c++) if (p.kind[c] === FLOOR) y = Math.min(y, p.level[c]! * RISE);
  return Number.isFinite(y) ? y : 0;
}
