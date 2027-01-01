import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { addStickers, buy, exportProfile, mine, outfit, picture, pin, progress, rank, readProfile, removeSticker, restoreProfile, setPicture, wallet } from '../app/profile';
import { patch, settings, t } from '../app/settings';
import { inspected, lobby, modal, openProfile, pictures, profilePart, profileTab, type ProfilePart, type ProfileTab } from '../app/state';
import { gameOf } from '../games';
import { MAX_NAME } from '../net/protocol';
import { BundleError, MAX_PICTURE, type Bundle } from '../profile/bundle';
import { EMBLEM_COUNT, FRAMES, isOpen, PORTRAIT_COUNT, TITLES, type Gate, type TitleId } from '../profile/cosmetics';
import { DEFAULT_PINS } from '../profile/identity';
import { rankOf } from '../profile/level';
import { completion, medalOf, MEDALS, TRACKS, type Award, type Medal } from '../profile/medals';
import { favouriteRule, winRate } from '../profile/stats';
import { CUSTOM_LIMIT } from '../stickers/custom';
import { customUrl, pinned } from '../stickers/gallery';
import { stickers } from '../stickers/pack';
import { Avatar } from './art';
import { isPhoto } from './avatarImage';
import { Btn, Drop, LangSwitch, Panel, Switch } from './bits';
import { Framed } from './frames';
import { Icon } from './icons';
import { MedalArt } from './medals';
import { PictureEditor } from './PictureEditor';
import type { View as Pose } from './crop';

/* ------------------------------------------------------------ small parts */

export const Coins = ({ n, size = 20 }: { n: number; size?: number }) => (
  <span class="coins" role="img" aria-label={t.value.profile.coins(n)} title={t.value.profile.coins(n)}>
    <Coin size={size} />
    {n}
  </span>
);

export const Coin = ({ size = 20 }: { size?: number }) => (
  <svg class="coin" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7.500 2h9L22 7.500v9L16.500 22h-9L2 16.500v-9z" fill="#8f5a00" transform="translate(0 1.500)" />
    <path d="M7.500 1h9L22 6.500v9L16.500 21h-9L2 15.500v-9z" fill="#fccb12" />
    <path d="M7.500 1h9L22 6.500 7 21l-5-5.500v-9z" fill="#ffe680" />
    <path d="M12 5l5.500 11.500h-11z" fill="#a87400" />
  </svg>
);

export const Level = ({ n }: { n: number }) => (
  <span class="lvl" role="img" aria-label={`${t.value.profile.level} ${n}`} title={`${t.value.profile.level} ${n}`}>
    {n}
  </span>
);

export const XpBar = ({ share }: { share: number }) => (
  <span class="xpbar" aria-hidden="true">
    <i style={{ width: `${share * 100}%` }} />
  </span>
);

/** Something that has to be tapped twice: the first tap arms it for three seconds. */
function useTwice(): [boolean, (act: () => void) => void] {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  return [
    armed,
    (act) => {
      if (armed) act();
      setArmed(!armed);
    },
  ];
}

/** Why something is still closed, and a way to open it now for coins. */
export const LockTag = ({ gate, onOpen }: { gate: Gate; onOpen: () => void }) => {
  const [sure, press] = useTwice();
  const tr = t.value.profile;
  const poor = progress.value.coins < gate.price;
  const { medal } = gate;
  return (
    <span class="locktag">
      <span>
        <Icon name="lock" size={15} />
        {!medal ? tr.lock.level(gate.level) : medal.id === 'vatra' ? tr.medals.goals.vatra(medal.tier) : tr.titleFrom(tr.medals.names[medal.id], tr.medals.tier[medal.tier - 1]!)}
      </span>
      {gate.price > 0 && (
        <button
          type="button"
          class={`buy quiet ${sure ? 'sure' : ''}`}
          disabled={poor}
          onClick={() => {
            if (!sure) sfx.toggle(true);
            press(() => {
              if (!buy(gate)) return;
              sfx.swap();
              onOpen();
            });
          }}
        >
          <Coin size={16} />
          {poor ? tr.lock.poor(gate.price) : sure ? tr.lock.sure(gate.price) : tr.lock.buy(gate.price)}
        </button>
      )}
    </span>
  );
};

