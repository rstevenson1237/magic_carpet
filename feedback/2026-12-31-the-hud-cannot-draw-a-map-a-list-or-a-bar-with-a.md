# The HUD cannot draw a map a list or a bar with a mark

- Engine version: 0.4.0
- Game: magic_carpet
- Date: 2026-12-31
- Node: v22.24.0

## What happened

Phase 3's screen has a map, a mana meter with a mark at the target, one row for each wizard, and a bar of ten spells with a key, a cost, a
wait and a lock. The `hud` record has labels and bars, so none of these fit, and the game now draws nearly all of its HUD itself
(`src/view/panel.ts`). Reports of 2026-12-30 and 2026-12-31 on HUD items cover the smaller gaps: items at one anchor, items shown only sometimes, and marks.

## What was expected

The most useful parts for other games, in this order:

1. **A place for a game's own element**, such as `item "custom" id="map" anchor="top-right"`. The ui then stacks it with the others and applies the interface size.
2. **A slot bar** with an icon or name, a key, a wait that empties, a count or cost, and a locked state. Most action games need one.
3. **A map** that draws a picture of the land once and marks entities that have a `map-mark` component.

## How to see it

Open level 3 and compare `content/ui/hud.kdl` with `src/view/panel.ts`.

## Where the cause is

engine: `ui/kinds.ts` and `ui/plugin.ts`.

## Work-around in this game

`src/view/panel.ts` makes its own elements under `ui.root`, and its texts still come from `content/text/en.kdl`.
