import { picture } from '../../../app/profile';
import { settings, t } from '../../../app/settings';
import type { FrameId, TitleId } from '../../../profile/cosmetics';
import { CardThumb } from '../../../ui/art';
import { Framed } from '../../../ui/frames';
import type { RewardId } from '../progression/rewards';
import { forgeWords } from '../words/forge';
import { screen } from '../words/now';
import { Emblem } from './emblems/Emblem';

/** What a step of the medal opens in the profile of ANUN.io. */
const GIVES: Record<RewardId, { title: TitleId; frame: FrameId; back?: 'vatra' }> = {
  walker: { title: 'vatraWalker', frame: 'forged' },
  breaker: { title: 'horizonBreaker', frame: 'horizon', back: 'vatra' },
  sovereign: { title: 'ashenSovereign', frame: 'ashen' },
};

/** A reward as one gets it: the frame around the own picture, the title, the back of the cards. */
export const Prize = ({ id, won }: { id: RewardId; won: boolean }) => {
  const w = forgeWords.value;
  const x = screen.value.end;
  const { title, frame, back } = GIVES[id];
  const { titles, frames } = t.value.profile;
  return (
    <article class="vb-prize ir-plate" data-won={won || undefined}>
      <span class="vb-framed">
        <Framed avatar={settings.value.avatar} picture={picture.value ?? undefined} frame={frame} lazy />
      </span>
      {back && (
        <span class="vb-back">
          <CardThumb width={46} back={back} />
        </span>
      )}
      <div>
        <h4>{w.rewards[id][0]}</h4>
        <p>{won ? w.reward.won : w.rewards[id][1]}</p>
        <small>
          {`${x.title}: ${titles[title]}. ${x.frame}: ${frames[frame]}.`}
          {back && ` ${x.back}.`}
        </small>
      </div>
      {!won && <Emblem id="mark:closed" />}
    </article>
  );
};