const Me = ({ still }: { still?: boolean }) => <Framed avatar={settings.value.avatar} picture={picture.value ?? undefined} frame={outfit.value.frame} still={still ?? false} />;

/** The player's own plate in the corner of the menu and the lobby. */
export const ProfileCard = ({ compact }: { compact?: boolean }) => {
  const tr = t.value;
  const { level, into, need, share } = rank.value;
  const name = settings.value.name.trim() || tr.menu.defaultName;
  const { coins } = progress.value;
  const { medal, title } = outfit.value;
  return (
    <button
      type="button"
      class={`pcard ${compact ? 'compact' : ''}`}
      onClick={() => openProfile()}
      title={tr.profile.open}
      aria-label={`${tr.profile.open}: ${name}, ${tr.profile.level} ${level}, ${tr.profile.xp(into, need)}, ${tr.profile.coins(coins)}`}
    >
      <span class="pcard-face">
        <Me />
        <Level n={level} />
      </span>
      <span class="pcard-text">
        <b>{name}</b>
        <small>{tr.profile.titles[title]}</small>
        <XpBar share={share} />
        <span class="pcard-line">
          <em>{tr.profile.xp(into, need)}</em>
          <Coins n={coins} size={17} />
        </span>
      </span>
      {medal && !compact && <MedalArt {...medal} size={46} />}
    </button>
  );
};

/* ------------------------------------------------------------ overview */

const Titles = ({ onPick }: { onPick: () => void }) => {
  const tr = t.value.profile;
  const worn = outfit.value.title;
  return (
    <div class="titles" role="radiogroup" aria-label={tr.pickTitle}>
      {TITLES.map((x) => {
        const open = isOpen(x, wallet.value);
        return (
          <div key={x.id} class={open ? '' : 'shut'}>
            <button
              type="button"
              role="radio"
              aria-checked={worn === x.id}
              disabled={!open}
              class={worn === x.id ? 'on' : ''}
              onClick={() => {
                patch({ title: x.id as TitleId });
                onPick();
              }}
            >
              {tr.titles[x.id]}
            </button>
            {!open && <LockTag gate={x} onOpen={() => undefined} />}
          </div>
        );
      })}
    </div>
  );
};

const Ledger = () => {
  const tr = t.value.profile.stats;
  const s = progress.value.stats;
  const rate = winRate(s);
  const fav = favouriteRule(s);
  const game = fav && gameOf(fav.game);
  const rows: [string, ComponentChildren][] = [
    [tr.matches, s.matches],
    [tr.winRate, rate === null ? '0%' : `${Math.round(rate * 100)}%`],
    [tr.onlineWins, s.onlineWins],
    [tr.botWins, s.botWins],
    [tr.points, s.points],
    [tr.wild4, s.wild4],
    [tr.stack, s.stack ? `+${s.stack}` : 0],
    [tr.catches, s.catches],
    [tr.grid, s.gridWins],
    [tr.memes, s.memes],
    [tr.memeFives, s.memeFives],
  ];
  return (
    <dl class="ledger">
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      <div class="across">
        <dt>{tr.favourite}</dt>
        <dd>{fav && game ? (game.ruleName?.(t.value, fav.rule) ?? fav.rule) : tr.none}</dd>
      </div>
    </dl>
  );
};

