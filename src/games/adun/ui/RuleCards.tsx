import { t } from '../../../app/settings';
import { RuleCard, type Option } from '../../../ui/RuleCard';
import { pickFormat } from '../blitz';
import type { Rules } from '../engine';
import { tx } from '../state';
import { BluffingDiagram, DrawMatchDiagram, ForcePlayDiagram, FormatDiagram, JumpInDiagram, SevenZeroDiagram, StackingDiagram, TimerDiagram } from './ruleArt';

export const RuleCards = ({ rules, locked, set }: { rules: Rules; locked: boolean; set(patch: Partial<Rules>): void }) => {
  const tr = tx.value.rules;
  const c = t.value.common;
  const flag = (key: 'sevenZero' | 'jumpIn' | 'drawToMatch' | 'forcePlay' | 'bluffing'): Option<Rules>[] => [
    { label: c.off, patch: { [key]: false }, picked: !rules[key] },
    { label: c.on, patch: { [key]: true }, picked: rules[key] },
  ];
  return (
    <div class="rules">
      <RuleCard
        name={tr.stacking.name}
        text={tr.stacking[rules.stacking]}
        on={rules.stacking !== 'off'}
        tone="red"
        locked={locked}
        set={set}
        art={<StackingDiagram v={rules.stacking} />}
        options={(['off', 'same', 'progressive'] as const).map((v) => ({ label: tr.stacking.options[v], patch: { stacking: v }, picked: rules.stacking === v }))}
      />
      <RuleCard name={tr.sevenZero.name} text={tr.sevenZero[rules.sevenZero ? 'on' : 'off']} on={rules.sevenZero} tone="green" locked={locked} set={set} art={<SevenZeroDiagram v={rules.sevenZero} />} options={flag('sevenZero')} />
      <RuleCard name={tr.jumpIn.name} text={tr.jumpIn[rules.jumpIn ? 'on' : 'off']} on={rules.jumpIn} tone="blue" locked={locked} set={set} art={<JumpInDiagram v={rules.jumpIn} />} options={flag('jumpIn')} />
      <RuleCard name={tr.drawToMatch.name} text={tr.drawToMatch[rules.drawToMatch ? 'on' : 'off']} on={rules.drawToMatch} tone="yellow" locked={locked} set={set} art={<DrawMatchDiagram v={rules.drawToMatch} />} options={flag('drawToMatch')} />
      <RuleCard name={tr.forcePlay.name} text={tr.forcePlay[rules.forcePlay ? 'on' : 'off']} on={rules.forcePlay} tone="blue" locked={locked} set={set} art={<ForcePlayDiagram v={rules.forcePlay} />} options={flag('forcePlay')} />
      <RuleCard name={tr.bluffing.name} text={tr.bluffing[rules.bluffing ? 'on' : 'off']} on={rules.bluffing} tone="green" locked={locked} set={set} art={<BluffingDiagram v={rules.bluffing} />} options={flag('bluffing')} />
      <RuleCard
        name={tr.format.name}
        text={tr.format[rules.format]}
        on
        tone="red"
        locked={locked}
        set={set}
        art={<FormatDiagram v={rules.format} />}
        options={(['quick', 'blitz', 'classic'] as const).map((v) => ({ label: tr.format.options[v], patch: pickFormat(rules, v), picked: rules.format === v }))}
      />
      <RuleCard
        name={tr.timer.name}
        text={rules.timer ? tr.timer.on(rules.timer) : tr.timer.off}
        on={rules.timer > 0}
        tone="yellow"
        locked={locked}
        set={set}
        art={<TimerDiagram v={rules.timer} />}
        options={([0, 10, 15, 20, 30] as const).map((v) => ({ label: tr.timer.options(v), patch: { timer: v }, picked: rules.timer === v }))}
      />
    </div>
  );
};
