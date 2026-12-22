/**
 * Backup drawings for the 16 main slots. They only show when a file is missing from
 * public/bluemoji/, so nothing is ever a broken image.
 */
const INK = '#07205c';

const DEFS = `<defs>
<radialGradient id="b" cx=".36" cy=".26" r=".86"><stop offset="0" stop-color="#b9f2ff"/><stop offset=".26" stop-color="#5cc6ff"/><stop offset=".62" stop-color="#1b7df5"/><stop offset=".88" stop-color="#0b48c4"/><stop offset="1" stop-color="#0a2f8c"/></radialGradient>
<radialGradient id="r" cx=".4" cy=".2" r=".9"><stop offset="0" stop-color="#ff5b5b" stop-opacity=".95"/><stop offset=".55" stop-color="#e01f4b" stop-opacity=".7"/><stop offset="1" stop-color="#5b1aa8" stop-opacity="0"/></radialGradient>
<radialGradient id="e" cx=".5" cy=".4" r=".62"><stop offset="0" stop-color="#fff"/><stop offset=".78" stop-color="#eef7ff"/><stop offset="1" stop-color="#a9cdf2"/></radialGradient>
<linearGradient id="h" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#9be6ff"/><stop offset=".45" stop-color="#3ea2ff"/><stop offset="1" stop-color="#0c4cc9"/></linearGradient>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".92"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9fbff"/><stop offset="1" stop-color="#6fd0ff"/></linearGradient>
<linearGradient id="k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a5678"/><stop offset=".45" stop-color="#10142a"/><stop offset="1" stop-color="#05060f"/></linearGradient>
<linearGradient id="f" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffe45c"/><stop offset=".5" stop-color="#ff9a1f"/><stop offset="1" stop-color="#ff3d2e"/></linearGradient>
<linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a0d2c"/><stop offset="1" stop-color="#a3183f"/></linearGradient>
</defs>`;

const head = (tint = '') =>
  `<ellipse cx="64" cy="121" rx="36" ry="5" fill="#04123c" opacity=".28"/><circle cx="64" cy="66" r="53" fill="url(#b)"/>${tint}<path d="M20 86a53 53 0 0 0 88 0 58 58 0 0 1-88 0z" fill="#7fe0ff" opacity=".35"/><ellipse cx="45" cy="31" rx="25" ry="13" transform="rotate(-28 45 31)" fill="url(#g)"/><circle cx="82" cy="24" r="4" fill="#fff" opacity=".7"/>`;

const eye = (x: number, y: number, rx: number, ry: number, px = 0, py = 0, p = 6) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#e)"/><circle cx="${x + px}" cy="${y + py}" r="${p}" fill="${INK}"/><circle cx="${x + px - p * 0.32}" cy="${y + py - p * 0.38}" r="${p * 0.34}" fill="#fff"/>`;
const line = (d: string, w = 5) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fill = (d: string, c: string) => `<path d="${d}" fill="${c}"/>`;
const drop = (x: number, y: number, s: number, turn = 0) =>
  `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${s})" d="M0-11C4-4 8 0 8 5A8 8 0 0 1-8 5C-8 0-4-4 0-11z" fill="url(#t)" stroke="#2b8fe0" stroke-width="1.4"/>`;
const heart = (x: number, y: number, s: number, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M0 15C-22 0-17-15-8-15-3-15 0-11 0-8 0-11 3-15 8-15 17-15 22 0 0 15z" fill="#ff3560"/><ellipse cx="-8" cy="-8" rx="4" ry="2.6" transform="rotate(-35 -8 -8)" fill="#fff" opacity=".8"/></g>`;
/** Fist with raised thumb, flipped for the other verdict. */
const thumb = (x: number, y: number, flip: number) =>
  `<g transform="translate(${x} ${y}) scale(1 ${flip})" stroke="#083a9e" stroke-width="2.4" stroke-linejoin="round"><path d="M-19-2C-13-8-10-18-9-28c1-7 13-7 13 2 0 7-2 12-3 16h14c7 0 9 5 6 9 4 2 4 8 0 10 3 3 2 8-2 9 2 4-1 8-6 8h-20c-6 0-12-2-12-6z" fill="url(#h)"/><path d="M8-1h12M9 9h12M8 18h10" fill="none" stroke-linecap="round"/></g>`;
const palm = (x: number, y: number, s = 1, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})" stroke="#083a9e" stroke-width="2.4" stroke-linejoin="round" fill="url(#h)"><rect x="-19" y="-32" width="9" height="32" rx="4.5"/><rect x="-9" y="-38" width="9" height="36" rx="4.5"/><rect x="1" y="-36" width="9" height="34" rx="4.5"/><rect x="11" y="-29" width="8.5" height="30" rx="4.2"/><path d="M-19-8h38.500V8c0 12-8 18-19 18S-16 20-19 12c-4-4-12-10-13-15-1-6 6-8 10-3l3 4z"/></g>`;

