import { describe, expect, it } from 'vitest';
import { behind, landing, Navigator, throughTube, type Screen } from './route';

describe('where a visit begins', () => {
  const fresh = { hosted: null, room: null, named: true };

  it('opens the hub for an ordinary visit', () => {
    expect(landing('', fresh)).toEqual({ kind: 'hub' });
    expect(landing('?net=local', fresh)).toEqual({ kind: 'hub' });
  });

  it('takes an invited friend straight to the room, past the hub and the game menu', () => {
    expect(landing('?room=AB2CD3', fresh)).toEqual({ kind: 'join', code: 'AB2CD3' });
    expect(landing('?net=local&room=ab2-cd3', fresh)).toEqual({ kind: 'join', code: 'AB2CD3' });
  });

  it('asks a friend without a name for one before the room sees them, and never twice', () => {
    const stranger = { ...fresh, named: false };
    expect(landing('?room=AB2CD3', stranger)).toEqual({ kind: 'ask', code: 'AB2CD3' });
    // Whoever reloads the page is already sitting at the table.
    expect(landing('?room=AB2CD3', { ...stranger, room: 'AB2CD3' })).toEqual({ kind: 'back', code: 'AB2CD3' });
    expect(landing('', stranger)).toEqual({ kind: 'hub' });
  });

  it('ignores a code that cannot be a room', () => {
    expect(landing('?room=', fresh)).toEqual({ kind: 'hub' });
    expect(landing('?room=AB', fresh)).toEqual({ kind: 'hub' });
  });

  it('returns a host or a guest to their own room after a reload', () => {
    expect(landing('?room=AB2CD3', { ...fresh, hosted: { code: 'AB2CD3', state: null } })).toEqual({ kind: 'host', code: 'AB2CD3' });
    expect(landing('?room=AB2CD3', { ...fresh, room: 'AB2CD3' })).toEqual({ kind: 'back', code: 'AB2CD3' });
    // A game with bots has no code. Only a running match is worth coming back to.
    expect(landing('', { ...fresh, hosted: { code: '', state: {} } })).toEqual({ kind: 'host', code: '' });
    expect(landing('', { ...fresh, hosted: { code: '', state: null } })).toEqual({ kind: 'hub' });
  });

  it('does not mistake somebody else’s room for the one hosted earlier', () => {
    expect(landing('?room=ZZ9ZZ9', { ...fresh, hosted: { code: 'AB2CD3', state: {} }, room: 'AB2CD3' })).toEqual({ kind: 'join', code: 'ZZ9ZZ9' });
  });
});

describe('an invitation to VATRA', () => {
  const fresh = { hosted: null, room: null, named: true };

  it('leads to its own game and not to the card table', () => {
    expect(landing('?vatra=AB2CD3', fresh)).toEqual({ kind: 'vatra', code: 'AB2CD3' });
    expect(landing('?net=local&vatra=ab2-cd3', fresh)).toEqual({ kind: 'vatra', code: 'AB2CD3' });
    // The same said in two words.
    expect(landing('?game=vatra&room=AB2CD3', fresh)).toEqual({ kind: 'vatra', code: 'AB2CD3' });
    expect(landing('?game=VATRA&room=ab2-cd3', { hosted: { code: 'AB2CD3', state: {} }, room: null, named: true })).toEqual({ kind: 'vatra', code: 'AB2CD3' });
    expect(landing('?game=spygrid&room=AB2CD3', fresh)).toEqual({ kind: 'join', code: 'AB2CD3' });
  });

  it('comes before any card room, also before one this tab was in', () => {
    expect(landing('?room=ZZ9ZZ9&vatra=AB2CD3', { hosted: { code: 'ZZ9ZZ9', state: {} }, room: 'ZZ9ZZ9', named: false })).toEqual({ kind: 'vatra', code: 'AB2CD3' });
  });

  it('is nothing without a whole code', () => {
    expect(landing('?vatra=', fresh)).toEqual({ kind: 'hub' });
    expect(landing('?vatra=AB2&room=ZZ9ZZ9', fresh)).toEqual({ kind: 'join', code: 'ZZ9ZZ9' });
  });
});

describe('moving between screens', () => {
  /** A television whose picture is swapped when the test says so. */
  const tv = (from: Screen) => {
    const seen: Screen[] = [];
    const swaps: (() => void)[] = [];
    let at = from;
    const nav = new Navigator({ get: () => at, set: (s) => void seen.push((at = s)) }, (swap) => void swaps.push(swap));
    return { nav, seen, swaps };
  };

  it('uses the television only between the hub and the game', () => {
    expect(throughTube('hub', 'menu')).toBe(true);
    expect(throughTube('menu', 'hub')).toBe(true);
    expect(throughTube('hub', 'lobby')).toBe(true);
    expect(throughTube('hub', 'vatra')).toBe(true);
    expect(throughTube('vatra', 'hub')).toBe(true);
    expect(throughTube('menu', 'online')).toBe(false);
    expect(throughTube('lobby', 'game')).toBe(false);
  });

  it('boots a cartridge: the menu appears once the old picture is gone', () => {
    const { nav, seen, swaps } = tv('hub');
    nav.go('menu');
    expect(seen).toEqual([]);
    swaps[0]!();
    expect(seen).toEqual(['menu']);
  });

  it('changes screens inside the game at once', () => {
    const { nav, seen, swaps } = tv('menu');
    nav.go('online');
    expect(seen).toEqual(['online']);
    expect(swaps).toEqual([]);
  });

  it('lands where the last request led when a room answers during the transition', () => {
    const { nav, seen, swaps } = tv('hub');
    nav.go('menu');
    nav.go('lobby');
    nav.go('game');
    expect(swaps).toHaveLength(1);
    swaps[0]!();
    expect(seen).toEqual(['game']);
  });

  it('leads one step back from every screen, and never out of a match by accident', () => {
    expect(behind.online).toBe('menu');
    expect(behind.menu).toBe('hub');
    expect(behind.vatra).toBe('hub');
    expect(behind.hub).toBeNull();
    expect(behind.game).toBeNull();
  });
});
