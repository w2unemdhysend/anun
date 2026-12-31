import { useState } from 'preact/hooks';
import { lang, t } from '../app/settings';
import { cutOf } from './spatial';

/** Marks cut into the iron, six for each side. They are no letters of any alphabet. */
const RUNES = ['M0 0V44M0 8L18 22 0 36', 'M0 0V44M18 0V44M0 14L18 30', 'M9 0V44M9 4L22 17M9 4L-4 17', 'M0 0L18 22 0 44M18 0V44', 'M0 0V44M0 0L18 12 0 24', 'M0 44L9 0 18 44M3 28H15'];
export const Runes = ({ x, y, step, size = 1, flip = false }: { x: number; y: number; step: number; size?: number; flip?: boolean }) => (
  <g fill="none" stroke="currentColor" stroke-width={5} stroke-linejoin="bevel">
    {RUNES.map((d, i) => (
      <path key={d} d={d} transform={`translate(${x - 9 * size} ${y + step * (flip ? RUNES.length - 1 - i : i)}) scale(${size})`} />
    ))}
  </g>
);

/** The front of the legendary cartridge, drawn, for a browser that did not get its picture. */
const Drawn = ({ word }: { word: string }) => (
  <svg viewBox="0 0 900 956" preserveAspectRatio="none" aria-hidden="true">
    <path fill="#17181b" d="M450 2L600 62 852 88 896 150V780L832 850V952H68V850L4 780V150L48 88 300 62z" />
    <path fill="#070809" stroke="#b08a4a" stroke-width="6" d="M160 170H740L778 208V826H122V208z" />
    <path fill="#c2301a" stroke="#b08a4a" stroke-width="8" d="M450 76L480 94V130L450 148 420 130V94z" />
    <path fill="none" stroke="#e9dfc8" stroke-width="22" d="M314 600V500C314 420 400 390 450 316 500 390 586 420 586 500V600" />
    <path fill="#ff9a34" d="M336 600V504C336 436 414 408 450 352 486 408 564 436 564 504V600z" />
    <g style={{ color: '#ffb24a' }}>
      <Runes x={70} y={310} step={78} size={1.1} />
      <Runes x={830} y={310} step={78} size={1.1} flip />
    </g>
    <text x="450" y="770" text-anchor="middle" textLength="560" lengthAdjust="spacingAndGlyphs" font-family="'Palatino Linotype', Palatino, Georgia, serif" font-size="150" font-weight="700" fill="#e9dfc8">
      {word}
    </text>
  </svg>
);

/** Where the shapes behind the front stand, from the front to the back. */
const LEAVES = [0.46, 0.4, 0.22, 0.04, -0.14, -0.32, -0.5];

export const LegendFaces = () => {
  const [lost, setLost] = useState(false);
  const picture = `${import.meta.env.BASE_URL}vatra/cart${lang.value === 'uk' ? '-uk' : ''}.webp`;
  return (
    <>
      <i class="f-down" />
      {LEAVES.map((z) => (
        <i key={z} class="f-front lg-leaf" style={{ '--at': z, '--cut': lost ? 'none' : cutOf(picture, document.baseURI) }} />
      ))}
      <span class="f-front lg-front">
        {lost ? <Drawn word={t.value.hub.vatra} /> : <img src={picture} alt="" draggable={false} onError={() => setLost(true)} />}
        <i class="lg-breath" />
      </span>
    </>
  );
};

/** What is cut into the tray: a line around the place of the cartridge, and marks to both sides where there is room. */
export const TrayTop = ({ w, d, place }: { w: number; d: number; place: { l: number; t: number; w: number; h: number } }) => {
  const rim = place.w * 0.05;
  const [l, t, r, b] = [place.l - rim, place.t - rim, place.l + place.w + rim, place.t + place.h + rim];
  const cut = rim * 1.1;
  const free = l - rim;
  const size = Math.min(free / 58, (b - t) / 400);
  return (
    <svg viewBox={`0 0 ${w} ${d}`} aria-hidden="true">
      <path class="lg-hole" d={`M${l + cut} ${t}H${r - cut}L${r} ${t + cut}V${b - cut}L${r - cut} ${b}H${l + cut}L${l} ${b - cut}V${t + cut}z`} />
      <path class="lg-edge" stroke-width={Math.max(1, place.w * 0.008)} d={`M${rim * 1.6} ${rim * 0.7}H${w - rim * 1.6}L${w - rim * 0.7} ${rim * 1.6}V${d - rim * 1.6}L${w - rim * 1.6} ${d - rim * 0.7}H${rim * 1.6}L${rim * 0.7} ${d - rim * 1.6}V${rim * 1.6}z`} />
      {size > 0.4 && (
        <g class="lg-runes">
          <Runes x={(rim + l) / 2} y={t + (b - t) * 0.04} step={(b - t) * 0.165} size={size} />
          <Runes x={(r + w - rim) / 2} y={t + (b - t) * 0.04} step={(b - t) * 0.165} size={size} flip />
        </g>
      )}
      <g class="lg-runes" transform={`translate(${w / 2} ${(b + d - rim) / 2})`}>
        <path d={`M0 ${-rim * 0.8}L${rim * 0.8} 0 0 ${rim * 0.8} ${-rim * 0.8} 0z`} fill="currentColor" />
        <path d={`M${-place.w * 0.4} 0H${-rim * 1.8}M${rim * 1.8} 0H${place.w * 0.4}`} stroke="currentColor" fill="none" stroke-width={Math.max(1, rim * 0.18)} />
      </g>
    </svg>
  );
};
