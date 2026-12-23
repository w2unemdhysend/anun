import { useState } from 'preact/hooks';
import { joinRoom } from '../app/session';
import { t } from '../app/settings';
import { codeIn, CODE_LENGTH } from '../net/adapter';

/** A room code being typed. A pasted invite link works too. */
export function useCode(start = '') {
  const [code, setCode] = useState(start);
  return {
    code,
    ready: code.length === CODE_LENGTH,
    join: (e: Event): void => {
      e.preventDefault();
      if (code.length === CODE_LENGTH) void joinRoom(code);
    },
    field: {
      value: code,
      inputMode: 'text' as const,
      autocapitalize: 'characters' as const,
      autocomplete: 'off' as const,
      spellcheck: false,
      'aria-label': t.value.menu.code,
      onInput: (e: preact.TargetedInputEvent<HTMLInputElement>): void => {
        const next = codeIn(e.currentTarget.value);
        e.currentTarget.value = next;
        setCode(next);
      },
    },
  };
}
