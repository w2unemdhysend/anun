import { useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { host, leave } from '../app/session';
import { patch, settings, t } from '../app/settings';
import { connecting, modal, problem, screen } from '../app/state';
import { importFiles, resetAll, resetSticker, setSticker, stickers, type Sticker } from '../stickers/pack';
import { avatarFromFile } from './avatarImage';
import { Avatar, EMBLEM_COUNT } from './art';
import { Btn, Drop, LangSwitch, Panel, Switch } from './bits';
import { Icon } from './icons';
import { LightControls } from './LightControls';
import { LookPanel } from './Look';

const SettingsPanel = () => {
  const tr = t.value.settings;
  const s = settings.value;
  return (
    <Panel title={tr.title} cls="wide">
      <LightControls />
      <div class="set">
        <div class="set-row">
          <b>{tr.language}</b>
          <LangSwitch />
        </div>
        <div class="set-row">
          <b>{tr.volume}</b>
          <input type="range" min="0" max="1" step="0.05" value={s.volume} style={{ '--v': s.volume }} aria-label={tr.volume} onInput={(e) => patch({ volume: Number(e.currentTarget.value), muted: false })} onChange={() => sfx.slap(0.8)} />
        </div>
        <div class="set-row">
          <b>{tr.mute}</b>
          <Switch on={s.muted} label={tr.mute} onChange={(muted) => patch({ muted })} />
        </div>
        <div class="set-row">
          <b>{tr.spam}</b>
          <Switch on={s.spam} label={tr.spam} onChange={(spam) => patch({ spam })} />
        </div>
        <div class="set-row">
          <b>{tr.auto}</b>
          <Switch on={s.auto} label={tr.auto} onChange={(auto) => patch({ auto })} />
        </div>
        <div class="set-row">
          <b>{tr.quality}</b>
          <div class="pips" role="radiogroup" aria-label={tr.quality}>
            {(['auto', 'high', 'low'] as const).map((q) => (
              <button key={q} type="button" role="radio" aria-checked={s.quality === q} class={s.quality === q ? 'on' : ''} onClick={() => patch({ quality: q })}>
                {tr.qualities[q]}
              </button>
            ))}
          </div>
        </div>
        <Btn tone="blue" icon="sticker" onClick={() => (modal.value = 'stickers')}>
          {t.value.stickers.title}
        </Btn>
      </div>
      <LookPanel />
    </Panel>
  );
};

const AvatarPanel = () => {
  const tr = t.value.avatar;
  const s = settings.value;
  const [bad, setBad] = useState(false);
  const take = async (files: File[]): Promise<void> => {
    const data = files[0] ? await avatarFromFile(files[0]) : null;
    setBad(!data);
    if (data) patch({ avatar: data });
    else sfx.deny();
  };
  return (
    <Panel title={tr.title}>
      <div class="ava-top">
        <span class="ava-now">
          <Avatar avatar={s.avatar} />
        </span>
        <Drop accept="image/png,image/jpeg,image/webp" label={tr.upload} cls="ava-drop" onFiles={(f) => void take(f)}>
          <Icon name="upload" size={30} />
          <b>{tr.upload}</b>
          <span>{tr.drop}</span>
          <small class={bad ? 'bad' : ''} role={bad ? 'alert' : undefined}>
            {bad ? tr.bad : tr.hint}
          </small>
        </Drop>
      </div>
      <h3>{tr.emblems}</h3>
      <div class="emblems" role="radiogroup" aria-label={tr.emblems}>
        {Array.from({ length: EMBLEM_COUNT }, (_, i) => (
          <button key={i} type="button" role="radio" aria-checked={s.avatar === `e${i}`} aria-label={`${tr.emblems} ${i + 1}`} class={s.avatar === `e${i}` ? 'on' : ''} onClick={() => patch({ avatar: `e${i}` })}>
            <Avatar avatar={`e${i}`} />
          </button>
        ))}
      </div>
      <Btn tone="green" cls="done" icon="check" onClick={() => (modal.value = null)}>
        {t.value.common.save}
      </Btn>
    </Panel>
  );
};

const StickerPanel = () => {
  const tr = t.value.stickers;
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const importAll = async (files: File[]): Promise<void> => {
    if (!files.length) return;
    const { done, unmatched } = await importFiles(files);
    setNote({ text: [done ? tr.done(done) : '', unmatched.length ? tr.unmatched(unmatched.slice(0, 4).join(', ')) : ''].filter(Boolean).join('. '), bad: unmatched.length > 0 });
    if (done) sfx.toggle(true);
    else sfx.deny();
  };
  const one = async (id: string, file?: File): Promise<void> => {
    if (!file) return;
    const ok = await setSticker(id, file);
    setNote(ok ? { text: tr.done(1), bad: false } : { text: t.value.avatar.bad, bad: true });
    if (ok) sfx.pop(3);
    else sfx.deny();
  };
  const name = (s: Sticker): string => tr.names[s.id] ?? s.title;
  return (
    <Panel title={tr.title} cls="wide">
      <p class="lead">{tr.intro}</p>
      <div class="pack-top">
        <Drop accept="image/*" multiple label={tr.drop} cls="pack-drop" onFiles={(f) => void importAll(f)}>
          <Icon name="upload" size={26} />
          <b>{tr.drop}</b>
        </Drop>
        <a class="btn blue" href="https://bluemoji.io/" target="_blank" rel="noreferrer noopener">
          <Icon name="globe" />
          <span>{tr.open}</span>
        </a>
      </div>
      {note && (
        <p class={`note ${note.bad ? 'bad' : ''}`} role="status">
          {note.text}
        </p>
      )}
      <div class="pack">
        {stickers.value.map((s) => (
          <div key={s.id} class={`slot ${s.source}`}>
            <Drop accept="image/*" label={`${tr.replace}: ${name(s)}`} onFiles={(f) => void one(s.id, f[0])}>
              <img src={s.url} alt="" loading="lazy" decoding="async" draggable={false} />
              <b>{name(s)}</b>
              {s.source === 'custom' && <small>{tr.custom}</small>}
            </Drop>
            {s.hotkey && (
              <i class="slot-key" title={tr.hotkey(s.hotkey)}>
                {s.hotkey}
              </i>
            )}
            {s.source === 'custom' && (
              <button type="button" class="slot-reset" aria-label={`${tr.reset}: ${name(s)}`} title={tr.reset} onClick={() => void resetSticker(s.id)}>
                <Icon name="refresh" size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
      <p class="fine">{tr.local}</p>
      {stickers.value.some((s) => s.source === 'custom') && (
        <Btn tone="ink" icon="refresh" onClick={() => void resetAll()}>
          {tr.resetAll}
        </Btn>
      )}
    </Panel>
  );
};

const HelpPanel = () => {
  const tr = t.value.help;
  return (
    <Panel title={tr.title}>
      <dl class="help">
        {tr.items.map(([term, text], i) => (
          <div key={term} class={`h${i % 4}`}>
            <dt>{term}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <h3>{tr.keys}</h3>
      <dl class="keys">
        {tr.keyList.map(([key, text]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
};

const LeavePanel = () => {
  const tr = t.value;
  const hosting = !!host;
  return (
    <Panel title={tr.hud.menu} cls="slim">
      <LightControls />
      <div class="stack">
        <Btn tone="paper" icon="gear" onClick={() => (modal.value = 'settings')}>
          {tr.menu.settings}
        </Btn>
        <Btn tone="paper" icon="help" onClick={() => (modal.value = 'help')}>
          {tr.menu.howTo}
        </Btn>
        {document.fullscreenEnabled && (
          <Btn tone="paper" icon="expand" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>
            {tr.menu.fullscreen}
          </Btn>
        )}
        {hosting && (
          <Btn
            tone="blue"
            icon="people"
            onClick={() => {
              modal.value = null;
              host?.backToLobby();
            }}
          >
            {tr.hud.toLobby}
          </Btn>
        )}
        <p>{hosting ? tr.hud.leaveAskHost : tr.hud.leaveAsk}</p>
        <Btn tone="red" icon="exit" onClick={() => leave()}>
          {tr.hud.leave}
        </Btn>
      </div>
    </Panel>
  );
};

const Net = () => {
  const c = connecting.value;
  const p = problem.value;
  const tr = t.value;
  if (p) {
    return (
      <Panel title={tr.lobby.title} cls="slim" onClose={() => (problem.value = null)}>
        <div class="stack">
          <p class="big-note">{tr.net[p]}</p>
          <Btn tone="red" onClick={() => (problem.value = null)}>
            {tr.common.close}
          </Btn>
        </div>
      </Panel>
    );
  }
  if (!c) return null;
  return (
    <div class="veil">
      <div class="linking" role="status">
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <path d="M40 4L71 22v36L40 76 9 58V22z" fill="#e5232b" />
          <path d="M40 4L71 22 40 40z" fill="#1a66ee" />
          <path d="M71 22v36L40 40z" fill="#1fa53a" />
          <path d="M71 58L40 76V40z" fill="#fccb12" />
          <path d="M40 24l14 8v16l-14 8-14-8V32z" fill="#fffaf0" />
        </svg>
        <b>{c.kind === 'creating' ? tr.net.creating : c.kind === 'joining' ? tr.net.joining(c.code) : tr.net.reconnecting}</b>
        <Btn tone="ink" onClick={() => leave()}>
          {tr.common.cancel}
        </Btn>
      </div>
    </div>
  );
};

export const Modals = () => {
  const m = modal.value;
  return (
    <>
      {m === 'settings' && <SettingsPanel />}
      {m === 'avatar' && <AvatarPanel />}
      {m === 'stickers' && <StickerPanel />}
      {m === 'help' && <HelpPanel />}
      {m === 'leave' && screen.value === 'game' && <LeavePanel />}
      <Net />
    </>
  );
};
