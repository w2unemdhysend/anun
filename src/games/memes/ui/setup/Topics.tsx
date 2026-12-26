import { useEffect, useRef, useState } from 'preact/hooks';
import { MAX_TOPICS_TEXT } from '../../core';
import { topicLines, type Rules } from '../../engine';
import { tx } from '../../state';

/** More lines than this are not read. */
const MOST = topicLines('a\n'.repeat(500)).length;

/** The friends' own topics. They reach the room when the field is left, also when the whole page is. */
export const Topics = ({ topics, guest, locked, set }: { topics: string; guest: boolean; locked: boolean; set(patch: Partial<Rules>): void }) => {
  const tr = tx.value.setup.topics;
  const [text, setText] = useState(topics);
  const box = useRef<HTMLTextAreaElement>(null);
  const last = useRef({ text, topics, set });
  last.current = { text, topics, set };
  const flush = (): void => {
    const { text: now, topics: was, set: send } = last.current;
    if (now !== was) send({ topics: now });
  };
  // Guests read along.
  useEffect(() => {
    if (document.activeElement !== box.current) setText(topics);
  }, [topics]);
  useEffect(() => flush, []);
  // An empty field that cannot be filled in says nothing to a guest.
  if (guest && !topics) return null;
  const n = topicLines(text).length;
  const written = text.split('\n').filter((l) => l.trim()).length;
  return (
    <div class="mfr-topics">
      <textarea ref={box} class="own-words" value={text} disabled={locked} rows={3} maxLength={MAX_TOPICS_TEXT} placeholder={tr.hint} aria-label={tr.name} spellcheck={false} onInput={(e) => setText(e.currentTarget.value)} onBlur={flush} />
      <p>
        <span>{written > MOST ? tr.many(MOST) : !guest && tr.line}</span>
        <output>{tr.count(n)}</output>
      </p>
    </div>
  );
};
