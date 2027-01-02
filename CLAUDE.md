# The Wind of Wadi Abqar

A browser game on [display-engine](https://github.com/rstevenson1237/display_engine) 0.4.0: three.js drawing,
a fixed-tick simulation that runs the same in Node, and content in KDL. For how to add anything (a system, a prefab, a
level, a menu, a kit, art), load the `game-development` skill.

The game is built phase by phase from [docs/PLAN.md](docs/PLAN.md). Phases 0 to 9 and 6b (the look) are built. Read the phase before building it: it is
done when its "done when" test passes.

## Checks

Every change ends with all of these green, locally and in CI:

```bash
npm run check           # strict TypeScript
npm test                # the game played in Node, and its state hash repeats
npm run content:check   # every KDL file, the generated files, and the copies of the engine's contracts are current
npm run accept          # opens the built game in headless Chromium: every level is played, one to a win and one to a loss, and it matches the same game in Node
```

`npm run accept` needs browsers and the room server's tools once: `npx playwright install chromium firefox` and `npm ci --prefix rooms`. Without Firefox, it leaves out Firefox's turn at the scripted match and says so. After a change that is meant to alter the picture, run it with
`-- --update-snapshots=all`, then look at the new picture in `tests/accept/__screenshots__/` before committing it.

After a change to a level's numbers, a spell or `content/minds.kdl`, also run `npm run balance`: 20 matches against the rival and 20 runs each of
levels 1 and 2, with how long each castle level takes. After a change to the three temperaments (`hunter`, `raider`, `builder`) or to what any computer wizard can do, run `npm run matches`:
300 three-way matches on every processor, checked against the plan's limits (`npm run matches -- 24` plays 24). After a change to levels 4 to 8, run `npm run levels`:
the scripted player plays each level several times, also with balloons alone. `npm test` plays only a few of each.

After a change to `src/net/`, build and run `npm run together`: a match between two browsers over a poor connection, in real time (`npm run together -- 2` plays 2 minutes).

`npm run dev` serves the game with content reload: save a `.kdl` file and the running game takes it. Let the checks
find mistakes instead of re-reading files. After a failure, re-run only what failed.

## Rules for game code

- Game state changes only inside fixed ticks, and only from commands, other state and the seeded random numbers
  (`world.random()`). Code in `src/sim/` uses no `Math.random`, `Date`, `performance`, timers or browser objects.
- Game logic is written as systems (`defineSystem`). There is no second way.
- Tuning numbers, asset names and player-facing text live in KDL under `content/`, never in TypeScript.
- Angles in `src/sim/`: use `sameSin`, `sameCos`, `sameAtan2`, `sameHypot`, `setYaw` and the other `same*` helpers from
  `display-engine/core`, never `Math.sin`, `Math.atan2`, `**` or three.js angle methods. They round differently in Node
  and the browser, and replays would differ.
- The page (`src/main.ts`) turns input into commands; it never changes the world itself.
- No binary asset is committed without a recipe that regenerates it. The exceptions are music files, and the approved copies in
  `approved-art/`, which the review page writes and the game never loads.
- A missing asset shows a placeholder and a warning. It never stops the game.

## Where things are

| Path | What it is |
|---|---|
| `content/` | Levels, prefabs, input, cameras, menus, text and the frame budget, in KDL |
| `src/sim/` | The game's components, commands and systems |
| `src/sim/land.ts` | The land that spells change: heights, water, and how both are saved |
| `src/sim/mana.ts` | The level's mana: whole numbers that only move from `Purse` to `Purse`. Never make or destroy any |
| `src/sim/castle.ts` | Castles, their rings and `halfOf` (how wide one is at its level), `manaFor` and `mostFor` (the mana a level needs, and the most it holds), and `groundOf`: the land with castles on it, which anything that flies, rests or aims must use |
| `src/sim/shaping.ts` | Land tools. `shakeCastles` is how a land spell harms a rival's castle: call it before `shapeLand`, so that the blow that breaks a castle also shapes the ground it gives up |
| `src/sim/harm.ts` | `Life` and `harm`: the one way to hurt a wizard, balloon or creature. Say when it is lightning: only that harms a ridge warden. Castles take theirs in `siege.ts` |
| `src/sim/spells.ts` | Every spell: what each hand holds, costs, waits and casting. The new kinds are in `duel.ts` (Arc, Grapple, Siphon), `gather.ts`, `eruption.ts` (Firemount) and `sky.ts` |
| `src/sim/stones.ts` | Standing stones: spells, ambushes and meteor showers. A level's `knows` holds what earlier levels teach |
| `src/sim/hoarder.ts`, `stingers.ts`, `mirage.ts`, `warden.ts`, `gulls.ts` | The land creatures. `seek.ts` has what they share: who they can see (`isPrey`), and castles in their way |
| `src/sim/maw.ts`, `cinderwing.ts`, `sleeper.ts` | The great creatures. The maw swims only in deep water, the cinderwing hunts by sight (`openTo`), and a `LandShaped` or `CastleRaised` near its den wakes the sleeper. All three are `hostile` only while they have prey |
| `src/sim/undead.ts` | Undead soldiers: Raise the Dead's and the Drowned. `riseSystem` is the one place where any rise, so that it can keep their limits. A soldier's side is its `owner`, and one that a wizard raised holds no mana |
| `src/sim/village.ts` | Village houses: claiming, gifts, fire and floods. A house has no `Life`, so nothing aims at it; whatever burns an area must call `harmHouse`, as `blast` does |
| `src/sim/wizard.ts` | Wizards, their personal mana, and what spells do to them. Whatever looks for a wizard must ask `isUnseen`, for Cloak |
| `src/arena.ts` | What the rules' tests share: two wizards who know every spell and do only what a test says |
| `src/sim/intake.ts` | How a castle draws in its owner's globes near its walls |
| `src/sim/tide.ts` | The rising tide of Spring Tide, and `willFlood`: whether the tide will reach a place. Water stands at different heights on one map: ask the land for `waterAt` or `depthAt`, never compare a height with 0 |
| `src/sim/difficulty.ts` | Gentle, fair and hard, from `content/difficulty.kdl`. The page sets it with a command, so replays hold it. `fair` must change nothing |
| `src/sim/clock.ts` | `levelTime`: how long this level has been played. `world.tick` goes on from level to level, so whatever a level does at a time of its own must ask here |
| `src/sim/seats.ts` | `TakeSeat`: a person or the computer flies a wizard. In a match between two, the computer takes the seat of one who is gone |
| `src/net/` | Two players, knowing nothing of the page: `lockstep.ts` (which ticks may run), `session.ts` (who waits for whom, and making two games the same), `wire.ts` (what is sent; list a new player command in `SENT`), `internet.ts` (the real link), `pair.ts` (two computers in memory, for tests) |
| `src/view/friend.ts`, `content/friend.kdl` | The screens and notices of a match with a friend, and its numbers and server addresses. During a match, commands go to its `outbox`, never to `sim.send` |
| `src/view/me.ts` | `myWizard`: the wizard of the person at this computer. Never look for the entity named `player`: in a match it may be the other one |
| `rooms/` | The room server, a Cloudflare Worker with its own `package.json` |
| `src/sim/water.ts` | Globes at sea washing ashore |
| `src/sim/mind.ts` | How a computer wizard decides. It keeps no state, so that saves repeat; `content/minds.kdl` sets how well it plays |
| `src/rivals.ts`, `tools/matches.ts` | Three-way matches between the temperaments on Three Banners, and what they show |
| `src/bot.ts` | The scripted player: the same mind, sent as commands. Teach the mind each new skill that a level needs |
| `src/campaign.ts`, `tools/levels.ts` | The scripted player through the story's levels, also with castles that draw nothing in |
| `src/balance.*.test.ts`, `tools/balance.ts` | The matches and runs that show the balance |
| `src/view/` | Drawing and controls: land, sea, carpet, aim, the input that becomes commands, `panel.ts` (everything on the screen) and `happenings.ts` (effects, captions, end screens) |
| `content/surfaces.kdl`, `src/view/patterns.ts`, `src/view/surfaces.ts` | The textures that the game paints for itself (sand, cut stone, star tiles, lattice) and the one material that wears them. Each must repeat without a seam |
| `src/view/games.ts` | Saves, the save that the page makes every few minutes, and the chosen difficulty |
| `src/view/build.ts` | What buildings are made of: boxes, posts, domes, pointed arches, stars. `castle.ts` and `village.ts` build with it |
| `content/cloth.kdl`, `src/view/cloth.ts` | The carpet and the scarf as cloth in the wind. For show only: the rules never read it |
| `content/signs.kdl`, `src/view/signs.ts` | What the player sees when something happens: stars, hit marks, smoke over a hurt castle, camera shake |
| `content/models.kdl`, `src/models/`, `src/model.ts` | Every creature, shot and storm: a record, and the maker in code that shapes it from `clay.ts`. Load the `model-contract` skill, and run `npm run art:sync` after a change |
| `src/view/models.ts` | Draws those models: makes each once in the page, moves it, and draws models whose parts do not bend in batches. One that bends takes a texture and drawings of its own, so nothing that comes in crowds may bend. A prefab names its model with `figure` |
| `content/audio/` | `sounds.kdl`: every sound, and how far it is heard. `hears.kdl`: which event plays which. `music.kdl`: the tunes, and when they grow tense. `src/sound.test.ts` measures each one |
| `src/view/hearing.ts` | Plays what `hears.kdl` and the `score` say. What a creature itself says and hums is in `sounds` on its prefab. Whatever strikes must raise `strikes` (`fireShot` does): its attack movement and its sound wait for it |
| `src/view/menus.ts` | The menus' gold frame and stars, and the sound of a mouse click |
| `src/view/groves.ts` | Date palms. For show: nothing hits them |
| `src/match.ts` | The scripted match, on several levels, that Node, Chromium and Firefox play to compare hashes |
| `src/main.ts` | The page: engine set-up, menus, the test hook |
| `src/worker.ts` | The background worker that makes land. List every generator of the game's own there too |
| `tests/accept/` | Browser checks and their stored picture |
| `docs/PLAN.md` | The game plan: a copy of the document it links to |
| `src/content.gen.*`, `content-reference.md`, `art.gen/` | Generated. Rebuild with `npm run content:build` or `npm run art:sync` |
| `node_modules/display-engine/docs/reference/` | Every engine entry point: what it exports, with signatures and doc comments |
| `node_modules/display-engine/docs/content-reference.md` | Every engine KDL record and component; this game's own are in `content-reference.md` |
| `contracts.json`, `.claude/skills/*-contract/` | The engine's contracts that this game follows (below), once it takes one |
| `feedback/` | Reports for the engine (below) |

## Contracts

For a large part such as third-person fighting, the engine has a contract: what the part must do, the names it shares with the rest,
and checks. The game writes the part itself. Before building such a part, run `npm run contract -- list`.

- Never edit a contract's text or its checks. `npm run content:check` reports an edited copy.
- When a rule is wrong for this game, put it under `exceptions` in `contracts.json` with the reason.
- **Send what you learn to the engine:** a fault that the checks missed, a rule that is unclear or wrong, or something good that other games
  may want. `npm run feedback -- "<short title>" --contract <name> --rule <rule>`.

## Engine problems

The engine is a dependency: never edit it under `node_modules`. When the cause of a problem is in the engine (a bug, a
missing feature you had to work round, a document that was wrong), run `npm run feedback -- "<short title>"`, fill in
the report it writes under `feedback/`, and give the person the issue link it prints. Work round it in the game in the
meantime and say so in the report. If the cause is in artgen's art or maps, say so in "Where the cause is".

## Conventions

- Exact dependency versions (`.npmrc` has `save-exact`). Updating the engine: change the release URL's version in
  `package.json`, install, and read the engine's `CHANGELOG.md`. A new engine release can bring a new artgen: move the
  game's artgen tools to the same version in the same change (the skill's "Update artgen" section).
- npm 10 (Node 22's) fails on this tree with "Cannot read properties of null (reading 'edgesOut')". Add or update
  packages with `npx npm@11 install`. `npm ci` with npm 10 works on the lockfile it writes.
- The title is in `content/game.kdl`, `content/text/en.kdl` (`main-title`), `content.config.ts`, `index.html`, `package.json`, `README.md`
  and this file. The package name, `magic_carpet`, is the id in saves and replays: leave it when the title changes.
- TypeScript imports name the file with its `.ts` extension.
- artgen's conventions: metres, y up, models face +z, animation states `idle`, `walk`, `attack`, `hurt`.
