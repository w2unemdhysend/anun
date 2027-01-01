import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../../../../audio/sfx';
import { screen } from '../../../../app/state';
import { Btn, Drop } from '../../../../ui/bits';
import { Icon } from '../../../../ui/icons';
import type { OwnTemplate } from '../../meme';
import { dropPack, editPack, MAX_ITEMS, MAX_NAME, MAX_PACKS, ownPacks, type OwnPack } from '../../own';
import { ENDINGS } from '../../packfile';
import { tx } from '../../state';
import { PlaceEditor } from './PlaceEditor';
import { shift } from './places';
import { itemId, packId, question } from './room';
import { Sign, SignBtn } from './signs';
import { addFiles, arrived, busy, exportPack, isPackFile, newPack, openPack, packBy, troubles } from './supply';
import { Thumb, useLive, useSample } from './Thumb';

const nameOf = (p: OwnPack): string => p.name || tx.value.setup.own.unnamed;
/** The pack whose name waits to be written, because it has just been made. */
let unnamed: string | null = null;

/** Takes whatever was dropped, pasted or chosen. Pictures without a pack get a new one. */
async function take(list: readonly File[], into: string | null): Promise<void> {
  if (!list.length) return;
  const packs = list.filter(isPackFile);
  const pictures = list.filter((f) => !isPackFile(f));
  for (const file of packs) {
    const id = await openPack(file, tx.peek().setup.own.unnamed);
    if (!id) sfx.deny();
    else if (!pictures.length) [packId.value, itemId.value] = [id, null];
  }
  if (!pictures.length) return;
  const id = into ?? (await newPack(tx.peek().workshop.packs.fresh));
  if (!id) return sfx.deny();
  [packId.value, itemId.value] = [id, null];
  await addFiles(id, pictures);
}

/* ------------------------------------------------------------ what is going on */

/** The picture that is being prepared, and what could not be added. */
const News = () => {
  const tr = tx.value.workshop.packs;
  const [now, bad, here] = [busy.value, troubles.value, arrived.value];
  if (!now && !bad.length && !here) return null;
  return (
    <div class="ws-news" role="status">
      {now && (
        <p class="ws-busy">
          <span>{tr.working(now.n, now.of)}</span>
          <i style={{ '--k': (now.n - 1 + now.k) / now.of }} />
        </p>
      )}
      {here && <p class="ws-good">{tr.opened(here.name)}</p>}
      {here && here.lost > 0 && <p class="bad">{tr.lost(here.lost)}</p>}
      {bad.map(({ file, why }) => (
        <p key={file + why} class="bad">
          {file && <b>{file}: </b>}
          {tr.faults[why]}
        </p>
      ))}
      {!now && (
        <Btn
          tone="ink"
          cls="square small"
          icon="close"
          label={tr.hide}
          onClick={() => {
            troubles.value = [];
            arrived.value = null;
          }}
        />
      )}
    </div>
  );
};

/* ------------------------------------------------------------ all packs */

const Card = ({ p }: { p: OwnPack }) => {
  const [live, on] = useLive();
  return (
    <button type="button" class="ws-card" {...on} onClick={() => (packId.value = p.id)}>
      <span class={`ws-cover n${Math.min(4, p.items.length)}`}>
        {p.items.slice(0, 4).map((t) => (
          <Thumb key={t.id} info={t} moving={live} label="" />
        ))}
        {!p.items.length && <Sign of="album" size={40} />}
      </span>
      <b>{nameOf(p)}</b>
      <small>{p.items.length ? tx.value.workshop.packs.count(p.items.length, p.items.filter((t) => t.ms).length) : tx.value.workshop.packs.empty}</small>
    </button>
  );
};

const List = () => {
  const tr = tx.value.workshop.packs;
  const file = useRef<HTMLInputElement>(null);
  const full = ownPacks.value.length >= MAX_PACKS;
  const create = async (): Promise<void> => {
    const id = await newPack(tr.fresh);
    if (!id) return sfx.deny();
    unnamed = id;
    packId.value = id;
  };
  return (
    <div class="ws-scroll">
      <p class="ws-note">{tr.note}</p>
      {screen.value === 'lobby' && (
        <p class="ws-note ws-inrules">
          <Icon name="people" size={20} />
          {tr.lobby(tx.value.setup.own.name)}
        </p>
      )}
      <News />
      <div class="ws-cards">
        <button type="button" class="ws-card fresh" disabled={full} onClick={() => void create()}>
          <span class="ws-cover">
            <Icon name="plus" size={42} />
          </span>
          <b>{tr.create}</b>
          <small>{full ? tr.limit(MAX_PACKS) : tr.createText}</small>
        </button>
        {ownPacks.value.map((p) => (
          <Card key={p.id} p={p} />
        ))}
        <button type="button" class="ws-card fresh" disabled={full} onClick={() => file.current?.click()}>
          <span class="ws-cover">
            <Sign of="folder" size={42} />
          </span>
          <b>{tr.load}</b>
          <small>{tr.loadText}</small>
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept={`${ENDINGS.join()},application/json`}
        hidden
        onChange={(e) => {
          const el = e.currentTarget;
          const [f] = [...(el.files ?? [])];
          el.value = '';
          // Some phones give the file another ending. What is chosen here is meant to be a pack.
          if (f) void openPack(f, tx.peek().setup.own.unnamed).then((id) => (id ? (packId.value = id) : sfx.deny()));
        }}
      />
    </div>
  );
};

