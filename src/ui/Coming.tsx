import { t } from '../app/settings';

/** Stands on the empty table while a game's own half is still loading. It takes its time to appear, so nobody sees it flash by. */
export const Coming = () => (
  <p class="coming" role="status">
    {t.value.boot.loading}
  </p>
);
