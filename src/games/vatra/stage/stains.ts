/** The sheet with everything that lies on stone (decals/albedo.webp), how many pictures it has side by side and one below the other. */
export const STAIN_SHEET = { wide: 4, high: 6 } as const;
/** Which of them is what, counted along the rows from the top. */
export const STAINS = {
  crack: [0, 1, 2, 3, 16, 17], soot: [4, 5, 6, 7],
  /** Runs down a wall, or has gathered on a floor. */
  drip: [8, 9, 10, 11], puddle: [19],
  frost: [12, 13, 14, 15], ash: [20, 21, 22, 23],
  /** What a flame has left on the wall above it. */
  torch: [18],
} as const satisfies Record<string, readonly number[]>;
/** Where picture `n` begins on the sheet, and how large one is there. `q` is where in it, 0 to 1 and downwards. It keeps clear of its neighbours. */
export const STAIN_UV = /* glsl */ `
vec2 stained(float n, vec2 q) { return (vec2(mod(n, 4.0), floor(n / 4.0)) + q * 0.96 + 0.02) * vec2(0.25, ${(1 / STAIN_SHEET.high).toFixed(6)}); }
`;
/** Frost is white by itself, everything else has the hue of the stone it lies on. */
export const STAIN_HUE = /* glsl */ `
vec3 stainHue(float n, vec3 stone) { return n > 11.5 && n < 15.5 ? vec3(0.8) : stone; }
`;
