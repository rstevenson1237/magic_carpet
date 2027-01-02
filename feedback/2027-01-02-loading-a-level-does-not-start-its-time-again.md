# Loading a level does not start its time again

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-02
- Node: v22.24.0

## What happened

`loadLevel` leaves `world.tick` as it is. Whatever a level does at a time of its own (a tide after 4 minutes, a first raid after 5) compared the time with `world.tick`, which was right
for the first level of a visit and wrong for every one after it. After 15 minutes of another level, Spring Tide began with the sea at its highest, and rivals raided
at once. The tests load one level each, so none of them saw it.

## What was expected

The world knows when its level began, such as `world.levelTick` and `world.levelTime`, or the documents of `loadLevel` and `world.tick` say that the tick goes on.

## How to see it

Load `first-flight`, tick 27,000 times, load `spring-tide`, tick 60 times, and read the height of the sea.

## Where the cause is

engine: `content/level.ts`. The mistake itself was this game's.

## Work-around in this game

`src/sim/clock.ts`: a resource that the island generator's `place` sets as a level starts, and `levelTime(world)`, which the rules ask.
