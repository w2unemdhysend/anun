import { calm, lang, patch, settings } from '../../../app/settings';
import type { Member } from '../net/session';
import { HEROES } from '../sim/data';
import { CLASSES, type ClassId } from '../types';
import { Button, Face, Panel, Word } from './bits';
import { words, type Game } from './game';
import { Sign, SkillIcon } from './icons';

const Back = ({ g }: { g: Game }) => (
  <Button class="va-back" label={words.value.menu.back} onClick={() => g.back()}>
    <Sign id="back" />
  </Button>
);

export const Menu = ({ g }: { g: Game }) => {
  const w = words.value;
  return (
    <Panel class="va-menu" label={w.title}>
      <h1>
        <Word whole />
        <Word />
      </h1>
      <nav>
        <Button first onClick={() => void g.solo()}>
          {w.menu.solo}
        </Button>
        <Button onClick={() => g.open('friends')}>{w.menu.friends}</Button>
        <Button onClick={() => g.open('heroes')}>
          {w.menu.hero}
          <small>{w.classes[g.cls.value].name}</small>
        </Button>
        <Button onClick={() => g.open('how')}>{w.menu.how}</Button>
        <Button onClick={() => g.open('settings')}>{w.menu.settings}</Button>
        <Button onClick={() => g.eject()}>{w.menu.eject}</Button>
      </nav>
    </Panel>
  );
};

const MOST = { hp: 150, speed: 5.5, reach: 12.5 };
const Bars = ({ cls }: { cls: ClassId }) => (
  <dl class="va-bars">
    {(['hp', 'speed', 'reach'] as const).map((key) => (
      <div key={key}>
        <dt>{words.value.bars[key]}</dt>
        <dd style={{ '--v': HEROES[cls][key] / MOST[key] }} />
      </div>
    ))}
  </dl>
);

const Choice = ({ g }: { g: Game }) => (
  <div class="va-classes" role="group" aria-label={words.value.menu.hero}>
    {CLASSES.map((cls) => (
      <Button key={cls} first={cls === g.cls.value} pressed={cls === g.cls.value} class="va-class" label={words.value.classes[cls].name} onClick={() => g.pick(cls)}>
        <Face cls={cls} />
      </Button>
    ))}
  </div>
);

export const Heroes = ({ g }: { g: Game }) => {
  const cls = g.cls.value;
  const w = words.value.classes[cls];
  return (
    <Panel class="va-heroes" label={words.value.menu.hero}>
      <Back g={g} />
      <div class="va-about" aria-live="polite">
        <h2>{w.name}</h2>
        <p>{w.weapon}</p>
        <h3>
          <SkillIcon cls={cls} />
          {w.skill}
        </h3>
        <p>{w.does}</p>
        <Bars cls={cls} />
      </div>
      <Choice g={g} />
    </Panel>
  );
};

