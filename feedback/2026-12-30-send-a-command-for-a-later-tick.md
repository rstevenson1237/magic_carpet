# Send a command for a later tick

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-30
- Node: v22.24.0

## What happened

Two-player will run each command a few ticks after it is given. `sim.send` delivers in the next tick only. `sim.replay` does schedule commands, but scheduled ones are left
out of snapshots on purpose, so a player who rejoins from a snapshot would lose them.

## What was expected

`send` takes the tick to deliver in, and a snapshot holds commands that wait for one.

## How to see it

Read `CommandQueue.schedule`, `save` and `load` in `core/commands.ts`. In the game, set the steering delay under Settings.

## Where the cause is

engine: `core/commands.ts` and `sim.send` in `core/sim.ts`.

## Work-around in this game

The page holds commands in a queue of its own (`src/view/flight.ts`). That is enough to feel the delay with one player, but not for two.
