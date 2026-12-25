import { useState } from 'preact/hooks';
import { cover, ownBack, setCover, wearCover } from '../app/profile';
import { t } from '../app/settings';
import { trial } from '../app/state';
import { sfx } from '../audio/sfx';
import { MAX_COVER } from '../profile/bundle';
import { CardThumb } from './art';
import { isPhoto } from './avatarImage';
import { Btn, Drop } from './bits';
import type { View } from './crop';
import { Icon } from './icons';
import { Picker } from './Look';
import { PictureEditor } from './PictureEditor';

/** The picture that became the back and how it was laid, for as long as the page is open: only the finished card is kept. */
let shot: { file: File; view: View; made: string } | null = null;
const CARD = { w: 320, h: 480, max: MAX_COVER };
const TYPES = 'image/png,image/jpeg,image/webp';

/** All card backs, with one the player has made in front of them. */
export const Backs = () => {
  const tr = t.value.look.mine;
  const [bad, setBad] = useState(false);
  const [fitting, setFitting] = useState<{ file: File; from?: View } | null>(null);
  const on = !!ownBack.value;
  const take = ([file]: File[]): void => {
    if (!file) return;
    const fine = isPhoto(file);
    setBad(!fine);
    if (fine) setFitting({ file });
    else sfx.deny();
  };
  const wear = (): void => {
    if (trial.value) {
      const { back: _, ...rest } = trial.value;
      trial.value = Object.keys(rest).length ? rest : null;
    }
    wearCover(true);
  };
  if (fitting)
    return (
      <PictureEditor
        {...fitting}
        shape="card"
        out={CARD}
        onDone={(made, view) => {
          shot = { file: fitting.file, view, made };
          setCover(made);
          wear();
          setFitting(null);
        }}
        onCancel={() => setFitting(null)}
      />
    );
  return (
    <>
      <Picker
        layer="back"
        tryOn
        first={
          cover.value ? (
            <button type="button" role="radio" aria-checked={on} class={`swatch card ${on ? 'on' : ''}`} onClick={wear}>
              <CardThumb width={74} cover={cover.value} />
              <span>{tr.name}</span>
            </button>
          ) : (
            <Drop accept={TYPES} label={tr.add} cls="own-drop" onFiles={take}>
              <Icon name="upload" size={28} />
              <b>{tr.add}</b>
              <small>{tr.hint}</small>
            </Drop>
          )
        }
      />
      {bad && (
        <p class="bad" role="alert">
          {t.value.avatar.bad}
        </p>
      )}
      {on && (
        <div class="own-acts">
          {shot && shot.made === cover.value && (
            <Btn tone="blue" icon="sliders" onClick={() => shot && setFitting({ file: shot.file, from: shot.view })}>
              {tr.fix}
            </Btn>
          )}
          <Drop accept={TYPES} label={tr.swap} cls="own-swap" onFiles={take}>
            <Icon name="upload" size={20} />
            <b>{tr.swap}</b>
          </Drop>
          <Btn tone="paper" icon="close" onClick={() => setCover(null)}>
            {tr.remove}
          </Btn>
        </div>
      )}
    </>
  );
};
