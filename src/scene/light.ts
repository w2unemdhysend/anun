import { CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor, Vector3 } from 'three';

/** How fast the arrows on the table go round, in radians a second. */
export const PACE = 0.55;

/**
 * Numbers every shader shares by reference. Changing them never rebuilds a material:
 * the arena eases them towards the player's settings and all light in the scene follows.
 */
export const light = {
  /** 0 = no glow, bloom or reflections at all, 1 = full. */
  uGlowK: { value: 1 },
  /** 0 = the full show, 1 = Eye-Comfort: steady light, no flashes. */
  uCalm: { value: 0 },
  /** 1 while the scene is drawn into film (see film.ts) and not straight to the screen. */
  uFilm: { value: 0 },
  /** How much brighter than white a light is. Only film can hold more than 1. */
  uHdr: { value: 1 },
  /**
   * How far the arrows have gone round, in radians: it grows while the game goes clockwise and shrinks while it goes the other
   * way. Whatever goes round something follows this and not the clock, so the whole place shows whose turn comes next.
   * Factors on it have no more than three decimals: then nothing jumps when it starts over after hours of play.
   */
  uTurn: { value: 0 },
  /** Which way they go right now: 1, -1, and everything between while they swing round. Fish and birds steer by it. */
  uHeading: { value: 1 },
  /** The shape of the table, see outline.ts. */
  uForm: { value: 0 },
  /** How far out the rail reaches, in x and z, and how high it is. */
  uRail: { value: new Vector3(6, 4, 0.2) },
  /** Where the pointer touches the ground around the table, and how much of a touch it is. */
  uTouch: { value: new Vector3() },
};

/** Exposure of the whole scene, the same with and without film. */
export const EXPOSURE = 1.1;
/** Brightness of a drawn light in film: well above the bloom threshold, so lamps spill over and lit wood does not. */
export const HDR = 2.6;

/**
 * three.js' ACES curve and its exact inverse. Prints (cards, emoji) must reach the screen in the colours they were drawn
 * in, so they are developed backwards before they go onto the film.
 */
export const FILM = /* glsl */ `
vec3 film(vec3 c) {
  c *= ${(EXPOSURE / 0.6).toFixed(5)};
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c;
  return clamp(c, 0.0, 1.0);
}`;
export const UNFILM = /* glsl */ `
vec3 unfilm(vec3 c) {
  c = mat3(0.643038, 0.059269, 0.005962, 0.311187, 0.931436, 0.063929, 0.045775, 0.009295, 0.930118) * min(c, vec3(0.93));
  vec3 q = 1.0 - 0.983729 * c, h = 0.0245786 - 0.4329510 * c;
  c = (sqrt(h * h + 4.0 * q * (0.000090537 + 0.238081 * c)) - h) / (2.0 * q);
  c = mat3(1.764741, -0.147028, -0.036337, -0.675778, 1.160252, -0.162436, -0.088963, -0.013224, 1.198773) * c;
  return max(c, 0.0) * ${(0.6 / EXPOSURE).toFixed(5)};
}`;
/** Paint laid over the picture with ordinary transparency looks as dark in film as it does on the screen. */
export const COVER = /* glsl */ `
float cover(float a) { return uFilm > 0.5 ? 1.0 - pow(max(1.0 - a, 0.0), 2.2) : a; }`;
/**
 * What a thing made of light puts on the picture (premultiplied, see `beam`). Without glow it turns into thin paint, so an
 * effect that says something about the game can still be seen.
 */
export const LAMP = /* glsl */ `
vec4 lamp(vec3 c, float a) { return vec4(c * a * (0.3 + uGlowK * (0.6 + 0.36 * (uHdr - 1.0))) * (1.0 - 0.35 * uCalm), a * 0.45 * (1.0 - uGlowK)); }`;
export const beam = { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
