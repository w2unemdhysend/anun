import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileOf, isVoice, paceOf, TAKES, VOICE_IDS, Voices } from './voice';

const PUBLIC = resolve(import.meta.dirname, '../../public');

/** Reads an MP3 frame by frame: how long it plays, in how many channels, and whether it is whole. */
function mp3(bytes: Uint8Array): { seconds: number; channels: number; whole: boolean } {
  const RATES = [44100, 48000, 32000];
  const KBITS = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
  let [at, seconds, channels] = [0, 0, 0];
  // A tag in front, if there is one.
  if (String.fromCharCode(...bytes.subarray(0, 3)) === 'ID3') at = 10 + bytes.subarray(6, 10).reduce((n, b) => n * 128 + b, 0);
  while (at + 4 <= bytes.length && bytes[at] === 0xff && (bytes[at + 1]! & 0xe6) === 0xe2) {
    const v = bytes[at + 1]! & 0x18;
    const old = v === 0x18;
    const rate = RATES[(bytes[at + 2]! >> 2) & 3]! / (old ? 1 : v === 0x10 ? 2 : 4);
    const kbit = KBITS[old ? 1 : 2][bytes[at + 2]! >> 4]!;
    const samples = old ? 1152 : 576;
    channels = bytes[at + 3]! >> 6 === 3 ? 1 : 2;
    seconds += samples / rate;
    at += Math.floor(((samples / 8) * kbit * 1000) / rate) + ((bytes[at + 2]! >> 1) & 1);
  }
  return { seconds, channels, whole: at === bytes.length };
}

describe('the recordings of voices that shout ANUN', () => {
  it.each(VOICE_IDS)('%s has three takes, short enough to shout and small enough to fetch in the middle of a game', (id) => {
    for (const take of TAKES) {
      const file = resolve(PUBLIC, fileOf(id, take));
      expect(existsSync(file), file).toBe(true);
      const bytes = readFileSync(file);
      expect(bytes.length).toBeGreaterThan(4_000);
      // Good stereo costs more, and still a whole voice weighs less than one picture.
      expect(bytes.length).toBeLessThan(88_000);
      const { seconds, channels, whole } = mp3(bytes);
      expect(whole).toBe(true);
      expect(seconds).toBeGreaterThan(0.6);
      // The last second of it may be the hall and the applause dying away.
      expect(seconds).toBeLessThan(3.7);
      expect([1, 2]).toContain(channels);
    }
  });

  it('are three different recordings each', () => {
    const all = VOICE_IDS.flatMap((id) => TAKES.map((take) => readFileSync(resolve(PUBLIC, fileOf(id, take))).toString('base64')));
    expect(new Set(all).size).toBe(all.length);
  });

  it('come without strays, and say where they are from', () => {
    const wanted = VOICE_IDS.flatMap((id) => TAKES.map((take) => fileOf(id, take).replace('voices/', '')));
    expect(readdirSync(resolve(PUBLIC, 'voices')).sort()).toEqual([...wanted, 'CREDITS.md'].sort());
  });
});

describe('fetching the voices', () => {
  afterEach(() => void vi.useRealTimers());
  const three = ['voices/kid-1.mp3', 'voices/kid-2.mp3', 'voices/kid-3.mp3'];
  /** A shelf where every sound is just the name of its file. */
  const shelf = (missing: readonly string[] = []) => {
    const load = vi.fn(async (url: string) => {
      const file = url.replace(import.meta.env.BASE_URL, '');
      if (missing.includes(file)) throw new Error('not found');
      return file;
    });
    return { load, voices: new Voices(load) };
  };

  it('knows a voice from the other calls', () => {
    expect(isVoice('granny')).toBe(true);
    expect(isVoice('fanfare')).toBe(false);
  });

  it('plays the takes in turn', async () => {
    const { voices } = shelf();
    await voices.prepare('kid');
    expect([1, 2, 3, 4].map(() => voices.next('kid'))).toEqual([...three, three[0]]);
  });

  it('never plays the same take twice in a row, even when one is missing', async () => {
    const { voices } = shelf([three[0]!]);
    await voices.prepare('kid');
    const heard = Array.from({ length: 12 }, () => voices.next('kid'));
    expect(heard.every((take, i) => take !== undefined && take !== heard[i - 1])).toBe(true);
  });

  it('changes the speed so little that nobody hears it as an effect', () => {
    expect(paceOf(0)).toBeCloseTo(0.975);
    expect(paceOf(0.5)).toBeCloseTo(1);
    expect(paceOf(1)).toBeCloseTo(1.025);
    for (let i = 0; i < 50; i++) expect(Math.abs(paceOf() - 1)).toBeLessThanOrEqual(0.0251);
  });

  it('gives every voice a turn of its own', async () => {
    const { voices } = shelf();
    await Promise.all([voices.prepare('kid'), voices.prepare('pal')]);
    voices.next('kid');
    expect(voices.next('pal')).toBe('voices/pal-1.mp3');
    expect(voices.next('kid')).toBe(three[1]);
  });

  it('asks for nothing twice, neither on the way nor when it is here', async () => {
    const { voices, load } = shelf();
    await Promise.all([voices.prepare('kid'), voices.prepare('kid'), voices.soon('kid', 50)]);
    await voices.prepare('kid');
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('has nothing before the files are here, and does not make anybody wait for them', () => {
    const { voices } = shelf();
    void voices.prepare('kid');
    expect(voices.next('kid')).toBeUndefined();
  });

  it('makes do with the takes that came', async () => {
    const { voices } = shelf([three[1]!]);
    await voices.prepare('kid');
    expect([1, 2, 3].map(() => voices.next('kid'))).toEqual([three[0], three[2], three[0]]);
  });

  it('never throws when nothing comes, and asks again the next time', async () => {
    const missing = [...three];
    const { voices, load } = shelf(missing);
    await expect(voices.soon('kid', 50)).resolves.toBeUndefined();
    missing.length = 0;
    await expect(voices.soon('kid', 50)).resolves.toBe(three[0]);
    expect(load).toHaveBeenCalledTimes(6);
  });

  it('does not wait for a slow network longer than it was told, but keeps what comes later', async () => {
    vi.useFakeTimers();
    const voices = new Voices((url) => new Promise<string>((done) => setTimeout(() => done(url), 5000)));
    const now = voices.soon('kid', 700);
    await vi.advanceTimersByTimeAsync(700);
    await expect(now).resolves.toBeUndefined();
    await vi.advanceTimersByTimeAsync(5000);
    expect(voices.next('kid')).toMatch(/kid-1\.mp3$/);
  });

  it('survives a loader that breaks at once', async () => {
    const voices = new Voices<string>(() => {
      throw new Error('no sound on this machine');
    });
    await expect(voices.soon('kid', 10)).resolves.toBeUndefined();
  });
});
