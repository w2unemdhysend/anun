import type { GestureId, Touch } from './gesture';
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearMipmapLinearFilter,
  Matrix4,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderChunk,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from 'three';
import { ATLAS_COLS, ATLAS_ROWS } from './cardArt';
import { handUniforms } from './handLight';
import { SUITS } from './palette';
import { CARD_H, CARD_W } from './layout';
import { light, UNFILM } from './light';
import { Follow } from './ownHand';

export const THICK = 0.022;

/** A print and the colour a wild card has taken on travel to the shader in one number: the colour counts in hundreds. */
const DYE = 100;
/** Prints from the sheet of the other players' cards: the place there, counted from 1, in thousands. */
const GUEST = 1000;
export const GUEST_COLS = 8;
export const GUEST_ROWS = 8;
const LAST_IN_ATLAS = ATLAS_COLS * ATLAS_ROWS - 1;
export const guestCode = (cell: number): number => GUEST * (cell + 1);
const inkOf = (suit: number): string => new Color(SUITS[suit]!.base).toArray().map((v) => v.toFixed(4)).join(', ');

/** Rounded card with real thickness. aCard = u, v, part (0 edge, 1 face, 2 back). Rows let it bend in flight. */
export function cardGeometry(fine: boolean): BufferGeometry {
  const r = 0.095;
  const seg = fine ? 6 : 2;
  const rows = fine ? 8 : 3;
  const hw = CARD_W / 2;
  const hh = CARD_H / 2;
  // Right-hand outline from bottom to top; the left side mirrors it.
  const side: [number, number, number, number][] = [];
  for (let i = 0; i <= seg; i++) {
    const a = -Math.PI / 2 + (i / seg) * (Math.PI / 2);
    side.push([hw - r + Math.cos(a) * r, -hh + r + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
  }
  for (let i = 1; i < rows; i++) side.push([hw, -hh + r + (i / rows) * (CARD_H - 2 * r), 1, 0]);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * (Math.PI / 2);
    side.push([hw - r + Math.cos(a) * r, hh - r + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
  }
  const pos: number[] = [];
  const nor: number[] = [];
  const card: number[] = [];
  const idx: number[] = [];
  const vert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, part: number) => {
    pos.push(x, y, z);
    const l = Math.hypot(nx, ny, nz);
    nor.push(nx / l, ny / l, nz / l);
    card.push(part === 2 ? 0.5 - x / CARD_W : x / CARD_W + 0.5, y / CARD_H + 0.5, part);
    return pos.length / 3 - 1;
  };
  const z = THICK / 2;
  for (const [part, zz, nz] of [
    [1, z, 1],
    [2, -z, -1],
  ] as const) {
    let prev: [number, number] | null = null;
    for (const [x, y] of side) {
      // A faint crown in the normals gives the lacquer a moving highlight.
      const l = vert(-x, y, zz, -x * 0.16, y * 0.12, nz, part);
      const rgt = vert(x, y, zz, x * 0.16, y * 0.12, nz, part);
      if (prev) {
        const [pl, pr] = prev;
        if (nz > 0) idx.push(pl, pr, rgt, pl, rgt, l);
        else idx.push(pr, pl, l, pr, l, rgt);
      }
      prev = [l, rgt];
    }
  }
  const loop = [...side, ...[...side].reverse().map(([x, y, nx, ny]) => [-x, y, -nx, ny] as [number, number, number, number])];
  const ring = loop.map(([x, y, nx, ny]) => [vert(x, y, -z, nx, ny, 0, 0), vert(x, y, z, nx, ny, 0, 0)] as const);
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length]!;
    idx.push(a, c, d, a, d, b);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('aCard', new Float32BufferAttribute(card, 3));
  g.setIndex(idx);
  return g;
}

export const cardUniforms = {
  uAtlas: { value: null as CanvasTexture | null },
  /** Cards of players with another deck, and backs players have made: see guests.ts. */
  uGuests: { value: null as CanvasTexture | null },
  uMirror: { value: 0 },
  uTime: { value: 0 },
  uGlow: { value: new Color('#ffd34d') },
  /** Below 0 the print is read from a sharper mip level: small canvases blur it once already. */
  uSharp: { value: 0 },
  /** Weave of the card stock and the pattern of its foil, on presets that have them. */
  uLinen: { value: null as Texture | null },
  uFoil: { value: null as Texture | null },
  ...light,
};

export function atlasTexture(canvas: HTMLCanvasElement, anisotropy: number): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  return t;
}

