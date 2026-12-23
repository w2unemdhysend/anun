import { expect, test } from 'vitest';
import { SvgPen } from './svgPen';

const draw = (fn: (c: CanvasRenderingContext2D) => void): string => {
  const pen = new SvgPen(200, 300, 'x');
  fn(pen as unknown as CanvasRenderingContext2D);
  return pen.svg();
};

test('a shape is written where the canvas would put it', () => {
  const svg = draw((c) => {
    c.save();
    c.translate(100, 50);
    c.scale(2, 2);
    c.fillStyle = '#ff0000';
    c.fillRect(1, 2, 10, 20);
    c.restore();
    c.fillRect(0, 0, 5, 5);
  });
  expect(svg).toContain('<path d="M102 54L122 54L122 94L102 94Z" fill="#ff0000"/>');
  // The colour set inside save and restore is gone after it.
  expect(svg).toContain('<path d="M0 0L5 0L5 5L0 5Z" fill="#000000"/>');
});

test('small negative numbers keep their sign', () => {
  expect(draw((c) => c.fillRect(-0.5, -0, 1, 1))).toContain('d="M-0.5 0L0.5 0L0.5 1L-0.5 1Z"');
});

test('a full circle is four curves that close on themselves', () => {
  const d = /d="([^"]+)"/.exec(draw((c) => {
    c.beginPath();
    c.arc(100, 100, 50, 0, Math.PI * 2);
    c.fill();
  }))![1]!;
  expect(d.match(/C/g)).toHaveLength(4);
  expect(d.startsWith('M150 100')).toBe(true);
  expect(d.endsWith('150 100')).toBe(true);
});

test('transparency, line width and gradients survive the move', () => {
  const svg = draw((c) => {
    c.globalAlpha = 0.5;
    c.scale(3, 3);
    c.lineWidth = 2;
    c.strokeStyle = 'rgba(255,255,255,.5)';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(10, 0);
    c.stroke();
    const g = c.createLinearGradient(0, 0, 10, 0);
    g.addColorStop(0, '#112233');
    g.addColorStop(1, '#44556680');
    c.fillStyle = g;
    c.fillRect(0, 0, 10, 10);
  });
  expect(svg).toContain('stroke="#ffffff" stroke-opacity="0.25" stroke-width="6"');
  expect(svg).toMatch(/<linearGradient id="x\d+" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="30" y2="0">/);
  expect(svg).toContain('<stop offset="1" stop-color="#445566" stop-opacity="0.251"/>');
});

test('what is clipped stays inside the clip, and what follows does not', () => {
  const svg = draw((c) => {
    c.save();
    c.beginPath();
    c.rect(0, 0, 10, 10);
    c.clip();
    c.fillRect(0, 0, 99, 99);
    c.restore();
    c.fillRect(1, 1, 1, 1);
  });
  expect(svg).toMatch(/<clipPath id="(x\d+)"><path d="M0 0L10 0L10 10L0 10Z"\/><\/clipPath>/);
  expect(svg).toMatch(/<g clip-path="url\(#x\d+\)"><path d="M0 0L99 0L99 99L0 99Z" fill="#000000"\/><\/g><path/);
});

test('neighbouring squares of one colour become one shape, a different colour starts anew', () => {
  const svg = draw((c) => {
    c.fillStyle = '#ff0000';
    c.fillRect(0, 0, 1, 1);
    c.fillRect(1, 0, 1, 1);
    c.fillStyle = '#00ff00';
    c.fillRect(2, 0, 1, 1);
    c.fillStyle = 'rgba(0,255,0,.5)';
    c.fillRect(2, 0, 1, 1);
    c.fillRect(2, 0, 1, 1);
  });
  expect(svg.match(/<path/g)).toHaveLength(4);
  expect(svg).toContain('<path d="M0 0L1 0L1 1L0 1ZM1 0L2 0L2 1L1 1Z" fill="#ff0000"/>');
});

test('lettering stays text', () => {
  const svg = draw((c) => {
    c.font = '900 40px "Unbounded Variable", sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#fff6e6';
    c.fillText('+2', 100, 150);
  });
  expect(svg).toContain('<text x="100" y="150" font-family="Unbounded" font-weight="900" font-size="40" text-anchor="middle" fill="#fff6e6">+2</text>');
});
