import { Fragment, type ComponentChildren, type VNode } from 'preact';

const escape = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** Only the page can use these: names for its styles, its events, its screen readers. */
const HOUSE = /^(key|ref|class|style|role|children|pathLength|on[A-Z].*|aria-.*|data-.*)$/;

/** Plain drawings as text. Enough for pictures without state, which is all the artwork of the game. */
export function markup(node: ComponentChildren): string {
  if (node == null || typeof node === 'boolean') return '';
  if (Array.isArray(node)) return node.map(markup).join('');
  if (typeof node !== 'object') return escape(String(node));
  const { type, props } = node as VNode<Record<string, unknown>>;
  if (type === Fragment) return markup(props.children as ComponentChildren);
  if (typeof type === 'function') return markup((type as (p: unknown) => ComponentChildren)(props));
  const own = Object.entries(props).filter(([k, v]) => !HOUSE.test(k) && v != null && v !== false);
  // Numerals take their font from the styles, which stay behind.
  if (type === 'text') own.push(['font-family', 'Unbounded'], ['font-weight', 900]);
  const inside = markup(props.children as ComponentChildren);
  return `<${type}${own.map(([k, v]) => ` ${k}="${escape(String(v))}"`).join('')}${inside ? `>${inside}</${type}>` : '/>'}`;
}

/** An `<svg>` of the page as a file of its own, with real colours instead of the page's names for them. */
export function standalone(node: ComponentChildren, colors: ReadonlyMap<string, string>, ink: string): string {
  const names: string[] = [];
  const svg = markup(node)
    // The page counts its masks from when it was opened. In a file the count starts anew, so the same drawing is the same file.
    .replace(/\bway\d+\b/g, (id) => `way${(names.includes(id) ? names.indexOf(id) : names.push(id) - 1) + 1}`)
    .replace(/var\(--([\w-]+)\)/g, (_, name: string) => colors.get(name) ?? ink)
    .replace(/currentColor/g, ink);
  const [, head = '', rest = ''] = /^<svg([^>]*)>([\s\S]*)$/.exec(svg)!;
  const [, , w = '24', h = '24'] = (/viewBox="([^"]+)"/.exec(head)?.[1] ?? '').split(/\s+/);
  const kept = head.replace(/ (width|height|preserveAspectRatio)="[^"]*"/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg"${kept} width="${w}" height="${h}">${rest}\n`;
}
