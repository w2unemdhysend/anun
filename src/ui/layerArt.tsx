import type { ComponentChildren, JSX } from 'preact';
import type { CallId, TuneId, VfxId } from '../profile/design';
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
};
