import { t } from '../../../app/settings';
import { lobby } from '../../../app/state';
import { RuleCard, type Option } from '../../../ui/RuleCard';
import { RATE_TIMES, ROUNDS, SWAPS, WRITE_TIMES } from '../core';
import { lasting } from '../driver';
import { lacksKind, MODES, pool, topicLines, type Rules } from '../engine';
import { tx } from '../state';
import { TOPIC_COUNT } from '../topics';
import { FinaleArt, LateArt, ModeArt, MovingArt, OwnArt, PaceArt, RateArt, RevealArt, RoundsArt, SwapsArt, TopicsArt, WriteArt } from './setup/art';
import { Own } from './setup/Own';
import { Packs } from './setup/Packs';
import { Presets } from './setup/presets';
import { Topics } from './setup/Topics';

/** The host's choices, one illustrated card each. A card that means nothing in the chosen mode says why and waits. */
export const RuleCards = ({ rules: r, locked, set }: { rules: Rules; locked: boolean; set(patch: Partial<Rules>): void }) => {
  const tr = tx.value.setup;
  const c = t.value.common;
  const relax = r.mode === 'relax';
  const players = lobby.value?.seats.length ?? 0;
  const own = topicLines(r.topics).length;
  const relay = r.mode === 'relay' && players > 2;
  const minutes = Math.ceil(lasting(r, players) / 60_000);
  // Those of the host that are of the chosen kind.
  const inPlay = r.own.length && new Set(pool(r));
  const added = inPlay ? r.own.filter((o) => inPlay.has(o.id)).length : 0;
  const pick = <K extends keyof Rules>(key: K, values: readonly Rules[K][], label: (v: Rules[K]) => string): Option<Rules>[] => values.map((v) => ({ label: label(v), patch: { [key]: v } as Partial<Rules>, picked: r[key] === v }));
  const flag = (key: 'finale' | 'late'): Option<Rules>[] => pick(key, [false, true], (v) => (v ? c.on : c.off));
  /** `why` is the reason for which a card has to wait. */
  const usual = (why: string | false, text: string) => ({ set, locked: locked || !!why, text: why || text, cls: why ? 'idle' : '' });
  const noFinale = relax ? tr.finale.idle : r.rounds < 2 && tr.finale.single;
  const noTopics = r.mode !== 'topic' && tr.topics.idle;
  return (
    <div class="mfr-setup">
      <Presets rules={r} locked={locked} set={set} />
      <div class="rules mfr-rules">
        <RuleCard set={set} locked={locked} cls="r-mode" name={tr.mode.name} text={r.mode === 'relay' && players < 3 ? tr.mode.few : tr.mode.on[r.mode]} on tone="green" art={<ModeArt mode={r.mode} />} options={pick('mode', MODES, (v) => tr.mode.options[v])} />
        <RuleCard set={set} locked={locked} name={tr.rounds.name} text={`${tr.rounds[relay ? 'relay' : 'on'](r.rounds)}. ${tr.rounds[r.pace === 'host' ? 'host' : 'lasts'](minutes)}`} on tone="blue" art={<RoundsArt n={r.rounds} />} options={pick('rounds', ROUNDS, String)} />
        <RuleCard set={set} locked={locked} cls="r-write" name={tr.write.name} text={r.mode === 'relay' ? tr.write.relay : tr.write.on} on tone="red" art={<WriteArt s={r.write} />} options={pick('write', WRITE_TIMES, tr.write.options)} />
        <RuleCard {...usual(relax && tr.rate.idle(r.rate), tr.rate.on)} cls={`r-rate ${relax ? 'idle' : ''}`} name={tr.rate.name} on={!relax} tone="blue" art={<RateArt s={r.rate} />} options={pick('rate', RATE_TIMES, tr.rate.options)} />
        <RuleCard {...usual(r.mode === 'same' && tr.swaps.idle, relay && r.swaps ? tr.swaps.relay : tr.swaps.on[r.swaps]!)} name={tr.swaps.name} on={r.mode !== 'same' && r.swaps > 0} tone="yellow" art={<SwapsArt n={r.mode === 'same' ? 0 : r.swaps} />} options={pick('swaps', SWAPS, (v) => tr.swaps.options[v]!)} />
        <Packs rules={r} locked={locked} set={set} />
        <RuleCard set={set} locked={locked} cls="r-moving" name={tr.moving.name} text={r.moving !== 'all' && lacksKind(r) ? tr.moving.lacks[r.moving] : tr.moving.on[r.moving]} on tone="green" art={<MovingArt v={r.moving} />} options={pick('moving', ['all', 'still', 'moving'], (v) => tr.moving.options[v])} />
        <RuleCard set={set} locked={locked} cls="r-own" scene={Number(r.own.length > 0)} name={tr.own.name} text={added < r.own.length ? tr.own.part(added, r.own.length) : locked ? tr.own.guest(r.own.length) : tr.own.text(r.own.length)} on={r.own.length > 0} tone="red" art={<OwnArt n={r.own.length} />}>
          <Own rules={r} locked={locked} set={set} />
        </RuleCard>
        <RuleCard {...usual(noTopics, tr.topics.text(own, TOPIC_COUNT))} cls={`r-topics ${noTopics ? 'idle' : ''}`} scene={Math.min(own, 5)} name={tr.topics.name} on={!noTopics && own > 0} tone="blue" art={<TopicsArt n={own} />}>
          <Topics topics={r.topics} guest={locked} locked={locked || !!noTopics} set={set} />
        </RuleCard>
        <RuleCard {...usual(relax && tr.reveal.idle, tr.reveal.on[r.reveal])} cls={`r-reveal ${relax ? 'idle' : ''}`} name={tr.reveal.name} on={!relax} tone="yellow" art={<RevealArt v={r.reveal} />} options={pick('reveal', ['each', 'round'], (v) => tr.reveal.options[v])} />
        <RuleCard {...usual(noFinale, tr.finale[r.finale ? 'on' : 'off'])} cls={`r-last ${noFinale ? 'idle' : ''}`} name={tr.finale.name} on={!noFinale && r.finale} tone="green" art={<FinaleArt on={r.finale && !noFinale} />} options={flag('finale')} />
        <RuleCard set={set} locked={locked} cls="r-last" name={tr.pace.name} text={tr.pace.on[r.pace]} on tone="blue" art={<PaceArt v={r.pace} />} options={pick('pace', ['auto', 'host'], (v) => tr.pace.options[v])} />
        <RuleCard set={set} locked={locked} cls="r-last r-late" name={tr.late.name} text={tr.late[r.late ? 'on' : 'off']} on={r.late} tone="red" art={<LateArt on={r.late} />} options={flag('late')} />
      </div>
    </div>
  );
};
