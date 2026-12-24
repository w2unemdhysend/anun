import { host } from '../app/session';
import { t } from '../app/settings';
import { modal } from '../app/state';
import { Btn } from './bits';

/** Keeps the room together and goes back to the shelf. Also works in the middle of a match. */
export const SwitchGame = () => (
  <Btn
    tone="blue"
    icon="swap"
    cls="tall"
    onClick={() => {
      modal.value = null;
      host.value?.backToLobby();
    }}
  >
    {t.value.match.switch}
    <small>{t.value.match.switchHint}</small>
  </Btn>
);

/** The end of every game's result screen: what the room does next. */
export const AfterMatch = () =>
  host.value ? (
    <>
      <SwitchGame />
      <Btn tone="green" icon="refresh" onClick={() => host.value?.start()}>
        {t.value.match.again}
      </Btn>
    </>
  ) : (
    <span>{t.value.match.waitHost}</span>
  );
