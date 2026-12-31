# Land that changes during play

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-30
- Node: v22.24.0

## What happened

The engine makes a heightfield once. A game that changes land during play cannot use `Terrain`, its view or `heightAt`, so this one keeps
its own land (`src/sim/land.ts`, `src/view/land.ts`). What worked, for when the engine takes this up:

- **Heights as whole centimetres** in an `Int16Array`. Browsers and Node then agree with no care taken over rounding.
- **Saves hold only changed chunks** of 32 by 32 posts, packed as text. With all 64 chunks changed and 800 plain entities, the state hash took 3 to 5 ms and
  the snapshot was 236 KB (Node 22, build container).
- **`publish` is the right hook.** It runs after a new level and after a restore, so one line there puts the saved changes back on the generated land. `place`
  runs only for a new level, so it clears them.
- **One mesh for each chunk**, with flat shading from the material, so there are no normals to work out. Two spells settling at once cost 0.3 ms a frame of processor time.
- **Water needs state.** Whether low ground is wet depends on what happened before, so it is saved with the heights.

Phase 3 (2026-12-31) added these:

- **A flow field over the water** for each wizard, from the castle's shore outwards. It is worked out again only when land or a castle changes, and it is not
  saved: it follows from the land. The game's cells are its own, so the engine's `FlowField` was not used.
- **Which way things drift is a question about land and buildings together.** An "area changed" event needs a revision number that both can raise.
- **Things that stand on the land** (castles, creatures, loose globes) must be told to settle when it moves. Each kind here does so by itself, by asking for the
  height every tick, which was simple and cheap enough.

## What was expected

An edit call on the engine's terrain, saved edits, chunked drawing, and an event that says which area changed, so that pathfinding and a minimap can follow. The
plan's advice stands: design it after this game's phase 3.

## How to see it

Run `npm test`: `src/land.test.ts` and `src/view/land.test.ts` hold the cases and print the times. In the game, dig with the left mouse button.

## Where the cause is

engine: `procgen/gen/terrain.ts` and `procgen/views.ts`.

## Work-around in this game

The game's own land, drawing and saving. The engine's generator hooks, worker and result cache are used as they are.
