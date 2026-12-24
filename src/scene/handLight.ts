import { Color, Vector3, type Quaternion } from 'three';
import { BOARD, type Panel, type PropKind } from './boards';
import { markOf, type Highlight } from './highlight';
import { THEME, type ThemeId } from './palette';

/**
 * The light on the player's own cards. It comes from the table that is on the screen: where its main lamp stands, what
 * glows to the left and to the right of it, the air above and the floor below, and the colour in play that shines up from the
 * ring. The glow slider has no say here: it belongs to the table (see show.ts).
 */
export interface ActiveSceneLightingContext {
  /** Main lamp: its colour and the direction towards it, in the world. */
  key: string;
  from: readonly [number, number, number];
  /** What fills the shade: from above, from below, and how much of it there is. */
  air: string;
  floor: string;
  ambient: number;
  /** What catches the edges of the cards, from the left and from the right. */
  rims: readonly [string, string];
  /** The colour in play. */
  bounce: string;
  /** 0 burns steadily, 1 is a candle in a draught. */
  flicker: number;
}

/** Tables lit by fire. */
const FLAME: Partial<Record<PropKind, number>> = { candles: 1, campfire: 0.8, lanterns: 0.25, afloat: 0.15, lamp: 0.2 };

const chroma = (hex: string): number => {
  const c = new Color(hex).getHex();
  const [r, g, b] = [c >> 16, (c >> 8) & 255, c & 255];
  return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
};

/** The most colourful lamp on one side of the room. Where that side has only white, the one behind the table. */
function rimOf(panels: readonly Panel[], side: number): string {
  const strong = (list: readonly Panel[]): Panel | undefined => [...list].sort((a, b) => b[1] * chroma(b[0]) - a[1] * chroma(a[0]))[0];
  const near = strong(panels.filter((p) => p[4][0] * side > 0));
  return (near && chroma(near[0]) > 0.1 ? near : (strong(panels.filter((p) => p[4][0] === 0)) ?? near ?? panels[0]!))[0];
}

/** `suit` is the colour in play, or null while there is none. */
export function sceneLight(theme: ThemeId, suit: number | null): ActiveSceneLightingContext {
  const { room, sky, props, rims } = BOARD[theme];
  const { key, idle, suits } = THEME[theme];
  const [x, y, z] = room.panels[0]![4];
  const far = Math.hypot(x, y, z);
  return {
    key,
    from: [x / far, y / far, z / far],
    air: sky[0],
    floor: sky[1],
    ambient: sky[2],
    rims: rims ?? [rimOf(room.panels, -1), rimOf(room.panels, 1)],
    bounce: (suits[suit ?? -1] ?? idle).line,
    flicker: FLAME[props] ?? 0,
  };
}

/* ------------------------------------------------------------ on the GPU */

/** Shared by the hand's card material and by the light around the cards. */
export const handUniforms = {
  /** Towards the main lamp, as the camera sees it. */
  uKeyDir: { value: new Vector3(-0.5, 0.4, 0.8) },
  uKeyTint: { value: new Color() },
  uAirTint: { value: new Color() },
  uFloorTint: { value: new Color() },
  uRimL: { value: new Color() },
  uRimR: { value: new Color() },
  uBounce: { value: new Color() },
  /** Fire in a draught, around 1. */
  uFlame: { value: 1 },
  /** Light around playable cards, and how much of it comes and goes. */
  uHalo: { value: 0 },
  uPulse: { value: 0 },
};

/** A colour of light as a tint for print: as bright as white, and pale enough to leave every card its own colour. */
function tint(hex: string, how: number, out: Color): Color {
  out.set(hex);
  const top = Math.max(out.r, out.g, out.b, 0.001);
  return out.setRGB(1 + (out.r / top - 1) * how, 1 + (out.g / top - 1) * how, 1 + (out.b / top - 1) * how);
}

/** A colour of light for an edge: full strength, never white. */
function edge(hex: string, out: Color): Color {
  out.set(hex);
  return out.multiplyScalar(1 / Math.max(out.r, out.g, out.b, 0.001));
}

const TINTS = ['uKeyTint', 'uAirTint', 'uFloorTint', 'uRimL', 'uRimR', 'uBounce'] as const;

/** Leads the light on the hand towards that of the table, and holds it there while the fire flickers. */
export class HandLight {
  private context = sceneLight('arena', null);
  private readonly to = Object.fromEntries(TINTS.map((k) => [k, new Color()])) as Record<(typeof TINTS)[number], Color>;
  private readonly dir = new Vector3();
  private fresh = true;

  /** `eye` is how the camera is turned. */
  set(context: ActiveSceneLightingContext, eye: Quaternion): void {
    this.context = context;
    const { to } = this;
    tint(context.key, 0.5, to.uKeyTint);
    tint(context.air, 0.5, to.uAirTint);
    tint(context.floor, 0.16, to.uFloorTint);
    edge(context.rims[0], to.uRimL);
    edge(context.rims[1], to.uRimR);
    edge(context.bounce, to.uBounce);
    this.dir.set(...context.from).applyQuaternion(eye.clone().invert());
  }

  update(dt: number, time: number, highlight: Highlight, calm: number): void {
    // A new table is lit its own way at once; a new colour in play washes over.
    const a = this.fresh ? 1 : 1 - Math.exp(-dt * 9);
    this.fresh = false;
    for (const k of TINTS) handUniforms[k].value.lerp(this.to[k], a);
    handUniforms.uKeyDir.value.lerp(this.dir, a).normalize();
    const draught = Math.sin(time * 9.1) * 0.5 + Math.sin(time * 14.7 + 2.1) * 0.3 + Math.sin(time * 3.7) * 0.4;
    handUniforms.uFlame.value = 1 + this.context.flicker * 0.22 * draught * (1 - calm);
    const mark = markOf(highlight, calm);
    const b = 1 - Math.exp(-dt * 12);
    handUniforms.uHalo.value += (mark.halo - handUniforms.uHalo.value) * b;
    handUniforms.uPulse.value = mark.pulse;
  }
}
