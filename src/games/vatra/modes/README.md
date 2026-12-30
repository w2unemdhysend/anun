# Runs, modules and seals

A run is everything that goes along from place to place: level, items, souls, cards, ways, health, flasks, ash, stones, time (`run.ts`). A realm takes it (`Setup.run`) and gives it back (`realm.carry()`). A module decides what a place looks like, what there is to do in it and when it is over.

| File | What is in it |
| :-- | :-- |
| `run.ts` | `Run`, how it begins (`freshRun`, `setOut`), how it is read from the line (`readRun`) |
| `modules.ts`, `seals.ts` | Ids, what a seal does and how much more it brings |
| `intensity.ts` | One function: how hard it is, out of time, places, loops, players and seals |
| `course.ts` | `Course`: one place from its beginning to its end. `Now` is what everybody is told about it |
| `expedition.ts` `drift.ts` `arena.ts` `gauntlet.ts` `masters.ts` | The five modules. `night` has the plain course |
| `waves.ts` `hazards.ts` | Waves, and the ground that changes |
| `chaos.ts` `evolution.ts` | The two seals that need rules of their own |
| `onward.ts` `seam.ts` | Which place comes next, and the step over from one to the other |
| `haul.ts` | What somebody brings home |

Beside them: `world/streamer.ts` (the lands of a drift in their order), `maps/passage.ts` (its tunnels), `maps/grounds.ts` (places for arena, siege and masters), `stage/course.ts` (rings, light and dark), `words/modes.ts`.

## For the pages (HUD)

Read, from `realm`. A guest has the same numbers, four times a second.

- `course.now`:
  - `goal`: the line that says what to do is `modes.value.goals[goal]`. One of `seek` `reach` `master` `call` `hold` `wave` `pause` `cross` `leave`.
  - `wave`: the wave, or the number of the master in the row. `foes`: how many of the wave are left. `masters`: how many masters stand.
  - `left`: seconds until something begins by itself (a wave, stones closing the tunnel). 0: nothing does.
  - `charge` 0 to 1, `inside`, `living`: the ring of an arena, and who stands in it. In a drift `inside` counts those in the tunnel.
  - `x` `y` `z` `r`: the ring on the ground. `r` 0: there is none. In a siege it is the light that is left, outside of it one is hurt.
  - `hazard`: what is wrong with the ground now, `modes.value.hazards[hazard]` has a name and a line.
  - `segment`, `gate` (so many changes of land until the next master, 0: here), `next` (the land after this one).
- `ways`: portals that stand open, `{ id, kind, x, y, z }`, kind `home` `on` `loop` `beacon`. Names: `modes.value.ways`. Who stands in one and how long it still takes: `play.gate` (`at`, `kind`, `left`), from `hideout/gate.ts`.
- `place.device`: what one lays a hand on when `goal` is `call`; within 3.6 m (`HAND` in `arena.ts`) the button is `modes.value.call`. The key E does it already.
- `run`: `module`, `seals`, `loop`, `step`, `segments`, `lives`, `lands`, `foeItems`. The clock of the run is `run.time + time`.
- `heat`: how hard it is now (`hp`, `dmg`, `many`, `elite`, `loot`). `toll`: what this place has brought so far.
- `sealed('glass')`: whether a seal lies on this run.

News: `mode` (the numbers above), `sign` (one word: `called` `half` `charged` `wave` `cleared` `hazard` `master` `beacon` `ways` `cross` `land` `evolved` `dark`, with a number; `signText(w, what, n)` gives the line), `ways`, `evolve` (the item the dead have found).

Call, on `party`. Only the host is heard, a guest may call them without harm.

- `launch({ module, stone, seals, seed })`: whatever is left out comes from the altar. From the console: `vatra.party.launch({ module: 'arena', seed: 5 })`.
- `pass(kind)`: everybody goes through a portal of this kind. `travel(null)`: home, and half of the ash is lost.
- `lay(desk)`: what lies in the altar, `{ stone, module, seals, config, lit }`. Everybody sees it (`party.desk`).
- `refit()`: after something was bought at home.

At home, after a run: `play.sum` has `how` (`won` `lost` `left` `cut`), `haul` (ash, stones, tier, loop, segments, lands, items) and `fresh` (what the forge says is new).

Words of modules and seals: `modes.value.modules[id]`, `sealText(w, id)`, `sealWorth(id)` in percent.

## For whoever adds a module

1. The id in `modules.ts`, its words in `words/modes.uk.ts` and `.en.ts`, its picture in `hud/`.
2. A place: `ground()` in `onward.ts`. Everything in it comes from the order, never from the clock or `Math.random`.
3. A class out of `Course`, entered in `courses.ts`. `begin()` runs on both ends of the line, `rules()` only at the host, `glide()` on both ends for what moves by itself.
4. When it is won: `leave(at)`, which opens portals. A test from its beginning to its end in `__tests__/phase3-modes.test.ts`.