const teeth = 'M36 78c18 5 38 5 56 0 0 26-13 36-28 36S36 104 36 78z';

const ART: Record<string, string> = {
  laugh:
    head() +
    line('M29 57c4-10 17-10 21 0M78 57c4-10 17-10 21 0', 6) +
    fill(teeth, 'url(#m)') +
    fill('M38 80c17 5 35 5 52 0l-1 9c-16 4-34 4-50 0z', '#fff') +
    fill('M47 107c6-9 27-9 34 0-10 9-24 9-34 0z', '#ff6b8a') +
    drop(17, 66, 1.25, 28) +
    drop(111, 66, 1.25, -28) +
    drop(8, 84, 0.8, 40) +
    drop(120, 84, 0.8, -40),
  rage:
    head('<circle cx="64" cy="66" r="53" fill="url(#r)"/>') +
    eye(43, 62, 13, 12, 4, 2, 4.5) +
    eye(85, 62, 13, 12, -4, 2, 4.5) +
    fill('M22 42l36 17-3 8-35-15zM106 42L70 59l3 8 35-15z', INK) +
    `<rect x="36" y="84" width="56" height="21" rx="9" fill="${INK}"/><path d="M40 88h48v5.500H40zM40 96h48v5.500H40z" fill="#fff"/><path d="M52 87v15M64 87v15M76 87v15" stroke="${INK}" stroke-width="2"/>` +
    '<g fill="#fff" opacity=".9"><circle cx="8" cy="46" r="7"/><circle cx="3" cy="36" r="5"/><circle cx="120" cy="46" r="7"/><circle cx="125" cy="36" r="5"/></g>',
  tears:
    head() +
    '<path d="M29 58h22v58c-7 4-15 3-22-2zM77 58h22v56c-7 5-15 6-22 2z" fill="url(#t)" opacity=".95"/><path d="M36 64v46M44 64v50M84 64v50M92 64v46" stroke="#fff" stroke-width="2.500" opacity=".8" stroke-linecap="round"/>' +
    line('M26 56c6 7 20 7 27 0M75 56c7 7 21 7 27 0', 6) +
    line('M27 40l18-8M101 40l-18-8', 5) +
    fill('M46 100c0-16 36-16 36 0 0 10-8 6-18 6s-18 4-18-6z', 'url(#m)') +
    fill('M54 104c5-6 15-6 20 0-6 3-14 3-20 0z', '#ff6b8a'),
  shades:
    head() +
    '<path d="M12 48h104l-3 9c-2 16-12 21-23 21-12 0-18-9-20-20-2-3-10-3-12 0-2 11-8 20-20 20-11 0-21-5-23-21z" fill="url(#k)"/><path d="M26 54l16 0-14 18c-5-4-6-11-2-18zM76 54h12L74 71c-3-6-2-12 2-17z" fill="#fff" opacity=".4"/><path d="M12 48h104" stroke="#8fa2d8" stroke-width="2.500"/>' +
    line('M44 93c10 8 28 8 40-6', 6) +
    line('M82 84c4 1 6 3 7 6', 4),
  shock:
    head() +
    eye(42, 55, 17, 20, 0, 0, 4.5) +
    eye(86, 55, 17, 20, 0, 0, 4.5) +
    line('M28 26c6-6 14-7 20-3M100 26c-6-6-14-7-20-3', 5) +
    '<ellipse cx="64" cy="97" rx="13" ry="16" fill="url(#m)"/><ellipse cx="64" cy="106" rx="8" ry="5" fill="#ff6b8a"/>' +
    drop(106, 34, 1, -18),
  devious:
    fill('M24 34C14 22 12 10 16 4c8 4 20 12 24 20zM104 34c10-12 12-24 8-30-8 4-20 12-24 20z', '#e8314f') +
    head() +
    eye(43, 63, 15, 13, 4, 2, 5.5) +
    eye(85, 63, 15, 13, -4, 2, 5.5) +
    '<path d="M27 60c4-14 27-14 32 0zM69 60c4-14 27-14 32 0z" fill="#1565e0"/>' +
    fill('M23 44l37 13-2 7-37-12zM105 44L68 57l2 7 37-12z', INK) +
    fill('M34 86c18 12 44 10 60-6-2 22-16 32-32 32-14 0-26-8-28-26z', 'url(#m)') +
    fill('M38 88c17 9 37 8 52-3l-3 9c-14 7-32 8-46 2z', '#fff') +
    fill('M47 93l5 10 5-8zM75 93l5 9 4-11z', '#fff'),
  punch:
    head('<circle cx="64" cy="66" r="53" fill="url(#r)" opacity=".45"/>') +
    eye(41, 50, 12, 11, 4, 3, 5) +
    eye(83, 50, 12, 11, -3, 3, 5) +
    fill('M22 34l34 13-3 8-33-12zM102 34L69 47l3 8 32-12z', INK) +
    '<path d="M54 116C34 110 34 88 46 76c0 8 5 9 7 5 1-12 9-20 20-25-3 9 2 12 6 9 3-5 9-9 17-10-5 7-2 11 5 12 12 4 21 17 17 32-4 16-22 24-38 22z" fill="url(#f)"/><g stroke="#083a9e" stroke-width="2.600" fill="url(#h)" stroke-linejoin="round"><rect x="55" y="76" width="15" height="25" rx="7"/><rect x="69" y="73" width="15" height="27" rx="7"/><rect x="83" y="75" width="15" height="25" rx="7"/><rect x="96" y="79" width="13" height="21" rx="6"/><path d="M56 98c6-6 26-7 36-2 6 3 5 11-1 12l-12 1c8 2 20 0 29-9 1 14-9 21-24 21-18 0-29-8-28-23z"/></g>',
  party:
    head() +
    '<path d="M42 24L74-6l14 34C74 18 56 18 42 24z" fill="#ff4d6d"/><path d="M52 15l26 2M62 5l19 6" stroke="#ffe15a" stroke-width="5"/><circle cx="74" cy="-3" r="7" fill="#ffe15a"/>' +
    line('M29 58c4-10 17-10 21 0M78 58c4-10 17-10 21 0', 6) +
    '<path d="M64 88l42 10c10 3 12 16 2 18-8 1-10-9-3-10" fill="none" stroke="#ffe15a" stroke-width="11" stroke-linecap="round"/><path d="M66 88l40 10c10 3 12 16 2 18" fill="none" stroke="#ff4d6d" stroke-width="11" stroke-dasharray="7 9"/><ellipse cx="62" cy="88" rx="7" ry="9" fill="url(#m)"/>' +
    '<g><rect x="8" y="22" width="8" height="8" rx="2" fill="#ffe15a" transform="rotate(20 12 26)"/><rect x="108" y="14" width="8" height="8" rx="2" fill="#74dc6c" transform="rotate(-24 112 18)"/><circle cx="20" cy="104" r="4" fill="#ff8ad0"/><rect x="116" y="60" width="7" height="7" rx="2" fill="#ff8ad0" transform="rotate(40 119 63)"/><circle cx="102" cy="34" r="3.500" fill="#ffe15a"/></g>',
  facepalm:
    head() +
    line('M34 100c8-9 22-10 32-4', 6) +
    line('M22 46c7-4 14-4 20 0', 5) +
    '<g transform="translate(72 64) rotate(-16)" stroke="#083a9e" stroke-width="2.600" stroke-linejoin="round" fill="url(#h)"><rect x="-37" y="-29" width="46" height="13" rx="6.500"/><rect x="-43" y="-16" width="52" height="13" rx="6.500"/><rect x="-41" y="-3" width="50" height="13" rx="6.500"/><rect x="-34" y="10" width="44" height="12" rx="6"/><path d="M4-30c16-4 32 6 37 24l16 26-20 18-16-14c-10 4-20 2-22-6z"/></g>',
  thumbsup:
    head() + eye(44, 52, 11, 14, 1, 1, 6.5) + eye(82, 52, 11, 14, 1, 1, 6.5) + fill('M36 76c16 6 34 6 50 0-2 18-12 26-25 26S38 94 36 76z', 'url(#m)') + fill('M38 78c15 5 31 5 46 0l-2 8c-13 3-29 3-42 0z', '#fff') + thumb(98, 94, 1),
  thumbsdown:
    head() + eye(44, 56, 12, 11, 3, 3, 5.5) + eye(82, 56, 12, 11, 3, 3, 5.5) + '<path d="M30 53c3-11 24-11 28 0zM68 53c3-11 24-11 28 0z" fill="#1565e0"/>' + line('M32 40h22M72 40h22', 5) + line('M42 96c9-10 27-10 34-2', 6) + thumb(98, 82, -1),
  thinking:
    head() + eye(43, 54, 13, 14, 3, -5, 6) + eye(85, 54, 13, 14, 3, -5, 6) + line('M29 36c7-3 15-3 23 1', 5.5) + line('M72 26c8-7 20-6 28 2', 5.5) + line('M50 86c10-4 20-3 28 3', 6) +
    '<g stroke="#083a9e" stroke-width="2.600" stroke-linejoin="round" fill="url(#h)"><path d="M34 122c-10-6-12-18-3-24 6-5 14-3 20 0l31-9c8-2 12 7 4 11l-24 9c2 10-8 18-28 13z"/><path d="M40 98c-4-8-2-15 4-15s7 7 6 15" /></g>',
  love:
    head() + heart(42, 54, 1.28, -8) + heart(86, 54, 1.28, 8) + fill('M38 82c17 7 35 7 52 0-2 18-13 26-26 26S40 100 38 82z', 'url(#m)') + fill('M52 104c5-7 19-7 24 0-7 5-17 5-24 0z', '#ff6b8a') + '<g fill="#ff7fa6" opacity=".6"><ellipse cx="24" cy="78" rx="8" ry="5"/><ellipse cx="104" cy="78" rx="8" ry="5"/></g>' + heart(112, 20, 0.62, 18) + heart(14, 26, 0.45, -18),
  please:
    head() + eye(42, 58, 17, 19, 0, 1, 13) + eye(86, 58, 17, 19, 0, 1, 13) + '<g fill="#fff"><circle cx="48" cy="65" r="3.500"/><circle cx="92" cy="65" r="3.500"/></g>' + line('M25 34c7-6 14-7 21-5M103 34c-7-6-14-7-21-5', 5) + line('M56 86c4-4 12-4 16 0', 5) +
    '<g stroke="#083a9e" stroke-width="2.600" stroke-linejoin="round" fill="url(#h)"><path d="M63 124H44c-6-6-4-14 2-18l15-16c3-3 6 0 5 4z"/><path d="M65 124h19c6-6 4-14-2-18L67 90c-3-3-6 0-5 4z"/><path d="M64 92v32" /></g>',
  holdup:
    head() + eye(40, 56, 12, 13, 2, 1, 6) + eye(80, 54, 13, 15, 0, 1, 6) + line('M27 42l22 3', 5.5) + line('M68 30c7-7 18-7 25-1', 5.5) + line('M36 92c9-3 18-3 26 1', 6) + palm(94, 92, 0.92, 8),
  stare:
    head('<circle cx="64" cy="66" r="53" fill="#0b2f86" opacity=".22"/>') + eye(42, 58, 17, 16, 0, 0, 2.6) + eye(86, 58, 17, 16, 0, 0, 2.6) + line('M27 78c8 6 20 6 28 1M73 79c8 5 20 5 28-1', 3) + line('M24 36c8-2 16-1 23 2M104 36c-8-2-16-1-23 2', 4.5) + line('M50 98h28', 6),
};

export const hasDrawing = (id: string): boolean => id in ART;

export const fallbackSvg = (id: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -12 136 140" width="256" height="256">${DEFS}${ART[id] ?? head()}</svg>`;

export const fallbackUrl = (id: string): string => `data:image/svg+xml,${encodeURIComponent(fallbackSvg(id))}`;
