import { computed } from '@preact/signals';
import { lang } from '../../../app/settings';
import { en } from './options.en';
import { uk } from './options.uk';

export type { Options } from './options.en';
/** The words of the two pages of settings, in the language that is on. */
export const options = computed(() => (lang.value === 'uk' ? uk : en));
