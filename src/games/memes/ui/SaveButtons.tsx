import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Btn } from '../../../ui/bits';
import { Icon } from '../../../ui/icons';
import { nextFocus, type Dir } from '../../../ui/spatial';
import { cleanMeme, type Meme, type OwnTemplate } from '../meme';
import { keepMeme, kept } from '../own';
import { fileOf, kindsFor, nameOf, type FileKind } from '../save';
import { tx } from '../state';

type Act = FileKind | 'copy' | 'share' | 'keep';
interface News {
  act: Act;
  /** again: the file is there, but the browser wants one more tap before it lets it go. */
  how: 'busy' | 'done' | 'failed' | 'again';
  pct: number;
}

/** How long a button says what has become of it. */
const SAID = 1800;
const ARROWS: Partial<Record<string, Dir>> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

const MARKS: Partial<Record<Act, ComponentChildren>> = {
  png: (
    <>
      <path d="M3 4.500h18v15H3zM4 17.500l5.500-6 3.700 4 2.300-2.300 4.500 4.300" />
      <path fill="currentColor" stroke="none" d="M16 7.200a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400z" />
    </>
  ),
  video: (
    <>
      <path d="M3 6.500h12v11H3z" />
      <path fill="currentColor" d="M16.500 12l4.500-3.500v7z" />
    </>
  ),
  copy: <path d="M8.500 8.500h12v12h-12zM5 15.500H3.500v-12h12V5" />,
  keep: <path d="M6 3.500h12v17l-6-4.500-6 4.500z" />,
};
const Mark = ({ of }: { of: Act }) =>
  MARKS[of] ? (
    <svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">
      {MARKS[of]}
    </svg>
  ) : (
    <Icon name={of === 'gif' ? 'auto' : 'send'} />
  );

/** What other apps on this device would take from the page: the moving one if they can, otherwise the picture. */
function shared(kinds: readonly FileKind[]): 'gif' | 'png' | undefined {
  if (typeof navigator.canShare !== 'function') return undefined;
  return (['gif', 'png'] as const).find((k) => kinds.includes(k) && navigator.canShare({ files: [new File(['.'], `meme.${k}`, { type: `image/${k}` })] }));
}

