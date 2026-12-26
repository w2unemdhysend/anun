import { useEffect, useRef } from 'preact/hooks';
import { sfx } from '../../../../audio/sfx';
import { Icon } from '../../../../ui/icons';
import { useAboveKeyboard } from '../../../../ui/keyboard';
import { tx } from '../../state';
import type { Bench } from './bench';
import { lettersLeft } from './pieces';
import { Sign } from './signs';

/** From here on the player is told how much still fits. */
const NEAR = 40;

/** The words of the piece in hand. They are typed here and not on the picture, so every keyboard works as usual. */
export const Field = ({ bench }: { bench: Bench }) => {
  const tr = tx.value.editor;
  const ref = useRef<HTMLTextAreaElement>(null);
  const setTyping = useAboveKeyboard();
  const { boxes } = bench.work.value;
  const piece = boxes[bench.picked.value];
  const { back, forth } = bench.steps.value;
  const left = piece ? Math.max(0, lettersLeft(boxes.slice(bench.locked), bench.picked.value - bench.locked)) : NEAR + 1;
  useEffect(() => {
    bench.focusField = () => {
      const el = ref.current;
      if (!el) return;
      // The words of the piece that has just been chosen are not in the field yet.
      el.value = bench.work.peek().boxes[bench.picked.peek()]?.s ?? '';
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    };
    // A keyboard that slides over the picture would be rude before anybody asked for it.
    if (matchMedia('(hover: hover)').matches && bench.picked.peek() >= 0) bench.focusField();
    return () => void (bench.focusField = () => {});
  }, []);
  return (
    <div class="ed-field">
      <button type="button" class="ed-key ed-undo" disabled={!back} aria-label={tr.undo} title={tr.undo} onClick={() => bench.travel('back')}>
        <Sign name="undo" />
      </button>
      <button type="button" class="ed-key ed-redo" disabled={!forth} aria-label={tr.redo} title={tr.redo} onClick={() => bench.travel('forth')}>
        <Sign name="redo" />
      </button>
      <label class={`ed-text ${left <= NEAR ? 'near' : ''} ${left <= 0 ? 'full' : ''}`}>
        <textarea
          ref={ref}
          rows={2}
          value={piece?.s ?? ''}
          maxLength={(piece?.s.length ?? 0) + left}
          placeholder={piece ? tr.placeholder : tr.nothing}
          aria-label={tr.field}
          autocomplete="off"
          spellcheck={false}
          onInput={(e) => {
            bench.type(e.currentTarget.value);
            // Nothing in hand and no room for one more: the field stays as it was.
            if (bench.picked.peek() < 0) e.currentTarget.value = '';
          }}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
        />
        {left <= NEAR && <small role="status">{tr.left(left)}</small>}
      </label>
      <button
        type="button"
        class="ed-key ed-add"
        aria-label={tr.add}
        title={tr.add}
        onClick={() => {
          if (!bench.add()) return sfx.deny();
          sfx.pop(3);
          bench.focusField();
        }}
      >
        <Icon name="plus" size={18} />
        <span>{tr.add}</span>
      </button>
      {/* Only there while the keyboard of a phone is open: puts it away. */}
      <button type="button" class="ed-key ed-done" aria-label={tr.done} title={tr.done} onClick={() => ref.current?.blur()}>
        <Icon name="check" size={20} />
      </button>
    </div>
  );
};
