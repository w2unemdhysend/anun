import { signal } from '@preact/signals';
import type { FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';
import { go } from '../../app/nav';
import { t } from '../../app/settings';

/** All that the first page knows of VATRA. The game itself comes when somebody reaches for its cartridge. */
const part = signal<FunctionComponent | null>(null);
const late = signal(false);
let coming: Promise<void> | null = null;
const AGAIN = 2000;

export const loadVatra = (): Promise<void> =>
  (coming ??= import('./index').then(
    ({ Vatra }) => void (part.value = Vatra),
    () => void (coming = null),
  ));

/** The screen, or black until it is here. */
export const VatraDoor = () => {
  const Vatra = part.value;
  useEffect(() => {
    if (part.peek()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = (): void =>
      void loadVatra().then(() => {
        if (part.peek()) return;
        late.value = true;
        timer = setTimeout(ask, AGAIN);
      });
    ask();
    return () => {
      clearTimeout(timer);
      late.value = false;
    };
  }, []);
  if (Vatra) return <Vatra />;
  return (
    <main class="vatra-door">
      {late.value && (
        <>
          <p role="status">{t.value.hub.late}</p>
          <button type="button" onClick={() => go('hub')}>
            {t.value.hub.eject}
          </button>
        </>
      )}
    </main>
  );
};
