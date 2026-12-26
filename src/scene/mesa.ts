import { Vector3, type PerspectiveCamera } from 'three';
import { aim, look, NO_INSET, project, solveLayout, type Inset, type Place, type Pt, type Rect, type TableLayout } from './layout';

/**
 * A table with a picture standing on it instead of cards. The page says where the picture goes; the camera is set so that its
 * lower edge touches the cloth there, and everybody finds a seat to the left and right of it.
 */
export interface Mesa {
  /** The place kept free for the picture, in window pixels. It stands on its lower edge. */
  board: Rect;
  /** What lies in front of it: buttons, a scale. */
  desk: Rect | null;
  /** How many sit around the table. 0: the page shows them somewhere else. */
  seats: number;
  /** Share of the width of `board` the cloth sticks out by on each side, where nobody sits there. */
  beside?: number;
}

/** Half the size of the cloth. It stays the same for a whole match: only the eye moves. */
const LOW = { x: 5.2, z: 3 };
const TALL = { x: 4, z: 3.9 };
const RAIL = { wide: 0.6, high: 0.2 };
/** The picture stands on a ledge this high. */
export const LEDGE = 0.16;
/** How far in front of the middle the picture stands, as a share of the table. */
const FOOT = 0.3;
const BESIDE = 0.09;
const GAP = 6;

/** The plate of one player: the face, and room for a name beside it. */
const plateOf = (face: number, w: number): number => face + 12 + Math.max(0, Math.min(112, w));

export function solveMesa(cam: PerspectiveCamera, W: number, H: number, { board, desk, seats, beside = BESIDE }: Mesa, safe: Inset = NO_INSET): TableLayout {
  const base = solveLayout(cam, W, H, 1, safe);
  const { portrait } = base;
  const table = portrait ? TALL : LOW;
  const [cx, foot] = [board.x + board.w / 2, board.y + board.h];
  const free = Math.min(cx, W - cx);
  const n = Math.ceil(seats / 2);
  // Everybody needs a plate of their own next to the table. Without them the table may be as wide as the screen.
  const face = Math.round(Math.max(34, Math.min(54, (H - board.y) / 14, n ? (foot + 60 - board.y) / (n * 1.45) : 54)));
  const half = seats ? Math.min(board.w / 2 + 130, free - 96) : Math.min(board.w * (0.5 + beside) + 20, portrait ? free * 0.95 : Infinity);
  const ppu = Math.max(half, board.w * 0.45) / (table.x + RAIL.wide) / 1.04;
  const at = new Vector3(0, 0, table.z * FOOT);
  let mid = foot;
  let v = look(W, H, portrait, ppu, mid);
  for (let i = 0; i < 6; i++) {
    mid += foot - project(v, 0, LEDGE, at.z).y;
    v = look(W, H, portrait, ppu, mid);
  }
  aim(cam, v);
  // The camera looks at the middle of the table wherever that is on the screen.
  const dx = cx - W / 2;
  cam.setViewOffset(W, H, -dx, 0, W, H);
  cam.updateMatrixWorld(true);
  const px = (x: number, y: number, z: number): Pt => {
    const p = project(v, x, y, z);
    return { x: p.x + dx, y: p.y };
  };
  const round = (x: number, y: number, z: number, count = 64): Pt[] => Array.from({ length: count }, (_, i) => px(Math.cos((i / count) * Math.PI * 2) * x, y, Math.sin((i / count) * Math.PI * 2) * z));
  const rail = round(table.x + RAIL.wide, RAIL.high, table.z + RAIL.wide);
  const felt = round(table.x, 0, table.z);
  const ringR = 1.7;
  const xs = felt.map((p) => p.x);
  const ys = felt.map((p) => p.y);
  const zone: Rect = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  return {
    ...base, mesa: true, ppu, ringR, table: { ...table }, rail, felt, zone, stage: zone, centre: px(0, 0, 0),
    drawPos: portrait ? new Vector3(-1.25, 0, table.z * FOOT + 1.55) : new Vector3(-table.x * 0.8, 0, table.z * 0.3), discardPos: at, ring: round(ringR, 0, ringR, 20),
    ...(seats && { places: seatsOf() }),
  };

  function seatsOf(): Place[] {
    const [L, R] = [Math.ceil(seats / 2), Math.floor(seats / 2)];
    const h = face + 4;
    const list = (side: -1 | 1, count: number): Place[] => {
      const inner = side < 0 ? board.x : W - board.x - board.w;
      const outer = side < 0 ? safe.l + 6 : safe.r + 6;
      /** Distance from that side of the window to the rail at this height; above and below the table, to where it bends away. */
      const rim = (y: number): number => {
        const own = rail.filter((p) => (side < 0 ? p.x < cx : p.x > cx));
        const near = own.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a));
        return side < 0 ? near.x : W - near.x;
      };
      const widest = rail.reduce((a, b) => ((side < 0 ? b.x < a.x : b.x > a.x) ? b : a)).y;
      const need = count * (h + GAP) - GAP;
      const low = Math.min(H - safe.b - 8, foot + (H - foot) * 0.86);
      const span = Math.min(low - board.y, Math.max(need, Math.min(need * 1.7, (low - widest) * 2)));
      const top = Math.max(board.y, Math.min(widest - span / 2, low - span));
      const step = count > 1 ? (span - h) / (count - 1) : 0;
      return Array.from({ length: count }, (_, i): Place => {
        const y = count > 1 ? top + step * i : widest - h / 2;
        const beside = desk && y + h > desk.y - 4 ? Math.min(inner, side < 0 ? desk.x : W - desk.x - desk.w) : inner;
        // The face sits on the rail if the picture leaves it room there, and a little outside of it where the table bends away.
        const edge = Math.min(beside - 8, Math.max(outer + face + 14, rim(y + h / 2) + face * 0.55));
        const w = Math.min(edge - outer, plateOf(face, edge - outer - face - 12));
        const x = side < 0 ? edge - w : W - edge;
        const mark = rail.reduce((a, b) => ((side < 0 ? b.x < cx : b.x > cx) && Math.abs(b.y - y - h / 2) < Math.abs(a.y - y - h / 2) ? b : a));
        const turn = (rail.indexOf(mark) / rail.length) * Math.PI * 2;
        return { badge: { x, y, w, h }, side, face, at: new Vector3(Math.cos(turn) * table.x * side * Math.sign(Math.cos(turn) || 1), 0, Math.sin(turn) * table.z) };
      });
    };
    // Clockwise from the near left corner.
    return [...list(-1, L).reverse(), ...list(1, R)];
  }
}
