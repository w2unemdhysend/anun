import { corners, plain, plates } from './plate';

/**
 * Takes a screen apart into plain boxes, texts, vectors and pictures with every measure written out, so it looks the
 * same at any window size and without the game's own styles. That is what importers for Figma can read reliably.
 */

const INHERITED = [
  'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'text-transform',
  'text-shadow', 'white-space', 'word-break', 'overflow-wrap', 'visibility', 'paint-order', '-webkit-text-stroke-width', '-webkit-text-stroke-color',
];
const OWN = [
  'display', 'position', 'top', 'left', 'float', 'z-index', 'width', 'height',
  'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'align-content', 'align-self', 'justify-items', 'justify-self', 'order', 'row-gap', 'column-gap',
  'grid-template-columns', 'grid-template-rows', 'grid-template-areas', 'grid-auto-flow', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end',
  'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'background-clip', 'background-origin',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  'box-shadow', 'opacity', 'filter', 'clip-path', 'mask-image', 'mask-size', 'mask-position', 'mask-repeat', 'mix-blend-mode', 'isolation',
  'transform', 'transform-origin', 'translate', 'rotate', 'scale', 'perspective', 'transform-style', 'backface-visibility',
  'overflow-x', 'overflow-y', 'object-fit', 'object-position', 'vertical-align', 'text-overflow', 'text-decoration-line',
  '-webkit-line-clamp', '-webkit-box-orient',
];
const DRAWN = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset',
  'opacity', 'filter', 'mix-blend-mode', 'visibility', 'paint-order', 'text-anchor', 'font-family', 'font-size', 'font-weight',
];

/** Styles used so far. Equal ones share a class, or a page full of screens would be mostly repetition. */
export class Sheet {
  private readonly names = new Map<string, string>();
  constructor(private readonly prefix: string) {}
  name(style: string): string {
    let name = this.names.get(style);
    if (!name) this.names.set(style, (name = `${this.prefix}${this.names.size.toString(36)}`));
    return name;
  }
  get css(): string {
    return [...this.names].map(([style, name]) => `.${name}{${style}}`).join('\n');
  }
}

const safe = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** Figma has the fonts under the names Google gives them. */
const font = (v: string): string => v.replace(/"(Unbounded|Rubik) Variable"/g, '$1, "$1 Variable"');

/** Stickers appear on many screens and in both themes. */
const packed = new Map<string, string>();

