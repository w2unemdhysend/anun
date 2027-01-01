/** Puts the first picture (src/boot/first.*) into the page. Runs while the page is built, never in a browser. */
export interface Parts {
  css: string;
  html: string;
  /** Leaves the function `firstPicture` behind. */
  js: string;
  /** What the page fetches before the game can start, with its weight on the wire. */
  files: Readonly<Record<string, number>>;
  words: { uk: { failed: string; again: string }; en: { failed: string; again: string } };
}

const PLACE = '<!--first-picture-->';
const STYLES = /\s*<link rel="stylesheet"[^>]*>/g;
/** Nothing in it may end the script it stands in. */
const plain = (v: unknown): string => JSON.stringify(v).replaceAll('<', '\\u003c');

export function dress(page: string, { css, html, js, files, words }: Parts): string {
  if (!page.includes(PLACE) || !page.includes('</head>')) throw new Error(`index.html has no ${PLACE}`);
  // A browser draws nothing before the styles in the head have come. Behind the first picture they only hold up the game.
  const styles = page.match(STYLES) ?? [];
  const said = ({ failed, again }: { failed: string; again: string }) => ({ failed, again });
  const script = `<script>window.adunFirst=(()=>{${js}\nreturn firstPicture(${plain(files)},${plain({ uk: said(words.uk), en: said(words.en) })})})()</script>`;
  return page
    .replace(STYLES, '')
    .replace('</head>', () => `<style id="load-paint">${css}</style>\n  </head>`)
    .replace(PLACE, () => `${html}\n    ${script}${styles.join('')}`);
}
