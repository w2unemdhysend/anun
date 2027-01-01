import type { ComponentChildren, JSX } from 'preact';
import type { CallId, ShoutId, TuneId, VfxId } from '../profile/design';
import { BLUE, GREEN, INK, PAPER, RED, YELLOW } from './diagrams';

/** Small pictures for the layers that cannot be shown as they are: effects, tunes and calls. */
const Tile = ({ back, children }: { back: string; children: ComponentChildren }) => (
  <svg class="tile-art" viewBox="0 0 96 72" aria-hidden="true">
    <path d="M0 0h96v72H0z" fill={back} />
    <path d="M96 0v72H0z" fill="#000" opacity=".16" />
    {children}
  </svg>
);

const Mini = ({ tone = RED.base }: { tone?: string }) => (
  <g transform="translate(48 40) rotate(-8)">
    <path d="M-10-15h20v30h-20z" fill={INK} transform="translate(2 3)" />
    <path d="M-10-15h20v30h-20z" fill={PAPER} />
    <path d="M-7.500-12.500h15v25h-15z" fill={tone} />
  </g>
);

const rays = (n: number, d: string, fill: (i: number) => string): JSX.Element => (
  <>
    {Array.from({ length: n }, (_, i) => (
      <path key={i} d={d} fill={fill(i)} transform={`rotate(${(i * 360) / n} 48 38)`} />
    ))}
  </>
);
const FOUR = [RED.light, BLUE.light, GREEN.light, YELLOW.base];

