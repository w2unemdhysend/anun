import type { World } from './world.uk';

export const worldEn: World = {
  weathers: {
    clear: ['Clear evening', 'Nothing falls from the sky.'],
    storm: ['Storm', 'Rain soaks everybody under the open sky. Lightning does {0}% more to the wet, frost {1}% more, and fire {2}% less in the rain. Bolts hit the dead and heroes alike. A mark lights up on the ground before each one.'],
    ash: ['Falling ash', 'Rare things turn up {3}% more often. Shadow and void hit {4}% harder. The dead only notice you from close by.'],
  },
  cards: {
    plus: ['+2', 'A champion arrives, then one more. Rare things turn up more often.'],
    reverse: ['Reverse', 'You weigh next to nothing. Jump higher, fall slower.'],
    skip: ['Skip', 'Every ability is ready right now and comes back twice as fast.'],
    wild: ['Wild', 'Fire, ice, water and lightning fall around you. Step off the marks.'],
  },
  events: {
    runner: { name: 'Thief with a sack', begins: 'A ghost with a sack of gold is close by. Hit it before it gets away', won: 'You caught the thief. The sack is yours', lost: 'The thief got away' },
    beacon: { name: 'Storm beacon', begins: 'A cold beacon stands high up. Climb to it and hold out beside it', won: 'The beacon burns. The sky clears', lost: 'The beacon went out' },
  },
  holds: 'Stay by the beacon',
  next: 'Next card',
  altar: {
    weather: 'Weather',
    free: ['As it comes', 'Every land has its own weather.'],
    deck: ['Deck of Chaos', 'A card turns over every {5} seconds and counts for {6} seconds.'],
    sparks: (n) => `Table Sparks: ${n}`,
    lay: (n) => `Put in ${n} sparks`,
    take: 'Take the sparks back',
    poor: 'Matches in the other games of ANUN.io give Table Sparks, ANUN most of all.',
  },
};
