import type { MedalId, Tier } from '../profile/medals';

/**
 * A medal is an enamel pin with a shape of its own: bare copper, nickel with the one colour of its track, or gold with
 * all of them. One that has not been earned is an empty cast. Modelled and photographed by tools/medals.
 */
export const medalFile = (id: MedalId, tier: Tier | 0): string => `medals/${id}-${tier}.webp`;

export const MedalArt = ({ id, tier, size = 64 }: { id: MedalId; tier: Tier | 0; size?: number }) => (
  <img class={`medal-art t${tier}`} src={import.meta.env.BASE_URL + medalFile(id, tier)} width={size} height={size} alt="" loading="lazy" decoding="async" draggable={false} />
);
