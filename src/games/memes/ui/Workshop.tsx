import { useEffect, useRef } from 'preact/hooks';
import { back } from '../../../app/nav';
import { t } from '../../../app/settings';
import { workshop, type WorkshopTab } from '../../../app/state';
import { Btn } from '../../../ui/bits';
import { Icon } from '../../../ui/icons';
import { loadOwn } from '../own';
import { tx } from '../state';
import { Album } from './workshop/Album';
import { Ask } from './workshop/Ask';
import { Make } from './workshop/Make';
import { Packs } from './workshop/Packs';
import { forged, itemId, openId, packId, question, work } from './workshop/room';
import { Sign } from './workshop/signs';

const TABS: { id: WorkshopTab; sign: () => preact.JSX.Element }[] = [
  { id: 'make', sign: () => <Icon name="anvil" size={20} /> },
  { id: 'packs', sign: () => <Icon name="pack" size={20} /> },
  { id: 'album', sign: () => <Sign of="album" size={20} /> },
];

const Room = () => {
  const tab = workshop.value!;
  const tr = tx.value.workshop;
  const root = useRef<HTMLDivElement>(null);
  /** Whether something is open on the page. */
  const deep = tab === 'make' ? !!work.value : tab === 'packs' ? !!packId.value : !!openId.value;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    root.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  // What was in focus is gone together with its page: the keyboard goes on from the new one.
  const page = `${tab} ${work.value?.info.id} ${!!forged.value} ${packId.value} ${itemId.value} ${openId.value}`;
  useEffect(() => {
    if (!root.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true });
  }, [page, question.value]);
  return (
    <div class={`workshop ${deep ? 'deep' : ''}`} role="dialog" aria-modal="true" aria-label={tr.title} tabIndex={-1} ref={root}>
      <header class="ws-top">
        <Btn tone="ink" cls="square" icon="back" label={t.value.common.back} onClick={() => back(() => {})} />
        <h2>
          <span>{tr.title}</span>
          {/* A phone has no room for the tabs then: the name of the page takes the place of the workshop's. */}
          {deep && <b>{tab === 'packs' && itemId.value ? tr.places.title : tr.tabs[tab]}</b>}
        </h2>
        <nav class="tabs" role="tablist">
          {TABS.map(({ id, sign: S }) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} class={tab === id ? 'on' : ''} onClick={() => (workshop.value = id)}>
              <S />
              <span>{tr.tabs[id]}</span>
            </button>
          ))}
        </nav>
        <Btn tone="ink" cls="square ws-close" icon="close" label={tr.close} onClick={() => (workshop.value = null)} />
      </header>
      <div class="ws-page" role="tabpanel">
        {tab === 'make' && <Make />}
        {tab === 'packs' && <Packs />}
        {tab === 'album' && <Album />}
      </div>
      <Ask />
    </div>
  );
};

/** The workshop lies over the menu or the lobby while it is open. */
export const Workshop = () => {
  useEffect(() => void loadOwn(), []);
  return workshop.value ? <Room /> : null;
};
