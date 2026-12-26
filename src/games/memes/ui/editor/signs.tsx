import type { JSX } from 'preact';

/** Signs only the editor needs, on the same grid and with the same line as the rest of the icons. */
const SIGNS: Record<string, JSX.Element> = {
  undo: <path d="M8.500 4.500L3.500 9.500l5 5M4.500 9.500H14a5 5 0 0 1 0 10h-4" />,
  redo: <path d="M15.500 4.500l5 5-5 5M19.500 9.500H10a5 5 0 0 0 0 10h4" />,
  l: <path d="M4 5.500h16M4 12h9M4 18.500h13" />,
  c: <path d="M4 5.500h16M7.500 12h9M5.500 18.500h13" />,
  r: <path d="M4 5.500h16M11 12h9M7 18.500h13" />,
  front: (
    <>
      <path d="M8 14.500H3.500v-11h11V8" />
      <path fill="currentColor" d="M10 10h10.500v10.500H10z" />
    </>
  ),
  behind: (
    <>
      <path fill="currentColor" d="M3.500 3.500H14V14H3.500z" />
      <path d="M17.500 10h3v10.500H10v-3" />
    </>
  ),
  copy: <path d="M8 8h12.500v12.500H8zM15.500 3.500h-12v12M14.200 11.200v6M11.200 14.200h6" />,
  bin: <path d="M3.500 7h17M9 6.500v-3h6v3M6 7.500l1 13h10l1-13M10.500 11.500v5M13.500 11.500v5" />,
  size: <path d="M13.500 4H20v6.500M10.500 20H4v-6.500M19 5l-5.500 5.500M5 19l5.500-5.500" />,
  angle: <path d="M20.500 19.500H4L15.500 5M14.500 19a11 11 0 0 0-3.300-7.500" />,
  turn: <path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.500 3.500v4.300h-4.300" />,
  style: <path fill="currentColor" d="M10 3l1.900 5.600L17.500 10.500l-5.600 1.900L10 18l-1.900-5.600L2.500 10.500l5.600-1.900zM18.500 14.500l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1z" />,
  more: <path d="M5.500 9l6.500 6.500L18.500 9" />,
  font: <path d="M4 20L12 4l8 16M7.500 14.500h9" />,
  look: (
    <>
      <path d="M6.500 3.500h11v5h-3v12h-5v-12h-3z" />
      <path d="M20.500 12v8.500h-2" />
    </>
  ),
  colour: <path fill="currentColor" d="M12 2.500c4 5 6.500 8.200 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 10.700 8 7.500 12 2.500z" />,
  place: <path d="M12 3v18M3 12h18M9 5.500l3-3 3 3M9 18.500l3 3 3-3M5.500 9l-3 3 3 3M18.500 9l3 3-3 3" />,
  over: (
    <>
      <path d="M3 4h18v16H3z" />
      <path d="M7 8.500h10M9 15.800h6" />
    </>
  ),
  top: (
    <>
      <path d="M4 3h16M4 7.500h10" />
      <path fill="currentColor" d="M4 12.500h16V21H4z" />
    </>
  ),
  bottom: (
    <>
      <path fill="currentColor" d="M4 3h16v8.500H4z" />
      <path d="M4 16.500h16M7 21h10" />
    </>
  ),
  pause: <path fill="currentColor" d="M6 5h3v14H6zM15 5h3v14h-3z" />,
  play: <path fill="currentColor" d="M7 4.500l12 7.500-12 7.500z" />,
  time: (
    <>
      <path d="M4.500 19c1-9 6-3 8.500-7.500" stroke-dasharray="2.500 4" />
      <path fill="currentColor" d="M16 3.500l4.500 4.500L16 12.500 11.500 8z" />
    </>
  ),
  point: <path d="M12 4l8 8-8 8-8-8z" />,
  from: <path d="M4.500 4v16M9 12h10.500M15 7.500l4.500 4.500-4.500 4.500" />,
  to: <path d="M19.500 4v16M4 12h10.500M10 7.500l4.500 4.500-4.500 4.500" />,
  poster: (
    <>
      <path d="M3 2.500h18v19H3z" />
      <path fill="currentColor" d="M7.500 7h9v5h-9z" />
      <path d="M7.500 17h9" />
    </>
  ),
};

export const Sign = ({ name, size = 20 }: { name: string; size?: number }) => (
  <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">
    {SIGNS[name]}
  </svg>
);
