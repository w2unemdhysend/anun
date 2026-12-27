import { Box3, type BufferGeometry, ExtrudeGeometry, PerspectiveCamera, ShaderLib, Vector3, type Mesh, type MeshStandardMaterial } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Emblem, type Token } from './emblem';
import { SUITS } from './palette';

const CARD = new Vector3(0.6, 0.02, 0);
const VICTIM = new Vector3(-4, 0.9, -2);
const camera = (): PerspectiveCamera => {
  const cam = new PerspectiveCamera(30, 1.6, 0.5, 60);
  cam.position.set(0, 12, 8);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  return cam;
};

let e: Emblem;
let cam: PerspectiveCamera;
const run = (seconds: number, calm = 0, each = (): void => {}): void => {
  for (let t = 0; t < seconds - 1e-6; t += 0.02) {
    e.update(0.02, cam, calm);
    each();
  }
};
/** What is in the air right now, as a box in the world. */
const seen = (): Box3[] =>
  e.group.children
    .filter((g) => g.visible)
    .map((g) => {
      g.updateMatrixWorld(true);
      return new Box3().setFromObject(g, true);
    });
/** What the material turns the standard shader into. */
const squeeze = (m: MeshStandardMaterial): { vertexShader: string; uniforms: Record<string, { value: number }> } => {
  const shader = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: '', uniforms: {} };
  m.onBeforeCompile(shader as never, undefined as never);
  return shader;
};
const middle = (b: Box3): Vector3 => b.getCenter(new Vector3());

beforeEach(() => {
  e = new Emblem();
  e.set(true);
  cam = camera();
});

describe('getting the signs ready', () => {
  it('cuts them before anybody plays one, and leaves nothing in the air', () => {
    const cut = vi.spyOn(ExtrudeGeometry.prototype, 'computeVertexNormals');
    for (const t of e.usual) e.prepare(t);
    expect(e.usual.length).toBeGreaterThan(2);
    expect(seen()).toEqual([]);
    const before = cut.mock.calls.length;
    expect(before).toBeGreaterThan(0);
    e.show('skip', CARD, 0);
    e.show('+2', CARD, 1);
    expect(cut.mock.calls.length).toBe(before);
    cut.mockRestore();
  });

  it('does not touch a sign that somebody is looking at', () => {
    e.show('+4', CARD, 0, true);
    e.prepare('skip');
    expect(e.holds('+4')).toBe(true);
  });
});