export type CardMaterial = MeshStandardMaterial | MeshLambertMaterial;

/**
 * Lacquered cards with a studio reflected in them, or the same print under plain lamps at a fraction of the cost. `coat` adds
 * linen, a polished bevel and foil on the special cards. Cards are print: neither the exposure of the scene nor its lamps
 * may change what a colour looks like, so they are kept out of both.
 *
 * `held` is the player's own hand. It takes its light from the table (see handLight.ts) and nothing from the glow slider, and
 * no bloom ever reaches it. The richer the card, the more of that light there is: coloured edges, then a gradient, then a sheen.
 */
export function cardMaterial(lacquer: boolean, coat = false, held = false): CardMaterial {
  const plain = { color: 0xffffff, toneMapped: false, fog: false };
  const m = lacquer ? new MeshStandardMaterial({ ...plain, roughness: 0.42, metalness: 0 }) : new MeshLambertMaterial(plain);
  if (coat) m.defines = { ...m.defines, COAT: '' };
  if (held) m.defines = { ...m.defines, HELD: coat ? 3 : lacquer ? 2 : 1 };
  if (held && lacquer) m.defines = { ...m.defines, ROOM: '0.6' };
  // The studio also brightens the print a little. Without it the print lights itself by as much.
  const own = lacquer ? '0.26' : '0.33';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, cardUniforms, held ? handUniforms : {});
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aCard; attribute vec4 iFx; attribute vec4 iArt;
        varying vec3 vCard; varying vec4 vFx; varying float vArt; varying float vWy; varying float vEdge; varying float vSplay;
        #if defined(COAT) || defined(HELD)
        varying vec3 vRight; varying vec3 vUp;
        #endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.z += iArt.z * (position.y * position.y - 0.2) * 0.42;
        vCard = aCard; vFx = iFx; vArt = aCard.z > 1.5 ? iArt.y : iArt.x; vEdge = position.z / ${THICK.toFixed(4)}; vSplay = iArt.w;
        #if defined(COAT) || defined(HELD)
        vRight = normalMatrix * mat3(instanceMatrix) * vec3(1.0, 0.0, 0.0); vUp = normalMatrix * mat3(instanceMatrix) * vec3(0.0, 1.0, 0.0);
        #endif
        vWy = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uAtlas; uniform sampler2D uGuests; uniform float uSharp; uniform float uMirror; uniform float uTime; uniform vec3 uGlow; uniform float uGlowK; uniform float uCalm; uniform float uFilm;
        varying vec3 vCard; varying vec4 vFx; varying float vArt; varying float vWy; varying float vEdge; varying float vSplay;
        #ifdef COAT
        uniform sampler2D uLinen; uniform sampler2D uFoil;
        #endif
        #if defined(COAT) || defined(HELD)
        varying vec3 vRight; varying vec3 vUp;
        #endif
        #ifdef HELD
        uniform vec3 uKeyDir, uKeyTint, uAirTint, uFloorTint, uRimL, uRimR, uBounce; uniform float uFlame, uHalo;
        #endif
        ${UNFILM}`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec3 art;
        float rim = 0.0, bevel = 0.0, inset = 1.0, ember = 0.0;
        if (vCard.z < 0.5) {
          // The dark line between two cards. Where a card is thinner than a pixel the lines melt into the shade of a cut stack.
          float line = mix(smoothstep(0.24, 0.5, abs(vEdge)), 0.36, smoothstep(0.3, 0.9, fwidth(vEdge)));
          art = mix(vec3(0.93, 0.9, 0.84), vec3(0.42, 0.36, 0.31), line) * (0.95 + 0.05 * sin(vWy * 61.0 + sin(vWy * 23.0) * 2.0));
        } else {
          float guest = floor((vArt + 0.5) / ${GUEST}.0), own = floor(vArt + 0.5) - guest * ${GUEST}.0;
          float dye = floor((own + 0.5) / ${DYE}.0), cell = own - dye * ${DYE}.0;
          vec2 at = (vec2(mod(cell, ${ATLAS_COLS}.0), floor(cell / ${ATLAS_COLS}.0)) + vec2(vCard.x, 1.0 - vCard.y)) / vec2(${ATLAS_COLS}.0, ${ATLAS_ROWS}.0);
          art = texture2D(uAtlas, vec2(at.x, 1.0 - at.y), uSharp).rgb;
          vec2 there = (vec2(mod(guest - 1.0, ${GUEST_COLS}.0), floor((guest - 1.0) / ${GUEST_COLS}.0)) + vec2(vCard.x, 1.0 - vCard.y)) / vec2(${GUEST_COLS}.0, ${GUEST_ROWS}.0);
          vec3 theirs = texture2D(uGuests, vec2(there.x, 1.0 - there.y), uSharp).rgb;
          if (guest > 0.5) art = theirs;
          // The amber on one of the backs is lit from within, now a little more, now a little less.
          if (vCard.z > 1.5 && cell > ${LAST_IN_ATLAS}.5) ember = smoothstep(0.3, 0.7, art.r - art.b) * (0.6 + 0.4 * sin(uTime * 1.3 + vCard.y * 5.0 + vCard.x * 2.0) * (1.0 - uCalm));
          if (dye > 0.5) {
            // Everything colourful on it takes the colour that was named. Black, white and grey stay as they are printed.
            float hi = max(art.r, max(art.g, art.b)), lo = min(art.r, min(art.g, art.b));
            vec3 ink = dye < 1.5 ? vec3(${inkOf(0)}) : dye < 2.5 ? vec3(${inkOf(1)}) : dye < 3.5 ? vec3(${inkOf(2)}) : vec3(${inkOf(3)});
            art = mix(art, ink * (0.72 + 0.36 * hi), smoothstep(0.3, 0.62, (hi - lo) / max(hi, 0.001)) * smoothstep(0.02, 0.09, hi));
          }
          // Distance in from the rounded outline, in card widths.
          vec2 b = abs(vCard.xy - 0.5) * vec2(1.0, 1.5) - vec2(0.405, 0.655);
          inset = 0.095 - length(max(b, 0.0)) - min(max(b.x, b.y), 0.0);
          rim = 1.0 - smoothstep(0.015, 0.075, inset);
          bevel = 1.0 - smoothstep(0.004, 0.016, inset);
          // Shadow dropped by the neighbour that overlaps this card: a tight contact line and a soft falloff.
          // In a fan the neighbour leans away, so its edge opens towards the top.
          float gap = max((vFx.z >= 0.0 ? vFx.z - vCard.x : vCard.x + vFx.z) + vSplay * (vCard.y - 0.5) * 1.5, 0.0);
          art *= 1.0 - (0.4 * exp(-gap * 9.0) + 0.34 * exp(-gap * 48.0)) * step(0.001, abs(vFx.z));
          #ifdef HELD
          {
            // Where this point of the card lies as the viewer sees it, and which way its edge looks.
            vec2 across = normalize(vRight.xy), along = vec2(-across.y, across.x);
            vec2 out1 = normalize(max(b, 0.0001)) * sign(vCard.xy - 0.5);
            vec2 look = across * out1.x + along * out1.y;
            #if HELD > 1
            // The lamp of the table falls from one side; the other side is filled by its air. The fan is curved, so its ends turn away.
            vec2 spot = across * (vCard.x - 0.5) + along * (vCard.y - 0.5) * 1.5;
            float lit = smoothstep(-1.0, 1.0, dot(spot, normalize(uKeyDir.xy)) * 0.95 - across.y * uKeyDir.x * 2.2);
            art *= mix(uAirTint * 0.8, uKeyTint * (1.0 + 0.05 * uFlame), lit);
            // Down in the hand it is darker, and the floor shows there.
            art *= mix(vec3(1.0), uFloorTint * 0.84, smoothstep(0.42, 0.0, vCard.y));
            // The colour in play shines up at the top edge.
            float high = smoothstep(0.7, 1.0, vCard.y);
            art *= mix(vec3(1.0), 0.4 + uBounce, 0.2 * high * high);
            #endif
            // Coloured light on the very edge: from the left, from the right, and from the ring above.
            float brink = 1.0 - smoothstep(0.012, 0.026, inset);
            float left = max(dot(look, vec2(-0.8, 0.6)), 0.0), right = max(dot(look, vec2(0.8, 0.6)), 0.0), top = max(look.y, 0.0);
            art = mix(art, uRimL, brink * left * left * min(0.75 * uFlame, 1.0));
            art = mix(art, uRimR, brink * right * right * min(0.75 * uFlame, 1.0));
            art = mix(art, uBounce, brink * pow(top, 6.0) * 0.7);
          }
          #endif
          // Playable cards wear a drawn outline, so they stay obvious with every glow switched off.
          float mark = smoothstep(0.3, 0.7, vFx.x);
          art = mix(art, vec3(0.03, 0.015, 0.02), mark * (1.0 - smoothstep(0.044, 0.05, inset)));
          art = mix(art, vec3(1.0, 0.86, 0.42), mark * (1.0 - smoothstep(0.03, 0.036, inset)));
        }
        float grey = dot(art, vec3(0.3, 0.6, 0.1));
        // Up to 1 a card steps back into the shade. From there to 2 it loses its colours: its owner misses a turn.
        float shade = min(vFx.y, 1.0), numb = clamp(vFx.y - 1.0, 0.0, 1.0);
        #ifdef HELD
        // The rest of the own hand steps back into the shade: darker and deeper in colour, never paler, so it can still be read.
        art = mix(mix(art, pow(art, vec3(1.3)) * 0.5, shade), vec3(grey) * 0.62 + 0.03, numb);
        #else
        art = mix(mix(art, mix(vec3(grey), art, 0.88) * 0.34, shade), vec3(grey) * 0.62 + 0.03, numb);
        #endif
        diffuseColor.rgb *= art;
        `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        #ifdef COAT
        if (vCard.z > 0.5) {
          vec2 weave = (texture2D(uLinen, vCard.xy * vec2(3.0, 4.5)).xy * 2.0 - 1.0) * 0.16;
          // The edge is rounded off, so it catches the lamps while the face lies still.
          vec2 out2 = normalize(max(abs(vCard.xy - 0.5) * vec2(1.0, 1.5) - vec2(0.405, 0.655), 0.0001)) * sign(vCard.xy - 0.5);
          weave += out2 * bevel * 0.9;
          if (vCard.z > 1.5) weave.x = -weave.x;
          normal = normalize(normal + normalize(vRight) * weave.x + normalize(vUp) * weave.y);
        }
        #endif`,
      )
      // The lamps of the scene play over the edges of a card and barely over its print.
      .replace(
        '#include <lights_fragment_begin>',
        ShaderChunk.lights_fragment_begin
          .replace(
            'getPointLightInfo( pointLight, geometryPosition, directLight );',
            `$&
            #ifdef HELD
            directLight.color *= 0.0;
            #else
            directLight.color *= vCard.z < 0.5 ? 0.3 : vCard.z < 1.5 ? 0.07 + 0.5 * bevel : 0.04 + 0.22 * bevel;
            #endif`,
          )
          .replace('irradiance += getHemisphereLightIrradiance', 'irradiance += 0.0 * getHemisphereLightIrradiance'),
      )
      // The hand mirrors the room of the table. What that room would add to the print itself is replaced by plain white light.
      .replace('#include <lights_fragment_maps>', held ? ShaderChunk.lights_fragment_maps.replace('getIBLIrradiance( geometryNormal )', 'vec3( ROOM )') : '$&')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        // Reflections lie over the print as a milky film, so they stay thin and leave dimmed cards alone.
        #ifdef HELD
        float sheen = (1.0 - 0.4 * uCalm) * (1.0 - 0.85 * shade);
        #else
        float sheen = uGlowK * (1.0 - 0.85 * shade);
        #endif
        // The own hand is looked at all the time: there they stay on the rounded edge, where lacquer catches a lamp, and off the face.
        // Backs stand upright and face the lamps, so they get even less of it: the emblem has to stay crisp.
        if (vCard.z > 1.5) sheen *= 0.4;
        #ifdef HELD
        reflectedLight.directSpecular *= 0.7 * sheen * bevel;
        reflectedLight.indirectSpecular *= 0.6 * sheen * bevel;
        #else
        reflectedLight.directSpecular *= 0.7 * sheen;
        reflectedLight.indirectSpecular *= 0.3 * sheen;
        #endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += art * ${own};
        #ifdef HELD
        totalEmissiveRadiance += uGlow * (1.0 - smoothstep(0.0, 0.04, inset)) * vFx.x * 0.3 * uHalo;
        #else
        totalEmissiveRadiance += uGlow * rim * vFx.x * (0.85 + 0.35 * sin(uTime * 5.0) * (1.0 - uCalm)) * uGlowK;
        float shine = 0.35 + 0.65 * uGlowK;
        #endif
        #if defined(HELD) && HELD > 2
        if (vCard.z > 0.5) {
          // The lamp slides over the lacquer when the hand tilts. The bent fan catches it in one place only.
          // It makes the print under it brighter. White laid on top would only wash the colours out.
          vec3 bent = normalize(normal + vec3(-normalize(vRight).y * 0.5, 0.0, 0.0));
          vec3 half2 = normalize(uKeyDir + normalize(vViewPosition) * 2.2);
          float streak = pow(max(dot(bent, half2), 0.0), 90.0);
          totalEmissiveRadiance += (art * 0.3 + bevel * 0.4) * uKeyTint * streak * uFlame * (1.0 - 0.85 * shade) * (1.0 - 0.5 * uCalm);
        }
        #endif
        #ifndef HELD
        totalEmissiveRadiance += vec3(1.0) * vFx.w * uGlowK * (1.0 - uCalm);
        #endif
        #ifdef COAT
        // Special cards are pressed with foil. Its colours slide as the card or the eye moves, and it spares white and black print.
        float number = mod(floor(vArt + 0.5), ${DYE}.0);
        if (vCard.z > 0.5 && vCard.z < 1.5 && number < 53.5 && (number > 51.5 || mod(number, 13.0) > 9.5)) {
          float cut = texture2D(uFoil, vCard.xy * vec2(1.6, 2.4)).r;
          vec3 look = normalize(vViewPosition);
          float slide = dot(look, normalize(vRight)) * 2.6 + dot(look, normalize(vUp)) * 2.2 + cut * 0.55 + (vCard.x + vCard.y) * 0.35;
          vec3 prism = 0.5 + 0.5 * cos(6.2832 * (slide + vec3(0.0, 0.33, 0.67)));
          float band = pow(0.5 + 0.5 * sin(slide * 6.2832 + uTime * 0.5 * (1.0 - uCalm)), 3.0);
          float room = smoothstep(0.02, 0.2, grey) * (1.0 - smoothstep(0.62, 0.95, grey));
          #ifdef HELD
          totalEmissiveRadiance += art * prism * cut * (0.1 + 0.7 * band) * room * (1.0 - shade) * (1.0 - 0.6 * uCalm);
          #else
          totalEmissiveRadiance += prism * cut * (0.05 + 0.3 * band) * room * (1.0 - shade) * shine * (1.0 - 0.6 * uCalm);
          #endif
        }
        #endif`,
      )
      // Whatever shines on it, a card back never gets brighter than its own print: far below where the bloom starts.
      .replace(
        '#include <opaque_fragment>',
        `#ifndef HELD
        if (vCard.z > 1.5) outgoingLight = mix(min(outgoingLight, diffuseColor.rgb * 0.92 + 0.03), outgoingLight, clamp(vFx.w + vFx.x, 0.0, 1.0));
        outgoingLight *= 1.0 + 0.4 * ember * uGlowK * (1.0 - shade);
        #endif
        #include <opaque_fragment>`,
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        if (uMirror > 0.5) {
          float f = pow(clamp(1.0 - vWy / 1.75, 0.0, 1.0), 1.35);
          gl_FragColor = vec4(gl_FragColor.rgb * f, f);
        } else if (uFilm > 0.5) {
          // Low alpha tells the film that this is print (see film.ts). At 0 no bloom reaches it at all.
          #ifdef HELD
          gl_FragColor = vec4(unfilm(gl_FragColor.rgb), 0.0);
          #else
          gl_FragColor = vec4(unfilm(gl_FragColor.rgb), 0.3);
          #endif
        }`,
      );
  };
  return m;
}

/** One moving card. Everything on the table and in every hand is one of these. */
export class Card3D {
  /** Real card id, or -1 while its face is unknown to this player. */
  id = -1;
  face = 0;
  back = 54;
  /** Where on the sheet of the other players' cards its face is, or -1 when it comes from the viewer's own deck. */
  print = -1;
  readonly p = new Vector3();
  readonly q = new Quaternion();
  s = 1;
  readonly tp = new Vector3();
  readonly tq = new Quaternion();
  ts = 1;
  /** Follows its target softly while it is in the own hand. */
  readonly follow = new Follow();
  /** Follow speed towards the target slot. */
  k = 13;
  glow = 0;
  dim = 0;
  occ = 0;
  flash = 0;
  bend = 0;
  tGlow = 0;
  tDim = 0;
  tOcc = 0;
  /** How far the neighbour in front leans away from this card. */
  splay = 0;
  /** Where it is drawn: its place in the hand, moved along with the hand as a whole. */
  readonly at = new Vector3();
  readonly aq = new Quaternion();
  /** Drawn in the un-mirrored hand layer. */
  local = false;
  /** Left out of a rival's long hand on the cheapest preset. A card in flight is always drawn. */
  spare = false;
  thin = 1;
  /** The suit a wild card on the pile has taken on, or -1. */
  dye = -1;
  flight: Flight | null = null;
}

export interface Flight {
  t: number;
  dur: number;
  delay: number;
  p0: Vector3;
  q0: Quaternion;
  s0: number;
  arc: number;
  side: Vector3 | null;
  spin: number;
  /** Moved by a hand instead of an even arc. */
  hand: GestureId | null;
  touch: Touch;
  ease: (u: number) => number;
  /** How the card looks while it waits: still a part of the pile, whoever gets it. */
  still?: Pick<Card3D, 'back' | 'thin'>;
  onLand?: () => void;
}

const M = new Matrix4();
const S = new Vector3();

export class CardLayer {
  readonly mesh: InstancedMesh;
  private readonly fx: InstancedBufferAttribute;
  private readonly art: InstancedBufferAttribute;
  private n = 0;

  constructor(
    material: CardMaterial,
    readonly capacity: number,
  ) {
    const g = cardGeometry(true);
    this.fx = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.art = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    g.setAttribute('iFx', this.fx);
    g.setAttribute('iArt', this.art);
    this.mesh = new InstancedMesh(g, material, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  /** Rounder or simpler cards. The per-card data moves over, the old shape leaves the GPU. */
  setShape(fine: boolean): void {
    const old = this.mesh.geometry;
    const g = cardGeometry(fine);
    g.setAttribute('iFx', this.fx);
    g.setAttribute('iArt', this.art);
    this.mesh.geometry = g;
    old.dispose();
  }

  begin(): void {
    this.n = 0;
  }

  push(c: Card3D): void {
    if (this.n >= this.capacity) return;
    const i = this.n++;
    const { back, thin } = (c.flight && c.flight.delay > 0 && c.flight.still) || c;
    M.compose(c.at, c.aq, S.set(c.s, c.s, c.s * thin)).toArray(this.mesh.instanceMatrix.array, i * 16);
    this.fx.setXYZW(i, c.glow, c.dim, c.occ, c.flash);
    this.art.setXYZW(i, c.face + DYE * (c.dye + 1) + guestCode(c.print), back, c.bend, c.splay);
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.fx.needsUpdate = true;
    this.art.needsUpdate = true;
  }
}
