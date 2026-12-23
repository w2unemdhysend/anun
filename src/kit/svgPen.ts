/**
 * Stands in for a canvas and writes SVG instead, so the card artwork can be opened as editable shapes.
 * It knows exactly the part of Canvas 2D that src/scene/cardInk.ts, cardArt.ts and decks.ts draw with.
 */
type Matrix = [number, number, number, number, number, number];
type Paint = string | Shade;

interface State {
  m: Matrix;
  fillStyle: Paint;
  strokeStyle: Paint;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  globalAlpha: number;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetY: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  clip: string;
}

const num = (n: number): string => String(+n.toFixed(2) || 0);
const n3 = (n: number): string => String(+n.toFixed(3));

/** Any colour the card art uses, as a plain #rrggbb and its opacity. */
export function solid(color: string): [hex: string, alpha: number] {
  if (color[0] === '#') {
    const h = color.length < 6 ? [...color.slice(1)].map((c) => c + c).join('') : color.slice(1);
    return [`#${h.slice(0, 6).toLowerCase()}`, h.length > 6 ? parseInt(h.slice(6), 16) / 255 : 1];
  }
  const [r = 0, g = 0, b = 0, a = 1] = (color.match(/[\d.]+%?/g) ?? []).map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : Number(v)));
  return [`#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`, a];
}

class Shade {
  readonly stops: [number, string][] = [];
  constructor(
    readonly kind: 'linear' | 'radial' | 'conic',
    readonly at: number[],
  ) {}
  addColorStop(offset: number, color: string): void {
    this.stops.push([offset, color]);
  }
}

export class SvgPen {
  private s: State = {
    m: [1, 0, 0, 1, 0, 0],
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    clip: '',
  };
  private readonly stack: State[] = [];
  private d = '';
  private pen = false;
  private readonly defs: string[] = [];
  /** `dots`: plain squares or circles in one solid colour, which more of the same can join. */
  private readonly out: { clip: string; el: string; dots?: string | undefined }[] = [];
  private dotted = true;
  private ids = 0;

  /** `prefix` keeps the names of gradients apart when several drawings share a page. */
  constructor(
    private readonly width: number,
    private readonly height: number,
    private readonly prefix = 'p',
    /** Height of capitals over their size. A browser can measure it, a script cannot. */
    private readonly capital = 0.72,
  ) {}

  /* ---------------------------------------------------------- state */

  save(): void {
    this.stack.push({ ...this.s, m: [...this.s.m] });
  }
  restore(): void {
    this.s = this.stack.pop() ?? this.s;
  }
  private by(n: Matrix): void {
    const [a, b, c, d, e, f] = this.s.m;
    this.s.m = [a * n[0] + c * n[1], b * n[0] + d * n[1], a * n[2] + c * n[3], b * n[2] + d * n[3], a * n[4] + c * n[5] + e, b * n[4] + d * n[5] + f];
  }
  translate(x: number, y: number): void {
    this.by([1, 0, 0, 1, x, y]);
  }
  scale(x: number, y: number): void {
    this.by([x, 0, 0, y, 0, 0]);
  }
  rotate(a: number): void {
    this.by([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]);
  }
  private get zoom(): number {
    const [a, b, c, d] = this.s.m;
    return Math.sqrt(Math.abs(a * d - b * c));
  }
  private at(x: number, y: number): [number, number] {
    const [a, b, c, d, e, f] = this.s.m;
    return [a * x + c * y + e, b * x + d * y + f];
  }

  /* ---------------------------------------------------------- paths, already in the drawing's own coordinates */