describe('the sign of a card', () => {
  it('rises out of the card, stands over it for a moment and leaves by itself', () => {
    e.show('skip', CARD, 0);
    run(0.02);
    expect(seen()[0]!.getSize(new Vector3()).length()).toBeLessThan(0.6);
    run(0.4);
    const at = middle(seen()[0]!);
    expect(at.y).toBeGreaterThan(0.7);
    expect(Math.hypot(at.x - CARD.x, at.z - CARD.z)).toBeLessThan(0.15);
    run(2);
    expect(seen()).toEqual([]);
  });

  it.each(['+2', '+4', '+16', '+30', '+158', 'skip', 'reverse'] as Token[])('%s has a shape and stays inside the turn ring', (token) => {
    e.show(token, CARD, 2);
    run(0.5, 1);
    const size = seen()[0]!.getSize(new Vector3());
    expect(size.y).toBeGreaterThan(0.25);
    expect(size.x).toBeGreaterThan(0.5);
    expect(size.x).toBeLessThan(2.3);
  });

  it('has a drawing for every digit', () => {
    const width = (token: Token): number => {
      e.clear();
      e.show(token, CARD, 1);
      run(0.5, 1);
      return seen()[0]!.getSize(new Vector3()).x;
    };
    for (let d = 0; d < 10; d++) expect(width(`+${d}`)).toBeGreaterThan(width('+1') * 0.99);
  });

  it('flies to whoever it hits, stands there long enough to be read, and leaves', () => {
    e.show('+6', CARD, 0);
    run(0.4);
    expect(e.send('+6', VICTIM, 0.6, 0.3)).toBe(true);
    run(0.34);
    expect(middle(seen()[0]!).distanceTo(VICTIM)).toBeLessThan(0.3);
    run(0.4);
    expect(middle(seen()[0]!).distanceTo(VICTIM)).toBeLessThan(0.3);
    run(0.6);
    expect(seen()).toEqual([]);
  });

  it('is seen standing over its card even when it is sent off at once, and still arrives in time', () => {
    e.show('skip', CARD, 0);
    e.send('skip', VICTIM, 0.6, 0.46);
    let highest = 0;
    run(0.24, 0, () => {
      const at = middle(seen()[0]!);
      if (Math.hypot(at.x - CARD.x, at.z - CARD.z) < 0.3) highest = Math.max(highest, at.y);
    });
    expect(highest).toBeGreaterThan(0.8);
    run(0.24);
    expect(middle(seen()[0]!).distanceTo(VICTIM)).toBeLessThan(0.3);
  });

  it('a sum that is still due stays, a little aside and smaller, so that the card under it can be read', () => {
    e.show('+6', CARD, 0, true);
    run(0.5);
    const first = seen()[0]!.getSize(new Vector3()).x;
    run(6);
    const [rest] = seen();
    expect(rest!.getSize(new Vector3()).x).toBeLessThan(first * 0.85);
    expect(middle(rest!).x).toBeGreaterThan(CARD.x + 0.6);
    expect(e.holds('+6')).toBe(true);
    expect(e.holds('+4')).toBe(false);
  });

  it('a sum that stays still flies to whoever has to take it, and leaves when nobody has to', () => {
    e.show('+6', CARD, 0, true);
    run(4);
    e.release();
    expect(e.send('+6', VICTIM, 0.6, 0.3)).toBe(true);
    run(0.34);
    expect(middle(seen()[0]!).distanceTo(VICTIM)).toBeLessThan(0.3);
    run(1);
    e.show('+4', CARD, 0, true);
    run(4);
    e.release();
    expect(e.holds('+4')).toBe(false);
    run(0.3);
    expect(seen()).toEqual([]);
  });

  it('is never cut by the cards it flies to: all of it is drawn in front of them, and still in its own order', () => {
    e.show('skip', CARD, 0);
    run(0.3);
    const parts: Mesh[] = [];
    e.group.traverse((o) => (o as Mesh).isMesh && parts.push(o as Mesh));
    expect(parts.length).toBeGreaterThan(2);
    for (const { material } of parts) {
      // Depth is squeezed towards the eye, the same for every part. Nothing on the table comes that near.
      expect(squeeze(material as MeshStandardMaterial).vertexShader).toMatch(/gl_Position\.z = mix\(-gl_Position\.w, gl_Position\.z, uSqueeze\)/);
    }
  });

  it('goes behind the word ANUN! while that is up, and stays in front of the cards', () => {
    e.show('+2', CARD, 0, true);
    run(0.3);
    let m!: MeshStandardMaterial;
    e.group.traverse((o) => (o as Mesh).isMesh && (m = (o as Mesh).material as MeshStandardMaterial));
    const by = squeeze(m).uniforms.uSqueeze!;
    /** Where something ends up in the depth of the picture, `d` times as far away as the nearest visible thing. */
    const depth = (d: number): number => 1 - 2 / d;
    const [word, table, cards] = [depth(4.7), depth(8), depth(9)];
    const sign = (): number => -1 + (table + 1) * by.value;
    e.update(0.02, cam, 0, true);
    expect(sign()).toBeGreaterThan(word);
    expect(sign()).toBeLessThan(cards - 0.05);
    e.update(0.02, cam, 0, false);
    expect(sign()).toBeLessThan(word - 0.5);
  });

  it('cannot be sent when it is not there', () => {
    expect(e.send('skip', VICTIM, 1, 0.3)).toBe(false);
    e.show('reverse', CARD, 0);
    expect(e.send('skip', VICTIM, 1, 0.3)).toBe(false);
  });

  it('a second one takes the place of the first over the pile', () => {
    e.show('+2', CARD, 0);
    run(0.3);
    e.show('+4', CARD, 1);
    run(0.5);
    expect(seen()).toHaveLength(1);
  });

  it('with Eye-Comfort only grows and fades: it neither spins nor bounces', () => {
    e.show('skip', CARD, 0);
    let widest = 0;
    let turned = 0;
    run(0.8, 1, () => {
      const g = e.group.children.find((c) => c.visible)!;
      widest = Math.max(widest, g.scale.x);
      turned = Math.max(turned, g.quaternion.angleTo(cam.quaternion));
    });
    const rest = e.group.children.find((c) => c.visible)!.scale.x;
    expect(widest).toBeLessThanOrEqual(rest + 1e-6);
    expect(turned).toBeLessThan(0.3);
  });

  it('is left out on the cheapest preset, and nothing of it stays behind', () => {
    e.show('skip', CARD, 0);
    e.set(false);
    expect(e.group.children).toHaveLength(0);
    e.show('skip', CARD, 0);
    run(0.2);
    expect(seen()).toEqual([]);
    expect(e.wheel(CARD, 1, 0.7)).toBe(false);
  });
});

describe('the wheel of a wild card', () => {
  const faces = (): string[] => {
    const found = new Set<string>();
    e.group.children.find((g) => g.visible)!.traverse((o) => {
      if (o.userData.sector !== undefined) found.add(`#${((o as Mesh).material as MeshStandardMaterial).emissive.getHexString()}`);
    });
    return [...found];
  };

  it('every quarter reaches from the hub to the edge', () => {
    e.wheel(CARD, 0, 0.72);
    const area = (g: BufferGeometry): number => {
      // The front of it: what faces the viewer, seen flat.
      const p = g.getAttribute('position');
      let sum = 0;
      for (let i = 0; i < p.count; i += 3) {
        const [ax, ay, bx, by, cx, cy] = [p.getX(i), p.getY(i), p.getX(i + 1), p.getY(i + 1), p.getX(i + 2), p.getY(i + 2)];
        sum += Math.max(0, ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2);
      }
      return sum;
    };
    const quarters: Mesh[] = [];
    e.group.traverse((o) => o.userData.sector !== undefined && quarters.push(o as Mesh));
    expect(quarters).toHaveLength(4);
    for (const q of quarters) expect(area(q.geometry)).toBeGreaterThan((Math.PI * 0.5 ** 2) / 4 * 0.9);
  });

  it('starts in all four colours, turns into the chosen one and falls back onto the card in time', () => {
    expect(e.wheel(CARD, 2, 0.72)).toBe(true);
    run(0.14);
    expect(faces().sort()).toEqual(SUITS.map((s) => s.base.toLowerCase()).sort());
    run(0.4);
    expect(faces()).toEqual([SUITS[2]!.base.toLowerCase()]);
    run(0.16);
    expect(middle(seen()[0]!).y).toBeLessThan(0.45);
    run(0.1);
    expect(seen()).toEqual([]);
  });
});
