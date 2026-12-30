import { CanvasTexture, LinearFilter, RepeatWrapping } from 'three';

/** Our own signs: a door, a seed, a lintel, three breaths, a gate, a spark, a candlestick. No real alphabet. The cartridge has the same ones. */
const SIGNS: readonly (readonly (readonly [number, number])[])[][] = [
  [[[0, 0], [0, 1.8], [1, 3], [2, 1.8], [2, 0]], [[1, 0.7], [1, 1.5]]],
  [[[1, 0], [2, 1.5], [1, 3], [0, 1.5], [1, 0]], [[1, 1], [1, 2]]],
  [[[0.1, 1.9], [0.1, 2.7], [1.9, 2.7], [1.9, 1.9]], [[1, 0], [1, 2.7]]],
  [[[0, 0.2], [1, 0.7], [2, 0.2]], [[0, 1.2], [1, 1.7], [2, 1.2]], [[0, 2.2], [1, 2.7], [2, 2.2]]],
  [[[0, 3], [2, 3]], [[0.5, 0], [0.5, 3]], [[1.5, 0], [1.5, 3]], [[0.5, 1.4], [1.5, 1.4]]],
  [[[0, 1.5], [1, 2.3], [2, 1.5], [1, 0.7], [0, 1.5]], [[1, 2.3], [1, 3]], [[1, 0], [1, 0.7]]],
  [[[0.3, 2.5], [0.3, 1.3], [1.7, 1.3], [1.7, 2.5]], [[1, 0], [1, 1.3]], [[1, 1.9], [1, 3]]],
];
const CELL = 96;
/** A digit is as wide as this share of its height. */
export const DIGIT = 0.667;

/** The upper half holds the seven signs, the lower half the ten digits. */
export function signs(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * 7;
  canvas.height = CELL * 2;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.strokeStyle = g.fillStyle = '#fff';
  g.lineWidth = 7;
  g.lineCap = 'square';
  const size = CELL * 0.235;
  SIGNS.forEach((sign, i) => {
    for (const stroke of sign) {
      g.beginPath();
      for (const [u, v] of stroke) g.lineTo(CELL * (i + 0.5) + (u - 1) * size, CELL * 0.5 + (v - 1.5) * size);
      g.stroke();
    }
  });
  g.font = `700 ${CELL * 0.92}px Georgia, 'Times New Roman', serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const wide = CELL * DIGIT;
  for (let i = 0; i < 10; i++) g.fillText(String(i), wide * (i + 0.5), CELL * 1.53, wide * 0.94);
  const map = new CanvasTexture(canvas);
  map.flipY = false;
  map.generateMipmaps = false;
  map.minFilter = map.magFilter = LinearFilter;
  map.wrapS = RepeatWrapping;
  return map;
}