function download(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  // Phones ask first where to put it.
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** Everything that can be done with one meme, one thing at a time. */
function useSaver(meme: Meme, info: OwnTemplate) {
  const text = JSON.stringify(cleanMeme(meme));
  const kinds = useMemo(() => kindsFor(info), [info]);
  const share = useMemo(() => shared(kinds), [kinds]);
  const [news, setNews] = useState<News | null>(null);
  const now = useRef<News | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const made = useRef({ of: '', files: new Map<FileKind, Promise<Blob>>() });
  const isKept = useMemo(() => kept.value.some((k) => k.info.id === info.id && JSON.stringify(cleanMeme(k.meme)) === text), [kept.value, info.id, text]);

  const tell = (next: News | null): void => setNews((now.current = next));
  /** A file is made once: whoever has downloaded the picture can copy it at once. */
  const file = (kind: FileKind, act: Act): Promise<Blob> => {
    if (made.current.of !== text + info.id) made.current = { of: text + info.id, files: new Map() };
    const { files } = made.current;
    const old = files.get(kind);
    if (old) return old;
    const job = fileOf(meme, info, kind, (k) => {
      const pct = Math.round(k * 100);
      if (now.current?.act === act && now.current.pct !== pct) tell({ act, how: 'busy', pct });
    });
    files.set(kind, job);
    job.catch(() => files.delete(kind));
    return job;
  };
  const run = async (act: Act): Promise<void> => {
    if (now.current?.how === 'busy' || (act === 'keep' && isKept)) return;
    clearTimeout(timer.current);
    tell({ act, how: 'busy', pct: 0 });
    let how: News['how'] | null = 'done';
    try {
      if (act === 'keep') await keepMeme(meme, info);
      // The promise goes in as it is: after waiting for it some browsers would no longer believe that somebody has pressed a button.
      else if (act === 'copy') await navigator.clipboard.write([new ClipboardItem({ 'image/png': file('png', act) })]);
      else {
        const blob = await file(act === 'share' ? share! : act, act);
        const name = nameOf(meme, blob.type);
        if (act === 'share') await navigator.share({ files: [new File([blob], name, { type: blob.type })] });
        else download(blob, name);
      }
    } catch (e) {
      const why = act === 'share' && e instanceof DOMException ? e.name : '';
      // Closed without choosing anybody: nothing to say. Made for too long: the next press finds the file ready.
      how = why === 'AbortError' ? null : why === 'NotAllowedError' ? 'again' : 'failed';
    }
    tell(how && { act, how, pct: 100 });
    if (how !== 'again') timer.current = setTimeout(() => tell(null), SAID);
  };
  const canCopy = kinds.length > 0 && typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;
  const others: Act[] = [...(canCopy ? (['copy'] as const) : []), ...(share ? (['share'] as const) : []), 'keep'];
  return { kinds, others, news, run, isKept };
}
type Saver = ReturnType<typeof useSaver>;

const wordOf = ({ how, act, pct }: News): string => {
  const tr = tx.value.save;
  // Keeping has nothing to count, and is over at once.
  return how === 'busy' ? (act === 'keep' ? '…' : tr.percent(pct)) : how === 'done' && act === 'keep' ? tr.kept : tr[how as 'done' | 'failed' | 'again'];
};

const ActButton = ({ act, s }: { act: Act; s: Saver }) => {
  const tr = tx.value.save;
  const mine = s.news?.act === act ? s.news : null;
  const keeps = act === 'keep' && s.isKept;
  const alone = act === 'png' && s.kinds.length === 1;
  const label = keeps ? tr.kept : alone ? tr.download : tr.acts[act];
  const word = mine && wordOf(mine);
  const busy = s.news?.how === 'busy';
  const done = keeps || mine?.how === 'done';
  return (
    <Btn
      tone={mine?.how === 'failed' ? 'red' : mine?.how === 'done' ? 'green' : mine?.how === 'again' ? 'yellow' : 'paper'}
      cls={`mf-save-b ${mine ? `mf-${mine.how}` : ''} ${busy && !mine ? 'mf-wait' : ''}`}
      label={word ? `${tr.tips[act]}: ${word}` : keeps ? tr.kept : tr.tips[act]}
      onClick={() => void s.run(act)}
    >
      {mine?.how === 'busy' && <i style={{ '--k': mine.pct / 100 }} />}
      {done ? <Icon name="check" /> : mine?.how === 'failed' ? <Icon name="close" /> : alone ? <Icon name="save" /> : <Mark of={act} />}
      <span class="mf-save-w">
        {/* It stays where it is, so that the row does not jump. */}
        <b class={word ? 'under' : ''}>{label}</b>
        {word && <b>{word}</b>}
      </span>
    </Btn>
  );
};

const Choices = ({ s }: { s: Saver }) => {
  const tr = tx.value.save;
  // A single file needs no heading of its own and stands in line with the rest.
  const sets = s.kinds.length > 1 ? [s.kinds, s.others] : [[...s.kinds, ...s.others]];
  const cols = sets[0]!.length === 1 ? 1 : sets.some((set) => set.length === 3) ? 3 : 2;
  return (
    <>
      {!s.kinds.length && <p class="mf-save-no">{tr.shownOnly}</p>}
      {sets.map((set, i) => {
        const files = !i && sets.length > 1;
        return (
          <div key={i} class="mf-save-set" style={{ '--cols': cols }} {...(files && { role: 'group', 'aria-label': tr.download })}>
            {files && <small aria-hidden="true">{tr.download}</small>}
            {set.map((act) => (
              <ActButton key={act} act={act} s={s} />
            ))}
          </div>
        );
      })}
      <span class="mf-save-say" role="status">
        {s.news && s.news.how !== 'busy' ? wordOf(s.news) : ''}
      </span>
    </>
  );
};

/** One button. What it opens lies above everything else on the page, so no list or panel can cut it off. */
const Small = ({ s }: { s: Saver }) => {
  const tr = tx.value.save;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [el, button] = [box.current, root.current?.querySelector('button')];
    if (!open || !el || !button) return;
    el.showPopover?.();
    const place = (): void => {
      const at = button.getBoundingClientRect();
      const { offsetWidth: w, offsetHeight: h } = el;
      const [edge, gap] = [8, 9];
      const inside = (v: number, most: number): number => Math.max(edge, Math.min(most - edge, v));
      const low = innerHeight - at.bottom >= h + gap + edge || innerHeight - at.bottom >= at.top;
      el.style.left = `${inside(at.left + at.width / 2 - w / 2, innerWidth - w)}px`;
      el.style.top = `${inside(low ? at.bottom + gap : at.top - gap - h, innerHeight - h)}px`;
    };
    place();
    const all = (): HTMLElement[] => [...el.querySelectorAll<HTMLElement>('button')];
    // A moment later: in a match every click takes the focus away from what it has hit.
    const soon = setTimeout(() => all()[0]?.focus({ preventScroll: true }));
    // Before anybody else hears it: Esc would leave the match, arrows and Enter belong to the game.
    const key = (e: KeyboardEvent): void => {
      const dir = ARROWS[e.key];
      if (e.key === 'Escape') {
        setOpen(false);
        button.focus({ preventScroll: true });
      } else if (dir) {
        const list = all();
        const at = list.indexOf(document.activeElement as HTMLElement);
        const boxes = list.map((b) => {
          const { x, y, width: w, height: h } = b.getBoundingClientRect();
          return { x, y, w, h };
        });
        list[at < 0 ? 0 : nextFocus(boxes, at, dir)]?.focus({ preventScroll: true });
      } else {
        // The browser still presses the button in focus.
        if ((e.key === 'Enter' || e.key === ' ') && el.contains(document.activeElement)) e.stopImmediatePropagation();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const away = (e: Event): void => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', away, true);
    // On its way out with Tab.
    window.addEventListener('focusin', away, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      clearTimeout(soon);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('focusin', away, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);
  const news = open ? null : s.news;
  return (
    <span class="mf-save small" ref={root}>
      <Btn tone={open ? 'yellow' : 'paper'} cls="square mf-save-b" label={news ? `${tr.open}: ${wordOf(news)}` : tr.open} onClick={() => setOpen(!open)}>
        {news?.how === 'busy' && <i style={{ '--k': news.pct / 100 }} />}
        <Icon name={news?.how === 'done' ? 'check' : news?.how === 'failed' ? 'close' : 'save'} />
      </Btn>
      {open && (
        <div class="mf-save-pop" popover="manual" role="dialog" aria-label={tr.open} ref={box}>
          <Choices s={s} />
        </div>
      )}
    </span>
  );
};

/** Download, share, copy, keep. `small`: one button that opens the choice. */
export const SaveButtons = ({ meme, info, small = false }: { meme: Meme; info: OwnTemplate; small?: boolean }) => {
  const s = useSaver(meme, info);
  return small ? (
    <Small s={s} />
  ) : (
    <div class="mf-save">
      <Choices s={s} />
    </div>
  );
};
