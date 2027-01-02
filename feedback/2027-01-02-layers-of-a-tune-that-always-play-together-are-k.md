# Layers of a tune that always play together are kept apart

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-02
- Node: v22.24.0

## What happened

Each layer of a tune is a stereo buffer of its own at the full sample rate. A tune of 16 bars with six layers takes about 75 MB. Layers with the same `from`, or none, always fade together, so they need no buffers of their own. This game cut its level tunes from eight layers to six for this, and lost the strings and a second drum.

## What was expected

One buffer for all layers that join at the same intensity. This game's tunes would take half the memory, and could be longer.

## How to see it

Play `content/audio/music.kdl`'s `banners` and add up the lengths of its buffers.

## Where the cause is

engine (`audio`, how a `tune` request is rendered and played)

## Work-around in this game

Fewer layers and shorter tunes.
