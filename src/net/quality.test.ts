import { describe, expect, it } from 'vitest';
import { Meter, OVERDUE, signalOf } from './quality';

describe('how good the connection to the table is', () => {
  const guest = { role: 'guest', online: true, joining: false } as const;

  it('has nothing to show in a game on one device', () => {
    expect(signalOf({ role: 'none', online: false, joining: false }, new Meter(), 0)).toBeNull();
  });

  it('is strong for quick answers and weak, then poor, for slow ones', () => {
    for (const [ms, want] of [[20, 'strong'], [180, 'strong'], [400, 'weak'], [900, 'poor']] as const) {
      const m = new Meter();
      m.sent(0);
      m.heard(ms);
      expect(signalOf(guest, m, ms), `${ms} ms`).toBe(want);
    }
  });

  it('does not flicker between two bars when the ping hovers around a limit', () => {
    const m = new Meter();
    const seen = new Set<unknown>();
    let now = 0;
    for (const ms of [400, 240, 260, 235, 265, 245]) {
      m.sent(now);
      m.heard(now + ms);
      seen.add(signalOf(guest, m, now + ms));
      now += 4000;
    }
    expect([...seen]).toEqual(['weak']);
  });

  it('forgives a single slow answer among quick ones', () => {
    const m = new Meter();
    let now = 0;
    for (const ms of [40, 40, 40, 420]) {
      m.sent(now);
      m.heard(now + ms);
      now += 4000;
    }
    expect(signalOf(guest, m, now)).toBe('strong');
  });

  it('is connecting until the first answer, while joining again, and when an answer is long overdue', () => {
    const m = new Meter();
    expect(signalOf(guest, m, 0)).toBe('connecting');
    m.sent(0);
    m.heard(30);
    expect(signalOf({ ...guest, joining: true }, m, 40)).toBe('connecting');
    m.sent(4000);
    expect(signalOf(guest, m, 4000 + OVERDUE - 1)).toBe('strong');
    expect(signalOf(guest, m, 4000 + OVERDUE + 1)).toBe('connecting');
    m.heard(4000 + OVERDUE + 50);
    expect(signalOf(guest, m, 4000 + OVERDUE + 60)).not.toBe('connecting');
  });

  it('is offline without internet, unless the table still answers over the local network', () => {
    const m = new Meter();
    m.sent(0);
    m.heard(10);
    expect(signalOf({ ...guest, online: false }, m, 20)).toBe('strong');
    m.sent(4000);
    expect(signalOf({ ...guest, online: false }, m, 4000 + OVERDUE + 1)).toBe('offline');
    expect(signalOf({ role: 'guest', online: false, joining: true }, m, 20)).toBe('offline');
  });

  it('only depends on the internet for the host, whose table is right here', () => {
    expect(signalOf({ role: 'host', online: true, joining: false }, new Meter(), 0)).toBe('strong');
    expect(signalOf({ role: 'host', online: false, joining: false }, new Meter(), 0)).toBe('offline');
    expect(signalOf({ role: 'host', online: true, joining: true }, new Meter(), 0)).toBe('connecting');
  });
});
