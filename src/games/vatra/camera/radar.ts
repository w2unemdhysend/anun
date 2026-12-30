/** Who is dangerous without being in the picture. */
export interface Peril {
  id: number;
  x: number;
  z: number;
  r: number;
  /** How far a blow or a shot is on its way, 0 to 1. */
  wind: number;
}
export interface View {
  x: number;
  z: number;
  yaw: number;
  /** Half of what the picture shows, in radians. */
  half: number;
}
export interface Threat {
  id: number;
  /** Clockwise from straight ahead, -π to π: where the mark stands on the ring. */
  angle: number;
  /** 0 to 1. */
  heat: number;
  /** A blow is coming. Otherwise somebody is only close behind. */
  strike: boolean;
}

const FAR = 26;
/** Whoever does nothing yet is worth a mark only from here on. */
const CLOSE = 7;
const MOST = 6;

export function threats(v: View, all: readonly Peril[]): Threat[] {
  const out: Threat[] = [];
  for (const p of all) {
    const [dx, dz] = [p.x - v.x, p.z - v.z];
    const far = Math.max(0, Math.hypot(dx, dz) - p.r);
    const strike = p.wind > 0;
    if (far > (strike ? FAR : CLOSE)) continue;
    const a = Math.atan2(dz, dx) - v.yaw;
    const angle = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(angle) < v.half) continue;
    const heat = strike ? 0.55 + 0.45 * Math.min(1, p.wind) : 0.4 * (1 - far / CLOSE) + 0.05;
    out.push({ id: p.id, angle, heat, strike });
  }
  return out.sort((a, b) => b.heat - a.heat).slice(0, MOST);
}
