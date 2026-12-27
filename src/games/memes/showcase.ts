import { FORGES } from '../../profile/design';
import type { Meme } from './meme';

/**
 * What is forged in the main menu. There is not a single letter in any of these, in no frame of the GIFs either: the menu is
 * read in two languages, and the words of a meme are what the players write themselves. Look at a picture before adding it.
 */
export const SHOWCASE = [
  'doge',
  'grumpy-cat',
  'cheems',
  'i-can-has-cheezburger',
  'confession-bear',
  'awkward-moment-seal',
  'laughing-lizard',
  'unpopular-opinion-puffin',
  'sarcastic-bear',
  'sealed-fate',
  'skeptical-snake',
  'seal-of-approval',
  'at-least-you-tried',
  'persian-cat-room-guardian',
  'i-have-no-idea-what-im-doing',
  'foul-bachelor-frog',
  'evil-kermit',
  'mocking-spongebob',
  'imagination-spongebob',
  'squidward-window',
  'megamind-peeking',
  'everything-the-light-touches-is',
  'philosoraptor',
  'success-kid',
  'waiting-skeleton',
  'star-wars-yoda',
  'futurama-fry',
  'socially-awkward-penguin',
  'im-going-to-build-my-own-theme-p',
  'forever-alone',
  'grandma-finds-the-internet',
  'g-typing-kitty',
  'g-screaming-marmot',
  'g-black-cat-zoning-out',
  'g-dancing-raccoon',
  'g-crab-rave',
  'g-dancing-monkeys',
  'g-kirby-eating',
  'g-elmo-in-flames',
  'g-spongebob-searching',
  'g-bob-and-the-jello',
  'g-shrek-running',
  'g-shrek-smirks',
  'g-chef-skinner-reads-a-letter',
  'g-homer-backs-into-the-bush',
  'g-lizard-button',
  'this-is-fine-gif',
  'futurama-fry-gif',
  'g-burning-money',
  'g-travolta-on-white',
  'g-eating-popcorn',
] as const;

/** The type case puts letters where the picture is going to be, so it is not for the menu. */
export const SHOW_WAYS = FORGES.filter((id) => id !== 'letterpress');

/** The picture alone. */
export const bare = (id: string): Meme => ({ tpl: id, sheet: 'over', boxes: [] });
