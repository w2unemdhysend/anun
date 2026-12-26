import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { shown } from '../../../app/profile';
import { act } from '../../../app/session';
import { lobby, modal, toast } from '../../../app/state';
import { sfx } from '../../../audio/sfx';
import { Btn } from '../../../ui/bits';
import { Icon } from '../../../ui/icons';
import { templateIn, type PlayerView } from '../engine';
import { cleanMeme, MAX_BOXES, sheetOf, type Meme, type OwnTemplate } from '../meme';
import { clock, draft, tx } from '../state';
import { bench, useBoard } from '../table/ground';
import { Editor } from './Editor';
import { firstDraft, readDraft, RELAY_SPARE, writeDraft, type DraftOf } from './editor/draft';
import { recast } from './editor/pieces';
import { MemeCanvas } from './MemeCanvas';
import { Pic } from './show/bits';
import { Hero } from './show/Hero';

const SHELF = 'anun.memes.draft';
/** An answer of the host that takes longer than this is not coming. */
const PATIENCE = 3000;

/** Storage can be blocked. Then a draft lasts as long as the page. */
const store = {
  get: (): string | null => {
    try {
      return sessionStorage.getItem(SHELF);
    } catch {
      return null;
    }
  },
  set: (text: string | null): void => {
    try {
      if (text === null) sessionStorage.removeItem(SHELF);
      else sessionStorage.setItem(SHELF, text);
    } catch {
      // Nothing to be done about it.
    }
  },
};

type Desk = NonNullable<PlayerView['desk']>;
const ownerOf = (v: PlayerView, desk: Desk): DraftOf => ({ room: lobby.peek()?.code ?? '', key: v.key, deal: desk.offers[0] ?? '' });

/** What was being written here before, or the empty picture that was dealt. */
function openDraft(v: PlayerView, desk: Desk): Meme | null {
  const base = desk.base?.meme;
  const mine = draft.peek();
  if (mine?.key === v.key) return mine.meme;
  const kept = readDraft(store.get(), ownerOf(v, desk), desk.offers);
  if (kept) return kept;
  // It was sent already and has been taken back after a reload.
  if (desk.meme) return base && !desk.sent ? { ...desk.meme, boxes: [...base.boxes, ...desk.meme.boxes] } : desk.meme;
  const info = templateIn(v.rules, desk.offers.at(-1) ?? '');
  return info ? firstDraft(info, base) : null;
}

/* ------------------------------------------------------------ writing */

/** All pictures dealt so far. Any of them can be used. */
const Offers = ({ v, desk, tpl, choose }: { v: PlayerView; desk: Desk; tpl: string; choose: (tpl: string) => void }) => {
  const tr = tx.value.editor.write;
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => void row.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), [tpl]);
  return (
    <div class="wr-offers" role="group" aria-label={tr.offers} ref={row}>
      {desk.offers.map((id, i) => {
        const info = templateIn(v.rules, id);
        return (
          info && (
            <button key={id + i} type="button" class={id === tpl ? 'on' : ''} aria-pressed={id === tpl} aria-label={tr.offer(i + 1)} title={tr.offer(i + 1)} onClick={() => choose(id)}>
              <MemeCanvas still meme={{ tpl: id, sheet: 'over', boxes: [] }} info={info} label="" />
            </button>
          )
        );
      })}
    </div>
  );
};

