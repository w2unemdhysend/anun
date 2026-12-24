import { useState } from 'preact/hooks';
import { copyText } from '../app/clipboard';
import { t } from '../app/settings';
import { report } from '../app/trouble';
import { Btn } from './bits';

/** Puts everything worth knowing about a problem on the clipboard, for a friend to send on. */
export const ReportButton = () => {
  const tr = t.value.settings;
  const [copied, setCopied] = useState(false);
  /** Browsers inside other apps may refuse the clipboard. Then the text itself is there to be marked and copied. */
  const [text, setText] = useState('');
  const copy = async (): Promise<void> => {
    const made = report();
    if (!(await copyText(made))) return setText(made);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  if (text) return <textarea class="report" readOnly rows={6} value={text} aria-label={tr.report} onFocus={(e) => e.currentTarget.select()} />;
  return (
    <Btn tone="paper" icon={copied ? 'check' : 'report'} onClick={() => void copy()}>
      {copied ? tr.reportCopied : tr.reportCopy}
    </Btn>
  );
};
