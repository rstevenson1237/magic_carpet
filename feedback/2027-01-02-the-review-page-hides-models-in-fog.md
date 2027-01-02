# The review page hides models in fog

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2027-01-02
- Node: v22.24.0

## What happened

On the review page, every model in the light of a level was an empty picture in the colour of the fog. Only the silhouette showed it. `Plain` light worked.

`EnvironmentView` ends the fog at `min(far, drawDistance)`. The page's `Stage` leaves `drawDistance` at its default of 80 metres, and this game's fog begins at 250.
The fog then ends before it begins, and everything nearer than that is hidden in full.

The framing has a fault too: `frame` leaves no room for what comes near the camera, so a crab lost its claw and an arrow its point.

## What was expected

A model in the level's light, with no fog: it stands a few metres from the camera. And `EnvironmentView` should never end a fog before it begins, whoever calls it.
A check could draw one model in each level's light and expect it to differ from the background.

## How to see it

Give a level `fog near=250 far=500`, then open `/review/` and a model.

## Where the cause is

engine (`review/stage.ts`: `drawDistance` and `frame`, and `render/lights.ts`: `Fog`)

## Work-around in this game

`clearReview` in `vite.config.ts` changes three expressions of `review/stage.js` as the page is built, and stops the build when they are no longer there.
`tests/accept/review.spec.ts` checks that a model shows.
