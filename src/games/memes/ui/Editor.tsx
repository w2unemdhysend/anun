import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { MAX_BOXES, type Meme, type OwnTemplate } from '../meme';
import { Bench } from './editor/bench';
import { Field } from './editor/Field';
import { useKeys } from './editor/keys';
import { Stage } from './editor/Stage';
import { Tools } from './editor/Tools';

interface Props {
  info: OwnTemplate;
  meme: Meme;
  onChange(meme: Meme): void;
  /** So many pieces of text at the start belong to somebody else: they can be seen, not changed. */
  locked?: number;
  /** How many pieces of text there may be. */
  max?: number;
  /** Buttons of whoever uses the editor, next to its own. */
  children?: ComponentChildren;
}

/** A picture and everything that can be done with the words on it. It fills its place, which needs a height of its own. */
export const Editor = ({ info, meme, onChange, locked = 0, max = MAX_BOXES, children }: Props) => {
  const orders = { info, meme, onChange, locked, max };
  const root = useRef<HTMLDivElement>(null);
  const [bench] = useState(() => new Bench(orders));
  bench.take(orders);
  // Letters may have been set to another size to fit their place.
  useEffect(() => bench.tell(), [meme]);
  useKeys(bench, root);
  return (
    <div class="ed" ref={root}>
      <div class="ed-in">
        <Stage bench={bench} />
        <div class="ed-tools" data-plate>
          <Field bench={bench} />
          <Tools bench={bench}>{children}</Tools>
        </div>
      </div>
    </div>
  );
};