export const VFX_ART: Record<VfxId, () => JSX.Element> = {
  shockwave: () => (
    <Tile back={RED.dark}>
      <g fill="none" stroke={YELLOW.light}>
        <ellipse cx="48" cy="44" rx="38" ry="19" stroke-width="7" />
        <ellipse cx="48" cy="44" rx="25" ry="12" stroke-width="3" opacity=".7" />
      </g>
      <Mini />
    </Tile>
  ),
  spotlight: () => (
    <Tile back="#1c2150">
      <path d="M4 0h12l44 62H36zM92 0H80L36 62h24z" fill="#bfe0ff" opacity=".6" />
      <path d="M34 0h9l12 62H40zM62 0h-9L41 62h15z" fill="#ffe9b0" opacity=".55" />
      <ellipse cx="48" cy="58" rx="24" ry="8" fill="#fff" opacity=".75" />
      <Mini tone={BLUE.base} />
    </Tile>
  ),
  fireworks: () => (
    <Tile back="#3a1d5c">
      {([[26, 24, 0.62, 0], [70, 20, 0.5, 2], [54, 44, 0.8, 3]] as const).map(([x, y, k, c]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${k}) translate(-48 -38)`}>
          {rays(12, 'M46.500 26L48 6l1.500 20z', (i) => (i % 2 ? '#fff' : FOUR[c]!))}
          {rays(12, 'M46 4h4v4h-4z', () => FOUR[c]!)}
        </g>
      ))}
    </Tile>
  ),
  sparks: () => (
    <Tile back="#3b2312">
      <g fill="none" stroke="#ffcf6a" stroke-width="2.500">
        <ellipse cx="48" cy="42" rx="36" ry="20" />
        <ellipse cx="48" cy="42" rx="28" ry="15" stroke-dasharray="5 4" />
        <path d="M48 24l22 27H26zM48 60L26 33h44z" />
      </g>
      <path d="M18 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM78 8l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff0c0" />
    </Tile>
  ),
  ribbons: () => (
    <Tile back="#123f52">
      <g fill="none" stroke-width="7">
        <path d="M48 40C30 30 14 40 6 60" stroke={FOUR[0]} />
        <path d="M48 40C58 22 46 10 26 6" stroke={FOUR[1]} />
        <path d="M48 40C66 50 82 40 90 20" stroke={FOUR[2]} />
        <path d="M48 40C38 58 50 68 70 66" stroke={FOUR[3]} />
      </g>
      <Mini tone={GREEN.base} />
    </Tile>
  ),
  vortex: () => (
    <Tile back="#2a0b4a">
      <g fill="none" stroke="#25e0ff" stroke-width="3">
        <path d="M48 38c4-6 12-2 11 5-2 10-18 11-24 2-6-12 5-26 20-25 19 2 27 21 17 34" />
      </g>
      <path d="M12 18h9v9h-9zM80 26h7v7h-7zM22 52h6v6h-6zM70 56h9v9h-9zM40 8h6v6h-6z" fill="#ff4fd8" />
    </Tile>
  ),
  blaze: () => (
    <Tile back="#3d0f0a">
      <path d="M8 66C2 48 16 42 14 24c10 8 10 16 9 22 6-10 4-24 14-38 2 14 14 18 12 32 5-5 5-12 4-18 12 9 14 20 10 27 6-3 8-9 8-15 12 14 14 24 13 32z" fill="#e2391c" />
      <path d="M20 66c-3-10 6-14 6-24 8 7 7 13 6 17 6-6 6-16 12-25 2 12 10 14 8 24 5-3 6-8 6-12 8 8 9 14 8 20z" fill="#ff9a2e" />
      <path d="M32 66c-1-7 5-9 6-16 6 5 7 9 12 5 3 4 4 7 3 11z" fill="#ffe28a" />
    </Tile>
  ),
  splash: () => (
    <Tile back="#0b4a63">
      <g fill="none" stroke="#7fe8ff">
        <ellipse cx="48" cy="54" rx="42" ry="13" stroke-width="3" opacity=".6" />
        <ellipse cx="48" cy="54" rx="28" ry="9" stroke-width="4" />
      </g>
      <path d="M26 54c-2-14-8-20-12-26 10 4 16 10 19 18 0-12-2-20-5-28 9 7 13 16 14 26 2-12 6-20 6-34 6 12 6 24 5 34 4-10 8-18 17-24-3 9-5 16-5 26 4-8 10-12 18-16-6 8-10 14-12 24-12 8-33 8-45 0z" fill="#b9f4ff" />
      <path d="M12 12a4 5 0 1 0 .1 0zM84 14a4 5 0 1 0 .1 0zM66 6a3 4 0 1 0 .1 0z" fill="#e8fcff" />
    </Tile>
  ),
  frost: () => (
    <Tile back="#1c4f8c">
      {rays(6, 'M46.500 38V8h3v30zM48 22l-9-8 2-2 7 6 7-6 2 2zM48 31l-6-5 1.500-2 4.500 4 4.500-4 1.500 2z', () => '#dff6ff')}
      <path d="M8 72l7-18 5 18zM78 72l6-22 7 22zM22 72l4-10 4 10z" fill="#9fdcf7" />
    </Tile>
  ),
  ink: () => (
    <Tile back="#e9dcc2">
      <path d="M74 20C60 6 30 6 18 26 8 44 22 62 46 63c20 1 34-10 36-24" fill="none" stroke="#17121c" stroke-width="8" />
      <path d="M78 32c-2-6-6-11-11-14M84 38l-1 7" fill="none" stroke="#17121c" stroke-width="3" />
      <path d="M42 28c8-4 16 2 15 10s-9 12-16 8-7-14 1-18zM66 48a3 3 0 1 0 .1 0zM30 20a2 2 0 1 0 .1 0z" fill={RED.base} />
    </Tile>
  ),
  pixels: () => (
    <Tile back="#14283f">
      <path d="M14 16h6v-4h8v4h6v-4h8v4h4v12h-4v5h-5v5h-5v5h-4v-5h-5v-5h-5v-5h-4z" fill={RED.base} />
      <path d="M18 18h6v5h-6z" fill={PAPER} />
      <path d="M60 10h16v4h5v18h-5v4H60v-4h-5V14h5z" fill={YELLOW.base} />
      <path d="M65 16h6v14h-6z" fill={YELLOW.dark} />
      <path d="M34 48h5v4h16v-4h5v4h4v5h5v9h-5v-4h-4v6h-6v-4H40v4h-6v-6h-4v4h-5v-9h5v-5h4z" fill={GREEN.light} />
      <path d="M40 55h4v4h-4zM50 55h4v4h-4z" fill={INK} />
    </Tile>
  ),
  storm: () => (
    <Tile back="#1b2140">
      <path d="M16 22c-2-10 10-15 17-9C38 3 56 3 60 13c10-4 21 3 18 13 0 0-60 3-62-4z" fill="#6f7fb0" />
      <path d="M50 24L34 46h11l-8 24 24-32H49l9-14z" fill="#fff3a8" />
      <path d="M22 30l-6 14h6l-4 12M76 30l5 11h-6l5 11" fill="none" stroke="#a9c4ff" stroke-width="2.500" />
    </Tile>
  ),
  nova: () => (
    <Tile back="#0c0a24">
      <g fill="none">
        <path d="M48 37c22-16 40-2 34 12M48 37c-22 16-40 2-34-12" stroke="#8f7bff" stroke-width="8" />
        <path d="M48 37c12-22 34-18 36-6M48 37C36 59 14 55 12 43" stroke="#ff8fc6" stroke-width="4" />
        <circle cx="48" cy="37" r="13" stroke="#ffe0a8" stroke-width="3" />
      </g>
      <circle cx="48" cy="37" r="10" fill="#05040f" />
      <path d="M14 10h2v2h-2zM80 62h2v2h-2zM30 62h3v3h-3zM66 8h3v3h-3z" fill="#fff" />
    </Tile>
  ),
};

export const TUNE_ART: Record<TuneId, () => JSX.Element> = {
  solar: () => (
    <Tile back="#c2350f">
      {rays(12, 'M44 14L48 0l4 14z', () => YELLOW.light)}
      <circle cx="48" cy="38" r="18" fill={YELLOW.base} />
      <path d="M30 60h6v12h-6zM40 56h6v16h-6zM50 60h6v12h-6zM60 54h6v18h-6z" fill={INK} opacity=".55" />
    </Tile>
  ),
  sakura: () => (
    <Tile back="#a3486f">
      <circle cx="62" cy="34" r="20" fill="#ffc49a" />
      <path d="M0 58c24-12 40-10 96 4v10H0z" fill="#4d1f4e" />
      {[[26, 30, 1], [44, 16, 0.6], [78, 52, 0.7]].map(([x, y, k]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${k! * 0.6}) translate(-48 -38)`}>
          {rays(5, 'M48 36C34 26 38 8 48 12c10-4 14 14 0 24z', () => '#ffdbe6')}
        </g>
      ))}
    </Tile>
  ),
  arcade: () => (
    <Tile back="#2b0b57">
      <path d="M26 42a22 22 0 0 1 44 0z" fill="#ff7a4d" />
      <path d="M26 34h44v2.500H26zM28 28h40v2H28z" fill="#2b0b57" />
      <path d="M0 42H96M0 50H96M0 62H96M48 42L18 72M48 42v30M48 42l30 30M48 42L-20 72M48 42l68 30" fill="none" stroke="#25e0ff" stroke-width="2" />
    </Tile>
  ),
  tavern: () => (
    <Tile back="#4a2b14">
      <g transform="rotate(38 48 38)">
        <path d="M45-6h6v38h-6z" fill="#2a1608" />
        <path d="M48 26c18 0 22 40 0 42-22-2-18-42 0-42z" fill="#d98a2e" />
        <circle cx="48" cy="46" r="6" fill="#2a1608" />
        <path d="M46-4v62M50-4v62" stroke="#ffe6b0" stroke-width="1" />
      </g>
      <path d="M78 58c-6-8 2-12 1-20 8 6 10 16 4 22z" fill="#ffb04a" />
    </Tile>
  ),
  orbital: () => (
    <Tile back="#101a44">
      <circle cx="46" cy="36" r="19" fill="#7f8cff" />
      <path d="M46 17a19 19 0 0 1 0 38c8-8 10-28 0-38z" fill="#3b46a8" />
      <ellipse cx="46" cy="36" rx="35" ry="9" fill="none" stroke="#ffd0a0" stroke-width="4" transform="rotate(-18 46 36)" />
      <path d="M12 12h3v3h-3zM80 14h2v2h-2zM86 54h3v3h-3zM20 60h2v2h-2zM66 6h2v2h-2z" fill="#fff" />
    </Tile>
  ),
  rain: () => (
    <Tile back="#26454c">
      <path d="M12 6h72v48H12z" fill="#78a5a8" />
      <path d="M46 6h4v48h-4zM12 28h72v4H12z" fill="#17292e" />
      <path d="M22 12v9M32 18v8M62 10v9M74 16v8M26 36v9M38 40v8M58 38v9M72 34v9" stroke="#e8fbff" stroke-width="2.500" />
      <path d="M0 58h96v14H0z" fill="#17292e" />
      <path d="M62 48h16v12H62zM78 51h5v6h-5" fill={PAPER} stroke={PAPER} stroke-width="1" />
    </Tile>
  ),
  ink: () => (
    <Tile back="#d8d0bf">
      <path d="M0 58c14-14 22-22 30-12 8-20 18-22 26-4 10-10 22-8 40 12v18H0z" fill="#a9a599" opacity=".6" />
      <path d="M56 13C36 8 22 20 23 37c1 15 13 24 27 22 15-2 24-14 21-28-1-6-4-10-8-13" fill="none" stroke="#1c1b24" stroke-width="6" stroke-linecap="round" />
      <path d="M36 0v72M47 0v72M58 0v72" stroke="#1c1b24" stroke-width="1" opacity=".55" />
      <path d="M78 54h9v9h-9z" fill="#b3261c" />
    </Tile>
  ),
};

