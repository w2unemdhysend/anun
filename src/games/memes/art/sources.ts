/** Where the famous pictures are shown from. Nothing of them lies on this site. */

/** One state of the open library, so that no picture changes or disappears overnight. */
const MEMEGEN = 'c435ac45c7ea0f275b91f3a0863d73f86616109e';
const LINKS = {
  i: { name: 'Imgflip', href: 'https://imgflip.com' },
  m: { name: 'Memegen', href: 'https://github.com/jacebrowning/memegen' },
} as const;

const homeOf = (src: string): keyof typeof LINKS => (src.startsWith('i/') ? 'i' : 'm');

/** Every address of a picture, the best one first. */
export function sourcesOf(src: string): string[] {
  const path = src.slice(2);
  if (homeOf(src) === 'i') return [`https://i.imgflip.com/${path}`];
  return [`https://cdn.jsdelivr.net/gh/jacebrowning/memegen@${MEMEGEN}/templates/${path}`, `https://raw.githubusercontent.com/jacebrowning/memegen/${MEMEGEN}/templates/${path}`];
}

/** The addresses of a small picture that stands still, for lists. */
export function peeksOf({ src, peek = src }: { src: string; peek?: string }): string[] {
  return homeOf(src) === 'i' ? [4, 2].map((size) => `https://i.imgflip.com/${size}/${src.slice(2).replace(/\.\w+$/, '')}.jpg`) : sourcesOf(peek);
}

/** The site that shows a picture. Its name has to be a link to it. */
export const linkOf = (src: string): { name: string; href: string } => LINKS[homeOf(src)];
