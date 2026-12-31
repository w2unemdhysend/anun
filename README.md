# ANUN.io

A party room for 2 to 12 friends that runs entirely in the browser. No server, no accounts: one player opens a room, sends the link, and everyone plays peer to peer. The room stays together while the host changes the game in it.

Four games are playable today: **ANUN**, a 3D card game, **SpyGrid**, a word game for teams of spies, **MemeForge**, where everybody writes on pictures and rates what the others wrote, and **VATRA**, 3D fights in fourteen lands for 1 to 4 heroes. One more cartridge, VoxRush, stands on the shelf marked "Coming soon". Guests can vote for it, but it has no rules yet and cannot be started.

The interface starts in English, with an instant `EN / UA` switch.

## Run it

Needs Node 22.12 or newer.

```bash
npm install
npm run dev      # development server
npm test         # rules, room and network tests
npm run build    # type check + static site in dist/
npm run preview  # serve the built site locally
npm run figma:export  # write figma-export/ again from the code
```

## Put it online for free (GitHub Pages)

1. Push this folder to a **public** GitHub repository, on the `main` (or `master`) branch. On the free plan Pages does not work for private ones.
2. In the repository open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push again, or start **Deploy to GitHub Pages** from the **Actions** tab.

The workflow in `.github/workflows/deploy.yml` tests, builds and publishes. All paths are relative (`base: './'`), so the site works at `username.github.io/repo/`, on a custom domain, or on any other static host: just upload `dist/`.

## Finding your way around

The site opens on the shelf of cartridges. Putting one in switches an old television off and on again, and the game's own main menu appears. An invite link skips all of this and leads straight into the room. Only somebody without a name is asked for one first.

ANUN's menu has six ways to go: **Play with bots** (1 to 11 rivals, three levels), **Play with friends**, **MyDesign**, **Profile and medals**, **How to play** and **Settings**, and **Eject cartridge** back to the shelf. SpyGrid's menu has the same ways to go. In MemeForge the first one opens the workshop: memes without a match, packs of your own and the album. Arrow keys choose, `Enter` opens, `Esc` goes back.

## How a game with friends works

- **Create a room** gives you a 6-character code and an invite link, `join#CODE`. The older form, `?room=CODE`, works too. For friends next to you, the button beside it shows the link as a QR code (`src/app/qr.ts`, no library).
- The host picks a cartridge on the shelf in the lobby. Everyone else sees the choice and its rules, and can vote for another game.
- After a match the results show **What next?** with every game. The host picks one and it starts at once, for the same people in the same seats. Guests press the game they would like, and everybody sees who wants what. The host can also take everybody back to the lobby. **Switch game** is in the in-game menu, too.
- The host's browser runs the game. Each guest receives only what that seat may see: in ANUN, their own hand; in SpyGrid, the colours of closed words go to captains only; in MemeForge, nobody learns who made a meme or how others rated it before the scores. The host's browser holds everything, so a curious host could look.
- **The room outlives its host.** If the host reloads, the room comes back and guests reconnect on their own. If the host's browser is gone for good, the others notice after about 14 seconds, agree on a new host within a few more, and play on with the same cards, scores and turn. The old host can come back through the same link as an ordinary player. This takes at least three people: with two, the game waits for the host for about a minute and then ends, because a single guest would otherwise have to hold a readable copy of the host's cards.
- A host who leaves through the menu passes the table on right away, with any number of people, and a bot plays in the empty seat. The new host has to keep the tab open now.
- A player who drops out keeps the seat and the cards, and a bot-like autopilot moves for them until they return. The game reconnects on its own for about a minute, and for as long as the device itself has no internet. After that, or after closing the tab, the same link in the same browser leads back to the same seat. A name alone never opens somebody's seat; it takes a secret that only that browser and the host know. In the lobby a place is kept for a minute.
- Opening the same player in a second tab moves the game there. The first tab says so and offers to take it back.
- A guest who joins a running game takes over a bot's seat, or that of somebody who left on purpose or has been gone for over a minute. In SpyGrid a late guest watches until the next match. In MemeForge there are no bots: a late guest gets a seat of their own and writes from the next round on, unless the host has switched that off.
- Empty seats can be filled with bots: Chill, Smart or Ruthless.
- Everyone in a room needs the same version of the site. After an update, friends with an old tab open have to refresh it.

### The score of the evening

Every finished match in a room counts, whatever the game: 3 points for the first place, 2 for the second, 1 for the third and nothing for the last. A team shares its place. MemeForge's mode without points does not count. Bots take places but have no line in the table, and people who leave and come back keep their points. The table opens from the results and from the lobby. When the host closes the evening, everybody sees the winner, and the next match starts a new count. The rules are in `src/net/night.ts`; they move to the next host together with the table.