/** The world of a phone or a desktop window, frozen. */
export function snapshot(root: HTMLElement, sheet: Sheet, pictures: { stage(): string }): string {
  const doc = root.ownerDocument;
  const win = doc.defaultView!;
  const bare = doc.body.appendChild(doc.createElement('div'));
  const usual = Object.fromEntries(OWN.map((p) => [p, win.getComputedStyle(bare).getPropertyValue(p)]));
  bare.remove();

  /** A picture as small as it is shown, inside the page itself. */
  const inline = (img: HTMLImageElement): string => {
    const w = Math.max(1, Math.min(img.naturalWidth, Math.ceil(img.clientWidth * 2)));
    if (!img.naturalWidth || !w) return img.src;
    const key = `${w} ${img.src}`;
    const known = packed.get(key);
    if (known) return known;
    const canvas = doc.createElement('canvas');
    canvas.width = w;
    canvas.height = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/webp', 0.86);
    packed.set(key, data);
    return data;
  };

  const styleOf = (el: Element, pseudo: string | null, parent: CSSStyleDeclaration | null): [string, CSSStyleDeclaration] => {
    const c = win.getComputedStyle(el, pseudo);
    let out = '';
    const put = (p: string, v: string): void => void (out += `${p}:${v};`);
    for (const p of INHERITED) {
      const v = c.getPropertyValue(p);
      if (p === '-webkit-text-stroke-color' && c.getPropertyValue('-webkit-text-stroke-width') === '0px') continue;
      if (v && v !== parent?.getPropertyValue(p)) put(p, p === 'font-family' ? font(v) : plain(v));
    }
    const placed = c.position !== 'static';
    const turned = ['transform', 'rotate', 'scale'].some((p) => c.getPropertyValue(p) !== 'none') || c.perspective !== 'none';
    for (const p of OWN) {
      const v = c.getPropertyValue(p);
      if (!v || (v === usual[p] && p !== 'width' && p !== 'height')) continue;
      if ((p === 'top' || p === 'left') && !placed) continue;
      if (p === 'transform-origin' && !turned) continue;
      // The colour of a border that is not there.
      if (/^border-.*-color$/.test(p) && c.getPropertyValue(p.replace('color', 'width')) === '0px') continue;
      if (/^(width|height)$/.test(p) && (v === 'auto' || c.display === 'inline')) continue;
      // What scrolls on a phone is simply cut off on a drawing. And without its list an item must not grow a bullet.
      put(p, /^overflow/.test(p) ? 'hidden' : v === 'list-item' ? 'block' : plain(v));
    }
    // Sizes are final: nothing grows or shrinks any more.
    if (parent && /flex/.test(parent.display)) put('flex', '0 0 auto');
    return [out, c];
  };

  const vector = (el: Element, above: CSSStyleDeclaration | null): string => {
    const c = win.getComputedStyle(el);
    if (c.display === 'none') return '';
    const tag = el.tagName;
    let attrs = '';
    for (const { name, value } of [...el.attributes]) if (!/^(class|style|aria-.*|role|data-.*)$/.test(name) && !DRAWN.includes(name)) attrs += ` ${name}="${safe(value)}"`;
    if (!/^(defs|clipPath|linearGradient|radialGradient|stop|filter|fe\w+|mask|title)$/.test(tag))
      for (const p of DRAWN) {
        const v = c.getPropertyValue(p);
        if (v && v !== above?.getPropertyValue(p) && !(p === 'opacity' && v === '1') && !(p === 'filter' && v === 'none') && !(p === 'mix-blend-mode' && v === 'normal')) attrs += ` ${p}="${safe(p === 'font-family' ? font(v) : plain(v))}"`;
      }
    else for (const p of DRAWN) if (el.hasAttribute(p)) attrs += ` ${p}="${safe(el.getAttribute(p)!)}"`;
    if (tag === 'stop') attrs += ` stop-color="${plain(c.getPropertyValue('stop-color'))}" stop-opacity="${c.getPropertyValue('stop-opacity')}"`;
    const moved = ['transform', 'rotate', 'scale', 'translate'].filter((p) => c.getPropertyValue(p) !== 'none' && !(p === 'transform' && el.hasAttribute('transform')));
    if (moved.length && tag !== 'svg') attrs += ` style="${safe([...moved, 'transform-origin', 'transform-box'].map((p) => `${p}:${c.getPropertyValue(p)}`).join(';'))}"`;
    const inside = [...el.childNodes].map((n) => (n.nodeType === 3 ? safe(n.textContent ?? '') : n.nodeType === 1 ? vector(n as Element, c) : '')).join('');
    return `<${tag}${attrs}>${inside}</${tag}>`;
  };

  /** The chamfered plate below everything in the element, as shapes instead of a mask. */
  const plate = (c: CSSStyleDeclaration, w: number, h: number): string => {
    const points = corners(c.clipPath, w, h);
    const shapes = points && plates(points, c.backgroundImage, c.backgroundColor, h);
    if (!shapes?.length) return '';
    const at = sheet.name('position:absolute;left:0;top:0;z-index:-1;display:block;');
    const n = (v: number): string => String(+v.toFixed(2));
    return `<svg class="${at}" data-name="plate" xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}">${shapes.map((s) => `<polygon fill="${plain(s.fill)}" points="${s.points.map((p) => p.map(n).join(',')).join(' ')}"/>`).join('')}</svg>`;
  };

  const box = (style: string, c: CSSStyleDeclaration, name: string, inside: string, w: number, h: number): string => {
    const shape = plate(c, w, h);
    if (shape) style = `${style.replace(/(background-(color|image)|isolation):[^;]*;/g, '')}isolation:isolate;${c.position === 'static' ? 'position:relative;' : ''}`;
    return `<div class="${sheet.name(style)}" data-name="${safe(name)}">${shape}${inside}</div>`;
  };

  const pseudo = (el: Element, which: '::before' | '::after', parent: CSSStyleDeclaration): string => {
    const content = win.getComputedStyle(el, which).content;
    if (content === 'none' || content === 'normal') return '';
    const [style, c] = styleOf(el, which, parent);
    if (c.display === 'none' || c.opacity === '0') return '';
    const text = /^"(.*)"$/.exec(content)?.[1] ?? '';
    return box(style, c, which.slice(2), safe(text), parseFloat(c.width) || 0, parseFloat(c.height) || 0);
  };

  const lines = (node: Text): string => {
    let out = '';
    let last: number | null = null;
    for (const m of node.data.matchAll(/\S+/g)) {
      const range = doc.createRange();
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const top = Math.round(range.getBoundingClientRect().top);
      out += `${last === null ? '' : Math.abs(top - last) > 3 ? '<br>' : ' '}${safe(m[0])}`;
      last = top;
    }
    return out;
  };

  const walk = (el: Element, parent: CSSStyleDeclaration | null): string => {
    const seen = win.getComputedStyle(el);
    if (seen.display === 'none' || (seen.opacity === '0' && el !== root) || /^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(el.tagName)) return '';
    if (seen.visibility === 'hidden' && ![...el.querySelectorAll('*')].some((d) => win.getComputedStyle(d).visibility === 'visible')) return '';
    if (el.tagName === 'BR') return '<br>';
    let [style, c] = styleOf(el, null, parent);
    // Whole widths rounded up would push the last one to the next line, so a single row says that it is one.
    if (/flex/.test(c.display) && c.flexWrap === 'wrap') {
      const boxes = [...el.children].map((k) => k.getBoundingClientRect()).filter((r) => r.width);
      const top = Math.max(...boxes.map((r) => r.top));
      if (boxes.every((r) => r.bottom > top)) style = style.replace(/flex-wrap:[^;]*;/, '');
    }
    const { offsetWidth: w = 0, offsetHeight: h = 0 } = el as HTMLElement;
    const name = el.id || el.classList[0] || el.tagName.toLowerCase();
    // Empty layers that wait for confetti only get in the way of a click in Figma.
    if (/^(fx|spam)$/.test(el.id) && !el.childNodes.length) return '';
    if (el.tagName.toLowerCase() === 'svg') {
      const drawn = vector(el, null).replace(/ (width|height)="[^"]*"/, '').replace(/ (width|height)="[^"]*"/, '');
      return drawn.replace(/^<svg/, `<svg xmlns="http://www.w3.org/2000/svg" width="${parseFloat(c.width)}" height="${parseFloat(c.height)}" class="${sheet.name(`${style}overflow:${c.overflow};`)}" data-name="${safe(name)}"`);
    }
    if (el instanceof win.HTMLCanvasElement) {
      const src = el.id === 'stage' ? pictures.stage() : el.width && el.height ? el.toDataURL('image/webp', 0.9) : '';
      return src ? `<img alt="" class="${sheet.name(style)}" data-name="${safe(name)}" src="${src}">` : '';
    }
    if (el instanceof win.HTMLImageElement) return `<img alt="" class="${sheet.name(style)}" data-name="${safe(name)}" src="${inline(el)}">`;
    if (el instanceof win.HTMLInputElement) {
      if (el.type === 'file' || el.type === 'hidden') return '';
      if (el.type === 'range') return box(style, c, name, '', w, h);
      style = `${style.replace(/display:[^;]*;/, '')}display:flex;align-items:center;white-space:nowrap;`;
      if (c.textAlign === 'center') style += 'justify-content:center;';
      if (!el.value) {
        const hint = win.getComputedStyle(el, '::placeholder');
        for (const p of ['color', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-transform']) style += `${p}:${plain(font(hint.getPropertyValue(p)))};`;
      }
      return box(style, c, name, safe(el.value || el.placeholder), w, h);
    }
    // A button centres what is in it without saying so in its styles.
    if (el.tagName === 'BUTTON' && !/flex|grid/.test(c.display)) {
      const inside = [...el.childNodes].map((n) => (n.nodeType === 3 ? safe(n.textContent ?? '') : n.nodeType === 1 ? walk(n as Element, c) : '')).join('');
      style = `${style.replace(/(^|;)(display|align-items):[^;]*;/g, '$1')}display:flex;align-items:center;`;
      return box(style, c, name, `${pseudo(el, '::before', c)}<div class="${sheet.name('width:100%;')}">${inside}</div>${pseudo(el, '::after', c)}`, w, h);
    }
    // A line that fits today must not break because another program measures letters a little wider.
    const only = el.childNodes.length > 0 && [...el.childNodes].every((n) => n.nodeType === 3 || n.nodeType === 8);
    if (only && el.textContent?.trim()) {
      // For the same reason: a name that is whole here does not get an ellipsis there.
      if (el.scrollWidth <= el.clientWidth) style = style.replace(/text-overflow:[^;]*;/, '');
      const range = doc.createRange();
      range.selectNodeContents(el);
      const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
      const even = c.getPropertyValue('text-wrap-style') === 'balance';
      if ((tops.size === 1 || even) && !/nowrap/.test(style)) style = `${style.replace(/white-space:[^;]*;/, '')}white-space:nowrap;`;
      // Lines of equal length are the browser's own trick: here they are broken where it broke them.
      if (tops.size > 1 && even && el.childNodes.length === 1) return box(style, c, name, pseudo(el, '::before', c) + lines(el.firstChild as Text) + pseudo(el, '::after', c), w, h);
    }
    const inside = [...el.childNodes].map((n) => (n.nodeType === 3 ? safe(n.textContent ?? '') : n.nodeType === 1 ? walk(n as Element, c) : '')).join('');
    return box(style, c, name, pseudo(el, '::before', c) + inside + pseudo(el, '::after', c), w, h);
  };

  return walk(root, null);
}