  private put(op: string, ...pts: [number, number][]): void {
    this.d += op + pts.map(([x, y]) => this.at(x, y).map(num).join(' ')).join(' ');
    this.pen = true;
  }
  beginPath(): void {
    this.d = '';
    this.pen = false;
    this.dotted = true;
  }
  closePath(): void {
    if (this.pen) this.d += 'Z';
  }
  moveTo(x: number, y: number): void {
    this.dotted = false;
    this.put('M', [x, y]);
  }
  lineTo(x: number, y: number): void {
    this.dotted = false;
    this.to(x, y);
  }
  private to(x: number, y: number): void {
    this.put(this.pen ? 'L' : 'M', [x, y]);
  }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void {
    this.put('Q', [cx, cy], [x, y]);
  }
  bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number): void {
    this.put('C', [ax, ay], [bx, by], [x, y]);
  }
  arc(x: number, y: number, r: number, from: number, to: number, back = false): void {
    this.ellipse(x, y, r, r, 0, from, to, back);
  }
  ellipse(x: number, y: number, rx: number, ry: number, turn: number, from: number, to: number, back = false): void {
    const full = Math.PI * 2;
    let sweep = to - from;
    if (Math.abs(sweep) >= full && sweep > 0 !== back) sweep = back ? -full : full;
    else if (back ? sweep > 0 : sweep < 0) sweep = (sweep % full) + (back ? -full : full);
    const parts = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-6));
    const step = sweep / parts;
    const k = (4 / 3) * Math.tan(step / 4);
    const on = (a: number, dx = 0, dy = 0): [number, number] => {
      const [px, py] = [(Math.cos(a) + dx) * rx, (Math.sin(a) + dy) * ry];
      return [x + px * Math.cos(turn) - py * Math.sin(turn), y + px * Math.sin(turn) + py * Math.cos(turn)];
    };
    if (this.pen || Math.abs(sweep) < full || back) this.dotted = false;
    this.to(...on(from));
    for (let i = 0; i < parts; i++) {
      const [a, b] = [from + step * i, from + step * (i + 1)];
      this.put('C', on(a, -Math.sin(a) * k, Math.cos(a) * k), on(b, Math.sin(b) * k, -Math.cos(b) * k), on(b));
    }
  }
  rect(x: number, y: number, w: number, h: number): void {
    this.put('M', [x, y]);
    this.put('L', [x + w, y]);
    this.put('L', [x + w, y + h]);
    this.put('L', [x, y + h]);
    this.closePath();
  }
  roundRect(x: number, y: number, w: number, h: number, radii: number | number[] = 0): void {
    const list = [radii].flat();
    const [tl = 0, tr = tl, br = tl, bl = tr] = list;
    const quarter = Math.PI / 2;
    const most = Math.min(w, h) / 2;
    const turn = (r: number, cx: number, cy: number, a: number): void => (r ? this.arc(cx, cy, r, a, a + quarter) : this.lineTo(cx, cy));
    const c = (r: number): number => Math.min(r, most);
    this.put('M', [x + c(tl), y]);
    turn(c(tr), x + w - c(tr), y + c(tr), -quarter);
    turn(c(br), x + w - c(br), y + h - c(br), 0);
    turn(c(bl), x + c(bl), y + h - c(bl), quarter);
    turn(c(tl), x + c(tl), y + c(tl), quarter * 2);
    this.closePath();
  }

  /* ---------------------------------------------------------- paint */

  createLinearGradient(...at: [number, number, number, number]): Shade {
    return new Shade('linear', at);
  }
  createRadialGradient(...at: [number, number, number, number, number, number]): Shade {
    return new Shade('radial', at);
  }
  createConicGradient(...at: [number, number, number]): Shade {
    return new Shade('conic', at);
  }
  private define(tag: string, attrs: string, body: string): string {
    const id = `${this.prefix}${++this.ids}`;
    this.defs.push(`<${tag} id="${id}"${attrs}>${body}</${tag}>`);
    return id;
  }
  private gradient(g: Shade): string {
    const units = ' gradientUnits="userSpaceOnUse"';
    const alpha = this.s.globalAlpha;
    const stop = (offset: number, color: string): string => {
      const [hex, a] = solid(color);
      return `<stop offset="${n3(offset)}" stop-color="${hex}"${a * alpha < 1 ? ` stop-opacity="${n3(a * alpha)}"` : ''}/>`;
    };
    if (g.kind === 'linear') {
      const [x0, y0, x1, y1] = g.at as [number, number, number, number];
      const [p, q] = [this.at(x0, y0), this.at(x1, y1)];
      return this.define('linearGradient', `${units} x1="${num(p[0])}" y1="${num(p[1])}" x2="${num(q[0])}" y2="${num(q[1])}"`, g.stops.map(([o, c]) => stop(o, c)).join(''));
    }
    // Both circles share a centre here, so an inner radius only moves the stops outwards.
    const [, , r0, x, y, r] = g.at as [number, number, number, number, number, number];
    const [cx, cy] = this.at(x, y);
    return this.define('radialGradient', `${units} cx="${num(cx)}" cy="${num(cy)}" r="${num(r * this.zoom)}"`, g.stops.map(([o, c]) => stop((r0 + o * (r - r0)) / r, c)).join(''));
  }
  private paint(kind: 'fill' | 'stroke', paint: Paint): string {
    if (typeof paint !== 'string') return `${kind}="url(#${this.gradient(paint)})"`;
    const [hex, a] = solid(paint);
    const alpha = a * this.s.globalAlpha;
    return `${kind}="${hex}"${alpha < 1 ? ` ${kind}-opacity="${n3(alpha)}"` : ''}`;
  }
  private line(): string {
    const { lineCap, lineJoin, lineWidth } = this.s;
    return `stroke-width="${num(lineWidth * this.zoom)}"${lineCap === 'butt' ? '' : ` stroke-linecap="${lineCap}"`}${lineJoin === 'miter' ? '' : ` stroke-linejoin="${lineJoin}"`}`;
  }
  private add(el: string, dots?: string): void {
    const { shadowColor, shadowBlur, shadowOffsetY, clip } = this.s;
    if (shadowColor && (shadowBlur || shadowOffsetY)) {
      const [hex, a] = solid(shadowColor);
      // On a canvas a shadow ignores the transform, exactly as it does here.
      const id = this.define('filter', ' x="-50%" y="-50%" width="200%" height="200%"', `<feDropShadow dx="0" dy="${num(shadowOffsetY)}" stdDeviation="${num(shadowBlur / 2)}" flood-color="${hex}" flood-opacity="${n3(a)}"/>`);
      el = el.replace(/^<(\w+)/, `<$1 filter="url(#${id})"`);
      dots = undefined;
    }
    const last = this.out.at(-1);
    if (dots && last?.dots === dots && last.clip === clip) last.el = last.el.replace('" fill=', `${this.d}" fill=`);
    else this.out.push({ clip, el, dots });
  }
  fill(): void {
    if (!this.d) return;
    const g = this.s.fillStyle;
    if (typeof g !== 'string' && g.kind === 'conic') return this.pie(g);
    const paint = this.paint('fill', g);
    const [a, b, c, d] = this.s.m;
    // Shapes that turn the same way and hide what is under them look the same in one path as in many.
    this.add(`<path d="${this.d}" ${paint}/>`, this.dotted && /^fill="#\w+"$/.test(paint) ? `${paint}${Math.sign(a * d - b * c)}` : undefined);
  }
  /** SVG has no gradient that runs around a point: thin slices, each in its own shade, look the same. */
  private pie(g: Shade): void {
    const [start, x, y] = g.at as [number, number, number];
    const kept = this.d;
    const steps = 48;
    const mix = (t: number): string => {
      const i = Math.max(0, g.stops.findIndex(([o]) => o >= t) - 1);
      const [[o0, c0], [o1, c1]] = [g.stops[i]!, g.stops[i + 1] ?? g.stops[i]!];
      const k = o1 > o0 ? (t - o0) / (o1 - o0) : 0;
      const [p, q] = [solid(c0)[0], solid(c1)[0]];
      return `#${[1, 3, 5].map((j) => Math.round(parseInt(p.slice(j, j + 2), 16) * (1 - k) + parseInt(q.slice(j, j + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
    };
    this.save();
    this.clip();
    for (let i = 0; i < steps; i++) {
      const [a, b] = [i, i + 1.06].map((n) => start + (n / steps) * Math.PI * 2) as [number, number];
      this.beginPath();
      this.moveTo(x, y);
      this.lineTo(x + Math.cos(a) * 400, y + Math.sin(a) * 400);
      this.lineTo(x + Math.cos(b) * 400, y + Math.sin(b) * 400);
      this.closePath();
      this.add(`<path d="${this.d}" fill="${mix((i + 0.5) / steps)}"/>`);
    }
    this.restore();
    this.d = kept;
  }
  stroke(): void {
    if (this.d) this.add(`<path d="${this.d}" fill="none" ${this.paint('stroke', this.s.strokeStyle)} ${this.line()}/>`);
  }
  clip(): void {
    this.s.clip = this.define('clipPath', this.s.clip && ` clip-path="url(#${this.s.clip})"`, `<path d="${this.d}"/>`);
  }
  private box(x: number, y: number, w: number, h: number, paint: () => void): void {
    const [d, pen] = [this.d, this.pen];
    this.beginPath();
    this.rect(x, y, w, h);
    paint();
    [this.d, this.pen] = [d, pen];
  }
  fillRect(x: number, y: number, w: number, h: number): void {
    this.box(x, y, w, h, () => this.fill());
  }
  strokeRect(x: number, y: number, w: number, h: number): void {
    this.box(x, y, w, h, () => this.stroke());
  }

  /* ---------------------------------------------------------- lettering */

  measureText(text: string): Pick<TextMetrics, 'width' | 'actualBoundingBoxAscent' | 'actualBoundingBoxDescent'> {
    const size = this.type.size;
    return { width: text.length * size * 0.8, actualBoundingBoxAscent: size * this.capital, actualBoundingBoxDescent: 0 };
  }
  private get type(): { weight: string; size: number; family: string } {
    const [, weight = '400', size = '10', family = ''] = /^(\d+)?\s*([\d.]+)px\s+(.*)$/.exec(this.s.font) ?? [];
    // Figma knows the fonts by the names Google gives them.
    return { weight, size: Number(size), family: (family.split(',')[0] ?? '').replace(/["']|Variable/g, '').trim() };
  }
  private write(text: string, x: number, y: number, paint: string): void {
    const [a, b, c, d, e, f] = this.s.m;
    const plain = a === 1 && !b && !c && d === 1;
    const [px, py] = plain ? this.at(x, y) : [x, y];
    const { weight, size, family } = this.type;
    const anchor = { center: ' text-anchor="middle"', right: ' text-anchor="end"' }[this.s.textAlign] ?? '';
    const middle = this.s.textBaseline === 'middle' ? (size * this.capital) / 2 : 0;
    this.add(
      `<text x="${num(px)}" y="${num(py + middle)}"${plain ? '' : ` transform="matrix(${[a, b, c, d].map(n3).join(' ')} ${num(e)} ${num(f)})"`} font-family="${family}" font-weight="${weight}" font-size="${num(size)}"${anchor} ${paint}>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`,
    );
  }
  fillText(text: string, x: number, y: number): void {
    this.write(text, x, y, this.paint('fill', this.s.fillStyle));
  }
  strokeText(text: string, x: number, y: number): void {
    // Inside its own transform the text brings its zoom along, so the line keeps its plain width.
    const zoomed = this.line().replace(/stroke-width="[^"]+"/, `stroke-width="${num(this.s.lineWidth)}"`);
    this.write(text, x, y, `fill="none" ${this.paint('stroke', this.s.strokeStyle)} ${zoomed}`);
  }

  svg(): string {
    let body = '';
    for (let i = 0; i < this.out.length; ) {
      const { clip } = this.out[i]!;
      let run = '';
      for (; this.out[i]?.clip === clip; i++) run += this.out[i]!.el;
      body += clip ? `<g clip-path="url(#${clip})">${run}</g>` : run;
    }
    const { width: w, height: h } = this;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${this.defs.length ? `<defs>${this.defs.join('')}</defs>` : ''}${body}</svg>`;
  }
}

for (const key of ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'globalAlpha', 'shadowColor', 'shadowBlur', 'shadowOffsetY', 'font', 'textAlign', 'textBaseline'] as const)
  Object.defineProperty(SvgPen.prototype, key, {
    get(this: SvgPen) {
      return this['s'][key];
    },
    set(this: SvgPen, v: never) {
      this['s'][key] = v;
    },
  });
