import type { ComponentChildren, JSX } from 'preact';
import type { Tone } from '../../../../ui/bits';

/** Signs that only the workshop has, drawn like the icons of the rest of the game. */
const D = {
  trash: <path d="M4 7h16M9.500 6.500V4h5v2.500M6 7.500L7 20h10l1-12.500M10.200 11.500v4.700M13.800 11.500v4.700" />,
  dice: (
    <>
      <path d="M4 4h16v16H4z" />
      <path fill="currentColor" stroke="none" d="M7 7h3v3H7zM14 7h3v3h-3zM10.500 10.500h3v3h-3zM7 14h3v3H7zM14 14h3v3h-3z" />
    </>
  ),
  album: (
    <>
      <path d="M7 3.500h13.500V17H7zM3.500 7.500v13H17" />
      <path d="M7.500 14.500l4-4 2.500 2.500 2.500-2.500 3.500 3.500" stroke-width="2" />
    </>
  ),
  pencil: <path d="M4 20l1-5L15.500 4.500l4 4L9 19zM12.800 7.200l4 4" />,
  left: <path d="M14.500 5l-7 7 7 7" />,
  right: <path d="M9.500 5l7 7-7 7" />,
  film: <path fill="currentColor" stroke="none" d="M6 3.500l14 8.500-14 8.500z" />,
  folder: <path d="M3.500 19.500v-15h6.500l2 3h8.500v12zM12 10.500v5.500M9.500 13.500l2.500 2.500 2.500-2.500" />,
  frame: <path d="M3.500 8V3.500H8M16 3.500h4.500V8M20.500 16v4.500H16M8 20.500H3.500V16M8 12h8" />,
  l: <path d="M4 6h16M4 12h9M4 18h13" />,
  c: <path d="M4 6h16M7.500 12h9M5.500 18h13" />,
  r: <path d="M4 6h16M11 12h9M7 18h13" />,
} satisfies Record<string, JSX.Element>;
export type SignId = keyof typeof D;

export const Sign = ({ of, size = 22 }: { of: SignId; size?: number }) => (
  <svg class="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">
    {D[of]}
  </svg>
);

/** A button of the game with one of these signs on it. Without words it is a square, and `label` says what it does. */
export const SignBtn = (p: { of: SignId; tone?: Tone; cls?: string; label?: string; disabled?: boolean; onClick(): void; children?: ComponentChildren }) => (
  <button type="button" class={`btn ${p.tone ?? 'ink'} ${p.children === undefined ? 'square' : ''} ${p.cls ?? ''}`} disabled={p.disabled} aria-label={p.label} title={p.label} onClick={p.onClick}>
    <Sign of={p.of} />
    {p.children !== undefined && <span>{p.children}</span>}
  </button>
);
