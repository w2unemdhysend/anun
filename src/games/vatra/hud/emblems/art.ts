import type { CardId } from '../../items/cards';
import { ITEM_IDS, SHARDS, type ItemId, type ShardId } from '../../items/items';
import type { ModuleId, WayKind } from '../../modes/modules';
import type { SealId } from '../../modes/seals';
import type { PassiveId } from '../../progression/forge';
import { CARD_ART } from './cards';
import { ITEM_ART } from './items';
import { FIXTURE_ART, MARK_ART, MODULE_ART, PASSIVE_ART, SEAL_ART, WAY_ART, type FixtureId, type MarkId } from './signs';
import type { Art } from './tones';

/** Items and cards go by their own names, everything else says what family it belongs to. */
export type EmblemId = ItemId | ShardId | CardId | `seal:${SealId}` | `module:${ModuleId}` | `passive:${PassiveId}` | `fixture:${FixtureId}` | `way:${WayKind}` | `mark:${MarkId}`;

const FAMILIES: Record<string, Record<string, Art>> = { seal: SEAL_ART, module: MODULE_ART, passive: PASSIVE_ART, fixture: FIXTURE_ART, way: WAY_ART, mark: MARK_ART };
export function artOf(id: EmblemId): Art {
  const [family, name] = id.split(':');
  return (name ? FAMILIES[family!]?.[name] : (ITEM_ART[id as ItemId] ?? CARD_ART[id as CardId])) ?? MARK_ART.none;
}

/**
 * Painted pictures may take the place of the drawn ones: one file, public/textures/vatra/icons/items.webp. Eight in a
 * row, six rows, squares of 128 points with a clear ground, in the order of ITEM_IDS and then SHARDS (41 of 48 used).
 */
export const SHEET = { cols: 8, rows: 6, order: [...ITEM_IDS, ...SHARDS] as readonly string[] };
/** Where in the sheet a picture lies, as shares of what is left over. */
export function cellOf(id: string): { x: number; y: number } | null {
  const n = SHEET.order.indexOf(id);
  return n < 0 ? null : { x: (n % SHEET.cols) / (SHEET.cols - 1), y: Math.floor(n / SHEET.cols) / (SHEET.rows - 1) };
}
