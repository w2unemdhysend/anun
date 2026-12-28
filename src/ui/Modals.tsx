import { useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { host, joinRoom, leave } from '../app/session';
import { canShake } from '../app/attention';
import { install, way } from '../app/install';
import { keep, restart } from '../app/lessons';
import { winter } from '../app/season';
import { patch, settings, t } from '../app/settings';
import { connecting, internet, lobby, modal, myId, openProfile, problem, screen, wayBack, type Problem } from '../app/state';
import { gameOf } from '../games';
import { importFiles, resetAll, resetSticker, setSticker, stickers, type Sticker } from '../stickers/pack';
import { SwitchGame } from './AfterMatch';
import { Btn, Drop, LangSwitch, NetSign, Panel, Switch, Volume } from './bits';
import { Icon } from './icons';
import { InvitePanel } from './Invite';
import { lessonsLeft, noLessons } from './Lesson';
import { LightControls } from './LightControls';
import { DesignLink } from './Look';
import { NightPanel } from './Night';
import { PerfControls } from './Performance';
import { PlayerPanel, ProfilePanel } from './Profile';
import { ReportButton } from './Report';

/** Music and effects apart: in Settings and in the in-game menu. */
const SoundControls = () => (
  <section class="vols" aria-label={t.value.settings.sound}>
    <Volume of="music" />
    <Volume of="sfx" />
    <Volume of="voice" />
  </section>
);

const SettingsPanel = () => {
  const tr = t.value.settings;
  const s = settings.value;
  const icon = way();
  return (
    <Panel title={tr.title} cls="wide">
      <DesignLink />
      <PerfControls />
      <LightControls />
      <SoundControls />
      <div class="set">
        <div class="set-row">
          <b>{tr.language}</b>
          <LangSwitch />
        </div>
        <div class="set-row">
          <b>{tr.spam}</b>
          <Switch on={s.spam} label={tr.spam} onChange={(spam) => patch({ spam })} />
        </div>
        <div class="set-row">
          <b>
            {tr.hideCustom}
            <small>{tr.hideCustomHint}</small>
          </b>
          <Switch on={s.hideCustom} label={tr.hideCustom} onChange={(hideCustom) => patch({ hideCustom })} />
        </div>
        <div class="set-row">
          <b>{tr.auto}</b>
          <Switch on={s.auto} label={tr.auto} onChange={(auto) => patch({ auto })} />
        </div>
        <div class="set-row">
          <b>
            {t.value.look.symbols}
            <small>{t.value.look.symbolsHint}</small>
          </b>
          <Switch on={s.symbols} label={t.value.look.symbols} onChange={(symbols) => patch({ symbols })} />
        </div>
        {winter() && (
          <div class="set-row">
            <b>{tr.festive}</b>
            <Switch on={s.festive} label={tr.festive} onChange={(festive) => patch({ festive })} />
          </div>
        )}
        {canShake() && (
          <div class="set-row">
            <b>{tr.shake}</b>
            <Switch
              on={s.shake}
              label={tr.shake}
              onChange={(shake) => {
                patch({ shake });
                if (shake) navigator.vibrate(70);
              }}
            />
          </div>
        )}
        {icon && (
          <div class={`set-row ${icon === 'button' ? 'with-button' : ''}`}>
            <b>
              {tr.install}
              <small>{icon === 'button' ? tr.installHint : tr.installSteps}</small>
            </b>
            {icon === 'button' && (
              <Btn tone="paper" icon="plus" onClick={install}>
                {tr.installAdd}
              </Btn>
            )}
          </div>
        )}
        <div class="set-row">
          <b>
            {tr.lessons}
            <small>{tr.lessonsHint}</small>
          </b>
          <Switch on={lessonsLeft()} label={tr.lessons} onChange={(on) => (on ? keep(restart()) : noLessons())} />
        </div>
        <div class="set-row with-button">
          <b>
            {tr.report}
            <small>{tr.reportHint}</small>
          </b>
          <ReportButton />
        </div>
        <Btn tone="blue" icon="sticker" onClick={() => (modal.value = 'stickers')}>
          {t.value.stickers.title}
        </Btn>
        <p class="fine">{tr.independent}</p>
      </div>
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
  const { items, keyList } = gameOf(lobby.value?.game ?? settings.value.game).text(t.value).help;
  return (
    <Panel title={tr.title}>
      <dl class="help">
        {items.map(([term, text], i) => (
          <div key={term} class={`h${i % 4}`}>
            <dt>{term}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <h3>{tr.keys}</h3>
      <dl class="keys">
        {keyList.map(([key, text]) => (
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
  const hosting = !!host.value;
  const others = lobby.value?.seats.some((s) => !s.bot && s.online && !s.host);
  const { Pause } = gameOf(lobby.value?.game ?? '');
  return (
    <Panel title={tr.hud.menu} cls="slim">
      {Pause && <Pause />}
      <PerfControls />
      <LightControls />
      <SoundControls />
      <div class="stack">
        <Btn tone="paper" icon="medal" onClick={() => openProfile()}>
          {tr.profile.title}
        </Btn>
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
        <ReportButton />
        {hosting && <SwitchGame />}
        <p>{!hosting ? tr.hud.leaveAsk : others ? tr.hud.leaveAskHost : tr.hud.leaveAskLast}</p>
        <Btn tone="red" icon="exit" onClick={() => leave()}>
          {tr.hud.leave}
        </Btn>
      </div>
    </Panel>
  );
};

/** Leaving an open room by Esc or the Back button asks first: everybody would notice. */
const LeaveRoom = () => {
  const tr = t.value;
  const others = lobby.value?.seats.some((s) => !s.bot && s.id !== myId.value);
  return (
    <Panel title={tr.lobby.title} cls="slim">
      <div class="stack">
        <p class="big-note">{others ? tr.hud.leaveRoom : tr.hud.leaveRoomLast}</p>
        <Btn tone="green" onClick={() => (modal.value = null)}>
          {tr.hud.stay}
        </Btn>
        <Btn tone="red" icon="exit" onClick={() => leave()}>
          {tr.lobby.leave}
        </Btn>
      </div>
    </Panel>
  );
};

/** Troubles with the connection itself, not with the room. */
const OFFLINE: Problem[] = ['network', 'lost', 'hostLeft', 'unsupported'];

const Net = () => {
  const c = connecting.value;
  const p = problem.value;
  const tr = t.value;
  if (p) {
    return (
      <Panel title={tr.lobby.title} cls="slim" onClose={() => (problem.value = null)}>
        <div class="stack">
          {OFFLINE.includes(p) && <NetSign of="offline" size={64} />}
          <p class="big-note">{tr.net[p]}</p>
          {(p === 'lost' || p === 'elsewhere') && wayBack.value && (
            <Btn
              tone="green"
              onClick={() => {
                problem.value = null;
                void joinRoom(wayBack.value);
              }}
            >
              {p === 'lost' ? tr.net.again : tr.net.playHere}
            </Btn>
          )}
          <ReportButton />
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
        <NetSign of={internet.value ? 'connecting' : 'offline'} size={84} />
        <b>{c.kind === 'creating' ? tr.net.creating : c.kind === 'joining' ? tr.net.joining(c.code) : tr.net[c.kind]}</b>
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
      {m === 'profile' && <ProfilePanel />}
      {m === 'player' && <PlayerPanel />}
      {m === 'stickers' && <StickerPanel />}
      {m === 'help' && <HelpPanel />}
      {m === 'invite' && <InvitePanel />}
      {m === 'night' && <NightPanel />}
      {m === 'leave' && screen.value === 'game' && <LeavePanel />}
      {m === 'leave' && screen.value === 'lobby' && <LeaveRoom />}
      <Net />
    </>
  );
};