export const CALL_ART: Record<CallId, () => JSX.Element> = {
  hype: () => (
    <Tile back={RED.base}>
      <path d="M30 18h36v30H30z" fill={PAPER} />
      <path d="M36 24h24v9H36z" fill={INK} />
      <path d="M39 26h6v5h-6zM51 26h6v5h-6z" fill="#7dffea" />
      <path d="M36 38h24v6H36z" fill={INK} />
      <path d="M40 38v6M44 38v6M48 38v6M52 38v6M56 38v6" stroke={PAPER} stroke-width="1.500" />
      <path d="M74 22l12-6M76 34h14M74 46l12 6M22 22l-12-6M20 34H6M22 46l-12 6" stroke={YELLOW.light} stroke-width="4" />
    </Tile>
  ),
  fanfare: () => (
    <Tile back={YELLOW.dark}>
      <path d="M12 34h42c12 0 18-8 30-18v44C72 50 66 42 54 42H12z" fill={YELLOW.base} />
      <path d="M26 30v-8M36 30v-8M46 30v-8" stroke={YELLOW.light} stroke-width="5" />
      <path d="M24 42c0 16 28 16 28 0" fill="none" stroke={YELLOW.light} stroke-width="4" />
    </Tile>
  ),
  chip: () => (
    <Tile back="#1c3b1f">
      <path d="M32 12h32v8h8v14h-8v6h-6v6h-6v8h10v8H34v-8h10v-8h-6v-6h-6v-6h-8V20h8z" fill={YELLOW.base} />
      <path d="M40 18h6v14h-6z" fill={PAPER} />
    </Tile>
  ),
  drop: () => (
    <Tile back="#23123f">
      <circle cx="48" cy="38" r="28" fill="#0f0820" />
      <circle cx="48" cy="38" r="20" fill="#5a35a8" />
      <circle cx="48" cy="38" r="8" fill="#ff5fd2" />
      <path d="M8 18v40M14 26v24M88 18v40M82 26v24" stroke="#ff5fd2" stroke-width="4" />
    </Tile>
  ),
  chime: () => (
    <Tile back="#114a63">
      <path d="M48 6l14 20-14 40-14-40z" fill="#c8f6ff" />
      <path d="M48 6l14 20-14 4zM48 30l14-4-14 40z" fill="#7fd6ee" />
      <path d="M24 22l7 11-7 21-7-21zM74 18l7 11-7 21-7-21z" fill="#9fe6f7" opacity=".8" />
    </Tile>
  ),
  horn: () => (
    <Tile back="#4f1f14">
      <path d="M10 16c4 34 34 50 70 46l6-18C62 48 34 38 26 10z" fill="#e9c48c" />
      <path d="M10 16l16-6 2 7-16 7zM76 63l7-19 6 2-6 19z" fill={YELLOW.base} />
      <path d="M26 44l12-9 5 5-11 10z" fill="#8a5a24" />
    </Tile>
  ),
  ring: () => (
    <Tile back="#7a1220">
      <path d="M0 24h96M0 38h96M0 52h96" stroke={PAPER} stroke-width="3" opacity=".5" />
      <path d="M42 8h12v14H42z" fill="#d7dbe6" />
      <path d="M40 20h16l-3 30H43zM47 50h2v22h-2z" fill={INK} />
      <path d="M42 11h12M42 15h12M42 19h12" stroke="#7c8496" stroke-width="1.500" />
      <path d="M28 14l-10-6M26 26H12M68 14l10-6M70 26h14" stroke={YELLOW.light} stroke-width="4" />
    </Tile>
  ),
  crowd: () => (
    <Tile back={BLUE.dark}>
      {[[16, 30], [40, 24], [64, 30], [84, 26]].map(([x, y]) => (
        <path key={x} d="M-8 0a8 8 0 1 1 16 0 8 8 0 0 1-16 0zM-13 34V18c0-6 5-8 13-8s13 2 13 8v16z" transform={`translate(${x} ${y})`} fill={BLUE.light} />
      ))}
      {([[4, 50, RED.base], [28, 46, YELLOW.base], [52, 48, PAPER], [76, 46, GREEN.base]] as const).map(([x, y, fill]) => (
        <path key={x} d="M0 0a8 8 0 1 1 16 0 8 8 0 0 1-16 0zM-5 34V18c0-6 5-8 13-8s13 2 13 8v16zM-4 14l-6-16 5-2 6 14zM20 14l6-16-5-2-6 14z" transform={`translate(${x} ${y})`} fill={fill} />
      ))}
    </Tile>
  ),
  kid: () => (
    <Tile back={YELLOW.base}>
      <circle cx="48" cy="38" r="24" fill="#ffd9b0" />
      <path d="M24 34C24 12 72 12 72 34c-8-8-14-4-22-10-6 6-16 4-26 10z" fill="#8a4a1c" />
      <path d="M46 6c8 0 10 6 6 10z" fill="#8a4a1c" />
      <path d="M36 34h6v7h-6zM54 34h6v7h-6z" fill={INK} />
      <path d="M36 46h24c0 16-24 16-24 0z" fill={RED.dark} />
      <path d="M38 46h20v3.500H38z" fill={PAPER} />
    </Tile>
  ),
  granny: () => (
    <Tile back="#6b3a63">
      <path d="M22 72c0-12 12-16 26-16s26 4 26 16z" fill={YELLOW.base} />
      <circle cx="48" cy="9" r="8" fill="#c9ccd8" />
      <path d="M24 36c-4-32 52-32 48 0 0 6-3 9-6 10H30c-3-1-6-4-6-10z" fill="#e6e8f0" />
      <path d="M31 34c0-7 8-10 17-10s17 3 17 10c0 14-7 23-17 23S31 48 31 34z" fill="#ffd9b0" />
      <g fill="none" stroke={INK} stroke-width="2">
        <circle cx="40" cy="35" r="7" fill={PAPER} fill-opacity=".5" />
        <circle cx="56" cy="35" r="7" fill={PAPER} fill-opacity=".5" />
        <path d="M36 36c1-3 7-3 8 0M52 36c1-3 7-3 8 0" stroke-width="2.500" />
      </g>
      <path d="M40 46h16c0 10-16 10-16 0z" fill={RED.dark} />
      <path d="M42 46h12v2.500H42z" fill={PAPER} />
    </Tile>
  ),
  sport: () => (
    <Tile back="#1d6b3a">
      <path d="M0 56h96M20 72l8-16M76 72l-8-16" stroke={PAPER} stroke-width="2.500" opacity=".5" />
      <path d="M26 72c0-10 9-14 22-14s22 4 22 14z" fill={BLUE.base} />
      <circle cx="48" cy="36" r="20" fill="#ffd9b0" />
      <path d="M28 32c0-22 40-22 40 0-10-8-30-8-40 0z" fill="#3a2418" />
      <path d="M27 36C25 6 71 6 69 36" fill="none" stroke={INK} stroke-width="4" />
      <path d="M22 30h8v14h-8zM66 30h8v14h-8z" fill={INK} />
      <path d="M26 44c0 10 6 13 12 13" fill="none" stroke={INK} stroke-width="3" />
      <path d="M36 53h9v7h-9z" fill={RED.base} />
      <path d="M36 34l7-3M60 34l-7-3" stroke={INK} stroke-width="3" />
      <ellipse cx="50" cy="45" rx="7" ry="7.500" fill={RED.dark} />
      <path d="M44.500 41h11v2.500h-11z" fill={PAPER} />
      <circle cx="84" cy="14" r="8" fill={PAPER} />
      <path d="M84 10l4 3-1.500 4.500h-5L80 13z" fill={INK} />
    </Tile>
  ),
  diva: () => (
    <Tile back="#5b1238">
      <path d="M0 0h20c-2 30-8 52-20 72zM96 0H76c2 30 8 52 20 72z" fill="#a3203f" />
      <circle cx="42" cy="34" r="17" fill="#ffd9b0" />
      <path d="M24 36C18 8 62 4 60 26c-14-6-22 0-26 8-2 14 0 24-8 30-4-8-2-18-2-28z" fill="#5a2a14" />
      <ellipse cx="50" cy="42" rx="5" ry="7" fill={RED.dark} />
      <path d="M66 18l12-4v18a5 5 0 1 1-3-4v-8l-6 2v12a5 5 0 1 1-3-4z" fill={YELLOW.light} />
    </Tile>
  ),
  giant: () => (
    <Tile back="#8a3d1a">
      <path d="M4 72c0-16 14-22 44-22s44 6 44 22z" fill={GREEN.dark} />
      <path d="M22 30C22 0 74 0 74 30v10H22z" fill="#c4602a" />
      <path d="M28 26c4-10 36-10 40 0v14H28z" fill="#ffcf9e" />
      <path d="M20 34c6 4 14 0 28 0s22 4 28 0c2 22-10 36-28 36S18 56 20 34z" fill="#d9743a" />
      <path d="M34 27c1.500-4 7-4 8 0M54 27c1.500-4 7-4 8 0" fill="none" stroke={INK} stroke-width="3" />
      <path d="M43 28h10v8H43z" fill="#f2a878" />
      <path d="M34 42h28c0 18-28 18-28 0z" fill={RED.dark} />
      <path d="M37 42h22v4H37z" fill={PAPER} />
    </Tile>
  ),
  pal: () => (
    <Tile back="#1f5f8b">
      <path d="M14 72c0-12 9-17 24-17s24 5 24 17z" fill={YELLOW.base} />
      <circle cx="38" cy="37" r="19" fill="#f0c090" />
      <path d="M18 34c-2-24 36-28 40-6l14 2v5H34z" fill={RED.base} />
      <path d="M28 40c1-3 6-3 7 0M43 40c1-3 6-3 7 0" fill="none" stroke={INK} stroke-width="3" />
      <path d="M30 45h18c0 11-18 11-18 0z" fill={RED.dark} />
      <path d="M32 45h14v2.500H32z" fill={PAPER} />
      <path d="M66 72V52c0-4 4-6 8-6s8 2 8 6v20z" fill="#f0c090" />
      <g transform="translate(76 30) rotate(12)">
        <path d="M-8-13h20v30H-8z" fill={INK} />
        <path d="M-10-15h20v30h-20z" fill={PAPER} />
        <path d="M-7.500-12.500h15v25h-15z" fill={GREEN.base} />
      </g>
    </Tile>
  ),
};

