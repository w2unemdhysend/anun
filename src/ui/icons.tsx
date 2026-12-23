import type { JSX } from 'preact';

/** One chunky icon family on a 24 unit grid. Everything in the interface uses these, never font glyphs. */
const P: Record<string, JSX.Element> = {
  shuffle: <path d="M3 7h3.500c5 0 6 10 11 10H21M3 17h3.500c1.700 0 2.900-1.200 3.900-2.700M13.600 9.700c1-1.500 2.200-2.700 3.900-2.700H21M18 3.800L21.200 7 18 10.200M18 13.800l3.200 3.200-3.200 3.200" />,
  scales: (
    <>
      <path d="M12 3.500v17M7 20.500h10M4 7.500h16" />
      <path fill="currentColor" d="M4 8l-2.700 6.500h5.400zM20 8l-2.700 6.500h5.400z" />
    </>
  ),
  endless: <path d="M12 12c-2-2.700-3.500-4-5.500-4a4 4 0 0 0 0 8c2 0 3.500-1.300 5.500-4s3.500-4 5.500-4a4 4 0 0 1 0 8c-2 0-3.500-1.300-5.500-4z" />,
  keycard: (
    <>
      <path fill="currentColor" stroke="none" d="M3 3h7.700v7.700H3zM13.300 13.300H21V21h-7.700z" />
      <path d="M14.300 4.200h5.700v5.700h-5.700zM4 14.300h5.700V20H4z" />
    </>
  ),
  send: <path fill="currentColor" d="M3 4.500L21 12 3 19.500l2.700-6.300L14 12 5.700 10.800z" />,
  link: <path d="M9.5 14.5l5-5M8 11l-2.6 2.600a3.7 3.7 0 0 0 5.2 5.200L13 16.400M11 7.600l2.4-2.400a3.7 3.7 0 0 1 5.2 5.200L16 13" />,
  gear: (
    <>
      <path fill="currentColor" stroke="none" d="M10.3 2h3.400l.5 2.7 1.9.8 2.3-1.6 2.4 2.4-1.6 2.3.8 1.9 2.7.5v3.400l-2.7.5-.8 1.9 1.6 2.3-2.4 2.4-2.3-1.6-1.9.8-.5 2.700h-3.400l-.5-2.7-1.9-.8-2.3 1.6-2.4-2.4 1.6-2.3-.8-1.9-2.7-.5v-3.400l2.7-.5.8-1.9-1.6-2.3 2.4-2.4 2.3 1.6 1.9-.8zM12 8.400a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.200z" />
    </>
  ),
  sound: (
    <>
      <path fill="currentColor" d="M3 9.500h4L12 5v14l-5-4.500H3z" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.300a8 8 0 0 1 0 11.4" />
    </>
  ),
  mute: (
    <>
      <path fill="currentColor" d="M3 9.500h4L12 5v14l-5-4.500H3z" />
      <path d="M16 9.500l5 5M21 9.500l-5 5" />
    </>
  ),
  sticker: (
    <>
      <path fill="currentColor" stroke="none" d="M12 2.500a9.5 9.5 0 1 0 9.5 9.500c0-.5 0-1-.1-1.5-4.5.3-7.7-2.8-7.9-7.9-.5-.1-1-.1-1.5-.1z" />
      <path stroke="var(--icon-cut, #21090e)" d="M8 10.500v.6M14 11.500v.6M8 15c2 2 5 2 7-.3" />
      <path d="M15.5 3.200c.4 3.2 2.3 5 5.3 5.3" />
    </>
  ),
  glow: (
    <>
      <path fill="currentColor" stroke="none" d="M12 7l4.300 2.500v5L12 17l-4.300-2.500v-5z" />
      <path class="ray" d="M12 1.500v2.800M12 19.700v2.800M2.900 6.700l2.400 1.400M18.700 15.900l2.400 1.400M2.900 17.300l2.400-1.400M18.700 8.100l2.400-1.400" />
    </>
  ),
  calm: <path d="M2.800 9.500c2.300 3.700 5.600 5.600 9.200 5.600s6.900-1.900 9.200-5.600M5.300 12.900l-2.300 2.700M9.300 14.800l-1.100 3.500M14.700 14.800l1.100 3.500M18.700 12.900l2.300 2.700" />,
  gauge: (
    <>
      <path d="M4.500 18.500a9 9 0 1 1 15 0" />
      <path fill="currentColor" stroke="none" d="M10 16.500L17.500 8l-3.300 10.800a2.300 2.300 0 0 1-4.200-2.300z" />
    </>
  ),
  sliders: (
    <>
      <path d="M3.500 7h17M3.500 17h17" />
      <path fill="currentColor" stroke="none" d="M6 3h5v8H6zM13.500 13h5v8h-5z" />
    </>
  ),
  down: <path d="M5 9l7 7 7-7" />,
  close: <path d="M5.5 5.500l13 13M18.5 5.500l-13 13" />,
  back: <path d="M14.5 5L7.5 12l7 7" />,
  plus: <path d="M12 4.500v15M4.5 12h15" />,
  robot: (
    <>
      <path d="M12 6V3" />
      <circle cx="12" cy="2.8" r="1.3" fill="currentColor" />
      <path fill="currentColor" d="M5.5 7h13v10.500h-13z" />
      <path stroke="var(--icon-cut, #21090e)" d="M9 11v1.500M15 11v1.500M9.5 15h5" />
      <path d="M2.8 10v4.500M21.2 10v4.500M8.5 20.500h7" />
    </>
  ),
  crown: <path fill="currentColor" d="M3.5 18.500L2.5 7l5.3 4L12 4.5 16.2 11l5.3-4-1 11.500z" />,
  swap: <path d="M4 8.500h14.500M14.5 4l4.5 4.500-4.5 4.500M20 15.500H5.500M9.5 11L5 15.500 9.5 20" />,
  hand: (
    <path
      fill="currentColor"
      d="M7.5 12.500V6a1.4 1.4 0 0 1 2.8 0v4.500V4a1.4 1.4 0 0 1 2.8 0v6.500V5a1.4 1.4 0 0 1 2.8 0v7V8.500a1.4 1.4 0 0 1 2.8 0V15c0 4-2.5 6.500-6 6.500-3 0-4.5-1.3-6-4l-2.600-4.600c-.8-1.500 1-2.600 2-1.400z"
    />
  ),
  check: <path d="M4.5 12.800l5 5L20 6.5" />,
  upload: <path d="M12 15.500V4.500M7 9l5-5 5 5M4 15.500V20h16v-4.5" />,
  exit: <path d="M13.5 4H5v16h8.500M10 12h11M17 7.500l4.5 4.5-4.5 4.5" />,
  expand: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  globe: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.5 9.500h17M3.5 14.500h17M12 3c-5 5.5-5 12.5 0 18M12 3c5 5.5 5 12.5 0 18" />,
  refresh: <path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.400M19.5 3.500v4.300h-4.3" />,
  eye: (
    <>
      <path d="M2 12c4-7.3 16-7.3 20 0-4 7.3-16 7.3-20 0z" />
      <circle cx="12" cy="12" r="3.3" fill="currentColor" />
    </>
  ),
  shield: <path fill="currentColor" d="M12 2.500l8 3v6c0 5-3.5 8.3-8 10-4.5-1.7-8-5-8-10v-6z" />,
  target: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      <path d="M12 1.500v5M12 17.500v5M1.5 12h5M17.5 12h5" />
    </>
  ),
  cards: (
    <>
      <path d="M8.5 3.500h10.500v14" />
      <path fill="currentColor" d="M4.5 7h10.500v14H4.500z" />
    </>
  ),
  draw: (
    <>
      <path fill="currentColor" d="M3.5 4h9v13h-9z" />
      <path d="M16 10.500h5.500M18.7 7.800v5.4" />
      <path d="M15 20.500H7" />
    </>
  ),
  trophy: (
    <>
      <path fill="currentColor" d="M7 3.500h10V10a5 5 0 0 1-10 0z" />
      <path d="M7 5.500H3.500C3.5 9 5 10.8 7.5 11M17 5.500h3.500c0 3.5-1.5 5.3-4 5.500M12 15v4M8 20.500h8" />
    </>
  ),
  help: <path d="M8 8.500C8 3.5 16.5 3.5 16.5 8.500c0 3.3-4.3 3.6-4.3 7M12.2 19.500v.6" />,
  people: (
    <>
      <circle cx="8.5" cy="8" r="3.7" fill="currentColor" />
      <path fill="currentColor" d="M1.8 20c0-8 13.4-8 13.4 0z" />
      <path d="M15.5 5a3.5 3.5 0 0 1 0 6.500M18 14.500c2.7.8 4 2.7 4.2 5.5" />
    </>
  ),
  rules: <path d="M4 5.500h2M10 5.500h10M4 12h2M10 12h10M4 18.500h2M10 18.500h10" />,
  music: (
    <>
      <path d="M9 17.500V5l11-2v12.500" />
      <path fill="currentColor" d="M9 17.500a3 2.500 0 1 1-6 0 3 2.500 0 0 1 6 0zM20 15.500a3 2.500 0 1 1-6 0 3 2.500 0 0 1 6 0z" />
    </>
  ),
  nomusic: (
    <>
      <path d="M9 17.500V5l5-.900" />
      <path fill="currentColor" d="M9 17.500a3 2.500 0 1 1-6 0 3 2.500 0 0 1 6 0z" />
      <path d="M15.500 11.500l6 6M21.500 11.500l-6 6" />
    </>
  ),
  shout: (
    <>
      <path fill="currentColor" d="M3 9.500h4.500L17 4v15l-9.500-5H3z" />
      <path d="M7 14l1.500 6h3l-1-4.500M20 8.500a4.500 4.500 0 0 1 0 6" />
    </>
  ),
  spark: <path fill="currentColor" d="M13.500 2L5 13.500h5.500L9 22l9.500-12.500H13z" />,
  arena: (
    <>
      <path fill="currentColor" stroke="none" d="M12 5L22 10.500 12 16 2 10.500z" />
      <path d="M2.500 14.500L12 19.700l9.500-5.200" />
    </>
  ),
  pack: (
    <>
      <path fill="currentColor" d="M4 9h16v11.500H4z" />
      <path d="M2.500 9h19M12 9v11.500M12 9C8 8.500 6 3.500 9 3s3 6 3 6 0-6.500 3-6 1 5.500-3 6z" />
      <path stroke="var(--icon-cut, #21090e)" d="M12 11v8" />
    </>
  ),
  eject: <path fill="currentColor" d="M12 4l8.500 9.500h-17zM4 17h16v3.500H4z" />,
  minus: <path d="M4.500 12h15" />,
  brush: (
    <>
      <path d="M20.5 3.500L11 13" />
      <path fill="currentColor" d="M10.5 12c2.5.5 3.5 2 3 4-.6 3-4.5 5-10 4.5 1.7-1.2 1.7-2.5 2-4.5.4-2.8 2.5-4.5 5-4z" />
    </>
  ),
  dots: (
    <g fill="currentColor" stroke="none">
      <circle cx="5" cy="12" r="2.3" />
      <circle cx="12" cy="12" r="2.3" />
      <circle cx="19" cy="12" r="2.3" />
    </g>
  ),
  offline: <path d="M3.5 3.500l17 17M2.5 10c1.5-1.5 3-2.5 5-3.200M21.5 10c-2.5-2.5-6-4-9.5-4M6 14c1-1 2-1.6 3.2-2M18 14c-.6-.6-1.3-1.1-2-1.500M12 18.500v.1" />,
  lock: (
    <>
      <path d="M7.500 11V7.500a4.500 4.500 0 0 1 9 0V11" />
      <path fill="currentColor" d="M5 11h14v9.500H5z" />
    </>
  ),
  save: <path d="M12 4v11M7 10.500l5 5 5-5M4 15.500V20h16v-4.500" />,
  medal: (
    <>
      <path fill="currentColor" stroke="none" d="M4.500 1.500h5L12 7l2.500-5.500h5l-4.300 8.300h-6.400z" />
      <circle cx="12" cy="15.800" r="6.700" fill="currentColor" stroke="none" />
      <path stroke="none" fill="var(--icon-cut, #21090e)" d="M12 11.800l1.200 2.600 2.800.4-2 2 .5 2.800-2.500-1.300-2.500 1.300.5-2.800-2-2 2.800-.4z" />
    </>
  ),
  frame: (
    <>
      <path d="M7 3h14v14l-4 4H3V7z" />
      <path fill="currentColor" d="M9.500 9h5.500v5.500l-.5.500H9z" />
    </>
  ),
  play: <path fill="currentColor" d="M7 4.500l12 7.5-12 7.500z" />,
};

export const Icon = ({ name, size = 22 }: { name: keyof typeof P | string; size?: number }) => (
  <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">
    {P[name]}
  </svg>
);
