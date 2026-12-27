/**
 * A camera for a room of plain HTML boxes. It says the same as the CSS it writes, so a picture that lies on a screen in the room
 * can be led out of it until it fills the window.
 */

export type Point = readonly [x: number, y: number, z: number];
/** The eye: the point of the window it is in front of, and how far away. The same as `perspective` and its origin. */
export interface Lens {
  x: number;
  y: number;
  far: number;
}
/** Where the room is moved to in front of the eye. `tilt` in degrees, below zero looks down. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  tilt: number;
}

const turned = ([x, y, z]: Point, tilt: number): Point => {
  const a = (tilt * Math.PI) / 180;
  return [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
};

/** The pose in which `point` is seen at `at` in the window, `zoom` times as large as it is. */
export function aimAt(lens: Lens, point: Point, tilt: number, at: readonly [number, number], zoom: number): Pose {
  const [x, y, z] = turned(point, tilt);
  return { x: (at[0] - lens.x) / zoom - x, y: (at[1] - lens.y) / zoom - y, z: lens.far * (1 - 1 / zoom) - z, tilt };
}

/** Where a point of the room is seen, and how large. */
export function project(lens: Lens, pose: Pose, point: Point): [x: number, y: number, scale: number] {
  const [x, y, z] = turned(point, pose.tilt);
  const scale = lens.far / (lens.far - z - pose.z);
  return [lens.x + (x + pose.x) * scale, lens.y + (y + pose.y) * scale, scale];
}

export const css = ({ x, y, z, tilt }: Pose): string => `translate3d(${x}px, ${y}px, ${z}px) rotateX(${tilt}deg)`;
