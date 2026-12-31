# The Wind of Wadi Abqar

You are a wizard on a flying carpet. Build a castle, hunt creatures for their mana and bring it home until the balance is restored.
A modern take on the 1994 game Magic Carpet, with its own art, sound, code and levels.

The design and the build order are in [docs/PLAN.md](docs/PLAN.md). Phases 0 to 2 are built: on the
first level you hunt, claim mana, raise a castle, let balloons bring the mana home and win. A practice island has land to dig and raise.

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
| `npm run accept` | Opens the built game in headless Chromium and checks it (once first: `npx playwright install chromium firefox`) |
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
| 1, 2, 3 | Put Spark, Claim or Keepstone in the right hand. The mouse wheel and F step through them |
| R | Next spell for the left hand |
| V | Change between the view from behind and the wizard's own eyes |
| P or Escape | Pause |

Keepstone raises your castle on flat, dry ground: its outline is green where it can stand. Cast it on the castle again, once enough
mana is banked, to make it grow. On the practice island, the left hand digs and the right hand raises land.

Settings has a steering delay of 0, 3 or 6 ticks, to feel how two-player will fly.

Add `?debug=1` to the address for the frame budget and the replay panel.

## Publishing

Every merge to `main` is published to <https://rstevenson1237.github.io/magic_carpet/> once its checks pass.
`.github/workflows/ci.yml` runs the checks on every pull request and every push to `main`, and
`.github/workflows/deploy.yml` publishes. To publish by hand, use Actions > Deploy > Run workflow.
Settings > Pages > Source must be set to "GitHub Actions".
