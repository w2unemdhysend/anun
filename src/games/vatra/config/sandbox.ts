/** The sliders of a run: how heavy, how hard, how fast, how rich. */
export interface Sandbox {
  gravity: number;
  knock: number;
  pace: number;
  drops: number;
  /** Times the health and the harm, for those who like it short. Only presets change it. */
  glass: number;
}
export const RANGE = {
  gravity: [0.35, 1.6],
  knock: [0.5, 3],
  pace: [0.75, 1.5],
  drops: [0.5, 3],
} as const satisfies Partial<Record<keyof Sandbox, readonly [number, number]>>;
export type Knob = keyof typeof RANGE;
export const KNOBS = Object.keys(RANGE) as Knob[];

export const PRESETS = {
  standard: { gravity: 1, knock: 1, pace: 1, drops: 1, glass: 1 },
  chaos: { gravity: 0.8, knock: 2.4, pace: 1.1, drops: 1.2, glass: 1 },
  loop: { gravity: 0.6, knock: 1.5, pace: 1.35, drops: 1.5, glass: 1 },
  glass: { gravity: 1, knock: 1.3, pace: 1.1, drops: 1.8, glass: 2.5 },
} as const satisfies Record<string, Sandbox>;
export type PresetId = keyof typeof PRESETS;
export const PRESET_IDS = Object.keys(PRESETS) as PresetId[];

/** Whatever comes over a line or out of storage becomes something one can play. */
export function sandbox(raw: unknown): Sandbox {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Partial<Record<keyof Sandbox, unknown>>;
  const out: Sandbox = { ...PRESETS.standard };
  for (const k of KNOBS) {
    const v = r[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.min(RANGE[k][1], Math.max(RANGE[k][0], v));
  }
  if (r.glass === PRESETS.glass.glass) out.glass = r.glass;
  return out;
}
export const presetOf = (s: Sandbox): PresetId | null => PRESET_IDS.find((id) => (Object.keys(s) as (keyof Sandbox)[]).every((k) => Math.abs(PRESETS[id][k] - s[k]) < 0.001)) ?? null;
