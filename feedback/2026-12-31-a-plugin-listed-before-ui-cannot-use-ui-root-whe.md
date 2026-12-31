# A plugin listed before ui cannot use ui.root when it starts

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-31
- Node: v22.24.0

## What happened

The game's client plugin adds its own panel to the page through `ui.root`. Used in the plugin's `client()`, it throws "the engine has not started
yet". The plugin must be listed before the ui plugin, because it sets the HUD's values in `frameEnd`, so its `client()` always runs first. The two
rules together leave no obvious place to add a panel.

## What was expected

`ui.root` exists as soon as `uiPlugin()` is made, or the ui plugin offers a hook such as `ui.whenReady(build)`. Failing that, the message and the
reference page say which plugin order it needs and when the root is there.

## How to see it

In a plugin listed before `ui`, read `ui.root` in `client()`.

## Where the cause is

engine: `packages/engine/src/ui`, where the root is made when the plugin starts.

## Work-around in this game

`src/view/flight.ts` makes the panel the first time that a level starts.
