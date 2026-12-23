import { describe, expect, it } from 'vitest';
import type { PeerHealth, PeerState } from '../network/resilience/heartbeatMonitor';
import { signalOf } from './quality';

describe('the sign for the connection to the table', () => {
  const guest = { role: 'guest', online: true, joining: false } as const;
  const line = (state: PeerState, poor = false): PeerHealth => ({ state, poor, rttMs: 40, jitterMs: 0 });

  it('has nothing to show in a game on one device', () => {
    expect(signalOf({ role: 'none', online: false, joining: false }, null)).toBeNull();
  });

  it('has three bars for a guest whose questions are answered', () => {
    expect([line('strong'), line('weak'), line('weak', true)].map((h) => signalOf(guest, h))).toEqual(['strong', 'weak', 'poor']);
  });

  it('is connecting without a line, while joining again, and when the line is silent', () => {
    expect(signalOf(guest, null)).toBe('connecting');
    expect(signalOf({ ...guest, joining: true }, line('strong'))).toBe('connecting');
    expect(signalOf(guest, line('reconnecting'))).toBe('connecting');
    expect(signalOf(guest, line('offline'))).toBe('connecting');
  });

  it('is offline without internet, unless the table still answers over the local network', () => {
    const away = { ...guest, online: false };
    expect(signalOf(away, line('strong'))).toBe('strong');
    expect(signalOf(away, line('reconnecting'))).toBe('offline');
    expect(signalOf({ ...away, joining: true }, line('strong'))).toBe('offline');
  });

  it('only depends on the internet for the host, whose table is right here', () => {
    expect(signalOf({ role: 'host', online: true, joining: false }, null)).toBe('strong');
    expect(signalOf({ role: 'host', online: false, joining: false }, null)).toBe('offline');
    expect(signalOf({ role: 'host', online: true, joining: true }, null)).toBe('connecting');
  });
});
