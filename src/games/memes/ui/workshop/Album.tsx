import { sheetOf } from '../../meme';
import { dropMeme, kept, tonight, type Kept } from '../../own';
import { tx } from '../../state';
import { MemeCanvas } from '../MemeCanvas';
import { SaveButtons } from '../SaveButtons';
import { Source } from '../Source';
import { openId, question, startWork } from './room';
import { SignBtn } from './signs';
import { Thumb, useLive } from './Thumb';

const wordsOf = (k: Kept): string => k.meme.boxes.map((b) => b.s).join('. ') || tx.value.workshop.album.wordless;

const Tile = ({ k }: { k: Kept }) => {
  const [live, on] = useLive();
  const { w, h } = sheetOf(k.meme.sheet, k.info);
  return (
    <button type="button" class="ws-tile" style={{ '--r': w / h }} aria-label={wordsOf(k)} {...on} onClick={() => (openId.value = k.id)}>
      <Thumb info={k.info} meme={k.meme} moving={live} label="" />
    </button>
  );
};

/** One meme as large as the screen allows. Arrows lead to its neighbours. */
const Large = ({ k, all }: { k: Kept; all: readonly Kept[] }) => {
  const tr = tx.value.workshop.album;
  const at = all.indexOf(k);
  const { w, h } = sheetOf(k.meme.sheet, k.info);
  const turn = (step: 1 | -1): void => {
    const next = all[at + step];
    if (next) openId.value = next.id;
  };
  const drop = (): void => {
    question.value = {
      title: tr.dropAsk,
      text: tr.dropText,
      yes: tx.value.workshop.packs.dropYes,
      run: () => {
        openId.value = (all[at + 1] ?? all[at - 1])?.id ?? null;
        if (tonight.peek().includes(k)) tonight.value = tonight.peek().filter((o) => o !== k);
        else void dropMeme(k.id);
      },
    };
  };
  return (
    <div
      class="ws-large"
      onKeyDown={(e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key] as 1 | -1 | undefined;
        if (!step || !(e.target as HTMLElement).closest('.ws-turn')) return;
        e.preventDefault();
        e.stopPropagation();
        turn(step);
      }}
    >
      <div class="ws-fit">
        <span class="ws-fitted" style={{ '--r': w / h }}>
          <MemeCanvas key={k.id} meme={k.meme} info={k.info} />
          <Source id={k.info.id} />
        </span>
      </div>
      <div class="ws-acts">
        {all.length > 1 && (
          <span class="ws-turn">
            <SignBtn of="left" tone="paper" disabled={at < 1} label={tr.previous} onClick={() => turn(-1)} />
            <b>{tr.at(at + 1, all.length)}</b>
            <SignBtn of="right" tone="paper" disabled={at >= all.length - 1} label={tr.next} onClick={() => turn(1)} />
          </span>
        )}
        <SignBtn of="pencil" tone="paper" onClick={() => startWork(k.info, 'album', k.meme)}>
          {tr.edit}
        </SignBtn>
        <SaveButtons key={k.id} meme={k.meme} info={k.info} />
        <SignBtn of="trash" tone="paper" label={tr.drop} onClick={drop} />
      </div>
    </div>
  );
};

/** Memes of this evening and those that were kept, the newest first. */
export const Album = () => {
  const tr = tx.value.workshop.album;
  const all = [...tonight.value, ...kept.value];
  const open = all.find((k) => k.id === openId.value);
  if (open) return <Large k={open} all={all} />;
  return (
    <div class="ws-scroll ws-album">
      {tonight.value.length > 0 && (
        <section>
          <h3>{tr.tonight}</h3>
          <p>{tr.tonightText}</p>
          <div class="ws-wall">
            {tonight.value.map((k) => (
              <Tile key={k.id} k={k} />
            ))}
          </div>
        </section>
      )}
      <section>
        {all.length > 0 && <h3>{tr.kept}</h3>}
        {kept.value.length > 0 ? (
          <div class="ws-wall">
            {kept.value.map((k) => (
              <Tile key={k.id} k={k} />
            ))}
          </div>
        ) : (
          <p class={all.length ? '' : 'ws-none'}>{all.length ? tr.noKept : tr.none}</p>
        )}
      </section>
    </div>
  );
};
