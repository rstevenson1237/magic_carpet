# Hold ticks and give commands for a match between two

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-02
- Node: v22.24.0

## What happened

Two-player is built (`src/net/`), and the plan's two "small additions" turned out like this:

- **Holding ticks works.** `engine.stopAt`, set in every `frameStart`, is all that a match needs.
- **Commands at a chosen tick do not.** `sim.replay` schedules them, but nothing can take them back. When one computer's game replaces the other's, the computer that
  sends its game must drop what is scheduled, or it runs those commands twice. Only a restore clears them.
- **Hashes are made twice.** The match hashes the game every 60 ticks, and `engine.recorder` does the same in the same ticks. One hash of Two Banners took 6.9 ms in Node
  in the cloud container. The recorder's cannot be read or switched off.

## What was expected

- A call before each tick that runs, such as `engine.beforeTick = (tick) => …`, in which a game may `send`. With it, nothing needs to be scheduled.
- The recorder's last checkpoint can be read, or the recorder can be switched off.
- Perhaps later, when a second game needs it: the lockstep itself. `src/net/lockstep.ts`, `session.ts`, `link.ts` and `pack.ts` know little of this game: the commands a player may send, and the one
  that seats the computer.

## How to see it

`src/net/lockstep.ts`, `begin`, `end` and `#run`. `npm test` plays two games that meet, lose each other and are made the same again (`src/net/session.test.ts`).

## Where the cause is

engine: `core/sim.ts`, `core/replay.ts` and `render/engine.ts`.

## Work-around in this game

The match puts a function of its own in place of `sim.tick`, which sends both players' commands right before each tick. This replaces the report "Send a command for a later tick" of 2026-12-30.