export const How = ({ g }: { g: Game }) => {
  const w = words.value.how;
  return (
    <Panel class="va-text" label={words.value.menu.how}>
      <Back g={g} />
      <h2>{words.value.menu.how}</h2>
      {w.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <dl class="va-keys">
        {(g.touch.value ? w.touch : w.keys).map(([key, what]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
};

const Volume = ({ of, name }: { of: 'music' | 'sfx'; name: string }) => {
  const s = settings.value;
  const off = of === 'music' ? s.musicOff : s.sfxOff;
  const v = off ? 0 : s[of];
  return (
    <label class="va-row">
      <span>{name}</span>
      <input
        type="range"
        data-first
        min="0"
        max="1"
        step="0.05"
        value={v}
        style={{ '--v': v }}
        onInput={(e) => {
          const now = Number(e.currentTarget.value);
          patch(of === 'music' ? { music: now, musicOff: now === 0 } : { sfx: now, sfxOff: now === 0 });
        }}
      />
    </label>
  );
};
const Switch = ({ name, on, set }: { name: string; on: boolean; set(on: boolean): void }) => (
  <button type="button" class="va-row quiet" role="switch" aria-checked={on} onClick={() => set(!on)}>
    <span>{name}</span>
    <i class="va-switch" />
  </button>
);

export const Options = ({ g }: { g: Game }) => {
  const w = words.value.settings;
  return (
    <>
      <Volume of="music" name={w.music} />
      <Volume of="sfx" name={w.sfx} />
      <Switch name={w.shake} on={g.shake.value} set={(on) => g.setShake(on)} />
      <Switch name={w.comfort} on={calm.value} set={(comfort) => patch({ comfort })} />
    </>
  );
};

export const SettingsPage = ({ g }: { g: Game }) => {
  const w = words.value;
  return (
    <Panel class="va-text va-options" label={w.menu.settings}>
      <Back g={g} />
      <h2>{w.menu.settings}</h2>
      <Options g={g} />
      <div class="va-row">
        <span>{w.settings.language}</span>
        <span class="va-langs">
          {(['uk', 'en'] as const).map((one) => (
            <Button key={one} pressed={lang.value === one} onClick={() => patch({ lang: one })}>
              <span lang={one}>{one === 'uk' ? 'Українська' : 'English'}</span>
            </Button>
          ))}
        </span>
      </div>
    </Panel>
  );
};

export const Friends = ({ g }: { g: Game }) => {
  const w = words.value;
  const { stage, host, trouble } = g.status.value;
  if (stage === 'joining')
    return (
      <Panel class="va-text va-friends" label={w.menu.friends}>
        <Back g={g} />
        <p class="va-now" role="status">{host ? w.room.opening : w.room.joining}</p>
        <i class="va-wait" />
      </Panel>
    );
  return (
    <Panel key="friends" class="va-text va-friends" label={w.menu.friends}>
      <Back g={g} />
      <h2>{w.menu.friends}</h2>
      {trouble && (
        <p class="va-trouble" role="alert">
          <Sign id="lost" />
          {w.trouble[trouble]}
        </p>
      )}
      <label class="va-field">
        <span>{w.room.name}</span>
        <input type="text" maxLength={16} autocomplete="nickname" value={settings.value.name} onInput={(e) => patch({ name: e.currentTarget.value })} />
      </label>
      <Button first class="va-big" onClick={() => g.host()}>
        {w.room.open}
      </Button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (g.code.value.trim()) g.join();
        }}
      >
        <label class="va-field">
          <span>{w.room.code}</span>
          <input type="text" class="va-code" autocomplete="off" autocapitalize="characters" spellcheck={false} value={g.code.value} onInput={(e) => (g.code.value = e.currentTarget.value)} />
        </label>
        <button type="submit" class="va-btn quiet va-big" disabled={!g.code.value.trim()}>
          {w.room.join}
        </button>
      </form>
    </Panel>
  );
};

const Seat = ({ m, mine }: { m: Member | undefined; mine: boolean }) => {
  const w = words.value;
  if (!m) return <li class="va-seat empty">{w.room.free}</li>;
  const way = !m.here ? 'lost' : m.way === 'self' ? null : m.way;
  return (
    <li class={`va-seat ${mine ? 'mine' : ''} ${m.ready ? 'ready' : ''}`}>
      <Face cls={m.cls} />
      <b>{m.name}</b>
      <span>{w.classes[m.cls].name}</span>
      <em>{m.host ? <Sign id="crown" label={w.room.host} /> : m.ready ? <Sign id="check" label={w.room.ready} /> : w.room.unready}</em>
      {way && (
        <i class={`va-way ${way}`} title={w.room.way[way]}>
          <Sign id={way} label={w.room.way[way]} />
        </i>
      )}
    </li>
  );
};

export const Room = ({ g }: { g: Game }) => {
  const w = words.value;
  const { code, members, mine, host } = g.status.value;
  const me = members.find((m) => m.id === mine);
  const all = members.every((m) => m.ready && m.here);
  return (
    <Panel class="va-room" label={w.menu.friends}>
      <Back g={g} />
      <header>
        <Word />
        <span class="va-sr">{w.room.code}</span>
        <strong class="va-code">{code}</strong>
        <Button class="va-plate" onClick={() => void g.invite()}>
          <Sign id={g.copied.value ? 'check' : 'copy'} />
          {g.copied.value ? w.room.copied : w.room.copy}
        </Button>
      </header>
      <ol class="va-seats">
        {[0, 1, 2, 3].map((seat) => {
          const m = members.find((one) => one.seat === seat);
          return <Seat key={seat} m={m} mine={!!m && m.id === mine} />;
        })}
      </ol>
      <Choice g={g} />
      <footer>
        {host ? (
          <Button first class="va-big" disabled={!all} onClick={() => g.start()}>
            {all ? w.room.start : w.room.waiting}
          </Button>
        ) : (
          <Button first class="va-big" pressed={!!me?.ready} onClick={() => g.ready(!me?.ready)}>
            {me?.ready && <Sign id="check" />}
            {w.room.ready}
          </Button>
        )}
      </footer>
    </Panel>
  );
};
