import { afterEach, describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera } from 'three';
import { Finger, footing } from './finger';

const eye = new PerspectiveCamera(40, 16 / 9, 0.1, 100);
eye.position.set(0, 11, 9);
eye.lookAt(0, 0, 0);
eye.updateMatrixWorld(true);
eye.updateProjectionMatrix();
const table = { x: 6.6, z: 4.6 };
const box = { left: 0, top: 0, width: 1600, height: 900 };

describe('where a finger meets the ground', () => {
  it('finds the floor beside the table', () => {
    const at = footing(60, 450, box, eye, table, 2.6)!;
    expect(at.y).toBe(-2.6);
    expect(at.x).toBeLessThan(-7);
    const back = at.clone().project(eye);
    expect(((back.x + 1) / 2) * 1600).toBeCloseTo(60, 1);
    expect(((1 - back.y) / 2) * 900).toBeCloseTo(450, 1);
  });
  it('does not reach through the table, nor into the sky', () => {
    expect(footing(800, 450, box, eye, table, 2.6)).toBeNull();
    const up = eye.clone();
    up.lookAt(0, 30, -20);
    up.updateMatrixWorld(true);
    expect(footing(800, 100, box, up, table, 2.6)).toBeNull();
  });
});

describe('a finger that is dragged over the ground', () => {
  const heard: Record<string, (e: object) => void> = {};
  vi.stubGlobal('addEventListener', (type: string, f: (e: object) => void) => (heard[type] = f));
  vi.stubGlobal('removeEventListener', (type: string) => delete heard[type]);
  afterEach(() => heard.pointerup?.({}));
  const lines: number[][] = [];
  const finger = new Finger(table, 2.6, (a, b) => lines.push([a.x, a.z, b.x, b.z]));

  it('presses once where it comes down', () => {
    finger.down(60, 450, box, eye);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.slice(0, 2)).toEqual(lines[0]!.slice(2));
  });
  it('draws a line without gaps, and lifts itself over the table', () => {
    lines.length = 0;
    finger.down(60, 450, box, eye);
    heard.pointermove!({ clientX: 60, clientY: 500, buttons: 1 });
    heard.pointermove!({ clientX: 60, clientY: 560, buttons: 1 });
    expect(lines[2]!.slice(0, 2)).toEqual(lines[1]!.slice(2));
    heard.pointermove!({ clientX: 800, clientY: 450, buttons: 1 });
    expect(lines).toHaveLength(3);
    heard.pointermove!({ clientX: 70, clientY: 450, buttons: 1 });
    // It came down again on the other side of the table: a new line begins there.
    expect(lines[3]!.slice(0, 2)).toEqual(lines[3]!.slice(2));
  });
  it('listens only as long as it is down', () => {
    finger.down(60, 450, box, eye);
    expect(Object.keys(heard).length).toBeGreaterThan(0);
    heard.pointermove!({ clientX: 60, clientY: 500, buttons: 0 });
    expect(Object.keys(heard)).toHaveLength(0);
    finger.down(60, 450, box, eye);
    heard.pointerup!({});
    expect(Object.keys(heard)).toHaveLength(0);
  });
});
