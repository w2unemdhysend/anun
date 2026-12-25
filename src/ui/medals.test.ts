import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { MEDALS } from '../profile/medals';
import { medalFile } from './medals';

it('has a picture of every medal in every metal, and no strays', () => {
  const wanted = MEDALS.flatMap((m) => ([0, 1, 2, 3] as const).map((tier) => medalFile(m.id, tier).replace('medals/', '')));
  expect(readdirSync(resolve(import.meta.dirname, '../../public/medals')).sort()).toEqual(wanted.sort());
});
