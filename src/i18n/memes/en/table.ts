import { pluralEn as plural } from '../../plural';
import type { table as uk } from '../uk/table';

export const table: typeof uk = {
  title: 'MemeForge',
  tagline: 'Write a funny caption for the picture',
  menu: {
    tagline: 'Caption pictures, show them to friends and rate them',
    solo: 'Workshop',
    soloHint: 'Make memes on your own, no clock and no scores',
    friendsHint: '2 to 12 players, everyone on their own screen',
  },
  errors: {
    wrongPhase: 'You cannot do that right now',
    noSwaps: 'No swaps left',
    foreign: 'That picture was not dealt to you',
    empty: 'Write something on the picture first',
    sent: 'Your meme is already sent',
    own: 'You cannot rate your own meme',
    badVote: 'A rating goes from 1 to 5',
  },
  note: {
    title: (rounds) => `${rounds} ${plural(rounds, 'round', 'rounds')}`,
    text: 'Only people play this one, no AI',
  },
  round: (n, of) => `Round ${n} of ${of}`,
  finale: 'Final round, double points',
  topic: 'Topic',
  ready: (n, of) => `Ready: ${n} of ${of}`,
  left: (s) => `${s} s`,
  noClock: 'The host moves on',
  gone: 'has left',
  lessons: {
    write: 'Write something funny right on the meme and press “Send” before time runs out',
    move: 'You can drag, stretch and turn the text right on the picture',
    rate: 'Ratings stay secret until everybody has voted. Then the author is shown, too',
  },
  start: 'To the forge!',
  lastRound: 'Last round',
  passed: 'Finish somebody’s meme',
  credit: { from: 'The memes are shown from', and: 'and', rest: 'The game does not store them. The rights belong to their authors.', picture: (site) => `Picture from ${site}` },
  showing: 'Time to show the memes',
  help: {
    items: [
      ['Goal', 'Write a caption your friends will laugh at.'],
      ['Picture', 'Everyone gets their own. If you do not like it, take another one: the button says how many swaps are left.'],
      ['Text', 'You can drag the text, turn it, make it larger, change its font and colour. The button “Add text” puts one more line on the picture.'],
      ['Time', 'When it is up, the game sends what has been written. An empty picture is not sent.'],
      ['Ratings', 'Memes are shown one by one, without names. Everyone gives from 1 (not funny) to 5 (crying with laughter), but not to their own meme.'],
      ['Points', 'A 1 is worth 0 points and a 5 is worth 1000. The meme gets the average. If somebody always rates lower or higher than the rest, the game evens that out a little.'],
      ['Modes', '“Topic”: everybody makes memes about the same thing. “Same for all”: everybody has the same picture. “Relay”: you start a meme, another player finishes it, and the points are split in half. “No ratings”: memes are only shown.'],
      ['Saving', 'You can download a meme as a picture, and a moving one as a GIF or a video too. Memes with some GIFs stay in the album only, because Imgflip only allows them to be shown.'],
    ],
    keyList: [
      ['1–5', 'give a rating'],
      ['Ctrl + Enter', 'send your meme'],
      ['Arrows', 'move the selected text or go to another meme'],
      ['Delete', 'remove the selected text'],
      ['M', 'sound'],
    ],
  },
};
