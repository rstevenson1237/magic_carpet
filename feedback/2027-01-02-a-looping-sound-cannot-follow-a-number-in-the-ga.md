# A looping sound cannot follow a number in the game

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-02
- Node: v22.24.0

## What happened

The wind ought to rise as the carpet goes faster, and a storm to grow as it nears. `loop` on a prefab plays at its cue's fixed volume and pitch. Nothing in the page's `AudioPlugin` reaches a loop.

## What was expected

A way to set a loop's volume and pitch from the page, such as `audio.tune(entity, cue, { volume, pitch })`, or a field of a component that a loop follows.

## How to see it

`content/prefabs/world.kdl`: the sea carries the loop `wind`, which sounds the same at rest and at full speed.

## Where the cause is

engine (a missing feature)

## Work-around in this game

None: the wind is steady. Casting Tailwind plays a gust.
