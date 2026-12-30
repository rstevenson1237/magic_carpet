# Switching camera rigs loses the direction the player looks

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-30
- Node: v22.24.0

## What happened

The game has a view from behind and a first-person view, on one key. Each rig keeps its own yaw and pitch, so `cameras.use(other)` jumps to the direction that rig last
had. `cameras.reset(id)` first makes it start from the target's heading, but the pitch goes back to the rig's default, and the heading is the carpet's, which
turns a moment after the player does.

## What was expected

The player goes on looking the same way after a change of view, for instance with `use(id, { target, keepLook: true })`, or with a way to set a rig's yaw and pitch.

## How to see it

Play, look down and to one side, and press V. The view comes back to nearly level.

## Where the cause is

engine: `render/rigs/director.ts` (`use`, `reset`) and `startRig` in `render/rigs/rigs.ts`.

## Work-around in this game

`cameras.reset(id)` before `use`, in `src/view/flight.ts`. The pitch still jumps.
