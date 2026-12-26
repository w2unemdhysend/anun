import { lobby, pictures } from '../app/state';
import { Framed } from './frames';

/** Somebody at the table, by seat. `bare` leaves the frame off: over a word there is only room for the face. */
export const Face = ({ seat, bare = false }: { seat: number; bare?: boolean }) => {
  const s = lobby.value?.seats[seat];
  const frame = bare || !s ? 'none' : s.frame;
  return s ? (
    <span class={`face ${frame === 'none' ? '' : 'dressed'}`}>
      <Framed avatar={s.avatar} picture={pictures.value[s.id]} frame={frame} />
    </span>
  ) : null;
};
