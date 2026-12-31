import type { ChaosCard } from '../realm/types';
import { world } from '../words/now';
import { worldText } from '../words/world';
import type { WeatherId } from '../world/weather';
import type { Play } from './play';

/** What comes over a land without being asked: the weather, a card of the Deck of Chaos, something on the endless road. */

const SKY: Record<WeatherId | 'free', string> = {
  // Whatever comes: a circle, half of it dark.
  free: 'M12 2.500A9.500 9.500 0 1 0 12 21.500 9.500 9.500 0 1 0 12 2.500ZM12 4.700V19.300A7.300 7.300 0 0 1 12 4.700Z',
  // The moon in a clear night, a cloud with a stroke of lightning, a cloud out of which ash falls.
  clear: 'M14.800 2.500C9 3.200 5 7.300 5 12.300 5 17.500 9.300 21.500 14.500 21.500 16.800 21.500 18.700 20.800 20.200 19.600 14.500 19.800 10.500 16.300 10.500 11.300 10.500 7.600 12.200 4.500 14.800 2.500ZM18 5L19 7.500 21.500 8.500 19 9.500 18 12 17 9.500 14.500 8.500 17 7.500Z',
  storm: 'M7 14.500C4 14.500 2 12.700 2 10.200 2 8 3.700 6.300 6 6.100 7 3.800 9.200 2.500 11.800 2.500 15.200 2.500 17.800 4.700 18.300 7.800 20.500 8 22 9.400 22 11.300 22 13.200 20.500 14.500 18.300 14.500H15.500L16.500 11.800H12L9 16.300H11.500L9.500 22 16 14.500Z',
  ash: 'M6.500 12.500C3.800 12.500 2 10.900 2 8.700 2 6.700 3.600 5.200 5.700 5 6.700 3 8.900 1.800 11.500 1.800 14.900 1.800 17.500 3.800 18 6.500 20.400 6.600 22 7.800 22 9.500 22 11.300 20.500 12.500 18.200 12.500ZM5.500 15L7 16.500 5.500 18 4 16.500ZM11.500 14.500L13 16 11.500 17.500 10 16ZM18 15L19.500 16.500 18 18 16.500 16.500ZM8.500 19L10 20.500 8.500 22 7 20.500ZM15 18.800L16.500 20.300 15 21.800 13.500 20.300Z',
};
export const SkyIcon = ({ id }: { id: WeatherId | null }) => (
  <svg class="va-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path fill-rule="evenodd" d={SKY[id ?? 'free']} />
  </svg>
);
export const Sky = ({ g }: { g: Play }) => {
  const id = g.watch.weather.value;
  const [name, text] = world.value.weathers[id];
  return (
    <span class="hx-sky" data-sky={id} role="img" aria-label={name} title={`${name}. ${worldText(text)}`}>
      <SkyIcon id={id} />
    </span>
  );
};

/** Signs of the four cards: two more, back again, skipped, and everything at once. */
export const Chaos = ({ id }: { id: ChaosCard }) =>
  id === 'plus' ? (
    <b class="hx-two" aria-hidden="true">
      +2
    </b>
  ) : (
    <svg class="va-icon" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
      {id === 'reverse' ? (
        <path d="M9 21C9 13 15 8 23 8H28V2L41 12 28 22V16H23C19 16 17 18 17 21V25L9 30ZM39 27C39 35 33 40 25 40H20V46L7 36 20 26V32H25C29 32 31 30 31 27V23L39 18Z" />
      ) : id === 'skip' ? (
        <path fill-rule="evenodd" d="M24 4A20 20 0 1 0 24 44 20 20 0 1 0 24 4ZM24 10C27 10 29.800 10.900 32 12.500L12.500 32C10.900 29.800 10 27 10 24 10 16.300 16.300 10 24 10ZM35.500 16C37.100 18.200 38 21 38 24 38 31.700 31.700 38 24 38 21 38 18.200 37.100 16 35.500Z" />
      ) : (
        <path d="M24 3L33 14 24 22 15 14ZM45 24L34 33 26 24 34 15ZM24 45L15 34 24 26 33 34ZM3 24L14 15 22 24 14 33Z" />
      )}
    </svg>
  );

/** A card of the Deck of Chaos turns over at the top, says what it does, and then only its sign is left until its thirty seconds are over. */
export const Omens = ({ g }: { g: Play }) => {
  const flip = g.watch.flip.value;
  const event = g.watch.event.value;
  const w = world.value;
  return (
    <>
      {flip && (
        <div class="hx-flip" data-told={flip.told || undefined} key={flip.card} role="status">
          <span class="hx-chaos ir-plate">
            <Chaos id={flip.card} />
          </span>
          <div>
            {/* On this one the sign is the name. */}
            {flip.card !== 'plus' && <b class="ir-head">{w.cards[flip.card][0]}</b>}
            {!flip.told && <p>{worldText(w.cards[flip.card][1])}</p>}
            <i ref={g.ref('w-open')} />
          </div>
        </div>
      )}
      {event && (
        <p class="hx-event" data-s={event.s} role="status">
          {event.told ? w.events[event.what].name : w.events[event.what][event.s]}
          {event.left > 0 && <b>{event.left}</b>}
        </p>
      )}
    </>
  );
};
