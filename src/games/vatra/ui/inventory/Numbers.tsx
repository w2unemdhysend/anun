import { useState } from 'preact/hooks';
import { sheet, type RowId } from '../../equipment/page';
import type { Play } from '../../hud/play';
import { BURDEN, type Weight } from '../../player/weight';
import { lang } from '../../../../app/settings';
import { changeText, rowText } from '../../words/gear';
import { bags, gear } from '../../words/now';

/** Better goes up and is light blue, worse goes down and is orange: a sign, a direction and two colours nobody mixes up. */
export const By = ({ better, children }: { better: boolean; children: string }) => (
  <b class="bi-by" data-better={better || undefined}>
    <i aria-hidden="true" />
    <span class="va-sr">{better ? bags.value.better : bags.value.worse}</span>
    {children}
  </b>
);
const digits = (n: number, k = 1): string => {
  const s = String(Math.round(n * 10 ** k) / 10 ** k);
  return lang.value === 'uk' ? s.replace('.', ',') : s;
};

/** The weight of all that is worn, in what one can do with it. */
const Heft = ({ now, then }: { now: Weight; then: Weight | null }) => {
  const w = bags.value.weight;
  const names = gear.value.weights;
  const [a, b] = [BURDEN[now], BURDEN[then ?? now]];
  const line = (k: 'speed' | 'dash' | 'kicks' | 'hold', text: string) => (
    <li key={k} data-by={a[k] === b[k] ? undefined : b[k] > a[k] ? 'better' : 'worse'}>
      {text}
    </li>
  );
  return (
    <section class="bi-heft">
      <h3 class="ir-sub">{w.title}</h3>
      <p>
        <span class="bi-scale" aria-hidden="true">
          {(['light', 'medium', 'heavy'] as const).map((q) => (
            <i key={q} data-on={q === now || undefined} data-then={(then && q === then) || undefined} />
          ))}
        </span>
        <b class="ir-head">{names[now][0]}</b>
        {then && then !== now && <b class="ir-head bi-then">→ {names[then][0]}</b>}
      </p>
      <ul>
        {line('speed', w.speed(Math.round((b.speed - 1) * 100)))}
        {line('dash', w.dash(digits(b.dash)))}
        {line('kicks', w.kicks(b.kicks))}
        {line('hold', w.reach(digits(b.hold, 2)))}
        {b.firm && <li data-by={a.firm ? undefined : 'better'}>{w.firm}</li>}
      </ul>
    </section>
  );
};

/** The column at the left: what a hero is with everything they have, and what would change with the thing that is pointed at. */
export const Numbers = ({ g }: { g: Play }) => {
  const d = g.desk;
  const w = gear.value;
  const c = d.change.value;
  const [told, tell] = useState<RowId | null>(null);
  const by = new Map(c?.lines.map((l) => [l.id, l]));
  let last = '';
  return (
    <div class="bi-numbers" role="group" aria-label={bags.value.numbers}>
      <Heft now={g.heft.value} then={c?.weight?.then ?? null} />
      <dl>
        {sheet(d.who.value).map((r) => {
          const t = rowText(w, r);
          const l = by.get(r.id);
          const head = r.group !== last && (last = r.group);
          const say = l && changeText(w, l);
          return (
            <>
              {head && (
                <div key={head} class="bi-group" role="presentation">
                  <dt class="ir-sub">{w.groups[r.group]}</dt>
                </div>
              )}
              <div key={r.id} class="bi-row" title={t.help} data-by={say ? (say.better ? 'better' : 'worse') : undefined} data-told={told === r.id || undefined} onClick={() => tell(told === r.id ? null : r.id)}>
                <dt>{t.name}</dt>
                <dd class="ir-num">
                  {say && <By better={say.better}>{say.value}</By>}
                  {t.value}
                </dd>
                {told === r.id && <dd class="bi-help">{t.help}</dd>}
              </div>
            </>
          );
        })}
      </dl>
    </div>
  );
};
