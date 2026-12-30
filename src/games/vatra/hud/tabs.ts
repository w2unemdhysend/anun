import { signal } from '@preact/signals';

export const TABS = ['forge', 'codex', 'mastery', 'backup'] as const;
export type Tab = (typeof TABS)[number];
/** Which page of the book is open. It stays where one left it. */
export const tab = signal<Tab>('forge');