### The first match

Somebody who has never played a game gets a few short tips right at the table: what fits, what the button is for, when to press ANUN! Each is shown once, and all of them end with that match. Profiles with matches behind them see none. **Settings → Tips at the table** switches them off or brings them back (`src/app/lessons.ts`, and a `lessons.ts` in every game that decides which tip suits the moment).

### On a phone

- **Vibration.** A phone shakes once when it is its player's turn. The switch is in **Settings**. Browsers on iPhones cannot do this, so the switch is not shown there.
- **An icon on the home screen.** Where the browser allows it, **Settings** has a button for it; on an iPhone it shows which menu to use. The game then opens without the address bar. On an iPhone that copy has a storage of its own, so the profile has to be moved with **Export profile** and **Import profile**. The description is `public/manifest.webmanifest`, the pictures are in `public/icons`.

### The network behind it

Connections use the free public PeerJS broker for the introduction and then go directly between browsers. When a direct connection does not open within four seconds (a VPN, some mobile operators, strict routers), the game switches by itself to a backup path: free public MQTT relays, `broker.hivemq.com` and `broker.emqx.io`. The second one drops what goes beyond ten messages a second, so it is only used when the first does not answer, and more slowly. Messages are encrypted end to end, so the relays only see random-looking data.

All of these are shared services with no uptime guarantee, and the relays are offered for testing and experiments, not for a large audience. For something sturdier, point the build at your own servers:

