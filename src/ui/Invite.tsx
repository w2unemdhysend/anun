import { useMemo, useState } from 'preact/hooks';
import { qr } from '../app/qr';
import { copyInvite } from '../app/session';
import { t } from '../app/settings';
import { lobby } from '../app/state';
import { inviteUrl } from '../net/adapter';
import { Btn, Panel } from './bits';

/** Copies the invite link and says so on the button for a moment. A phone's header has only room for one word, or for the picture. */
export const InviteButton = ({ brief = false }: { brief?: boolean }) => {
  const tr = t.value.lobby;
  const [copied, setCopied] = useState(false);
  const copy = async (): Promise<void> => {
    if (!(await copyInvite())) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <Btn tone="yellow" icon={copied ? 'check' : 'link'} cls={`invite${brief ? ' brief' : ''}`} label={copied ? tr.copied : tr.invite} onClick={() => void copy()}>
      <span class="full">{copied ? tr.copied : tr.invite}</span>
      {brief && <span class="word">{copied ? tr.copiedShort : tr.inviteShort}</span>}
    </Btn>
  );
};

/** Dark on light in both themes, with the quiet edge of four squares that cameras look for. */
export const QrCode = ({ text, label }: { text: string; label: string }) => {
  const rows = useMemo(() => qr(text), [text]);
  if (!rows) return null;
  const n = rows.length + 8;
  const d = rows.flatMap((row, y) => [...row.map(Number).join('').matchAll(/1+/g)].map((run) => `M${run.index + 4} ${y + 4}h${run[0].length}v1h-${run[0].length}z`)).join('');
  return (
    <svg class="qr" viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shape-rendering="crispEdges">
      <path fill="#fff" d={`M0 0h${n}v${n}H0z`} />
      <path fill="#1a0a0d" d={d} />
    </svg>
  );
};

/** For whoever sits in the same room: a code for the camera, large enough to be read from across the table. */
export const InvitePanel = () => {
  const tr = t.value.lobby;
  const code = lobby.value?.code;
  if (!code) return null;
  return (
    <Panel title={tr.qrTitle} cls="slim invite-panel">
      <QrCode text={inviteUrl(code)} label={tr.showQr} />
      <div class="invite-words">
        <p>{tr.qrHint}</p>
        <p class="invite-code">
          <small>{tr.code}</small>
          <b>{code}</b>
        </p>
        <InviteButton />
      </div>
    </Panel>
  );
};
