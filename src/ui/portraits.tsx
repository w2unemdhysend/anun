import type { JSX } from 'preact';

/**
 * Built-in characters, drawn for ANUN.io: flat cut-paper busts on a two-tone ground, no outlines, so
 * they stay readable at 28 px in a score row. The order matches `profile.portrait` in the dictionaries.
 */
const INK = '#21090e';
const PAPER = '#fff7e8';

/** Draws the left half and its mirror image. */
const Both = ({ children }: { children: JSX.Element | JSX.Element[] }) => (
  <>
    <g>{children}</g>
    <g transform="matrix(-1 0 0 1 100 0)">{children}</g>
  </>
);

interface Portrait {
  ground: [string, string];
  art: JSX.Element;
}

const LIST: Portrait[] = [
  {
    ground: ['#1a66ee', '#0c379f'],
    art: (
      <>
        <path d="M22 100L34 74h32l12 26z" fill="#d9541b" />
        <Both>
          <path d="M14 8L46 34 18 56z" fill="#ff7a2e" />
          <path d="M20 20L36 34 22 44z" fill={INK} />
        </Both>
        <path d="M14 46L50 26 86 46 76 70 50 93 24 70z" fill="#ff7a2e" />
        <path d="M50 26L64 34 50 66 36 34z" fill="#ff9d54" />
        <Both>
          <path d="M14 46L41 60 50 93 24 70z" fill={PAPER} />
          <path d="M27 49l16 8-13 4z" fill={INK} />
        </Both>
        <path d="M42 83h16l-8 11z" fill={INK} />
      </>
    ),
  },
  {
    ground: ['#fccb12', '#e09412'],
    art: (
      <>
        <path d="M20 100c0-18 10-26 30-26s30 8 30 26z" fill="#1d1522" />
        <Both>
          <path d="M16 8L44 28 20 54z" fill="#2c2033" />
          <path d="M22 20L36 30 24 42z" fill="#ff7a66" />
        </Both>
        <path d="M17 50c0-16 14-25 33-25s33 9 33 25c0 22-14 36-33 36S17 72 17 50z" fill="#2c2033" />
        <Both>
          <path d="M24 52c4-10 16-10 20 0-4 9-16 9-20 0z" fill="#8df04e" />
          <path d="M34 45c3 4 3 10 0 14-3-4-3-10 0-14z" fill={INK} />
          <path d="M8 62l20 3M9 74l19-3" stroke={PAPER} stroke-width="2.4" />
        </Both>
        <path d="M45 63h10l-5 6z" fill="#ff7a66" />
        <path d="M40 72c4 5 9 4 10-2 1 6 6 7 10 2" fill="none" stroke={PAPER} stroke-width="2.6" />
      </>
    ),
  },
  {
    ground: ['#1fa53a', '#085a1f'],
    art: (
      <>
        <path d="M12 10l24 14h28l24-14v54c0 24-16 36-38 36S12 88 12 64z" fill="#8a4a1f" />
        <path d="M12 60c10 6 10 26 22 38C20 92 12 80 12 64zM88 60c-10 6-10 26-22 38 14-6 22-18 22-34z" fill="#5f2f10" />
        <path d="M34 80l5 6 5-6 6 7 6-7 5 6 5-6M39 90l5 5 6-6 6 6 5-5" fill="none" stroke="#ffd9a0" stroke-width="3.4" />
        <Both>
          <circle cx="32" cy="46" r="19" fill="#ffe6c4" />
          <circle cx="33" cy="46" r="12" fill="#fccb12" />
          <circle cx="35" cy="46" r="6.5" fill={INK} />
          <circle cx="37.5" cy="43" r="2.2" fill="#fff" />
          <path d="M12 10l32 20-24 4z" fill="#5f2f10" />
        </Both>
        <path d="M50 50l9 12-9 14-9-14z" fill="#ff7a2e" />
        <path d="M50 50l9 12h-9z" fill="#ffb14a" />
      </>
    ),
  },
  {
    ground: ['#e5232b', '#8a0c18'],
    art: (
      <>
        <path d="M16 100V90l14-10h40l14 10v10z" fill="#7f97a6" />
        <path d="M42 70h16v14H42z" fill="#4c6170" />
        <path d="M47 10h6v14h-6z" fill="#7f97a6" />
        <path d="M50 2l7 7-7 7-7-7z" fill="#fccb12" />
        <path d="M8 38h10v20H8zM82 38h10v20H82z" fill="#7f97a6" />
        <path d="M22 22h62v44L76 74H16V28z" fill="#dce9ee" />
        <path d="M84 22v44L76 74H50z" fill="#b9cdd6" />
        <path d="M25 33h50v20H25z" fill={INK} />
        <path d="M31 37h12v12H31zM57 37h12v12H57z" fill="#5ff0ff" />
        <path d="M31 37h12L31 49zM57 37h12L57 49z" fill="#d6fcff" />
        <path d="M34 60h32v7H34z" fill="#4c6170" />
        <path d="M41 60v7M50 60v7M59 60v7" stroke="#dce9ee" stroke-width="2.6" />
      </>
    ),
  },
  {
    ground: ['#ff8a3d', '#d2491a'],
    art: (
      <>
        <path d="M22 100c2-14 12-18 28-18s26 4 28 18z" fill="#16903a" />
        <Both>
          <circle cx="29" cy="30" r="18" fill="#3dbb3f" />
          <circle cx="29" cy="29" r="12" fill={PAPER} />
          <path d="M20 26h18v7H20z" fill={INK} />
        </Both>
        <path d="M8 58c0-18 18-25 42-25s42 7 42 25-18 32-42 32S8 76 8 58z" fill="#3dbb3f" />
        <path d="M8 58h84c0 18-18 32-42 32S8 76 8 58z" fill="#a8ec7c" />
        <path d="M14 57c16 14 56 14 72 0" fill="none" stroke={INK} stroke-width="5" />
        <Both>
          <circle cx="20" cy="70" r="6" fill="#ff8f7a" />
          <circle cx="45" cy="45" r="2.4" fill="#085a1f" />
        </Both>
      </>
    ),
  },
  {
    ground: ['#13a8b5', '#075660'],
    art: (
      <>
        <path
          d="M18 46C18 22 30 8 50 8s32 14 32 38c0 10-4 16-4 22 0 8 12 6 14 14 2 10-12 16-20 6-2 12-18 12-22 2-4 10-20 10-22-2-8 10-22 4-20-6 2-8 14-6 14-14 0-6-4-12-4-22z"
          fill="#ff5d52"
        />
        <path d="M18 46C18 22 30 8 50 8c-12 8-16 20-14 38 1 12 4 20-2 28-3 5-8 8-6 14-8 10-22 4-20-6 2-8 14-6 14-14 0-6-4-12-4-22z" fill="#ff8c78" />
        <Both>
          <circle cx="35" cy="47" r="11" fill={PAPER} />
          <circle cx="38" cy="49" r="6" fill={INK} />
          <circle cx="16" cy="84" r="3" fill="#ffd0c2" />
          <circle cx="39" cy="88" r="3" fill="#ffd0c2" />
        </Both>
        <circle cx="50" cy="66" r="5" fill="#8a0c18" />
        <circle cx="58" cy="22" r="4" fill="#d9362f" />
        <circle cx="68" cy="32" r="2.8" fill="#d9362f" />
      </>
    ),
  },
  {
    ground: ['#27347a', '#10153a'],
    art: (
      <>
        <path d="M12 18l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM88 12l1.500 3.500L93 17l-3.500 1.500L88 22l-1.500-3.500L83 17l3.500-1.500z" fill="#ffe15a" />
        <path d="M10 100c0-16 12-24 40-24s40 8 40 24z" fill="#e7dfd0" />
        <path d="M22 84h16v12H22z" fill="#e5232b" />
        <path d="M60 86h18" stroke="#1a66ee" stroke-width="5" />
        <path d="M30 78h40v8H30z" fill="#b9ab96" />
        <path d="M10 38h10v20H10zM80 38h10v20H80z" fill="#e5232b" />
        <circle cx="50" cy="46" r="35" fill={PAPER} />
        <path d="M74.700 21.300A35 35 0 0 1 25.300 70.700z" fill="#ddd0bb" />
        <path d="M22 44c0-14 12-20 28-20s28 6 28 20c0 16-12 24-28 24S22 60 22 44z" fill="#11204d" />
        <path d="M22 44c0-14 12-20 28-20 6 0 12 1 16 3L34 64c-7-4-12-11-12-20z" fill="#2b62c9" />
        <path d="M30 40c2-6 7-9 14-9" fill="none" stroke="#fff" stroke-width="4.500" />
        <circle cx="63" cy="52" r="5" fill="#ffb14a" />
      </>
    ),
  },
  {
    ground: ['#c2346b', '#5c0f33'],
    art: (
      <>
        <path d="M18 96V46C18 24 32 10 50 10s32 14 32 36v50l-10-8-11 8-11-8-11 8-11-8z" fill={PAPER} />
        <path d="M66 14c10 6 16 17 16 32v50l-10-8-6 4c8-22 8-52 0-78z" fill="#e6cfd0" />
        <path d="M37 38c5 0 7 5 7 11s-2 10-7 10-7-4-7-10 2-11 7-11zM63 38c5 0 7 5 7 11s-2 10-7 10-7-4-7-10 2-11 7-11z" fill={INK} />
        <circle cx="39.500" cy="44" r="2.600" fill="#fff" />
        <circle cx="65.500" cy="44" r="2.600" fill="#fff" />
        <path d="M43 64h14c0 14-14 14-14 0z" fill="#8a0c18" />
        <path d="M46 71c2-3 6-3 8 0-2 4-6 4-8 0z" fill="#ff7a66" />
        <Both>
          <path d="M22 60h9v5h-9z" fill="#ff9fb8" />
        </Both>
      </>
    ),
  },
  {
    ground: ['#7ddc5e', '#1c8a36'],
    art: (
      <>
        <path d="M20 100c0-14 12-20 30-20s30 6 30 20z" fill="#1c1a22" />
        <Both>
          <circle cx="22" cy="24" r="14" fill="#1c1a22" />
          <circle cx="23" cy="25" r="6" fill="#4b4552" />
        </Both>
        <path d="M12 52c0-22 16-34 38-34s38 12 38 34-16 36-38 36S12 74 12 52z" fill={PAPER} />
        <Both>
          <path d="M20 58c-2-9 6-19 15-18 8 1 9 9 5 15-5 8-17 12-20 3z" fill="#1c1a22" />
          <circle cx="32" cy="50" r="5" fill="#fff" />
          <circle cx="33" cy="51" r="2.600" fill={INK} />
        </Both>
        <path d="M43 61h14l-7 8z" fill="#1c1a22" />
        <path d="M41 74c4 4 8 3 9-2 1 5 5 6 9 2" fill="none" stroke="#1c1a22" stroke-width="3" />
        <path d="M74 98L92 58" stroke="#c9f08a" stroke-width="4.500" />
        <path d="M84 74c0-10 5-15 13-16 0 9-4 14-13 16zM80 84c8-5 14-4 19 0-6 5-13 5-19 0z" fill="#e4ffb0" />
      </>
    ),
  },
  {
    ground: ['#6fc4ff', '#1753c4'],
    art: (
      <>
        <path d="M50 2c18 14 30 32 32 56l4 42H14l4-42C20 34 32 16 50 2z" fill="#5b7896" />
        <path d="M50 2c18 14 30 32 32 56l4 42H58c6-34 4-68-8-98z" fill="#435d7a" />
        <path d="M24 66c4-14 14-20 26-20s22 6 26 20l-4 34H28z" fill="#e9f1f4" />
        <path d="M29 68c3-9 11-14 21-14s18 5 21 14c-2 11-10 18-21 18s-19-7-21-18z" fill="#8a0c18" />
        <path d="M30 66c3-7 11-12 20-12s17 5 20 12l-5 7-5-9-5 9-5-9-5 9-5-9-5 9z" fill="#fff" />
        <path d="M36 80l4-7 5 9 5-9 5 9 5-9 4 7c-8 8-20 8-28 0z" fill="#fff" />
        <Both>
          <circle cx="32" cy="38" r="6" fill={INK} />
          <circle cx="34" cy="36" r="2" fill="#fff" />
          <path d="M22 28l16 5" stroke={INK} stroke-width="3.500" />
        </Both>
        <path d="M46 26v6M54 26v6" stroke={INK} stroke-width="3" />
      </>
    ),
  },
  {
    ground: ['#0f8a7a', '#054038'],
    art: (
      <>
        <path d="M28 50h44v32c0 12-10 16-22 16S28 94 28 82z" fill="#ffe6c4" />
        <path d="M60 50h12v32c0 11-8 15-18 16 6-12 8-30 6-48z" fill="#e8bd8e" />
        <path d="M6 56C6 26 26 8 50 8s44 18 44 48c-14 8-74 8-88 0z" fill="#e5232b" />
        <path d="M6 56C6 26 26 8 50 8 34 20 26 38 27 61c-9-1-17-3-21-5z" fill="#ff5d52" />
        <circle cx="50" cy="24" r="8.500" fill={PAPER} />
        <circle cx="24" cy="42" r="7" fill={PAPER} />
        <circle cx="76" cy="42" r="7" fill={PAPER} />
        <circle cx="50" cy="48" r="5" fill={PAPER} />
        <Both>
          <path d="M38 66c3 0 4 3 4 6s-1 6-4 6-4-3-4-6 1-6 4-6z" fill={INK} />
          <circle cx="32" cy="82" r="3.500" fill="#ff9f86" />
        </Both>
        <path d="M44 80c2 5 10 5 12 0" fill="none" stroke={INK} stroke-width="3.400" />
      </>
    ),
  },
  {
    ground: ['#ffb14a', '#e0662a'],
    art: (
      <>
        <path d="M0 88c20-8 80-8 100 0v12H0z" fill="#b8431a" />
        <path d="M22 72V46c0-8 12-8 12 0v12h8v16H26c-2 0-4-1-4-2zM78 62V34c0-8-12-8-12 0v12h-8v18h16c2 0 4-1 4-2z" fill="#0f7a38" />
        <path d="M32 96V36c0-12 8-19 18-19s18 7 18 19v60z" fill="#22a046" />
        <path d="M32 96V36c0-12 8-19 18-19-8 14-9 50-6 79z" fill="#54c95a" />
        <path d="M50 2c4 3 6 7 5 11 4-2 9-1 12 2-3 5-9 7-17 7s-14-2-17-7c3-3 8-4 12-2-1-4 1-8 5-11z" fill="#ff5d7d" />
        <circle cx="50" cy="16" r="3.600" fill="#ffe15a" />
        <path d="M41 45c3 0 4 2 4 5s-1 5-4 5-4-2-4-5 1-5 4-5zM59 45c3 0 4 2 4 5s-1 5-4 5-4-2-4-5 1-5 4-5z" fill={INK} />
        <path d="M43 62c3 6 11 6 14 0" fill="none" stroke={INK} stroke-width="3.600" />
        <path d="M36 74l5 3M36 84l5 3M64 72l-5 3M64 82l-5 3M50 82v6" stroke="#eaffd0" stroke-width="2.600" />
      </>
    ),
  },
  {
    ground: ['#d9862a', '#7a3a0c'],
    art: (
      <>
        <path d="M20 100c2-14 12-20 30-20s28 6 30 20z" fill="#6f7a88" />
        <Both>
          <path d="M12 12c12-2 22 6 24 16L18 44c-8-10-9-22-6-32z" fill="#6f7a88" />
          <path d="M17 19c6 0 12 4 13 10l-9 7c-4-5-5-11-4-17z" fill={PAPER} />
        </Both>
        <path d="M10 52c4-18 20-28 40-28s36 10 40 28L70 84 50 94 30 84z" fill="#a9b4c0" />
        <path d="M42 24h16l-4 32h-8z" fill="#5b6572" />
        <Both>
          <path d="M10 52c8-10 22-13 36-6l4 10-8 10c-12 6-24 2-32-14z" fill={INK} />
          <path d="M16 44c8-6 18-7 28-3l-2-6c-9-4-18-3-25 2z" fill={PAPER} />
          <circle cx="34" cy="54" r="6" fill={PAPER} />
          <circle cx="36" cy="54" r="3.300" fill={INK} />
        </Both>
        <path d="M34 72c4-8 28-8 32 0l-4 12-12 8-12-8z" fill={PAPER} />
        <path d="M42 68h16c0 6-4 10-8 10s-8-4-8-10z" fill={INK} />
        <path d="M50 78v7" stroke={INK} stroke-width="2.800" />
      </>
    ),
  },
  {
    ground: ['#b9e6ff', '#58a8ea'],
    art: (
      <>
        <path d="M14 100V46C14 22 30 6 50 6s36 16 36 40v54z" fill="#1d2747" />
        <path d="M50 6c20 0 36 16 36 40v54H68c8-34 4-72-18-94z" fill="#121a35" />
        <path d="M50 36c6-10 26-10 26 8 0 14-8 20-12 24v32H36V68c-4-4-12-10-12-24 0-18 20-18 26-8z" fill={PAPER} />
        <Both>
          <circle cx="37" cy="45" r="5.500" fill={INK} />
          <circle cx="39" cy="43" r="1.900" fill="#fff" />
        </Both>
        <path d="M50 48l13 8-13 9-13-9z" fill="#ff9a1f" />
        <path d="M37 56h26l-13 9z" fill="#d96a08" />
        <path d="M16 72c20 10 48 10 68 0v12c-20 10-48 10-68 0z" fill="#e5232b" />
        <path d="M60 82l14-3 4 21H64z" fill="#b3131f" />
      </>
    ),
  },
];

export const Portrait = ({ n }: { n: number }) => {
  const { ground, art } = LIST[n % LIST.length]!;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill={ground[0]} />
      <path d="M0 100L100 0v100z" fill={ground[1]} opacity=".7" />
      {art}
    </svg>
  );
};