| Variable | Meaning |
| --- | --- |
| `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH`, `VITE_PEER_SECURE` | Your own [PeerServer](https://github.com/peers/peerjs-server) |
| `VITE_ICE_SERVERS` | JSON array of STUN/TURN servers |

A TURN server of your own makes the backup path rarely needed. On GitHub, put the JSON in a repository variable named `VITE_ICE_SERVERS` (**Settings → Secrets and variables → Actions → Variables**) and run the deploy again.

These values end up in the public site, so use only TURN credentials that are safe to expose.

## Dark and light

The interface follows the system theme and changes with it while the page is open. The button next to the sound key goes through System, Dark and Light, and the choice is kept in the browser. A short script in `index.html` sets the theme before anything is drawn, so a reload never flashes the wrong one.

All colours are variables in `src/theme.css`: one set per theme, and no other stylesheet asks which theme is on. Both themes stand on the same dark wine ground. Light makes the plates that lie on it cream: panels, cards, seats. Text has separate names for the two places, `--text-*` on plates and `--ground-*` on the ground. The 3D table keeps the colours of its arena in both.

## Figma

`figma-export/` holds colours, type and sizes as design tokens, every icon, card and picture as SVG, and a guide in English and Ukrainian. Opening the site with `?figma-kit=1` lays out all components and screens in both themes as plain layers, ready for the html.to.design plugin.

## MyDesign

The studio saves four designs. Each one is a mix of ten layers, and the lobby switches between them with one press.

| Layer | What there is |
| --- | --- |
| **Packs** | Sixteen ready-made looks, one for every arena and one in ink. A pack dresses the table after showing what will change |
| **Arenas** | Sixteen places, each with something moving around it. Four are not tables at all: a blanket in a forest glade, a stump by a campfire, a raft on a lake and a flying carpet |
| **Surroundings** | The plain dark, or an optional pixel world with people in it |
| **Piles** | Seven places for the deck and the played cards, or no deck at all. Only your own screen changes |
| **Cards** | Twelve decks and nineteen backs, with optional symbols for colour-blind players |
| **Effects** | Thirteen styles for special cards. Everybody sees their own choice |
| **Music** | Seven tunes, played by the browser from notes. There are no audio files |
| **Calls** | Six sounds and eight voices for `ANUN!`, with three takes of every voice. The whole table hears the caller's choice, and sees it: the word has six animations, or a new one each time. [Where the voices come from](public/voices/CREDITS.md) |
| **Forge** | Twenty ways to forge a finished meme, from an anvil to a dragon. Everybody sees the author's choice |

`Q` and `E` switch layers, `Z` opens the full-screen preview, `1` to `4` pick a saved design. The table in the preview is real: click a card to throw it. Locked things can be tried on before they are bought.

A tab that was opened before an update still understands the room: it sees a similar older card back and hears the usual call.

**Music** and **sound effects** have separate volumes and mute buttons in **Settings** and in the in-game menu.

## When something breaks

**Copy the report** is in **Settings**, in the in-game menu and in the window that says the connection is gone. It puts a text on the clipboard that a friend can send you: version, browser, screen, graphics chip and level, speed, rules, connection, and the last errors. Names and the room code are left out, and nothing is sent by itself (`src/app/report.ts`, `src/app/trouble.ts`).

## Glow and Eye-Comfort

All three controls are in **Settings** and in the in-game menu. They apply at once and are saved in the browser.

- **Glow intensity (0-100%)** scales the light of the table and the interface: lamps, neon, the turn ring, bloom and effects. It never touches the cards in your own hand. At 0% there is none, and the turn arrows stay solid.
- **Card Highlight Glow (Off, Subtle, Vivid)** is the light around the cards you can play. It is separate from the glow of the table. With every setting playable cards are raised, outlined and in full light, while the others step back into the shade.
- **Eye-Comfort Mode** dims the table and roughly halves the glow. It turns off shaking and flashes, softens the effects, replaces the television with a plain cross-fade, makes alerts steady, and shows emoji as one small picture near the sender. It starts switched on if the system asks for reduced motion and the player has not chosen yet.

### How hands are held and lit

A rival's cards stand on the cloth inside the rail and look at the middle of the table, so hands at the sides are seen at an angle, like at a real table. Each hand is a low arch whose outer cards curl a little back around its holder, and every card shows a slice of itself, so the cards can be counted at a glance. `src/scene/fan.ts` has the numbers: how far 1 to 25+ cards splay, curl and overlap. `layout.ts` finds the seats, the largest portraits and cards that fit the screen, with the portraits outside the rail and nothing touching. Under each hand lies a soft shadow (`ContactShade` in `effects.ts`) and, from High upwards, its reflection. Ultra-Lite draws at most 12 cards of a hand, spread over the full arch. Your own hand is an arc around a point under the screen (`planHand` in `layout.ts`).

Your hand takes its light from the table on the screen. `sceneLight()` in `src/scene/handLight.ts` reads the board (`boards.ts`, `palette.ts`) and the colour in play, and the card material uses it: coloured edges on every preset, a gradient from the lamp from **Balanced** up, and a sheen with reflections of the room on **High** and **Ultra**. The bloom of the table is masked out over these cards.

## Performance

**Settings → Performance**, also in the in-game menu. Every change applies at once, without leaving the match, and is saved in the browser.

| Preset | For | What is drawn |
| --- | --- | --- |
| **Auto** (default) | Everyone | Picks a level from the device's cores, memory and graphics chip, then follows the real frame rate (see below) |
| **Ultra-Lite** | Weak phones, saving battery | 0.75x resolution, 30 FPS, plain colours and the shortest shaders, no props, reflections, shadows or glass, 10 particles, 192-pixel cards |
| **Low** | Budget phones | 1x, 60 FPS, the full table in simple light, a painted sheen instead of reflections, a quarter of the particles, 256-pixel cards |
| **Balanced** | Most phones and laptops | Up to 1.25x, 60 FPS, physical materials with 512-pixel textures, a room reflected in them, a few props, one lamp that follows the colour in play, half of the particles |
| **High** | Good laptops, flagship phones | Up to 1.5x, no frame limit, 1024-pixel textures, lacquer, linen and foil, all props, shadows, half-size bloom, soft reflections on the table, 75% of the particles |
| **Ultra (AAA)** | Gaming PCs | Up to 2x, no frame limit, full bloom, crisp reflections, four live lamps, every particle, 512-pixel cards |

**Dynamic scaling** is on by default. When frames stay late it lowers the resolution of the table step by step, down to 0.65x, and raises it again when there is room. In Auto it may also move the whole level: down when a lower resolution does not help, up after a long calm stretch. A step up that causes trouble is taken back and tried again much later, so the picture does not flicker between two levels. From Low, Auto asks once before going to Ultra-Lite.

**Advanced tuning** overrides single options and turns the preset into **Custom**. The FPS counter is there too and does not change the preset. Nothing is drawn while the browser tab is hidden or an opaque screen covers the table. If the browser takes the graphics context away, the table rebuilds itself and the match goes on.

**Changing the arena** does not stop the picture. The next arena is set up behind the one on screen, one small piece after each frame: geometry, pictures, then shaders, which the browser translates on its own threads (`backstage` in `src/scene/arena.ts`, one `Site` per arena in `src/scene/site.ts`). When everything is ready the two are exchanged with a short dissolve. The last arenas stay in memory (3 on High and Ultra, 2 on Balanced, 1 below), and pointing at an arena in MyDesign already starts setting it up. The first table is built while the player still looks at the shelf. When the window or Full Screen changes the size, the finished table is stretched and cut to the new shape, without new shaders.

**The next visit** hardly needs the network. A service worker (`src/sw.ts`, with its rules in `src/app/shelf.ts`) keeps the files of the game in the browser. The page itself is always asked for anew, so a new version is played as soon as it is published, and a file is only taken from the store if its contents are those of the current build. On a fast connection that is not metered, textures, voices and stickers (about 14 MB) are fetched ahead after a few quiet seconds. It works in the built game only, not with `npm run dev`.

Levels and their exact numbers are in `src/perf/tiers.ts`, the first guess in `src/perf/device.ts`, the frame limiter in `src/perf/pace.ts` and dynamic scaling in `src/perf/scaler.ts`. Glow and Eye-Comfort work the same on every level. At 0% glow the bloom pass is skipped, and wood, metal and shadows stay.

## Tables and textures

Every arena is a real 3D table in a room of its own. `src/scene/boards.ts` says what each one is made of, `tabletop.ts` and `surface.ts` draw the playing surface, `furniture.ts` the rail and the floor, `diorama.ts` what stands around it, `rig.ts` the lamps, and `film.ts` the bloom and tone mapping. Cards keep their exact colours: tone mapping and bloom leave them out.

Lo-Fi Rainy Desk stands under an awning. One random number decides where and when each drop lands, so the falling streak, the splash and the ring in the puddle agree without any work for the processor (`src/scene/rain.ts`, `src/scene/wet.ts`). Ultra and High compute the puddles as a small field of waves on the graphics chip (`src/scene/water.ts`), Balanced draws rings, Low keeps the drops over a plain wet floor, and Ultra-Lite keeps the floor. One value for the strength of the rain (`src/scene/weather.ts`) drives the drops, the wind, the waves and the sound.

What stands around a table is made in code too: melted candles of several kinds of wax (`src/scene/wax.ts`), crystals with frost that creeps over the stone (`src/scene/ice.ts`), street lamps built from blocks as large as the pixels of the painted street (`src/scene/streetLamp.ts`, `src/scene/voxels.ts`), and smoke that drifts over the floor of the arenas that ask for it in `boards.ts` (`src/scene/smoke.ts`).

Pictures are in `public/textures/` and are loaded only for the arena and the preset that need them. A picture that does not arrive is replaced by one painted on the spot (`src/scene/synth.ts`), so a table is never black. Where everything comes from is written in [public/textures/CREDITS.md](public/textures/CREDITS.md). `scripts/textures.py` rebuilds the folder from the sources.

## Player profile

The card in the corner of the home screen and the lobby opens the profile. There is no sign-up: everything is saved in the browser as you play.

- **Overview.** Name, title, level, coins, showcase medal, medal completion and career statistics.
- **Look and stickers.** Your own photo or a built-in avatar, a frame, up to 16 stickers of your own, and what the keys `1` to `9` throw.
- **Medals.** 23 medals with three tiers each. Rounds, matches and medals pay XP and coins. Frames and most of the newer designs open at a level, or earlier for coins. Titles come with medals. **Unlock All Cosmetics (Sandbox)** opens everything at once.
- **Backup.** **Export profile** saves one `.anun` file, and **Import profile** restores it in another browser. Clearing the site's data in the browser deletes the profile, so keep a copy.

Friends in the room see your avatar, frame, title, level and medal. An uploaded sticker is reduced to 128 pixels and sent to each player once. After that every throw sends only its short ID. A sticker flies to a free place on the table, rocks there for a few seconds and peels off. The next one has to wait: 5 seconds, then 10, then 15, and from the beginning after half a minute of quiet. The host keeps to the same pause, so nobody can flood the table. **Settings → Hide peer-uploaded custom stickers** shows a neutral emoji instead.

Coins cannot be bought and have no value outside the game. Progress is counted in each player's own browser, so it is for fun and not protected from editing.

The interface starts in English. The `EN / UA` switch is on every screen, and the choice is saved.

## Bluemoji

All 108 emoji from [bluemoji.io](https://bluemoji.io/) are included in `public/bluemoji/`, in the original blue and exactly as the site serves them.

- **Throwing.** The emoji button opens the whole set. Keys `1` to `9` throw the first nine, or whatever you set in the profile.
- **Reactions.** The game shows an emoji by itself only at key moments: a called bluff, a penalty of 6 or more cards, and a win. One emoji at a time, next to the player it happened to. Players can turn this off in **Settings**.
- **Your own pictures.** Open **Bluemoji** in the game and drop a file on a slot to change it in your browser only. To change it for everyone, put the file in `public/bluemoji/` and build again. Naming rules are in [`public/bluemoji/README.txt`](public/bluemoji/README.txt).

**Licence.** The artwork belongs to bluemoji.io. Its [licence](https://bluemoji.io/license) (version of 7 June 2023) allows free use in personal, entertainment and non-profit projects, and commercial use only as part of a larger work. It asks for a visible credit, so keep the "bluemoji.io" link in the emoji tray. Check the current terms before you publish.

## Controls in ANUN

| | Mouse and keyboard | Touch |
| --- | --- | --- |
| Look through the hand | Hover, or arrow keys | Slide a finger across the cards |
| Play a card | Click, or `Enter` | Tap the raised card, or flick it up |
| Draw | `D`, or click the pile | Draw button |
| ANUN! | `Space` while the button is there | ANUN! button |
| Quick Play: the game plays this turn for you | `A`, or `Space` while there is no ANUN! button | Quick Play button |
| Lazy Mode: the game plays every turn for you | `L` | Switch next to Quick Play, or the pause menu |
| Catch a player who forgot ANUN! | `C` | Button |
| Challenge a +4 | Button | Button |
| Pick a colour | `1` to `4` | Tap a sector |
| Throw an emoji | `1` to `9`, or the emoji button | Emoji button |
| Mute, close | `M`, `Esc` | Buttons |

## ANUN: rules where tables disagree

The usual rules apply. These are the calls ANUN makes where house rules differ:

- **Decks.** 108 cards for up to 6 players, 216 from 7 players.
- **Two players.** Reverse works as Skip.
- **Opening card.** An action card takes effect at once: Skip and +2 hit the first player, and on Reverse the dealer leads. On a Wild the first player picks the colour. A Wild +4 never opens a round.
- **ANUN!** The button appears when you hold two cards and can play one of them right now. Press it, then play: the shout comes with the card. If you forget, the button stays until you call late or someone catches you, which costs 2 cards.
- **Bluffing on.** You may play a +4 while holding the active colour, and the next player may challenge it. A caught bluffer draws the whole stack. A wrong challenger draws the stack plus 2.
- **Bluffing off.** A +4 is only allowed without the active colour, except as an answer to a penalty stack, where it is always allowed.
- **7–0.** Going out on a 7 or a 0 wins before any swap. A one-card hand you get in a swap counts as already announced.
- **Jump-In.** Only an identical colour and symbol. Wilds cannot jump in.
- **Force Play** never forces you to bluff.
- **Nobody can move.** If the deck runs out and everyone is stuck, the lightest hand wins the round.
- **Match format.** **Quick** is one round. **Blitz** is one round with five cards each, a 10-second clock, and everything on the table 1.4 times faster: about half as long, meant for eight players and more. **To 500** plays rounds until somebody has 500 points.
- **Scoring (Classic 500).** Numbers count at face value, action cards 20, wilds 50.

## SpyGrid

Captains see which words belong to which team and give one word and a number. Agents vote for the words they think it points at and turn them over. The first team with all its words open wins.

- **Seats.** In the lobby everybody starts in the lounge and picks a place: captain, agent, or just watching. A team needs one captain and at least one agent, people or AI. Teams may be of any size and need not be equal. **Randomize**, **Auto-balance** and **Fill with AI** are there for the host, and never required.
- **Modes.** Two teams, three teams, or one team against a budget of turns.
- **Boards.** 4×4, 5×5 or 6×6, with one or two Black Signals. An upright phone shows the 6×6 board as 4 columns of 9, so the words stay readable.
- **Clues.** One word that is not on the board, not part of a word there and does not contain one. In Ukrainian, forms of the same word count as the same word.
- **Guesses.** One more than the number, or no limit for 0 and endless. A neutral word ends the turn. A rival's word helps them and ends the turn. The Black Signal ends the match; with three teams it only knocks that team out.
- **Watching.** A spectator can ask for the captain's view. Whoever has seen the key cannot join a team until the match is over.
- **Words.** Four packs in English and Ukrainian, about 600 words each, plus your own list. A word does not come back until the chosen packs run out.
- **AI players** know only the associations they were given. A captain who leads AI agents sees whether they understand the clue.

Keys: arrows walk over the board, `Enter` votes, `R` reveals, `K` shows or hides the keycard.

## MemeForge

Everybody gets a picture and writes on it. Then all memes are shown one after another, without names, and everybody rates each one from 1 to 5. The best ones are forged again at the end of the round, in their author's own style.

- **Modes.** A picture each; one topic for all; one picture for all; passing on, where you begin a meme and somebody else finishes it (three players or more); and no points at all.
- **Pictures.** 298 well-known memes in twelve packs, 82 of them GIFs. The site keeps none of them: each player's browser loads them from [Imgflip](https://imgflip.com) or [Memegen](https://github.com/jacebrowning/memegen), with a link to the source beside the picture. So this game needs the internet, and those two sites see the visits. The memes belong to whoever made them, [see the credits](src/games/memes/CREDITS.md).
- **Words.** Up to eight pieces of text on a picture: size, angle, place, line width, nine typefaces, seven looks, any colour, over the picture or on a strip beside it. On a GIF a text can move along with something in the picture, or appear and go at a chosen moment. A draft survives a reload.
- **Points.** Five steps from 1 to 5, worth 0 to 1000 points, averaged. People use such a scale differently, so before that each vote is moved by how much its judge leans up or down compared with the judge in the middle of the table. Rating everybody down to win therefore gains little. `score.ts` has the formula, `score.test.ts` shows what it does.
- **Packs of your own.** Made in the workshop from pictures, GIFs or short videos, or from a file that a friend has sent. They stay in the host's browser. Guests receive only the pictures of a pack the host has put into the room, piece by piece, from the host directly.
- **Saving.** A meme can be saved as a picture, and a moving one also as a GIF or a video. The GIF is written by the game itself (`gif.ts`), without a library or a server. The 70 clips from Imgflip are the exception: that site does not let other pages copy them into a file, so a meme made from one can only be kept in the album.

Keys: `1` to `5` rate, `Ctrl` + `Enter` sends, arrows move the chosen piece of text, `Delete` removes it.

## VATRA

Fights in fourteen lands, alone or with up to three friends. It has rooms, codes and settings of its own.

- **The sanctuary.** A run starts here. At the altar the host chooses a module, a waystone and seals. The stone names the land, how hard it is and what is different there. Beside it stand dummies that count damage, pedestals of the eight classes, and an anvil.
- **Five modules.**
  - *Expedition*: find the master of a land. When it falls, one portal goes home and the other to a harder land.
  - *Endless road*: land follows land without a loading screen, through all fourteen and round again. Every third one has a master, and a beacon home behind it.
  - *Portal arena*: switch on the device and stay in its ring until it is charged.
  - *Siege*: waves in one place, and the ground under it changes every five of them.
  - *Masters*: one master after another, with a quiet room before each.
- **Five seals** change a run and bring more loot: friends hurt each other, blows are five times as strong but only 15% of the health is left, a chest lets you choose, twice as many dead with half the health, or the dead find items, too.
- **Places.** The rooms are put together from a seed, so the same stone always gives the same place, for everybody in the party.
- **Items and cards.** 37 items stack for the whole party and set each other off. On every level each hero takes one card out of three, from a set of 73. Souls of the dead pay for chests, stalls, printers and scrappers.
- **Moving.** Heroes jump, pull themselves up edges, kick off walls, slide, dash through the air and strike down out of a fall. A landing after such a move makes the next blow stronger. Levels are 1.9 m high: everybody can jump and climb 3.8 m, light and medium gear gets 5.7 m up between two walls. A friend can be thrown up from a shield or carried over a gap by a well of gravity.
- **Gear.** Eleven places for things to wear, in four rarities, and every piece is seen on the hero, also by friends. Heavy gear stands firm and strikes harder out of a fall; light gear runs, kicks and dashes farther. Pieces have holes for five kinds of embers that change blows and armour. What is not needed becomes ash.
- **Weather.** Storms and falling ash come to a land and go again, the same for everybody in the party. Rain wets whoever stands in it: cold and lightning hurt them more, and fire less. The host can also choose it at the altar.
- **Deck of Chaos.** If the host lays it into the altar, a card is turned every 90 seconds and changes the rules for 30. Sparks from matches in the other games pay for it.
- **Hidden rooms.** Some walls are thinner than others and break when somebody is thrown against them.
- **Two cameras.** `V` changes between a view from above and one from behind the shoulder, at any time. Every danger zone is drawn on the ground and also as a low wall of light, so it can be seen in both.
- **Eight classes.** Warrior, warlock, ranger, cleric, spellweaver, artificer, gravimancer and blood reaper. Each has a blow, two skills and a gift. At level 10, or after the keeper falls, a stone rises where everybody chooses one of two paths for their class.
- **Thirty foes.** 24 kinds live in the lands and six are masters. Each has a body and blows of its own: a serpent dives and comes up under one's feet, a stag that runs into a wall is stunned, a drowned one pulls heroes in with an anchor, a row of lancers has to be passed or its shields broken. Every land has seven or eight kinds.
- **Primers and detonators.** Some skills leave a foe oiled, chilled, marked, bleeding or wet. Others set that off, also when it was a friend who left it.
- **Ground.** Water freezes, carries lightning and turns to steam. Oil, spores and dry brush burn. Two beams that stay crossed for half a second make a vortex.
- **Bodies.** Everybody has a weight. Foes can be thrown into walls, into pits and at each other. Heavy ones have a second bar: when it is full, they fall to one knee for three seconds and take half as much damage again.
- **Flasks.** They fill up only from what one kills and breaks.
- **Friends.** Whoever falls lies there for a while. A friend who stands beside them for three seconds gets them up again.
- **What stays.** Ash brought home pays for ten lasting improvements at the anvil. The same book has a page for every land one has seen, mastery of the classes, and a button that saves it all as an `.anun` file. It is kept in the browser (IndexedDB).
- **Settings of its own.** The pause page has all of the graphics one by one, with what each costs on this computer and a picture that changes at once, and all keys, the mouse, a gamepad and the buttons for thumbs. It also sets how smoothly bodies and the camera follow, how much they sway, the volume of steps, and how clearly foes stand out from dark ground and behind walls.
- **The long night.** The altar also opens an older mode seen from above: 20 minutes around a fire, with weapons that strike by themselves.

Keys: `WASD` walk, `Space` jumps, `Shift` dodges and runs while it is held; in the air it dashes. The set of before, with `Space` to dodge and `F` to jump, is in the settings. The left and right mouse buttons and `Q` strike, `C` is the gift, `G` strikes by itself. `1` and `2` drink; the spellweaver chooses elements with `1` to `5` and drinks with `R` and `T`. `E` uses what one stands at, `I` opens what one wears and carries, `K` the skills, `M` the waystones, `1` to `3` take a card, `X` changes the shoulder, `Esc` pauses. Phones get buttons for the thumbs, and a gamepad works too.

The host's browser runs the fight and the others connect to it directly, or through a relay where a direct way is closed. There friends are drawn with a delay.

**Where the pictures come from.** Ground, walls and rock are scans from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com) (CC0). Trees and plants were grown with [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) (MIT). Grass is made of single blades by the game itself. Some stone, ice, plaster, stained glass, cloths, doors, carved panels and the clay of the jars were painted for this game; `scripts/vatra/pictures.py` (OpenCV) evens out their light, mends their seams and makes them small. The whole list, with licences, is in [`public/textures/vatra/CREDITS.txt`](public/textures/vatra/CREDITS.txt).

**Where the sounds come from.** Steps, blows, voices, fire, water and wind are recordings that their makers have given away (CC0): the [Designer's Choice collection](https://archive.org/details/designers-choice-complete) by Nicholas A. Judy, the Red Library and the Sunset Editorial Library of the USC School of Cinematic Arts, and packs by [Kenney](https://www.kenney.nl) and Ben Burnes. `scripts/vatra/sound/build.py` cuts and mixes them. The whole list is in [`public/vatra/sound/CREDITS.txt`](public/vatra/sound/CREDITS.txt). Music, magic and everything that has no recording is drawn by the game itself.

**Where the movement comes from.** How people walk and run was generated with the motion model NVIDIA Kimodo and then cut down to a small table for this game; no actor was recorded. Blows, rolls and everything else are made by the game itself. Built with Meta Llama 3.

**Pictures of your own.** Put `albedo.png` beside any `albedo.webp` in `public/textures/vatra/` and it is used instead after the next start of the server or the next build. The same goes for `normal`, `roughness`, `ao` and `height`. A folder named after a land changes only that land; the head of `src/games/vatra/stage/pictures.ts` lists the names. What is missing is drawn by the game.

## How the code is laid out

| Folder | What is in it |
| --- | --- |
| `src/games` | The game registry. `types.ts` is the contract, `cores.ts` the host's list, `index.tsx` the visible list |
| `src/games/anun` | Everything that is only ANUN: `engine/` (pure, deterministic rules and bots), host driver, animation director, HUD, rule cards |
| `src/games/spygrid` | Everything that is only SpyGrid: `engine.ts` with the deal, clue check, seats and bots beside it (pure and tested), `words/`, the screen in `ui/` |
| `src/games/memes` | Everything that is only MemeForge: `engine.ts` and `score.ts` (pure and tested), `library.ts` with the list of memes and `art/` that loads them, `letters.ts` for the text, `motion.ts` for text that moves, `forge/` with the animations, `own.ts` for packs and the album (IndexedDB), the screens in `ui/` |
| `src/games/vatra` | Everything that is only VATRA. The rules are pure and tested: `realm/` (one step of the world), `world/` with `world/biomes/` (the lands as data), `classes/`, `combat/`, `alchemy/`, `enemies/`, `physics/`. `camera/` and `player/` turn keys into aims, `link/` has the rooms, `stage/` the picture, `hud/` the screens, `audio/` the sound, `words/` the texts. The long night lives in `sim/`, `net/`, `view/` and `ui/` |
| `scripts/vatra` | Blender scripts that make the figures and things in `public/vatra` |
| `src/net` | `HostGame` (the authority, knows no game's rules), `Room` (a room seen from one browser, as a guest or as the host, and the change between the two), message format, and transports |
| `src/network/resilience` | Heartbeat, player identity, the sealed copy of the table and the election of the next host. Pure and tested, without timers or network; `Room` does what it says |
| `src/app` | Session, settings, what is on the screen now, and the report about a problem |
| `src/profile` | Levels, medals, statistics, unlocks, designs and packs, the `.anun` file, and `ProfileStorage`: the one interface a cloud save would have to implement |
| `src/perf` | Performance levels, device guess, frame limiter and dynamic scaling. Pure and tested; `src/app/perf.ts` connects them to the settings |
| `src/scene` | Three.js arena, tables and their rooms, effects, card artwork, table layout for 2 to 12 players: `layout.ts` shares the window between corners, rivals, piles, prompts and hand, so nothing overlaps |
| `src/ui` | Shared menus: shelf, main menu, MyDesign studio, lobby, table frame, after-match buttons, icons, input |
| `src/kit` | The `?figma-kit=1` page and everything that writes `figma-export/`. Loaded only when asked for |
| `src/stickers`, `src/audio` | Emoji pack and throwing, synthesized sound and music, the player of the recorded voices in `public/voices`, and the rain of the Lo-Fi terrace: two loops in `public/rain`, computed drop by drop with `python -I tools/rain/make.py` |
| `src/i18n` | `uk.ts` defines the shape; `en.ts` must match it or the build fails |

**Adding a game.** A game is a `GameModule` (see `src/games/types.ts`), in two halves:

1. **Core**, which runs only in the host's browser: rules with their defaults, `minPlayers`, `maxPlayers`, and a driver that applies actions. `result` tells the places of a finished match for the score of the evening. Add it to `CORES` in `src/games/cores.ts`.
2. **Face**, which everybody sees: cartridge art, rule cards, arena and result screen. Add it to `GAMES` in `src/games/index.tsx`.
3. Texts go to `games.<id>` in both `uk.ts` and `en.ts`. If the game was on the planned list, remove it from `PLANNED`.
4. Raise `PROTOCOL` in `src/net/protocol.ts`, so that old and new versions do not meet in one room.

The profile, room, stickers, sound, language, Glow and Eye-Comfort come from the shared frame. The driver sends each seat its own message, so secrets have to be left out **there**: anything that reaches a guest's browser can be read in it, even if the screen does not show it. `src/net/host.test.ts` has a small hidden-role game that shows and tests this.

**Changing the network.** The room only knows the `NetworkAdapter` interface in `src/net/adapter.ts` (`host(code)` and `join(code)`). To move to Trystero, WebSockets or something else, write one adapter and return it from `adapter()` in `src/app/session.ts`. `src/net/fallback.ts` combines two of them (direct first, `src/net/relay.ts` as the backup). `src/net/broadcast.ts` is a complete small example: add `?net=local` to the address to play between tabs of one browser with no network at all.

**Trust.** The host's browser knows every hand and every secret, so a determined host could cheat. For the case that the host disappears, the others hold a sealed copy of the table in pieces. One piece alone opens nothing, but guests who team up with changed code could look: two of them in a room of four, more of them in a bigger one. That is fine among friends, but it is not built for games with strangers or stakes.

## An independent project

ANUN.io is a free, non-commercial hobby project. It is not made, sponsored or approved by any publisher of card or board games, and it is not connected with any of them.

The cards, tables, frames and medals were made for this game. Work by other people is listed with its source and licence: [textures](public/textures/CREDITS.md), [voices and sounds](public/voices/CREDITS.md), [emoji](#bluemoji) and [memes](src/games/memes/CREDITS.md).

If something here belongs to you and should not be here, please [open an issue](https://github.com/w2unemdhysend/anun/issues). It will be looked at quickly.
