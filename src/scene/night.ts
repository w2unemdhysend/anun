/**
 * The night around the flying carpet in the pixel world. The sky and the sea of clouds are drawn by the shader in flight.ts,
 * the towers and the clouds between them are painted in vistas.ts: both are mixed from these few colours, so they are one place.
 */

/** From overhead to the horizon. */
export const NIGHT = ['#0d0a2c', '#181144', '#291b5e', '#412976', '#5e3a88', '#7d4e94'] as const;
/** Clouds, from their deepest shade to the edge the moon shines on. */
export const CLOUD = ['#1b1448', '#2c2164', '#433580', '#64519e', '#8c7abe', '#bcaedd'] as const;
/** Valleys the city throws its light into. */
export const EMBER = ['#5a2a6e', '#a04a6c', '#e07a58'] as const;
/** The height in the painted pictures at which the sky meets the clouds. */
export const SHORE = -1.05;
