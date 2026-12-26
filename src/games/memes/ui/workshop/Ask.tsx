import { t } from '../../../../app/settings';
import { Btn, Panel } from '../../../../ui/bits';
import { question } from './room';
import { SignBtn } from './signs';

/** A question before something is gone for good. */
export const Ask = () => {
  const q = question.value;
  if (!q) return null;
  const no = (): void => void (question.value = null);
  return (
    <Panel title={q.title} cls="slim ask-pack ws-ask" onClose={no}>
      <p>{q.text}</p>
      <div class="stack">
        <SignBtn
          of="trash"
          tone="red"
          onClick={() => {
            question.value = null;
            q.run();
          }}
        >
          {q.yes}
        </SignBtn>
        <Btn tone="paper" onClick={no}>
          {t.value.common.cancel}
        </Btn>
      </div>
    </Panel>
  );
};
