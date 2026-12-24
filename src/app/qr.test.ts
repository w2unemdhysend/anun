import { describe, expect, it } from 'vitest';
import { checkWords, formatBits, qr } from './qr';

const LINK = 'https://w2unemdhysend.github.io/anun/join#AB2CD3';

describe('the QR code of an invite', () => {
  it('computes the check words of the example in the standard', () => {
    // "01234567" in version 1-M, ISO/IEC 18004, annex I.
    const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    expect(checkWords(data, 10)).toEqual([0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  });

  it('names its mask the way the standard does', () => {
    expect(formatBits(0).toString(2)).toBe('101010000010010');
    expect(formatBits(5).toString(2)).toBe('100000011001110');
  });

  it('is a square with three eyes that grows with the text', () => {
    const code = qr(LINK)!;
    expect(code).toHaveLength(33);
    for (const row of code) expect(row).toHaveLength(33);
    const eye = (x: number, y: number): string => code.slice(y, y + 7).map((r) => r.slice(x, x + 7).map(Number).join('')).join('/');
    const wanted = '1111111/1000001/1011101/1011101/1011101/1000001/1111111';
    expect([eye(0, 0), eye(26, 0), eye(0, 26)]).toEqual([wanted, wanted, wanted]);
    expect(qr('AB2CD3')).toHaveLength(21);
    expect(qr('x'.repeat(106))).toHaveLength(41);
  });

  it('gives up on a text that is too long instead of drawing nonsense', () => {
    expect(qr('x'.repeat(107))).toBeNull();
  });
});
