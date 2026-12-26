import { editor } from './editor';
import { save } from './save';
import { setup } from './setup';
import { show } from './show';
import { table } from './table';
import { workshop } from './workshop';

export const memes = { ...table, editor, show, setup, workshop, save };
