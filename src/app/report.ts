/** What a friend can send when something has gone wrong. It names the device and the trouble, never the people or the room. */

const KEPT = 12;
const LONGEST = 300;

const wordsOf = (what: unknown): string => {
  try {
    if (what instanceof Error) return `${what.name}: ${what.message}${/\n\s*(at .+|.+@.+)/.exec(what.stack ?? '')?.[0] ?? ''}`;
    return typeof what === 'string' ? what : (JSON.stringify(what) ?? String(what));
  } catch {
    return 'something without a name';
  }
};
/** Addresses lose everything that could name a room, pictures their content. */
const plain = (text: string): string =>
  text
    .replace(/data:[^\s,]*,[^\s)]*/g, 'data:…')
    .replace(/(https?:\/\/[^\s?#)]*)[?#][^\s):]*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LONGEST);

const ago = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s ago` : `${Math.floor(s / 60)}m ${s % 60}s ago`;
};

/** The last things that went wrong. */
export class Diary {
  private readonly notes: { at: number; text: string; times: number }[] = [];

  constructor(private readonly now: () => number) {}

  note(...what: unknown[]): void {
    const text = plain(what.map(wordsOf).join(' '));
    const last = this.notes.at(-1);
    if (last?.text === text) {
      last.times++;
      last.at = this.now();
    } else if (this.notes.push({ at: this.now(), text, times: 1 }) > KEPT) this.notes.shift();
  }

  lines(now = this.now()): string[] {
    return this.notes.map(({ at, text, times }) => `${ago(now - at)}: ${text}${times > 1 ? ` (${times} times)` : ''}`);
  }
}

/** Takes out names and codes that an error may have carried along. */
export function hide(text: string, secrets: readonly (string | undefined)[]): string {
  return secrets.reduce<string>((s, secret) => (secret && secret.length > 2 ? s.replaceAll(secret, '…') : s), text);
}

export function reportOf(facts: Record<string, string | number | null | undefined>, errors: readonly string[]): string {
  const known = Object.entries(facts).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return ['ANUN.io report', ...known.map(([k, v]) => `${k}: ${v}`), errors.length ? `Errors:\n${errors.map((e) => `- ${e}`).join('\n')}` : 'Errors: none'].join('\n');
}
