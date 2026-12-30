import { patch, settings } from '../../../app/settings';
import { Button, Panel, Word } from '../ui/bits';
import { Sign } from '../ui/icons';
import { hall } from '../words/now';
import type { Play } from './play';

export const Menu = ({ g }: { g: Play }) => {
  const w = hall.value.menu;
  return (
    <Panel class="va-menu vh-menu" label={hall.value.title}>
      <h1>
        <Word whole />
        <Word />
      </h1>
      <nav>
        <Button first onClick={() => g.enter()}>
          {w.solo}
        </Button>
        <Button onClick={() => g.host()}>{w.host}</Button>
        <Button onClick={() => g.ask()}>{w.join}</Button>
        <Button onClick={() => g.eject()}>{w.eject}</Button>
      </nav>
    </Panel>
  );
};

export const Trouble = ({ g }: { g: Play }) => {
  const why = g.trouble.value;
  return why ? (
    <p class="va-trouble" role="alert">
      <Sign id="lost" />
      {hall.value.trouble[why]}
    </p>
  ) : null;
};

export const Join = ({ g }: { g: Play }) => {
  const w = hall.value.room;
  const back = (
    <Button class="va-back" label={hall.value.menu.back} onClick={() => g.back()}>
      <Sign id="back" />
    </Button>
  );
  if (g.state.value.joining)
    return (
      <Panel key="wait" class="va-text va-friends" label={hall.value.menu.join}>
        {back}
        <p class="va-now" role="status">
          {w.joining}
        </p>
        <i class="va-wait" />
      </Panel>
    );
  return (
    <Panel key="ask" class="va-text va-friends" label={hall.value.menu.join}>
      {back}
      <h2>{hall.value.menu.join}</h2>
      <Trouble g={g} />
      <label class="va-field">
        <span>{w.name}</span>
        <input type="text" maxLength={16} autocomplete="nickname" value={settings.value.name} onInput={(e) => patch({ name: e.currentTarget.value })} />
      </label>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (g.code.value.trim()) g.join();
        }}
      >
        <label class="va-field">
          <span>{w.code}</span>
          <input type="text" class="va-code" data-first autocomplete="off" autocapitalize="characters" spellcheck={false} value={g.code.value} onInput={(e) => (g.code.value = e.currentTarget.value)} />
        </label>
        <button type="submit" class="va-btn quiet va-big" disabled={!g.code.value.trim()}>
          {w.join}
        </button>
      </form>
    </Panel>
  );
};
