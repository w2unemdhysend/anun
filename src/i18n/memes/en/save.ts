import type { save as uk } from '../uk/save';

export const save: typeof uk = {
  open: 'Save the meme',
  download: 'Download',
  acts: { png: 'Picture', gif: 'GIF', video: 'Video', copy: 'Copy', share: 'Share', keep: 'To album' },
  tips: {
    png: 'Download the picture',
    gif: 'Download the GIF',
    video: 'Download the video. Recording takes a few seconds',
    copy: 'Copy the picture',
    share: 'Send it to another app',
    keep: 'Keep the meme in the album of this browser',
  },
  percent: (n) => `${n}%`,
  done: 'Done',
  kept: 'In album',
  failed: 'Didn’t work',
  again: 'Press again',
  shownOnly: 'Imgflip only lets others show this GIF, so it cannot be saved as a file. You can keep the meme in the album.',
};