/** The four letters and the mark as people know them from the wordmark, small enough for a tile. */
const Word = ({ y = 26, h = 20, glow }: { y?: number; h?: number; glow?: boolean }) => {
  const tones = [RED, YELLOW, GREEN, BLUE];
  const k = h / 20;
  const paths = ['M0 20L6 0h4l6 20M4 13h8', 'M1 0v20h4c12 0 12-20 0-20z', 'M1 0v12c0 10 13 10 13 0V0', 'M1 20V1l13 18V0'];
  return (
    <g transform={`translate(${48 - 38 * k} ${y}) scale(${k})`} fill="none" stroke-linejoin="round" stroke-linecap="round">
      {[...paths, 'M2 0v12M2 19v1'].map((d, i) => (
        <g key={i} transform={`translate(${i * 18})`}>
          {!glow && <path d={d} stroke={INK} stroke-width="8" />}
          {glow && <path d={d} stroke={tones[i]?.base ?? PAPER} stroke-width="8" opacity=".35" />}
          <path d={d} stroke={tones[i]?.[glow ? 'light' : 'base'] ?? PAPER} stroke-width={glow ? 2.5 : 4.5} />
        </g>
      ))}
    </g>
  );
};
const [R, Y, G, B] = [RED.base, YELLOW.base, GREEN.base, BLUE.base];

