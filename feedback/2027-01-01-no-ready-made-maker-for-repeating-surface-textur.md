# No ready-made maker for repeating surface textures

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-01
- Node: v22.24.0

## What happened

The game wanted surfaces that code paints: cut stone, plaster, star tiles, lattice, planks, sand and rock. The engine makes models, sprites, portraits and
icons from records, and it has noise, but it has nothing that makes a picture which repeats without a seam, and no material that wears one.

## What was expected

A maker of surfaces, as there is for icons: a record says the pattern, the metres that one repeat covers, the colours and how far it stands out. The engine
would paint it, check that it repeats, show it on the review page tiled two by two, and give a material for it. Two parts of what this game wrote could be shared:

- All surfaces in one texture with layers, and the layer as a value at each corner of a shape. A whole castle with six surfaces is then one drawing.
- The height of a surface in its alpha channel, for light and shade with no second texture.

Noise that repeats at the edges is missing from `display-engine/procgen/gen` too: `valueNoise` and `fbm` do not take a period.

## How to see it

`npm run dev`, then `/review/`: the pictures named `surfaces/`.

## Where the cause is

engine (a missing feature)

## Work-around in this game

`src/view/patterns.ts` paints them, `src/view/surfaces.ts` holds the texture and the material, `content/surfaces.kdl` has the records, and
`src/view/look.test.ts` checks for seams. One thing to know for the engine's own: reading a layered texture with anisotropic filtering several times for each
pixel made a frame five times as slow in headless Chromium, which draws in software. Plain filtering, and reading a surface only where it shows, won back more than half.
