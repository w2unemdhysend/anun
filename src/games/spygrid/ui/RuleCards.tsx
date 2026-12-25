import { useEffect, useRef, useState } from 'preact/hooks';
import { lang } from '../../../app/settings';
import { sfx } from '../../../audio/sfx';
import { RuleCard, type Option } from '../../../ui/RuleCard';
import { MAX_CUSTOM_TEXT } from '../core';
import { customWords } from '../deal';
import { PACK_IDS, type Rules } from '../engine';
import { tx } from '../state';
import { PACKS } from '../words';
import { BlacksArt, CustomArt, ModeArt, PacksArt, SizeArt, TimerArt } from './ruleArt';

/** The friends' own words. They go out once the typing pauses, not with every letter. */
const Custom = ({ rules, locked, set }: { rules: Rules; locked: boolean; set(patch: Partial<Rules>): void }) => {
  const tr = tx.value.rules.custom;
  const [text, setText] = useState(rules.custom);
  const box = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const last = useRef({ text, set });
  last.current = { text, set };
  const flush = (): void => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    last.current.set({ custom: last.current.text });
  };
  // Guests watch the host type.
  useEffect(() => {
    if (document.activeElement !== box.current) setText(rules.custom);
  }, [rules.custom]);
  useEffect(() => flush, []);
  return (
    <textarea
      ref={box}
      class="own-words"
      value={text}
      disabled={locked}
      rows={3}
      maxLength={MAX_CUSTOM_TEXT}
      placeholder={tr.hint}
      aria-label={tr.name}
      spellcheck={false}
      onInput={(e) => {
        setText(e.currentTarget.value);
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, 500);
      }}
      onBlur={flush}
    />
  );
};

export const RuleCards = ({ rules: r, locked, set }: { rules: Rules; locked: boolean; set(patch: Partial<Rules>): void }) => {
  const tr = tx.value.rules;
  const own = customWords(r.custom).length;
  const words = r.lang === 'auto' ? lang.value : r.lang;
  const pick = <K extends 'size' | 'mode' | 'blacks'>(key: K, values: readonly Rules[K][]): Option<Rules>[] =>
    values.map((v) => ({ label: (tr[key].options as Record<string | number, string>)[v]!, patch: { [key]: v } as Partial<Rules>, picked: r[key] === v }));
  const common = { locked, set };
  return (
    <div class="rules spy-rules">
      <RuleCard {...common} name={tr.size.name} text={tr.size.on[r.size]!} on tone="blue" art={<SizeArt size={r.size} />} options={pick('size', [4, 5, 6])} />
      <RuleCard {...common} name={tr.mode.name} text={tr.mode.on[r.mode]} on tone="green" art={<ModeArt mode={r.mode} />} options={pick('mode', ['duel', 'trio', 'coop'])} />
      <RuleCard {...common} name={tr.blacks.name} text={tr.blacks.on[r.blacks]!} on tone="red" art={<BlacksArt n={r.blacks} />} options={pick('blacks', [1, 2])} />
      <RuleCard
        {...common}
        cls="r-time"
        name={tr.timer.name}
        text={r.timer ? tr.timer.on(r.timer) : tr.timer.off}
        on={r.timer > 0}
        tone="yellow"
        art={<TimerArt s={r.timer} />}
        options={([60, 90, 120, 0] as const).map((v) => ({ label: tr.timer.options(v), patch: { timer: v }, picked: r.timer === v }))}
      />
      <RuleCard
        {...common}
        cls="wide r-packs"
        many
        scene={r.packs.join()}
        name={tr.packs.name}
        text={r.packs.length ? tr.packs.on(r.packs.reduce((n, id) => n + PACKS[words][id].length, 0) + own) : tr.packs.none}
        on={r.packs.length > 0}
        tone="blue"
        art={<PacksArt packs={r.packs} />}
        options={PACK_IDS.map((id) => ({ label: tr.packs.options[id], patch: { packs: r.packs.includes(id) ? r.packs.filter((p) => p !== id) : [...r.packs, id] }, picked: r.packs.includes(id) }))}
      >
        <div class="board-lang">
          <p>
            <b>{tr.lang.name}</b>
            <span>{tr.lang.on[r.lang]}</span>
          </p>
          <div class="pips" role="radiogroup" aria-label={tr.lang.name}>
            {(['auto', 'en', 'uk'] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={r.lang === id}
                disabled={locked}
                class={r.lang === id ? 'on' : ''}
                onClick={() => {
                  sfx.toggle(true);
                  set({ lang: id });
                }}
              >
                {tr.lang.options[id]}
              </button>
            ))}
          </div>
        </div>
      </RuleCard>
      <RuleCard {...common} cls="wide r-own" scene={own > 12 ? 2 : Number(own > 0)} name={tr.custom.name} text={tr.custom.text(own)} on={own > 0} tone="yellow" art={<CustomArt n={own} />}>
        <Custom rules={r} locked={locked} set={set} />
      </RuleCard>
    </div>
  );
};