const Bench = ({ v, desk }: { v: PlayerView; desk: Desk }) => {
  const tr = tx.value.editor.write;
  const [opened] = useState(() => openDraft(v, desk));
  const meme = draft.value?.key === v.key ? draft.value.meme : opened;
  const locked = desk.base?.meme.boxes.length ?? 0;
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [shake, setShake] = useState(0);

  const keep = (m: Meme): void => {
    draft.value = { key: v.key, meme: m };
    store.set(writeDraft(ownerOf(v, desk), m));
  };
  /** The same words on another picture. */
  const choose = (tpl: string): void => {
    const now = draft.peek()?.key === v.key ? draft.peek()!.meme : opened;
    const [from, to] = [now && templateIn(v.rules, now.tpl), templateIn(v.rules, tpl)];
    if (!now || !from || !to || from.id === to.id) return;
    keep(recast(now, from, to, now.sheet));
    sfx.whoosh();
  };

  const send = (byClock = false): void => {
    const now = draft.peek()?.key === v.key ? draft.peek()!.meme : opened;
    const own = now && cleanMeme({ ...now, boxes: now.boxes.slice(locked) });
    if (busy) return;
    if (!own?.boxes.length) {
      if (byClock) return;
      toast.value = { key: 'empty', at: performance.now() };
      sfx.deny();
      return setShake((n) => n + 1);
    }
    act({ type: 'send', meme: own });
    setBusy(true);
  };
  const latest = useRef(send);
  latest.current = send;

  // The newest picture is in hand as soon as it is there.
  const dealt = useRef(desk.offers.length);
  useLayoutEffect(() => {
    if (desk.offers.length > dealt.current) choose(desk.offers.at(-1)!);
    dealt.current = desk.offers.length;
    setAsked(false);
  }, [desk.offers.length]);

  // The time is up: whatever is written goes out by itself. The host waits a little longer for it.
  const time = clock.value;
  useEffect(() => {
    if (!time) return;
    const id = setTimeout(() => latest.current(true), Math.max(0, time.end - performance.now()));
    return () => clearTimeout(id);
  }, [time]);

  // No answer, or a refusal: everything can be pressed again.
  const refused = toast.value?.at;
  useEffect(() => {
    if (!busy && !asked) return;
    const id = setTimeout(() => {
      setBusy(false);
      setAsked(false);
    }, PATIENCE);
    return () => clearTimeout(id);
  }, [busy, asked]);
  useEffect(() => {
    setBusy(false);
    setAsked(false);
  }, [refused]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.repeat || modal.peek()) return;
      e.preventDefault();
      e.stopPropagation();
      latest.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const info = meme && templateIn(v.rules, meme.tpl);
  const root = useRef<HTMLDivElement>(null);
  const sheet = meme && info && sheetOf(meme.sheet, info);
  useBoard(() => root.current?.querySelector('.ed-sheet'), { picture: sheet ? sheet.w / sheet.h : null });
  if (!meme || !info) return null;
  const swaps = !desk.base && v.rules.swaps > 0 && v.rules.mode !== 'same';
  return (
    <div class="wr-bench" ref={root}>
      <Editor info={info} meme={meme} onChange={keep} locked={locked} max={v.rules.mode === 'relay' && v.step === 1 ? MAX_BOXES - RELAY_SPARE : MAX_BOXES}>
        {swaps && (
          <button
            type="button"
            class="ed-key wr-swap"
            disabled={!desk.swaps || asked}
            aria-label={tr.swap(desk.swaps)}
            title={tr.swap(desk.swaps)}
            onClick={() => {
              setAsked(true);
              act({ type: 'swap' });
            }}
          >
            <Icon name="swap" size={20} />
            <b>{desk.swaps}</b>
          </button>
        )}
        {desk.offers.length > 1 && <Offers v={v} desk={desk} tpl={meme.tpl} choose={choose} />}
        <span class={`wr-send ${shake ? `shake${shake % 2}` : ''}`}>
          <Btn tone="green" icon="send" disabled={busy} onClick={() => send()}>
            {busy ? tr.sending : tr.send}
          </Btn>
        </span>
      </Editor>
    </div>
  );
};

/* ------------------------------------------------------------ sent */

/** The finished meme on the stand. It is forged there once, the way the player likes it, and then a copy of it goes to the pile. */
const Sent = ({ v, meme, info, forge, done }: { v: PlayerView; meme: Meme; info: OwnTemplate; forge: boolean; done: () => void }) => {
  const tr = tx.value.editor.write;
  const box = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLElement>(null);
  const seats = lobby.value?.seats ?? [];
  const busy = v.ready.flatMap((ready, i) => (!ready && seats[i]?.online ? [seats[i]!.name] : []));
  const sheet = sheetOf(meme.sheet, info);
  useBoard(() => box.current, { picture: sheet.w / sheet.h, desk: () => side.current, seats: v.scores.length });
  const finish = (): void => {
    const at = box.current?.querySelector('.mf-pic')?.getBoundingClientRect();
    if (at) bench.smithy?.send({ x: at.x + at.width / 2, y: at.y + at.height / 2 });
    done();
  };
  return (
    <div class={`wr-wait ${forge ? 'forging' : ''}`}>
      <div class="mf-board" ref={box}>
        {forge ? <Hero meme={meme} info={info} forge={shown.peek().forge} hint={tr.skip} done={finish} /> : <Pic meme={meme} info={info} />}
      </div>
      <section class="wr-side" data-plate aria-live="polite" ref={side}>
        <p>
          <b>{tr.sent}</b>
          <span>{busy.length ? tr.waiting(busy.length, busy.length > 3 ? String(busy.length) : busy.join(', ')) : tr.all}</span>
        </p>
        <Btn tone="paper" icon="brush" onClick={() => act({ type: 'reopen' })}>
          {tr.change}
        </Btn>
      </section>
    </div>
  );
};

/** The player's own meme, from an empty picture to the finished one. What is shown follows the host's word. */
export const Write = ({ v }: { v: PlayerView }) => {
  const desk = v.desk;
  const sent = !!desk?.sent;
  // After a reload a meme that was sent earlier is not forged again.
  const [forged, setForged] = useState(sent);
  useEffect(() => {
    if (sent) store.set(null);
    else setForged(false);
  }, [sent]);
  if (!desk) return null;
  const info = desk.meme && templateIn(v.rules, desk.meme.tpl);
  if (!sent || !desk.meme || !info) return <Bench key="bench" v={v} desk={desk} />;
  return <Sent v={v} meme={desk.meme} info={info} forge={!forged} done={() => setForged(true)} />;
};