export const SHOUT_ART: Record<ShoutId, () => JSX.Element> = {
  mix: () => (
    <Tile back={INK}>
      <path d="M0 0h32v36H0z" fill={R} />
      <path d="M32 0h32v36H32z" fill={YELLOW.dark} />
      <path d="M64 0h32v36H64z" fill={G} />
      <path d="M0 36h32v36H0z" fill={B} />
      <path d="M32 36h32v36H32z" fill="#5a35a8" />
      <path d="M64 36h32v36H64z" fill="#c2410c" />
      <Word h={18} y={27} />
    </Tile>
  ),
  burst: () => (
    <Tile back="#7a1720">
      <path d="M48 2l9 15 20-9-3 17 21 3-15 12 13 13-20 1-1 16-15-10-9 12-9-12-15 10-1-16-20-1 13-13L1 28l21-3-3-17 20 9z" fill={YELLOW.base} />
      <Word h={17} y={27} />
    </Tile>
  ),
  deal: () => (
    <Tile back="#14402a">
      {[R, Y, G, B].map((c, i) => (
        <g key={c} transform={`rotate(${(i - 1.5) * 10} 48 150)`}>
          <path d="M38 16h20v34h-20z" fill={PAPER} stroke={INK} stroke-width="1.5" />
          <path d="M40.5 18.5h15v29h-15z" fill={c} />
          <path d={['M4 14l5-14 5 14M6 9h6', 'M4 0v14h3c8 0 8-14 0-14z', 'M4 0v9c0 7 9 7 9 0V0', 'M4 14V0l9 14V0'][i]} transform={`translate(${i === 0 ? 39 : 43.5} 26)`} fill="none" stroke={PAPER} stroke-width="3" stroke-linejoin="round" />
        </g>
      ))}
    </Tile>
  ),
  stomp: () => (
    <Tile back="#c2410c">
      <path d="M22 4v12M40 2v12M58 2v12M76 4v12" stroke={PAPER} stroke-width="3" opacity=".5" />
      <Word y={26} />
      <path d="M6 52q42 9 84 0v7q-42 9-84 0z" fill={INK} />
      <path d="M8 48q-6 0-6-5t7-3M88 48q6 0 6-5t-7-3" fill={PAPER} opacity=".85" />
    </Tile>
  ),
  mosaic: () => (
    <Tile back="#16323a">
      {['.#. ###. #..# #..# #', '#.# #..# #..# ##.# #', '### #..# #..# #.## #', '#.# #..# #..# #..# .', '#.# ###. .##. #..# #'].flatMap((row, y) =>
        [...row].map((c, x) => c === '#' && <path key={`${x}.${y}`} d={`M${8 + x * 4.1} ${22 + y * 5.7}h3.7v5h-3.7z`} fill={[R, Y, G, B, PAPER][row.slice(0, x).split(' ').length - 1]} />),
      )}
      <path d="M12 12h4v4h-4zM30 8h4v4h-4zM70 10h4v4h-4zM84 58h4v4h-4zM24 60h4v4h-4zM54 61h4v4h-4z" fill={PAPER} opacity=".45" />
    </Tile>
  ),
  neon: () => (
    <Tile back="#2a0c1e">
      <path d="M20 0v18M76 0v18" stroke="#8a5a6a" stroke-width="2" />
      <path d="M6 18h84v38H6z" fill="#120610" stroke="#8a3a52" stroke-width="2.5" />
      <Word glow h={17} y={28} />
    </Tile>
  ),
  ribbon: () => (
    <Tile back="#dbe7f5">
      <path d="M4 24q12-8 22 0v26q-10-8-22 0l6-13z" fill={R} />
      <path d="M26 24q12 8 22 0v26q-10 8-22 0z" fill={Y} />
      <path d="M48 24q12-8 22 0v26q-10-8-22 0z" fill={G} />
      <path d="M70 24q12 8 22 0l-6 13 6 13q-10 8-22 0z" fill={B} />
      <Word h={16} y={29} />
    </Tile>
  ),
};
