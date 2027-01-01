# The record of a player

Everything that stays when a run is over: ash, stones, improvements, bests, the codex, rewards. One record per browser.

| File | What is in it |
| :-- | :-- |
| `forge.ts` | The record (`Ledger`), the ten improvements, prices, mastery, cleaning and merging. Pure functions, nothing is changed in place |
| `haul.ts` | `Haul`: what one player brings home. `bringHome()` puts it into the record and says what is new |
| `rewards.ts` | At what point VATRA gives something for the ADUN.io profile |
| `codex.ts` | The pages of the fourteen lands, taken straight from the rules of each land |
| `store.ts` | IndexedDB with plain text and memory behind it, and the `.adun` file |
| `live.ts` | The record on the page: a signal and the few functions that may change it |

Words: `words/forge.ts` (`forgeWords`, a signal in the language that is on) and `words/fresh.ts` (`freshLine`). Names of lands, foes and classes come from `hall` in `words/now.ts`, those of items from `words/items.ts`.

## For the pages (HUD)

Read, from `live.ts`:

- `ledger.value`: the record. `ready.value` is false for the first moments, until the disk has answered; before that only ash and stones are in it.

Call, from `live.ts`:

- `buyPassive(id)`: false when there is not enough ash or no level above.
- `unlockAll(on)`: every improvement at the top, every page open. While it is on, bests, mastery and rewards stand still. It can be turned off again.
- After either of the two: `party.refit()`, so that the host knows the new levels.
- `exportForge()`: `{ name, blob }` for a download.
- `readForge(text)`: what is in a file. Throws a `BundleError` whose `reason` is `foreign`, `damaged` or `newer`; the words are `file.foreign`, `file.damaged`, `file.newer`. Nothing has changed yet.
- `takeForge(theirs, 'merge' | 'replace')`: after the question. Merging keeps the better of both and is the button that comes first; replacing needs a second press. The third button is `file.cancel`.

The page of the forge, one row for each of `PASSIVE_IDS`:

```ts
const w = forgeWords.value;
const l = ledger.value;
const level = levelsOf(l)[id] ?? 0; // the top one while everything is unlocked
const top = PASSIVES[id].cost.length;
const price = costOf(l, id); // null at the top
const now = level ? w.passives[id][1](givesOf(id, level)) : '';
const next = price === null ? w.top : w.passives[id][1](givesOf(id, level + 1));
const canBuy = price !== null && l.bag.ash >= price;
```

The codex: `pagesOf(l)` gives fourteen pages `{ id, known, log, foes, master, hazards, from }`. A page that is not `known` shows its name, `codex.closed` and nothing else. `log` is what somebody has done there (`first` as a day, `runs`, `won`, `foes`, `masters`, `best` in seconds or 0, `tier`) and null for a page that is only open because everything is unlocked. `w.lands[id]` is the text, `w.hazards[h]` a name and a line. `trophies(l)` lists all masters with how often they fell, `l.items` the items ever found with their number.

Mastery: `mastery(l, cls)` is 0 to 3. `w.mastery.how[n]` says how to get the next step, `w.masteries[cls]` is the title of the last one. All classes can be played from the start.

Rewards: `REWARDS` in order, `l.won` holds those that were given, `w.rewards[id]` has the title and the way to it. The rewards themselves (titles, frames, a card back) lie in the profile of ADUN.io, `w.reward.where` says so.

The end of a run: `hud/play.ts` calls `takeHome(haul)` and keeps what comes back in its summary as `fresh`, the most telling one first. `freshLine(n, lang.value)` from `words/fresh.ts` makes a line of each. Five or six are enough on a phone; skip empty ones.

## For the run (MODES)

- Levels travel, never what they do: `levelsOf(ledger.peek())` is what a player tells the host. The host reads them with `cleanLevels(raw)` and turns them into `boonsOf(levels)`. `together(all)` is what a party shares: souls add up, free chests are those of the player who has most.
- `takeHome(haul)` once for each run, whichever way it ended. The numbers in a haul are the ones to add. Whoever calls it must not add ash or stones to the satchel during the run, or they count twice.
- `haul.tier` is the highest tier whose master fell in this run. It counts for a lost run too.

## Where it is kept

`adun.vatra.satchel` in localStorage stays what it was: ash, stones and settings, written at once, so an older version of the page still finds them. The rest is one entry `ledger` in the IndexedDB database `adun-vatra`, written 0.4 s after the last change. When a page is closed the record also goes into `adun.vatra.ledger` as text and is put on the shelf the next time. Two open tabs: the better of both stays.

The hub counts the rewards by itself: `live.ts` raises `stats.vatra` (0 to 3) of the profile, and the medal `vatra` with everything that hangs on it follows from there (`src/profile/medals.ts`, `src/profile/cosmetics.ts`). A new reward is a line in `REWARDS`, a goal of that medal and an entry in `cosmetics.ts`.
