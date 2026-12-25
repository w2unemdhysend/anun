import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { COVER, light } from './light';

/**
 * How dark it is at q: x from -1 to 1, y from 0 below the cards to 1 above them. Nothing is left at any side of the sheet:
 * in the studio the picture goes on below the cards, and a shadow that stops there would be a line across the ground.
 */
export const HAND_SHADE = '(1.0 - smoothstep(0.42, 1.0, abs(q.x))) * smoothstep(0.0, 0.34, q.y) * (1.0 - smoothstep(0.24, 1.0, q.y + 0.16 * q.x * q.x))';

/** How far the shadow reaches beyond the cards: above, below and to the sides, in cards. */
export const REACH = { up: 0.34, down: 0.46, side: 0.95 } as const;

/** Where the hand comes to rest at the rail: one wide soft shadow on the table behind it. */
export function makeHandGround(paint: object): Mesh<PlaneGeometry, ShaderMaterial> {
  const m = new ShaderMaterial({
    ...paint,
    uniforms: { uPower: { value: 1 }, ...light },
    vertexShader: 'varying vec2 q; void main(){ q = vec2(uv.x * 2.0 - 1.0, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 q; uniform float uFilm, uPower; ${COVER}
      void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, cover(${HAND_SHADE} * 0.62 * uPower)); }`,
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1), m);
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = -2;
  return mesh;
}
