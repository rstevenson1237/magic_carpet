# The Wind of Wadi Abqar

You are a wizard on a flying carpet. Build a castle, hunt creatures for their mana and bring it home until the balance is restored.
A modern take on the 1994 game Magic Carpet, with its own art, sound, code and levels.

The design and the build order are in [docs/PLAN.md](docs/PLAN.md). Phases 0 to 9 are built. A practice
island has land to dig and raise, the Stone Ring is a place to try every spell, the Wild Shore has the land creatures and villages,
the Drowned Coast has the undead, the Smoking Isle has the great creatures,
and there are eight levels:

1. **First Flight.** Hunt fish, claim their mana, raise a castle and let balloons bring the mana home.
2. **Slack Water.** Shape the land with trenches and ridges, and beware the burrowers under the ground.
3. **Two Banners.** A rival wizard hunts, builds and raids you. You can lose.
4. **White Domes.** Villages to claim and defend, hoarders, stingers, and stones that lie in wait.
5. **The Narrows.** A maw in the only harbour, mirages in the hills, and the Drowned marching on a village.
6. **High Nest.** Cinderwings and ridge wardens among the peaks, and two rivals.
7. **Spring Tide.** The sea rises three times. Build high, or hold it back with a ridge.
8. **Old Mountain.** Three rivals and every creature, round a mountain that should not be woken.

**Play with a friend** in the main menu is for two people on two computers, over the internet. One opens a room and sends the link, the QR code or the six-letter code, and the other joins. It needs the
room server in [rooms/](rooms/README.md), which is set up once.

You can save at any moment from the pause menu, and the game saves by itself every two minutes. Settings has three difficulties: gentle, fair and hard.

Every model, sound and tune is made by code in this repository: none is a recording or a file from elsewhere. Settings has a volume for the music, the world and the menus.

A browser game on [display-engine](https://github.com/rstevenson1237/display_engine) 0.4.0.

Needs Node 22.18 or later.

```bash
npm ci
npm run dev        # the game at http://localhost:5173 with content reload
```

| Command | What it does |
|---|---|
| `npm run dev` | Serves the game; saving a `.kdl` file updates the running game |
| `npm run build` | Builds the game into `dist/` |
| `npm run check` | Type checks under strict TypeScript |
| `npm test` | Plays the game in Node and checks it repeats |
| `npm run balance` | Plays 20 matches against the rival and 20 runs each of levels 1 and 2, and prints the figures (about 3 minutes) |
| `npm run matches` | Plays 300 matches between the three kinds of rival on every processor, and checks them against the plan (about 20 minutes; `npm run matches -- 24` plays 24) |
| `npm run levels` | The scripted player plays every level 4 times, and 4 times with balloons alone |
| `npm run together` | Plays a whole match between two browsers over a poor connection, at a real match's pace (20 minutes; `npm run together -- 2` plays 2). Build first |
| `npm run accept` | Opens the built game in headless Chromium and checks it (once first: `npx playwright install chromium firefox` and `npm ci --prefix rooms`) |
| `npm run content:check` | Checks every KDL file, that the generated files are current, and the copies of the engine's contracts |
| `npm run content:build` | Writes the generated content files |
| `npm run art:sync` | Runs artgen's export (when installed) and writes the generated art layer |
| `npm run review -- <file>` | Saves the answers copied from a published review page (`npm run dev` has the page at `/review/`) |
| `npm run contract -- list` | Lists the engine's contracts and the ones this game follows; `add <name>` takes one |
| `npm run feedback -- "<title>"` | Writes a report for the engine and prints the issue link; add `--contract <name>` for one on a contract |

## Controls

| Control | What it does |
|---|---|
| Mouse | Looks. The carpet turns to follow, and climbs or sinks as you look up or down while flying |
| W, S | Fly forwards and backwards |
| A, D | Slide left and right |
| Left button, or Q | Cast the left hand's spell. It starts as Spark, which hunts |
| Right button, or E | Cast the right hand's spell. It starts as Claim, which makes a mana globe yours |
| 1 to 9, and 0 | Put that spell of the bar at the bottom in the right hand. Hold Shift for the left hand. The mouse wheel and F step through them. Once you know more than ten spells, press a number twice for the second row |
| R | Next spell for the left hand |
| V | Change between the view from behind and the wizard's own eyes |
| P or Escape | Pause |

Keepstone levels the land where you aim, or raises it out of the water, and builds your castle there: its outline is green where it can stand. Cast it on the castle again, once enough
mana is banked, to make it grow: a lone tower, four towers round it, walls with archers, then the next ring. A castle draws in mana that you have claimed within 20 m of its walls, on land or water. Balloons fetch the rest.
Keepstone is also a weapon: it crushes a burrower that is above the ground.

| Spell | Castle level | What it does |
|---|---|---|
| Tailwind | 1 | Flies you faster for a while |
| Mend | 2 | Heals you |
| Ward | 2 | Takes the harm meant for you |
| Furrow | 2 | Cuts a trench, which floods where it meets the sea. It hurts what stands on it, and burrowers cannot cross the water |
| Upheave | 2 | Raises a ridge, which stops water and castles' arrows |
| Skyfall | 3 | Drops a burning rock |
| Squall | 4 | Sends a storm that strikes castles and enemies |
| Arc | 2 | Lightning that hits at once, at short range |
| Gather | 3 | Pulls the free globes near you, and your own, into one large globe that anyone can claim |
| Homeward | 3 | Takes you to your castle after a second. A grapple blocks it |
| Lookout | 3 | Shows every rival on the map for 30 seconds, cloaked ones too |
| Cloak | 3 | Hides you for 20 seconds, until you cast a spell |
| Grapple | 4 | Drags a rival wizard toward you. Tailwind breaks it |
| Siphon | 4 | Moves spell mana from a rival wizard to you |
| Mirror | 5 | Turns shots back for 3 seconds, in which you cannot cast |
| Firemount | 5 | Raises a mountain that throws burning rocks, or erupts inside a rival's castle |

From castle level 4, Spark fires faster.

You start with Spark, Claim and Keepstone. Standing stones teach the rest: they blink on the map, and flying close is enough. Each level
starts you with what earlier levels teach. Some stones hide an ambush, and hum. Others bring down meteors, and smoke.

`content/minds.kdl` sets how the rival plays, and each level's file in `content/levels/` sets its mana, its target and its creatures. On the practice island, the left hand digs and the right hand raises land.

Settings has a steering delay of 0, 3 or 6 ticks, to feel how two-player flies.

Add `?debug=1` to the address for the frame budget and the replay panel.

## Publishing

Every merge to `main` is published to <https://rstevenson1237.github.io/magic_carpet/> once its checks pass.
`.github/workflows/ci.yml` runs the checks on every pull request and every push to `main`, and
`.github/workflows/deploy.yml` publishes. To publish by hand, use Actions > Deploy > Run workflow.
Settings > Pages > Source must be set to "GitHub Actions".
