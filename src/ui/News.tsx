import { useEffect } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { news, progress, reward, type News } from '../app/profile';
import { t } from '../app/settings';
import { connecting, holding, layout, screen } from '../app/state';
import type { FrameId, TitleId } from '../profile/cosmetics';
import type { Layer } from '../profile/design';
import { rankOf } from '../profile/level';
import { NetSign } from './bits';
import { Icon } from './icons';
import { MedalArt } from './medals';
import { Coins, Level, XpBar } from './Profile';

const SHOWN = 3600;

/** "frame:neon" as people read it. */
function nameOf(key: string): string {
  const [kind, id] = key.split(':') as [string, string];
  const { profile, look, design } = t.value;
  if (kind === 'frame') return profile.frames[id as FrameId];
  if (kind === 'title') return profile.titles[id as TitleId];
  const names: Partial<Record<string, Record<string, string>>> = { theme: look.themes, piles: design.piles, skin: look.skins, back: look.backs, vfx: design.vfx, music: design.music, call: design.calls, shout: design.shouts, forge: design.forges };
  const name = names[kind]?.[id] ?? id;
  // An arena, its deck and its music often share a name.
  return kind === 'theme' ? name : `${design.layers[kind as Layer]}: ${name}`;
}

const Item = ({ n }: { n: News }) => {
  const tr = t.value.profile;
  if (n.kind === 'level') {
    return (
      <>
        <Level n={n.level} />
        <p>
          <b>{tr.news.level(n.level)}</b>
          {n.opened.length > 0 && <span>{tr.news.opened(n.opened.map(nameOf).join(', '))}</span>}
        </p>
      </>
    );
  }
  if (n.kind === 'host') {
    const { newHost, newHostYou, newHostHint } = t.value.net;
    return (
      <>
        <Icon name="crown" size={40} />
        <p>
          <small>{newHost}</small>
          <b>{n.name ?? newHostYou}</b>
          {n.name === null && <span>{newHostHint}</span>}
        </p>
      </>
    );
  }
  const { id, tier } = n.award;
  return (
    <>
      <MedalArt id={id} tier={tier} size={66} />
      <p>
        <small>{tr.news.medal}</small>
        <b>{tr.medals.names[id]}</b>
        <span>{tr.medals.tier[tier - 1]}</span>
      </p>
    </>
  );
};

/** New medals, levels and hosts, one at a time at the edge of the screen; at the table in the free middle, clear of the rivals. Never takes a click away from the game. */
export const NewsPlate = () => {
  const n = news.value[0];
  useEffect(() => {
    if (!n) return;
    sfx.toggle(true);
    const id = setTimeout(() => (news.value = news.value.slice(1)), SHOWN);
    return () => clearTimeout(id);
  }, [n?.at]);
  const table = screen.value === 'game';
  const free = table ? layout.value?.stage : null;
  const style = free ? { '--top': `${free.y}px`, '--mid': `${free.x + free.w / 2}px`, '--room': `${free.w}px` } : undefined;
  if (n) {
    return (
      <div class={`news ${n.kind}`} role="status" key={n.at} style={style}>
        <Item n={n} />
      </div>
    );
  }
  // Stays for as long as the table stands still.
  return table && holding.value && !connecting.value ? (
    <div class="news still" role="status" key="still" style={style}>
      <NetSign of="connecting" size={34} />
      <p>{t.value.net.holding}</p>
    </div>
  ) : null;
};

/** What the finished round or match has paid, on every game's result screen. */
export const Rewards = () => {
  const r = reward.value;
  if (!r) return null;
  const tr = t.value.profile;
  const { level, into, need, share } = rankOf(progress.value.xp);
  return (
    <div class="rewards" role="group" aria-label={tr.reward}>
      <Level n={level} />
      <div>
        <XpBar share={share} />
        <small>{tr.xp(into, need)}</small>
      </div>
      <b class="xp-gain">{tr.xpGain(r.xp)}</b>
      <b>
        +<Coins n={r.coins} size={19} />
      </b>
      {r.medals.map((m) => (
        <MedalArt key={m.id + m.tier} {...m} size={34} />
      ))}
    </div>
  );
};
