import { signal } from '@preact/signals';
import { lang, type Lang } from '../../../app/settings';
import { handling } from '../ui/settings/kept';
import type { ActionId } from './binds';

/** What is printed on the keys of this keyboard. Only some browsers tell, and they always tell Latin letters. */
const printed = signal<ReadonlyMap<string, string> | null>(null);
let asked = false;
/** Asks once. Without an answer a key has the letter it has in America. */
export function learnKeys(): void {
  const board = (globalThis.navigator as { keyboard?: { getLayoutMap?(): Promise<ReadonlyMap<string, string>> } } | undefined)?.keyboard;
  if (asked || !board?.getLayoutMap) return;
  asked = true;
  board.getLayoutMap().then((map) => void (printed.value = map), () => {});
}

const NAMES: Record<Lang, Readonly<Record<string, readonly [cap: string, full: string]>>> = {
  en: {
    Space: ['Space', 'Space'], ShiftLeft: ['Shift', 'Left Shift'], ShiftRight: ['Shift', 'Right Shift'], Enter: ['Enter', 'Enter'], NumpadEnter: ['Num ↵', 'Enter on the number pad'], Backspace: ['Back', 'Backspace'], CapsLock: ['Caps', 'Caps Lock'], NumLock: ['Num', 'Num Lock'], ScrollLock: ['Scroll', 'Scroll Lock'],
    Insert: ['Ins', 'Insert'], Delete: ['Del', 'Delete'], Home: ['Home', 'Home'], End: ['End', 'End'], PageUp: ['PgUp', 'Page Up'], PageDown: ['PgDn', 'Page Down'], Pause: ['Pause', 'Pause'],
    ArrowUp: ['↑', 'Arrow up'], ArrowDown: ['↓', 'Arrow down'], ArrowLeft: ['←', 'Arrow left'], ArrowRight: ['→', 'Arrow right'],
    Mouse0: ['LMB', 'Left mouse button'], Mouse1: ['MMB', 'Middle mouse button'], Mouse2: ['RMB', 'Right mouse button'], Mouse3: ['M4', 'Fourth mouse button'], Mouse4: ['M5', 'Fifth mouse button'], Pad: ['Num', 'Number pad'],
  },
  uk: {
    Space: ['Пробіл', 'Пробіл'], ShiftLeft: ['Shift', 'Лівий Shift'], ShiftRight: ['Shift', 'Правий Shift'], Enter: ['Enter', 'Enter'], NumpadEnter: ['Num ↵', 'Enter на цифровій клавіатурі'], Backspace: ['Back', 'Backspace'], CapsLock: ['Caps', 'Caps Lock'], NumLock: ['Num', 'Num Lock'], ScrollLock: ['Scroll', 'Scroll Lock'],
    Insert: ['Ins', 'Insert'], Delete: ['Del', 'Delete'], Home: ['Home', 'Home'], End: ['End', 'End'], PageUp: ['PgUp', 'Page Up'], PageDown: ['PgDn', 'Page Down'], Pause: ['Pause', 'Pause'],
    ArrowUp: ['↑', 'Стрілка вгору'], ArrowDown: ['↓', 'Стрілка вниз'], ArrowLeft: ['←', 'Стрілка ліворуч'], ArrowRight: ['→', 'Стрілка праворуч'],
    Mouse0: ['ЛКМ', 'Ліва кнопка миші'], Mouse1: ['СКМ', 'Середня кнопка миші'], Mouse2: ['ПКМ', 'Права кнопка миші'], Mouse3: ['М4', 'Четверта кнопка миші'], Mouse4: ['М5', 'П’ята кнопка миші'], Pad: ['Num', 'Цифрова клавіатура'],
  },
};
const SIGNS: Readonly<Record<string, string>> = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: '’', BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: '\\', Minus: '-', Equal: '=', Backquote: '`' };
const PAD: Readonly<Record<string, string>> = { Add: '+', Subtract: '-', Multiply: '*', Divide: '/', Decimal: '.', Comma: ',', Equal: '=' };

function named(code: string, which: 0 | 1): string {
  const words = NAMES[lang.value];
  const word = words[code];
  if (word) return word[which];
  if (code.startsWith('Numpad')) return `${words.Pad![which]} ${PAD[code.slice(6)] ?? code.slice(6)}`;
  const letter = printed.value?.get(code) ?? SIGNS[code] ?? /^(?:Key|Digit)(.)$/.exec(code)?.[1];
  return letter?.trim() ? letter.toUpperCase() : code.slice(0, 6);
}
/** Six letters at most, for the picture of a key. */
export const capName = (code: string): string => named(code, 0);
/** In full, for a list and for whoever listens to the page. */
export const fullName = (code: string): string => named(code, 1);
/** The first key of an action. Empty when it has none. */
export const keyName = (action: ActionId): string => {
  const code = handling.value.binds[action][0];
  return code ? capName(code) : '';
};
export const keysOf = (action: ActionId): string[] => handling.value.binds[action].map(capName);
