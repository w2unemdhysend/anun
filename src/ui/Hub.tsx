import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../app/settings';
import { modal } from '../app/state';
import { CARTRIDGES } from '../games';
import { Btn, KeyHints, LangSwitch, SoundButton, ThemeButton } from './bits';
import { useCode } from './code';
import { Icon } from './icons';
import { furnished } from './journey';
import { ProfileCard } from './Profile';
import { Room } from './Room';
import { furnish, type Plan } from './roomPlan';

/** Somebody read a code out loud: into their room from the very first screen. */
const QuickJoin = () => {
  const tr = t.value;
  const { ready, join, field } = useCode();
  return (
    <form class="quick" onSubmit={join} title={tr.hub.quickHint}>
      <Icon name="link" size={19} />
      <input {...field} placeholder={tr.hub.quick} />
      <button type="submit" class="btn yellow" disabled={!ready}>
        <span>{tr.menu.join}</span>
      </button>
    </form>
  );
};

/** The first screen: a table with the cartridges of all games, the ones still being made too. */
export const Hub = () => {
  const tr = t.value;
  const page = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  useLayoutEffect(() => {
    const measure = (): void => {
      const { clientWidth: w, clientHeight: h } = page.current!;
      const pad = getComputedStyle(page.current!);
      // The keys are explained below the cartridges where there is a keyboard.
      const keys = page.current!.querySelector<HTMLElement>('.keyhints')?.offsetHeight ?? 0;
      if (w && h) setPlan(furnish(w, h, bar.current!.offsetTop + bar.current!.offsetHeight, parseFloat(pad.paddingBottom) + (keys ? keys + 10 : 2), CARTRIDGES.length));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(page.current!);
    watch.observe(bar.current!);
    return () => watch.disconnect();
  }, []);
  furnished.plan = plan;
  return (
    <main class="hub" ref={page}>
      {plan && <Room plan={plan} />}
      <header class="hub-top" ref={bar}>
        <ProfileCard />
        <QuickJoin />
        <div class="hub-tools">
          <LangSwitch />
          <ThemeButton />
          <SoundButton />
          <Btn tone="ink" cls="square" icon="gear" label={tr.menu.settings} onClick={() => (modal.value = 'settings')} />
        </div>
      </header>
      <KeyHints top />
    </main>
  );
};