const Backup = () => {
  const tr = t.value.profile.backup;
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Bundle | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const save = (): void => {
    const url = URL.createObjectURL(new Blob([exportProfile()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${settings.value.name.trim().replace(/[^\p{L}\p{N}]+/gu, '-') || 'adun-profile'}.adun`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setNote({ text: tr.saved, bad: false });
  };
  const read = async (file?: File): Promise<void> => {
    if (!file) return;
    setNote(null);
    setFound(null);
    try {
      setFound(readProfile(await file.text()));
    } catch (e) {
      setNote({ text: tr.errors[e instanceof BundleError ? e.reason : 'damaged'], bad: true });
      sfx.deny();
    }
  };
  return (
    <section class="backup">
      <h3>{tr.title}</h3>
      <p>{tr.hint}</p>
      {found ? (
        <div class="backup-found" role="status">
          <span class="backup-face">
            <Framed avatar={found.identity.avatar} picture={found.picture ?? undefined} frame={found.identity.frame} still />
          </span>
          <p>
            {tr.found(found.identity.name.trim() || t.value.menu.defaultName, rankOf(found.progress.xp).level, Object.keys(found.progress.medals).length, found.stickers.length)}
            <b>{tr.warn}</b>
          </p>
          <Btn
            tone="red"
            icon="check"
            onClick={() => {
              void restoreProfile(found);
              setFound(null);
              setNote({ text: tr.done, bad: false });
            }}
          >
            {tr.replace}
          </Btn>
          <Btn tone="ink" onClick={() => setFound(null)}>
            {t.value.common.cancel}
          </Btn>
        </div>
      ) : (
        <div class="backup-row">
          <Btn tone="blue" icon="save" onClick={save}>
            {tr.save}
          </Btn>
          <Btn tone="ink" icon="upload" onClick={() => input.current?.click()}>
            {tr.load}
          </Btn>
          {note && (
            <span class={note.bad ? 'bad' : 'good'} role={note.bad ? 'alert' : 'status'}>
              {note.text}
            </span>
          )}
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept=".adun,.anun,application/json"
        hidden
        onChange={(e) => {
          const el = e.currentTarget;
          void read(el.files?.[0]);
          el.value = '';
        }}
      />
    </section>
  );
};

const Overview = () => {
  const [choosing, setChoosing] = useState(false);
  const tr = t.value.profile;
  const { level, into, need, share } = rank.value;
  const { medal, title } = outfit.value;
  const { medals, coins } = progress.value;
  const all = completion(medals);
  return (
    <>
      <section class="ov-id">
        <button type="button" class="ov-face" onClick={() => openProfile('identity', 'avatar')} aria-label={t.value.menu.avatar} title={t.value.menu.avatar}>
          <Me />
          <i>
            <Icon name="brush" size={20} />
          </i>
        </button>
        <div class="ov-who">
          <label>
            <small>{tr.nameHint}</small>
            <input value={settings.value.name} maxLength={MAX_NAME} placeholder={t.value.menu.defaultName} spellcheck={false} autocomplete="off" onInput={(e) => patch({ name: e.currentTarget.value })} />
          </label>
          <button type="button" class={`ov-title ${choosing ? 'on' : ''}`} aria-expanded={choosing} aria-label={`${tr.pickTitle}: ${tr.titles[title]}`} onClick={() => setChoosing(!choosing)}>
            <Icon name="crown" size={18} />
            <span>{tr.titles[title]}</span>
            <Icon name="back" size={16} />
          </button>
        </div>
        <div class="ov-rank">
          <Level n={level} />
          <div>
            <b>
              {tr.level} {level}
            </b>
            <XpBar share={share} />
            <small>{tr.xp(into, need)}</small>
          </div>
          <Coins n={coins} size={26} />
        </div>
      </section>
      {choosing && <Titles onPick={() => setChoosing(false)} />}

      <div class="ov-pair">
        <section class="showcase">
          <h3>{tr.showcase}</h3>
          <div>
            {medal ? <MedalArt {...medal} size={104} /> : <span class="showcase-hole" />}
            <p>
              {medal ? (
                <>
                  <b>{tr.medals.names[medal.id]}</b>
                  {tr.medals.tier[medal.tier - 1]}
                </>
              ) : (
                tr.showcaseEmpty
              )}
              <Btn tone="paper" icon="medal" onClick={() => (profileTab.value = 'medals')}>
                {tr.tabs.medals}
              </Btn>
            </p>
          </div>
        </section>
        <section class="tracks">
          <h3>
            {tr.completion}
            <em>{Math.floor(all.share * 100)}%</em>
          </h3>
          {TRACKS.map((track) => {
            const c = completion(medals, track);
            return (
              <div key={track} class={track}>
                <b>{tr.tracks[track]}</b>
                <small>{tr.tiers(c.done, c.total)}</small>
                <XpBar share={c.share} />
              </div>
            );
          })}
        </section>
      </div>

      <section>
        <h3>{tr.career}</h3>
        <Ledger />
      </section>
      <Backup />
    </>
  );
};

/* ------------------------------------------------------------ look and stickers */

/** The photo that became the avatar and how it was laid, for as long as the page is open: only the small cut-out is kept. */
let shot: { file: File; pose: Pose; made: string } | null = null;
const FACE = { w: 192, h: 192, max: MAX_PICTURE };

const Avatars = () => {
  const tr = t.value.avatar;
  const { avatar } = settings.value;
  const [bad, setBad] = useState(false);
  const [fitting, setFitting] = useState<{ file: File; from?: Pose } | null>(null);
  const take = ([file]: File[]): void => {
    if (!file) return;
    const fine = isPhoto(file);
    setBad(!fine);
    if (fine) setFitting({ file });
    else sfx.deny();
  };
  if (fitting)
    return (
      <PictureEditor
        {...fitting}
        shape="avatar"
        frame={outfit.value.frame}
        out={FACE}
        onDone={(made, pose) => {
          shot = { file: fitting.file, pose, made };
          setPicture(made);
          setFitting(null);
        }}
        onCancel={() => setFitting(null)}
      />
    );
  const Pick = ({ id, name }: { id: string; name: string }) => (
    <button type="button" role="radio" aria-checked={avatar === id} aria-label={name} title={name} class={avatar === id ? 'on' : ''} onClick={() => patch({ avatar: id })}>
      <Avatar avatar={id} picture={picture.value ?? undefined} />
    </button>
  );
  return (
    <>
      <div class="ava-top">
        <span class="ava-now">
          <Me />
        </span>
        <Drop accept="image/png,image/jpeg,image/webp" label={tr.upload} cls="ava-drop" onFiles={take}>
          <Icon name="upload" size={30} />
          <b>{tr.upload}</b>
          <span>{tr.drop}</span>
          <small class={bad ? 'bad' : ''} role={bad ? 'alert' : undefined}>
            {bad ? tr.bad : tr.hint}
          </small>
        </Drop>
      </div>
      {shot && shot.made === picture.value && (
        <Btn tone="blue" icon="sliders" cls="ava-again" onClick={() => shot && setFitting({ file: shot.file, from: shot.pose })}>
          {t.value.editor.again}
        </Btn>
      )}
      <h3>{t.value.profile.portraits}</h3>
      <div class="emblems people" role="radiogroup" aria-label={t.value.profile.portraits}>
        {picture.value && <Pick id="img" name={t.value.profile.ownPicture} />}
        {Array.from({ length: PORTRAIT_COUNT }, (_, i) => (
          <Pick key={i} id={`p${i}`} name={t.value.profile.portrait[i]!} />
        ))}
      </div>
      <h3>{tr.emblems}</h3>
      <div class="emblems" role="radiogroup" aria-label={tr.emblems}>
        {Array.from({ length: EMBLEM_COUNT }, (_, i) => (
          <Pick key={i} id={`e${i}`} name={`${tr.emblems} ${i + 1}`} />
        ))}
      </div>
    </>
  );
};

const Frames = () => {
  const tr = t.value.profile;
  const worn = outfit.value.frame;
  const s = settings.value;
  return (
    <>
      <p class="lead">{tr.lock.hint}</p>
      <div class="frames" role="radiogroup" aria-label={tr.parts.frame}>
        {FRAMES.map((f) => {
          const open = isOpen(f, wallet.value);
          const on = worn === f.id;
          return (
            <div key={f.id} class={`frame-tile ${on ? 'on' : ''} ${open ? '' : 'shut'}`}>
              <button type="button" role="radio" aria-checked={on} aria-label={tr.frames[f.id]} disabled={!open} onClick={() => patch({ frame: f.id })}>
                <span>
                  <Framed avatar={s.avatar} picture={picture.value ?? undefined} frame={f.id} lazy />
                </span>
                <b>{tr.frames[f.id]}</b>
              </button>
              {!open && <LockTag gate={f} onOpen={() => patch({ frame: f.id })} />}
            </div>
          );
        })}
      </div>
    </>
  );
};

const OwnSticker = ({ id, url, name, onUse }: { id: string; url: string; name: string; onUse: () => void }) => {
  const [sure, press] = useTwice();
  const tr = t.value.profile.stickers;
  return (
    <li>
      <button type="button" class="quiet" aria-label={name || tr.own} title={name || tr.own} onClick={onUse}>
        <img src={url} alt="" draggable={false} />
      </button>
      <button type="button" class={`drop-it ${sure ? 'sure' : ''}`} aria-label={`${tr.remove}: ${name || tr.own}`} title={tr.remove} onClick={() => press(() => removeSticker(id))}>
        <Icon name={sure ? 'check' : 'close'} size={14} />
      </button>
    </li>
  );
};

const Stickers = () => {
  const tr = t.value.profile.stickers;
  const names = t.value.stickers.names;
  const [key, setKey] = useState(0);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const { pins } = settings.value;
  const full = mine.value.length >= CUSTOM_LIMIT;
  const put = (id: string): void => {
    pin(key, id);
    sfx.pop(2);
  };
  const add = async (files: File[]): Promise<void> => {
    if (!files.length) return;
    const r = await addStickers(files);
    const text = [r.bad.length ? tr.bad(r.bad.slice(0, 3).join(', ')) : '', r.twice ? tr.twice : '', r.full ? tr.full : ''].filter(Boolean).join('. ');
    setNote(text ? { text, bad: true } : null);
    if (r.added) sfx.toggle(true);
    else sfx.deny();
  };
  return (
    <>
      <h3>
        {tr.mine}
        <em>
          {mine.value.length}/{CUSTOM_LIMIT}
        </em>
      </h3>
      <p class="lead">{tr.hint}</p>
      <ul class="own-stickers">
        {mine.value.map((s) => (
          <OwnSticker key={s.id} id={s.id} name={s.name} url={customUrl(s.id, s.data)} onUse={() => put(s.id)} />
        ))}
        {!full && (
          <li class="adder">
            <Drop accept="image/png,image/webp" multiple label={tr.add} onFiles={(f) => void add(f)}>
              <Icon name="plus" size={26} />
              {!mine.value.length && <b>{tr.add}</b>}
            </Drop>
          </li>
        )}
      </ul>
      {note && (
        <p class={`note ${note.bad ? 'bad' : ''}`} role="status">
          {note.text}
        </p>
      )}

      <h3>{tr.keys}</h3>
      <p class="lead">{tr.keysHint}</p>
      <div class="keyrow">
        <div class="keycaps" role="radiogroup" aria-label={tr.keys}>
          {pins.map((id, i) => {
            const s = pinned(id, mine.value);
            return (
              <button key={i} type="button" role="radio" aria-checked={key === i} aria-label={`${tr.key(i + 1)}: ${s ? (s.own ? s.own.name || tr.own : (names[id!] ?? id)) : tr.empty}`} class={key === i ? 'on' : ''} onClick={() => setKey(i)}>
                {s && <img src={s.url} alt="" draggable={false} />}
                <i>{i + 1}</i>
              </button>
            );
          })}
        </div>
        <div class="keyrow-acts">
          <Btn tone="paper" icon="close" disabled={!pins[key]} onClick={() => pin(key, null)}>
            {tr.clear}
          </Btn>
          <Btn tone="paper" icon="refresh" onClick={() => patch({ pins: [...DEFAULT_PINS] })}>
            {tr.reset}
          </Btn>
        </div>
      </div>
      <div class="picker" role="group" aria-label="Bluemoji">
        {stickers.value.map((s) => (
          <button key={s.id} type="button" class={`quiet ${pins.includes(s.id) ? 'on' : ''}`} aria-label={names[s.id] ?? s.title} title={names[s.id] ?? s.title} onClick={() => put(s.id)}>
            <img src={s.url} alt="" loading="lazy" decoding="async" draggable={false} />
          </button>
        ))}
      </div>
    </>
  );
};

const PARTS: Record<ProfilePart, { icon: string; View: () => ComponentChildren }> = {
  avatar: { icon: 'people', View: Avatars },
  frame: { icon: 'frame', View: Frames },
  stickers: { icon: 'sticker', View: Stickers },
};

const Identity = () => {
  const tr = t.value.profile;
  const part = profilePart.value;
  const { View } = PARTS[part];
  return (
    <>
      <div class="parts" role="tablist">
        {(Object.keys(PARTS) as ProfilePart[]).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={part === id} class={part === id ? 'on' : ''} onClick={() => (profilePart.value = id)}>
            <Icon name={PARTS[id].icon} size={18} />
            <span>{tr.parts[id]}</span>
          </button>
        ))}
      </div>
      <View />
    </>
  );
};

/* ------------------------------------------------------------ medals */

const MedalCard = ({ m }: { m: Medal }) => {
  const tr = t.value.profile.medals;
  const { medals, stats } = progress.value;
  const tier = medals[m.id] ?? 0;
  const next = tier === 3 ? undefined : m.goals[tier];
  const value = m.value(stats);
  const on = tier > 0 && settings.value.medal === m.id;
  return (
    <li class={`mcard ${tier ? '' : 'raw'} ${on ? 'on' : ''}`}>
      <MedalArt id={m.id} tier={tier} size={74} />
      <div>
        <b>{tr.names[m.id]}</b>
        <p>{tr.goals[m.id](next ?? m.goals[2])}</p>
        {next === undefined ? (
          <small class="full">{tr.complete}</small>
        ) : (
          <span class="mcard-way">
            <XpBar share={Math.min(1, value / next)} />
            <small>
              {Math.min(value, next)}/{next}
            </small>
          </span>
        )}
      </div>
      {tier > 0 && (
        <button type="button" class="equip" aria-pressed={on} title={on ? tr.takeOff : tr.equip} onClick={() => patch({ medal: on ? '' : m.id })}>
          {on && <Icon name="check" size={15} />}
          {on ? tr.equipped : tr.equip}
        </button>
      )}
    </li>
  );
};

const Medals = () => {
  const tr = t.value.profile;
  const { medals } = progress.value;
  return (
    <>
      {TRACKS.map((track) => {
        const c = completion(medals, track);
        return (
          <section key={track} class={`mtrack ${track}`}>
            <h3>
              {tr.tracks[track]}
              <em>{tr.tiers(c.done, c.total)}</em>
            </h3>
            <ul>
              {MEDALS.filter((m) => m.track === track).map((m) => (
                <MedalCard key={m.id} m={m} />
              ))}
            </ul>
          </section>
        );
      })}
      <section class="sandbox">
        <div>
          <h3>{tr.medals.sandbox}</h3>
          <p>{tr.medals.sandboxHint}</p>
        </div>
        <Switch on={settings.value.sandbox} label={tr.medals.sandbox} onChange={(sandbox) => patch({ sandbox })} />
      </section>
    </>
  );
};

/* ------------------------------------------------------------ screen */

const TABS: Record<ProfileTab, { icon: string; View: () => ComponentChildren }> = {
  overview: { icon: 'rules', View: Overview },
  identity: { icon: 'brush', View: Identity },
  medals: { icon: 'medal', View: Medals },
};

export const ProfilePanel = () => {
  const tr = t.value.profile;
  const tab = profileTab.value;
  const { View } = TABS[tab];
  return (
    <Panel
      title={tr.title}
      cls="wide profile"
      tools={<LangSwitch />}
      bar={
        <nav class="tabs" role="tablist" aria-label={tr.title}>
          {(Object.keys(TABS) as ProfileTab[]).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} class={tab === id ? 'on' : ''} onClick={() => (profileTab.value = id)}>
              <Icon name={TABS[id].icon} size={19} />
              <span>{tr.tabs[id]}</span>
            </button>
          ))}
        </nav>
      }
      page={tab + profilePart.value}
    >
      <View />
    </Panel>
  );
};

/** Another player's plate, opened from their seat in the lobby. */
export const PlayerPanel = () => {
  const tr = t.value.profile;
  const seat = lobby.value?.seats.find((s) => s.id === inspected.value);
  useEffect(() => {
    if (!seat) modal.value = null;
  }, [seat]);
  if (!seat) return null;
  const { medal } = seat;
  return (
    <Panel title={seat.name} cls="slim player">
      <div class="player-top">
        <span class="player-face">
          <Framed avatar={seat.avatar} picture={pictures.value[seat.id]} frame={seat.frame} />
          <Level n={seat.level} />
        </span>
        <p>{tr.titles[seat.title]}</p>
      </div>
      {medal && <MedalLine award={medal} />}
    </Panel>
  );
};

export const MedalLine = ({ award }: { award: Award }) => {
  const tr = t.value.profile.medals;
  return (
    <div class="medal-line">
      <MedalArt {...award} size={76} />
      <p>
        <b>{tr.names[award.id]}</b>
        <span>{tr.tier[award.tier - 1]}</span>
        <small>{tr.goals[award.id](medalOf(award.id).goals[award.tier - 1]!)}</small>
      </p>
    </div>
  );
};
