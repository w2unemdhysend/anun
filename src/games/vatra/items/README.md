# Items, cards and souls

What a run gives besides levels: 37 items that stack, 73 cards of which one is taken on every level, and souls to pay with.

| File | What is in it |
| :-- | :-- |
| `items.ts` | The items: grade, theme, what `n` of each do (`gains`), the hard ends (`LIMITS`), what foes may carry |
| `procChain.ts` | What one blow sets off, and how much of it one step may do |
| `cards.ts` | The cards, who can use which, and what is offered on a level |
| `fixtures.ts` | Where chests, printers, scrappers and stalls stand, worked out from the seed of a place |
| `economy.ts` | Souls, prices, using what stands there, choosing |

Words: `words/items.ts`. `stage/stands.ts` draws the stands with models that were there already.

## For the pages (HUD)

Read, from `realm`:

- `items`: `{ whetstone: 3, … }`, for the whole party. Shards are in it, too (`SHARDS`, `isShard(id)`). In the order of `ITEM_IDS`; `total(items)` counts them all.
- `souls`: what the party can spend. `keys`: so many chests open for nothing.
- `offers`: what somebody may choose from right now, `{ id, seat, of, list, left }`. The own ones: `offers.filter((o) => o.seat === party.seat)`. There can be two at once, a card and one of the others; show the first. `of` is
  - `'card'`: `list` holds three or four cards. The first one is taken after `left` seconds.
  - `'item'`: one item out of a chest, all of one grade (seal of command). The first one is taken after `left` seconds.
  - `'scrap'`: what goes onto the scrapper. Nothing happens by itself, and `-1` closes it.
- `hero.cards`: `{ edge: 2, … }`. `hero.ward > 0`: nothing hurts this hero for so many seconds, because it chooses.
- `fixtures`: `{ kind, x, y, z, turn, size, item, cost, set, used }`, for the map as well. What is `used` is empty.
- `ITEMS[id].grade`, `CARDS[id].grade`: `iron`, `silver`, `gold`, `ember`; `CARDS[id].most`: so often it can be taken. `ITEMS[id].look`: a picture of 64 points in words.
- `owing(realm, seat)`: levels for which this seat has chosen nothing yet.

Call:

- `party.patient = true`, once, as soon as the page can show the cards. Alone, the world then waits while an offer is open. Until somebody sets it, nothing waits and the first card is taken after 15 s. With friends nothing ever waits.
- `party.pick(offer.id, n)`: takes number `n` of the list. False when there is no such offer any more. On the page of a guest the offer goes when the host has answered.
- The key for use (`E`) goes through `controls`, as it did for the shrine.

The line beside the key, for whoever stands in front of something:

```ts
const q = canUse(realm, hero); // null: nothing within reach. The shrine comes first.
if (q) {
  const { f, cost, can } = q;
  const line =
    f.kind === 'scrapper' ? w.scrap
    : f.kind === 'printer' ? (can ? w.print(itemName(w, f.item!)) : w.needs)
    : !can ? w.poor(cost)
    : f.kind === 'chest' ? (cost ? w.open(cost) : w.unlock)
    : cost ? w.buy(itemName(w, f.item!), cost) : w.take(itemName(w, f.item!));
}
```

Words: `w` is `thingsUk` or `thingsEn`.

- `itemName(w, id)`, `itemText(w, id, n)`: the name, and what `n` of it do together, with the numbers in it.
- `w.cards[id][0]`, `cardText(w, id, n)`: the name of a card, and its line once one has `n` of it. In an offer `n` is `(hero.cards[id] ?? 0) + 1`.
- `w.grades[grade]`, `w.chests[size]`, `w.offer.card` and the rest of `w.offer` for the headings, the time and "you have so many".

News, for lines and sounds: `item` (`n` is 1 or -1, `how` says where from; `spent` means it broke instead of a hero), `print`, `scrap`, `offer`, `picked`, `card`, `souls`, `fixture` (number `i` is used up), `stand` (something new stands there).

## Rules worth knowing

- One blow has a weight from 0.2 (a tick of a beam) to 1 (a heavy blow). It multiplies every chance, and it gets smaller down the chain. No item goes off twice in one chain, and a chain ends after four steps.
- One step does at most 220 blows out of chains. What is over is added up and done in the next steps; nothing gets lost, only less of it is shown (90 a step).
- Prices grow with the health of the dead and with how many of them there are. What a master calls in a fight leaves a quarter of the souls.
- Only the host decides. A guest asks (`pick`, `use`) and hears the answer as news; whoever comes late gets everything at once.