/* ------------------------------------------------------------ one pack */

const Item = ({ pack, t, n }: { pack: OwnPack; t: OwnTemplate; n: number }) => {
  const tr = tx.value.workshop.packs;
  const [live, on] = useLive();
  const sample = useSample(t, tx.value.workshop.places.samples);
  const move = (step: 1 | -1) => (): void => void editPack(pack.id, (p) => ({ ...p, items: shift(p.items, p.items.find((o) => o.id === t.id)!, step) }));
  const drop = (): void => {
    question.value = {
      title: tr.dropItemAsk,
      text: tr.dropItemText,
      yes: tr.dropYes,
      run: () => void editPack(pack.id, (p) => ({ ...p, items: p.items.filter((o) => o.id !== t.id) })),
    };
  };
  return (
    <li>
      <button type="button" class="ws-item" aria-label={tr.places(n)} title={tr.places(n)} {...on} onClick={() => (itemId.value = t.id)}>
        <Thumb info={t} meme={sample} moving={live} label="" />
      </button>
      <span>
        <SignBtn of="left" disabled={n === 1} label={tr.earlier(n)} onClick={move(-1)} />
        <SignBtn of="right" disabled={n === pack.items.length} label={tr.later(n)} onClick={move(1)} />
        <SignBtn of="pencil" label={tr.places(n)} onClick={() => (itemId.value = t.id)} />
        <SignBtn of="trash" label={tr.dropItem(n)} onClick={drop} />
      </span>
    </li>
  );
};

const NameField = ({ pack }: { pack: OwnPack }) => {
  const tr = tx.value.workshop.packs;
  const ref = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(pack.name);
  useEffect(() => {
    if (unnamed !== pack.id) return;
    unnamed = null;
    ref.current?.select();
  }, []);
  // The last letters are saved even when the field is left by closing everything.
  const latest = useRef(name);
  const save = (): void => {
    const text = latest.current.trim();
    if (text !== packBy(pack.id)?.name && packBy(pack.id)) void editPack(pack.id, (p) => ({ ...p, name: text }));
  };
  useEffect(() => save, []);
  return (
    <input
      ref={ref}
      class="ws-name"
      value={name}
      maxLength={MAX_NAME}
      placeholder={tx.value.setup.own.unnamed}
      aria-label={tr.name}
      spellcheck={false}
      autocomplete="off"
      onInput={(e) => setName((latest.current = e.currentTarget.value))}
      onBlur={save}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
};

const Pack = ({ pack }: { pack: OwnPack }) => {
  const tr = tx.value.workshop.packs;
  const drop = (): void => {
    question.value = {
      title: tr.dropAsk(nameOf(pack)),
      text: tr.dropText,
      yes: tr.dropYes,
      run: () => {
        packId.value = null;
        void dropPack(pack.id);
      },
    };
  };
  const full = pack.items.length >= MAX_ITEMS;
  return (
    <div class="ws-scroll">
      <div class="ws-head">
        <NameField key={pack.id} pack={pack} />
        <small>{tr.count(pack.items.length, pack.items.filter((t) => t.ms).length)}</small>
        <Btn tone="ink" icon="save" disabled={!pack.items.length} onClick={() => void exportPack(pack)}>
          {tr.file}
        </Btn>
        <SignBtn of="trash" label={tr.drop} onClick={drop} />
      </div>
      {full ? (
        <p class="ws-note">{tr.full(MAX_ITEMS)}</p>
      ) : (
        <Drop accept="image/*,video/*" multiple cls={`ws-drop ${pack.items.length ? '' : 'large'}`} label={tr.add} onFiles={(list) => void take(list, pack.id)}>
          <Sign of="album" size={34} />
          <b>{tr.add}</b>
          <small>{tr.addText}</small>
        </Drop>
      )}
      <News />
      <ul class="ws-items">
        {pack.items.map((t, i) => (
          <Item key={t.id} pack={pack} t={t} n={i + 1} />
        ))}
      </ul>
      <p class="ws-note">{tr.note}</p>
    </div>
  );
};

/** Own packs: a list of them, one of them, and the places for words on one of its pictures. */
export const Packs = () => {
  const [over, setOver] = useState(false);
  const pack = packBy(packId.value);
  const info = pack?.items.find((t) => t.id === itemId.value);
  useEffect(() => {
    const paste = (e: ClipboardEvent): void => {
      const list = [...(e.clipboardData?.files ?? [])];
      if (!list.length || question.peek()) return;
      e.preventDefault();
      void take(list, packId.peek());
    };
    addEventListener('paste', paste);
    return () => removeEventListener('paste', paste);
  }, []);
  return (
    <div
      class={`ws-packs ${over ? 'over' : ''}`}
      onDragOverCapture={(e) => e.dataTransfer?.types.includes('Files') && setOver(true)}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => e.currentTarget.contains(e.relatedTarget as Node | null) || setOver(false)}
      onDropCapture={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        void take([...(e.dataTransfer?.files ?? [])], pack?.id ?? null);
      }}
    >
      {pack && info ? <PlaceEditor key={info.id} pack={pack} info={info} /> : pack ? <Pack key={pack.id} pack={pack} /> : <List />}
      {over && (
        <p class="ws-here" aria-hidden="true">
          {tx.value.workshop.packs.here}
        </p>
      )}
    </div>
  );
};
